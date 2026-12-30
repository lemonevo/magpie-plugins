package main

import (
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"os/user"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"golang.org/x/crypto/ssh"
)

const remoteHelper = "/usr/local/bin/magpie-session-manager"
const legacyPrivate = "/.local/share/magpie-session-manager/bin/reader"
const privateReaderSuffix = legacyPrivate + "-v034"
const systemReader = remoteHelper + "-v034"

var accountName = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_.@-]*\$?$`)
var sshHost = regexp.MustCompile(`^[A-Za-z0-9:][A-Za-z0-9.:%_-]*$`)

type account struct {
	SupportsTrash bool   `json:"supportsTrash,omitempty"`
	Name          string `json:"name"`
	Home          string `json:"home"`
}

// Each selected account is read in its own process with its own HOME, settings,
// OS credentials and session cache. The HTTP server never changes its HOME.
func localAccounts() ([]account, error) {
	current, err := user.Current()
	if err != nil {
		return nil, err
	}
	accounts := map[string]account{current.Username: {Name: current.Username, Home: current.HomeDir}}
	add := func(name, home string) {
		if !accountName.MatchString(name) || !filepath.IsAbs(home) || home == "/" || home == "/var/empty" || home == "/nonexistent" {
			return
		}
		if info, err := os.Stat(home); (err != nil && !os.IsPermission(err)) || (err == nil && !info.IsDir()) {
			return
		}
		accounts[name] = account{Name: name, Home: home}
	}
	if runtime.GOOS == "darwin" {
		ids, err := exec.Command("/usr/bin/dscl", ".", "-list", "/Users", "UniqueID").Output()
		if err != nil {
			return nil, err
		}
		human := map[string]bool{}
		for _, line := range strings.Split(string(ids), "\n") {
			fields := strings.Fields(line)
			if len(fields) != 2 {
				continue
			}
			uid, err := strconv.Atoi(fields[1])
			if err == nil && uid >= 500 && uid != 65534 && !strings.HasPrefix(fields[0], "_") {
				human[fields[0]] = true
			}
		}
		data, err := exec.Command("/usr/bin/dscl", ".", "-list", "/Users", "NFSHomeDirectory").Output()
		if err != nil {
			return nil, err
		}
		for _, line := range strings.Split(string(data), "\n") {
			line = strings.TrimSpace(line)
			if i := strings.IndexAny(line, " \t"); i > 0 {
				if human[line[:i]] {
					add(line[:i], strings.TrimSpace(line[i:]))
				}
			}
		}
	} else {
		data, err := exec.Command("getent", "passwd").Output()
		if err != nil {
			data, err = os.ReadFile("/etc/passwd")
		}
		if err != nil {
			return nil, err
		}
		for _, line := range strings.Split(string(data), "\n") {
			fields := strings.Split(line, ":")
			if len(fields) >= 7 {
				uid, e := strconv.Atoi(fields[2])
				if fields[0] == "root" || (e == nil && uid >= 1000 && uid != 65534 && filepath.Base(fields[6]) != "nologin" && filepath.Base(fields[6]) != "false") {
					add(fields[0], fields[5])
				}
			}
		}
	}
	result := make([]account, 0, len(accounts))
	for _, a := range accounts {
		result = append(result, a)
	}
	rank := func(a account) int {
		switch {
		case a.Name == current.Username:
			return 0
		case a.Name == "root":
			return 1
		case strings.HasPrefix(a.Home, "/Users/") || strings.HasPrefix(a.Home, "/home/"):
			return 2
		default:
			return 3
		}
	}
	sort.Slice(result, func(i, j int) bool {
		if rank(result[i]) != rank(result[j]) {
			return rank(result[i]) < rank(result[j])
		}
		return result[i].Name < result[j].Name
	})
	return result, nil
}

func runAsAccount(name string, remote bool) error {
	mode := "--worker"
	if remote {
		mode = "--remote-worker"
	}
	if !accountName.MatchString(name) {
		return errors.New("invalid account name")
	}
	target, err := user.Lookup(name)
	if err != nil {
		return err
	}
	if !filepath.IsAbs(target.HomeDir) {
		return errors.New("account has no absolute home directory")
	}
	binary, err := os.Executable()
	if err != nil {
		return err
	}
	env := []string{"HOME=" + target.HomeDir, "USER=" + name, "LOGNAME=" + name, "PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"}
	var cmd *exec.Cmd
	if os.Geteuid() == 0 {
		uid, err := strconv.ParseUint(target.Uid, 10, 32)
		if err != nil {
			return err
		}
		gid, err := strconv.ParseUint(target.Gid, 10, 32)
		if err != nil {
			return err
		}
		ids, err := target.GroupIds()
		if err != nil {
			return err
		}
		groups := make([]uint32, 0, len(ids))
		for _, id := range ids {
			group, err := strconv.ParseUint(id, 10, 32)
			if err != nil {
				return err
			}
			groups = append(groups, uint32(group))
		}
		// Darwin limits setgroups to NGROUPS_MAX (16) even if the
		// directory service reports additional memberships.
		if runtime.GOOS == "darwin" && len(groups) > 16 {
			groups = groups[:16]
		}
		cmd = exec.Command(binary, mode)
		cmd.SysProcAttr = &syscall.SysProcAttr{Credential: &syscall.Credential{Uid: uint32(uid), Gid: uint32(gid), Groups: groups}}
		cmd.Env, cmd.Dir = env, target.HomeDir
	} else {
		// sudo is non-interactive. A server administrator must explicitly grant it.
		args := []string{"-n", "-H", "-u", name, "--", "/usr/bin/env", "-i"}
		args = append(args, env...)
		args = append(args, binary, mode)
		cmd = exec.Command("sudo", args...)
		cmd.Dir = "/"
	}
	cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	return cmd.Run()
}

type remoteServer struct {
	SupportsTrash bool   `json:"supportsTrash,omitempty"`
	Alias         string `json:"alias,omitempty"`
	ID            string `json:"id"`
	Host          string `json:"host"`
	User          string `json:"user"`
	Port          int    `json:"port"`
	Binary        string `json:"binary"`
	IdentityFile  string `json:"identityFile,omitempty"`
	Fingerprint   string `json:"fingerprint,omitempty"`
	Auth          string `json:"auth,omitempty"`
	Remember      bool   `json:"remember,omitempty"`
	saved         *savedCredential
	knownHosts    string
	connection    *sshConnection
}

func (s *remoteServer) validate() error {
	s.Alias = strings.TrimSpace(s.Alias)
	if len([]rune(s.Alias)) > 64 || strings.ContainsAny(s.Alias, "\r\n\x00") {
		return errors.New("invalid server alias")
	}
	if strings.HasPrefix(s.IdentityFile, "~/") {
		home, err := os.UserHomeDir()
		if err != nil {
			return err
		}
		s.IdentityFile = filepath.Join(home, s.IdentityFile[2:])
	}
	s.Host, s.User, s.Binary = strings.TrimSpace(s.Host), strings.TrimSpace(s.User), strings.TrimSpace(s.Binary)
	s.IdentityFile, s.Fingerprint = strings.TrimSpace(s.IdentityFile), strings.TrimSpace(s.Fingerprint)
	if s.Auth == "" {
		s.Auth = "key"
	}
	if s.Auth != "password" && s.Auth != "key" {
		return errors.New("unknown SSH authentication method")
	}
	if s.Auth == "password" {
		s.IdentityFile = ""
	} else {
		s.Remember = false
	}
	if !sshHost.MatchString(s.Host) || !accountName.MatchString(s.User) {
		return errors.New("invalid SSH host or username")
	}
	if s.Port == 0 {
		s.Port = 22
	}
	if s.Port < 1 || s.Port > 65535 {
		return errors.New("invalid SSH port")
	}
	if s.Binary == "" {
		s.Binary = remoteHelper
	}
	if !strings.HasPrefix(s.Binary, "/") || strings.ContainsAny(s.Binary, "\x00\r\n") {
		return errors.New("remote helper path must be absolute")
	}
	if s.IdentityFile != "" && (!filepath.IsAbs(s.IdentityFile) || strings.ContainsAny(s.IdentityFile, "\x00\r\n")) {
		return errors.New("SSH identity path must be absolute")
	}
	if s.Fingerprint != "" {
		encoded, ok := strings.CutPrefix(s.Fingerprint, "SHA256:")
		value, err := base64.RawStdEncoding.DecodeString(encoded)
		if !ok || err != nil || len(value) != 32 {
			return errors.New("SSH host fingerprint must use the SHA256: format")
		}
	}
	hash := sha256.Sum256([]byte(fmt.Sprintf("%s@%s:%d", s.User, s.Host, s.Port)))
	s.ID = hex.EncodeToString(hash[:12])
	return nil
}

func (s remoteServer) sshArgs(command string) []string {
	args := []string{"-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=8", "-o", "ClearAllForwardings=yes", "-o", "ForwardAgent=no", "-p", strconv.Itoa(s.Port), "-l", s.User}
	if s.IdentityFile != "" {
		args = append(args, "-i", s.IdentityFile, "-o", "IdentitiesOnly=yes")
	}
	if s.Auth != "password" && s.IdentityFile == "" {
		if home, err := os.UserHomeDir(); err == nil {
			path := filepath.Join(home, ".ssh", "id_ed25519")
			if info, err := os.Stat(path); err == nil && info.Mode().IsRegular() {
				args = append(args, "-i", path)
			}
		}
	}
	if s.knownHosts != "" {
		path := strings.NewReplacer("\\", "\\\\", "\"", "\\\"").Replace(s.knownHosts)
		args = append(args, "-o", "UserKnownHostsFile=\""+path+"\"", "-o", "GlobalKnownHostsFile=/dev/null")
	}
	return append(args, "--", s.Host, command)
}

func (s *remoteServer) bindTrustFile(dir string) {
	if s.Fingerprint == "" {
		return
	}
	key := sha256.Sum256([]byte(s.Fingerprint))
	s.knownHosts = filepath.Join(dir, "ssh-host-"+s.ID+"-"+hex.EncodeToString(key[:8])+".known_hosts")
}

// Trust only the key whose independently supplied fingerprint matches the
// server. An omitted fingerprint uses the administrator's existing known_hosts.
func (s *remoteServer) prepareTrust(ctx context.Context, dir string) error {
	s.bindTrustFile(dir)
	if s.knownHosts == "" {
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	data, err := exec.CommandContext(ctx, "ssh-keyscan", "-T", "5", "-p", strconv.Itoa(s.Port), s.Host).Output()
	if err != nil {
		return sshError("SSH host key discovery", err)
	}
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) != 3 || strings.HasPrefix(fields[0], "#") {
			continue
		}
		key, err := base64.StdEncoding.DecodeString(fields[2])
		if err != nil {
			continue
		}
		digest := sha256.Sum256(key)
		if "SHA256:"+base64.RawStdEncoding.EncodeToString(digest[:]) != s.Fingerprint {
			continue
		}
		host := s.Host
		if s.Port != 22 {
			host = fmt.Sprintf("[%s]:%d", s.Host, s.Port)
		}
		value := host + " " + fields[1] + " " + fields[2] + "\n"
		if existing, err := os.ReadFile(s.knownHosts); err == nil {
			if string(existing) != value {
				return errors.New("saved SSH host key does not match the supplied fingerprint")
			}
			return nil
		} else if !os.IsNotExist(err) {
			return err
		}
		file, err := os.OpenFile(s.knownHosts, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil {
			return err
		}
		_, err = file.WriteString(value)
		closeErr := file.Close()
		if err == nil {
			err = closeErr
		}
		return err
	}
	return errors.New("none of the SSH server's host keys match the supplied SHA256 fingerprint")
}

func (s remoteServer) command(args ...string) string {
	words := []string{quoteShell(s.Binary)}
	for _, arg := range args {
		words = append(words, quoteShell(arg))
	}
	return strings.Join(words, " ")
}

// When only an address and username were supplied, install the packaged reader
// if necessary. Never replace an existing executable. Custom paths are managed
// by the administrator of that server.
func (s *remoteServer) ensureReader(ctx context.Context) error {
	if s.oldReader() {
		s.Binary = remoteHelper
	}
	if s.Binary != remoteHelper {
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()
	// Login is already authenticated. Unprivileged users install only in
	// their own HOME. Never send an SSH password to sudo.
	probe := "if [ -x " + quoteShell(systemReader) + ` ]; then printf 'updated\n'; elif [ -x ` + quoteShell(remoteHelper) + ` ] && [ "$(id -u)" != 0 ]; then printf 'installed\n'; else
        uname -s && uname -m && id -u && printf '%s\n' "$HOME"
        if [ -x "$HOME` + privateReaderSuffix + `" ] && [ ! -L "$HOME` + privateReaderSuffix + `" ]; then printf 'private\n'; fi
    fi`
	data, err := s.output(ctx, probe, nil)
	if err != nil {
		return sshError("SSH connection", err)
	}
	fields := strings.Split(strings.TrimSuffix(string(data), "\n"), "\n")
	if len(fields) == 1 && fields[0] == "updated" {
		s.Binary = systemReader
		return nil
	}
	if len(fields) == 1 && fields[0] == "installed" {
		return nil
	}
	if len(fields) != 4 && !(len(fields) == 5 && fields[4] == "private") {
		return errors.New("could not determine remote operating system and account")
	}
	uid, err := strconv.ParseUint(fields[2], 10, 32)
	if err != nil {
		return errors.New("invalid remote user ID")
	}
	mode := "0755"
	s.Binary = systemReader
	if uid != 0 {
		home := fields[3]
		if !filepath.IsAbs(home) || filepath.Clean(home) == "/" || strings.ContainsAny(home, "\r\x00") {
			return errors.New("invalid SSH home directory")
		}
		s.Binary = filepath.Clean(home) + privateReaderSuffix
		mode = "0700"
		if len(fields) == 5 {
			return nil
		}
	}
	platform := strings.ToLower(fields[0])
	arch := map[string]string{"x86_64": "amd64", "aarch64": "arm64", "arm64": "arm64"}[fields[1]]
	if (platform != "darwin" && platform != "linux") || arch == "" {
		return errors.New("unsupported remote platform")
	}
	binary, err := os.Executable()
	if err != nil {
		return err
	}
	path := filepath.Join(filepath.Dir(binary), "session-manager-"+platform+"-"+arch)
	file, err := os.Open(path)
	compressed := os.IsNotExist(err)
	if compressed {
		file, err = os.Open(path + ".gz")
	}
	if err != nil {
		return fmt.Errorf("remote reader is missing; build %s or install a reader at %s: %w", filepath.Base(path), s.Binary, err)
	}
	defer file.Close()
	// Hash the uncompressed bytes and stream them over SSH. No temporary binary.
	var payload io.Reader = file
	var gz *gzip.Reader
	if compressed {
		gz, err = gzip.NewReader(file)
		if err != nil {
			return err
		}
		defer gz.Close()
		payload = gz
	}
	checksum := sha256.New()
	if _, err = io.Copy(checksum, payload); err != nil {
		return err
	}
	if _, err = file.Seek(0, io.SeekStart); err != nil {
		return err
	}
	if compressed {
		if err = gz.Reset(file); err != nil {
			return err
		}
	}
	digest := hex.EncodeToString(checksum.Sum(nil))
	destination := quoteShell(s.Binary)
	dir := quoteShell(filepath.Dir(s.Binary))
	script := `set -eu
dest=` + destination + `
dir=` + dir + `
if [ -x "$dest" ] && [ -f "$dest" ] && [ ! -L "$dest" ]; then cat >/dev/null; exit 0; fi
if [ -e "$dest" ] || [ -L "$dest" ]; then echo 'reader path already occupied' >&2; exit 1; fi
umask 022
if [ "` + mode + `" = "0700" ]; then umask 077; fi
mkdir -p "$dir"
tmp=$(mktemp "$dir/.magpie-session-manager.XXXXXX")
cat > "$tmp"
actual=$(if command -v sha256sum >/dev/null; then sha256sum "$tmp"; else shasum -a 256 "$tmp"; fi)
test "${actual%% *}" = ` + quoteShell(digest) + `
chmod ` + mode + ` "$tmp"
mv -n "$tmp" "$dest"
test -x "$dest"`
	command := "sh -c " + quoteShell(script)
	if _, err := s.output(ctx, command, payload); err != nil {
		return sshError("remote reader installation", err)
	}
	return nil
}

func sshError(operation string, err error) error {
	if e, ok := err.(*exec.ExitError); ok && len(e.Stderr) != 0 {
		return fmt.Errorf("%s: %s", operation, strings.TrimSpace(string(e.Stderr)))
	}
	return fmt.Errorf("%s: %w", operation, err)
}

func (s remoteServer) legacyReader(privateOnly bool) bool {
	for _, suffix := range []string{"", "-v025", "-v031", "-v032", "-v032-search", "-v033", "-v033-fts", "-v033-org", "-v033-title"} {
		if strings.HasSuffix(s.Binary, legacyPrivate+suffix) || (!privateOnly && s.User == "root" && s.Binary == remoteHelper+suffix) {
			return true
		}
	}
	return false
}

func (s remoteServer) oldReader() bool { return s.legacyReader(false) }

func (s remoteServer) privateReader() bool {
	return strings.HasSuffix(s.Binary, privateReaderSuffix) || s.legacyReader(true)
}

func (s remoteServer) accounts(ctx context.Context) ([]account, error) {
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	data, err := s.output(ctx, s.command("--accounts"), nil)
	if err != nil {
		return nil, sshError("SSH account discovery", err)
	}
	var accounts []account
	if err := json.Unmarshal(data, &accounts); err != nil {
		return nil, fmt.Errorf("invalid remote helper response: %w", err)
	}
	if s.privateReader() {
		for _, a := range accounts {
			if a.Name == s.User {
				return []account{a}, nil
			}
		}
		return []account{{Name: s.User}}, nil
	}
	// Older readers also list system services. Keep explicit logins and root.
	visible := accounts[:0]
	for _, a := range accounts {
		home := filepath.Clean(a.Home)
		if a.Name == s.User || a.Name == "root" || (!strings.HasPrefix(a.Name, "_") && (strings.HasPrefix(home, "/Users/") || strings.HasPrefix(home, "/home/") || strings.HasPrefix(home, "/var/home/") || home == ".")) {
			visible = append(visible, a)
		}
	}
	return visible, nil
}

type workerRequest struct {
	AllowTrash bool   `json:"allowTrash,omitempty"`
	Path       string `json:"path"`
	Input      input  `json:"input"`
}

type workerResponse[T any] struct {
	Result T      `json:"result"`
	Error  string `json:"error,omitempty"`
}

func runWorker(remoteWorker bool) error {
	m, err := newManager(true, true)
	if err != nil {
		return err
	}
	decoder, encoder := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
	for {
		var request workerRequest
		if err := decoder.Decode(&request); err != nil {
			if errors.Is(err, io.EOF) {
				return nil
			}
			return err
		}
		response := workerResponse[any]{}
		switch request.Path {
		case "/api/list", "/api/detail", "/api/action":
			r, _ := http.NewRequest(http.MethodPost, request.Path, nil)
			request.Input.allowTrash = request.AllowTrash && remoteWorker
			result, err := m.dispatch(request.Path, request.Input, r)
			if err == nil {
				response.Result = result
			}
			if err != nil {
				response.Error = err.Error()
			}
		default:
			response.Error = "unknown worker route"
		}
		if err := encoder.Encode(response); err != nil {
			return err
		}
	}
}

type sourceWorker struct {
	mu            sync.Mutex
	command       func() *exec.Cmd
	connection    *sshConnection
	session       *ssh.Session
	remoteCommand string
	cmd           *exec.Cmd
	encoder       *json.Encoder
	decoder       *json.Decoder
	stdin         io.WriteCloser
	stdout        io.ReadCloser
	stderr        *workerStderr
	lastUsed      time.Time
	refs          int  // guarded by sourceRegistry.mu
	closed        bool // guarded by mu
}

type workerStderr struct {
	mu   sync.Mutex
	text strings.Builder
}

func (s *workerStderr) Write(data []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if remaining := 8192 - s.text.Len(); remaining > 0 {
		s.text.Write(data[:min(remaining, len(data))])
	}
	return len(data), nil
}

func (s *workerStderr) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return strings.TrimSpace(s.text.String())
}

func (w *sourceWorker) start(ctx context.Context) error {
	if w.connection != nil {
		return w.startSSH(ctx)
	}
	cmd := w.command()
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		stdin.Close()
		return err
	}
	stderr := &workerStderr{}
	cmd.Stderr = stderr
	cmd.WaitDelay = 2 * time.Second
	if err := cmd.Start(); err != nil {
		stdin.Close()
		stdout.Close()
		return err
	}
	w.cmd, w.encoder, w.decoder = cmd, json.NewEncoder(stdin), json.NewDecoder(stdout)
	w.stdin, w.stdout, w.stderr = stdin, stdout, stderr
	return nil
}

func (w *sourceWorker) stop() {
	if w.session != nil {
		_ = w.session.Close()
		w.session, w.encoder, w.decoder = nil, nil, nil
	}
	if w.cmd != nil {
		_ = w.stdin.Close()
		_ = w.stdout.Close()
		_ = syscall.Kill(-w.cmd.Process.Pid, syscall.SIGKILL)
		_ = w.cmd.Wait()
		w.cmd, w.encoder, w.decoder = nil, nil, nil
	}
}

func (w *sourceWorker) request(ctx context.Context, request workerRequest) (any, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	defer func() { w.lastUsed = time.Now() }()
	if w.closed {
		return nil, errors.New("session source was disconnected")
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if w.cmd == nil && w.session == nil {
		if err := w.start(ctx); err != nil {
			return nil, err
		}
	}
	type exchange struct {
		response workerResponse[json.RawMessage]
		err      error
	}
	done := make(chan exchange, 1)
	encoder, decoder := w.encoder, w.decoder
	go func() {
		var response workerResponse[json.RawMessage]
		err := encoder.Encode(request)
		if err == nil {
			err = decoder.Decode(&response)
		}
		done <- exchange{response, err}
	}()
	cancelExchange := func() {
		// Closing one SSH channel normally unblocks its reader. If the
		// peer has stopped replying, also bound the wait for channel EOF.
		if w.connection != nil {
			abort := time.AfterFunc(3*time.Second, w.connection.close)
			defer abort.Stop()
		}
		w.stop()
		<-done
	}
	timer := time.NewTimer(2 * time.Minute)
	defer timer.Stop()
	select {
	case result := <-done:
		if result.err != nil {
			w.stop()
			if message := w.stderr.String(); message != "" {
				return nil, fmt.Errorf("session reader disconnected: %s", message)
			}
			return nil, fmt.Errorf("session reader disconnected (check SSH, account permissions and helper path): %w", result.err)
		}
		if result.response.Error != "" {
			return nil, errors.New(result.response.Error)
		}
		return result.response.Result, nil
	case <-ctx.Done():
		cancelExchange()
		return nil, ctx.Err()
	case <-timer.C:
		cancelExchange()
		return nil, errors.New("session reader timed out")
	}
}

type sourceRegistry struct {
	jobs      titleQueue
	vaultKey  []byte
	manager   *manager
	protected atomic.Bool
	multiUser atomic.Bool
	current   account
	mu        sync.Mutex
	servers   map[string]remoteServer
	workers   map[string]*sourceWorker
}

func newSources(m *manager, protected, multiUser bool) (*sourceRegistry, error) {
	current, err := user.Current()
	if err != nil {
		return nil, err
	}
	home, _ := os.UserHomeDir()
	s := &sourceRegistry{manager: m, current: account{Name: current.Username, Home: home}, servers: map[string]remoteServer{}, workers: map[string]*sourceWorker{}}
	s.protected.Store(protected)
	s.multiUser.Store(multiUser)
	{
		data, err := os.ReadFile(filepath.Join(m.stateDir, "servers.json"))
		if err == nil {
			var servers []storedServer
			if err := json.Unmarshal(data, &servers); err != nil {
				return nil, err
			}
			for _, item := range servers {
				server := item.remoteServer
				if err := server.validate(); err != nil {
					return nil, err
				}
				server.Remember = server.Auth == "password" && item.Encrypted != ""
				if server.Remember {
					server.saved = &savedCredential{encrypted: item.Encrypted}
				}
				server.bindTrustFile(m.stateDir)
				s.servers[server.ID] = server
			}
		} else if !os.IsNotExist(err) {
			return nil, err
		}
	}
	go s.reapWorkers()
	return s, nil
}

func (s *sourceRegistry) setPolicy(protected, multiUser bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.protected.Store(protected)
	s.multiUser.Store(multiUser)
	if !multiUser {
		s.disconnect("")
	}
	if !protected {
		for id, server := range s.servers {
			server.connection.close()
			s.disconnect(id)
		}
	}
}

func (s *sourceRegistry) reapWorkers() {
	for range time.NewTicker(time.Minute).C {
		s.mu.Lock()
		for key, worker := range s.workers {
			if worker.refs == 0 && worker.mu.TryLock() {
				if time.Since(worker.lastUsed) > 5*time.Minute {
					worker.stop()
					delete(s.workers, key)
				}
				worker.mu.Unlock()
			}
		}
		s.mu.Unlock()
	}
}

func (s *sourceRegistry) serversList() []remoteServer {
	list := make([]remoteServer, 0, len(s.servers))
	for _, entry := range s.servers {
		list = append(list, entry)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].ID < list[j].ID })
	return list
}

// A removed or changed server must not reuse an existing SSH worker.
// The caller holds s.mu.
func (s *sourceRegistry) disconnect(id string) {
	for key, worker := range s.workers {
		if !strings.HasPrefix(key, id+"/") {
			continue
		}
		delete(s.workers, key)
		go func() {
			worker.mu.Lock()
			defer worker.mu.Unlock()
			worker.closed = true
			worker.stop()
		}()
	}
}

func (s *sourceRegistry) route(r *http.Request, in input) (any, error) {
	path := r.URL.Path
	switch path {
	case "/api/sources":
		s.mu.Lock()
		defer s.mu.Unlock()
		servers := []remoteServer{}
		if s.protected.Load() {
			servers = s.serversList()
		}
		var disconnected []string
		for _, server := range servers {
			if server.needsLogin() && (server.saved == nil || server.saved.failed.Load()) {
				disconnected = append(disconnected, server.ID)
			}
		}
		if in.viewer {
			for i := range servers {
				servers[i].Binary, servers[i].IdentityFile, servers[i].Fingerprint = "", "", ""
				servers[i].Remember = false
			}
		}
		return map[string]any{"current": s.current, "viewer": in.viewer, "disconnected": disconnected, "canAddServer": !in.viewer && s.protected.Load(), "multiUser": s.multiUser.Load(), "servers": servers}, nil
	case "/api/accounts":
		if in.Source == "" {
			if !s.multiUser.Load() {
				return []account{s.current}, nil
			}
			return localAccounts()
		}
		server, err := s.connectedServer(r.Context(), in.Source)
		if err != nil {
			return nil, err
		}
		if server.privateReader() {
			return []account{{Name: server.User}}, nil
		}
		return server.accounts(r.Context())
	case "/api/servers":
		if !s.protected.Load() {
			return nil, errors.New("configure an access password to enable remote servers")
		}
		if in.Op == "add" {
			server := in.Server
			if err := server.validate(); err != nil {
				return nil, err
			}
			if err := server.prepareTrust(r.Context(), s.manager.stateDir); err != nil {
				return nil, err
			}
			connected := false
			if server.Auth == "password" {
				if in.sshPassword == "" {
					var err error
					in.sshPassword, err = s.passwordFor(server)
					if err != nil {
						return nil, err
					}
				}
				if err := server.loginSSH(r.Context(), in.sshPassword); err != nil {
					return nil, err
				}
				defer func() {
					if !connected {
						server.connection.close()
					}
				}()
			}
			if server.Remember {
				if err := s.remember(&server, in.sshPassword); err != nil {
					return nil, err
				}
			}
			if err := server.ensureReader(r.Context()); err != nil {
				return nil, err
			}
			accounts, err := server.accounts(r.Context())
			if err != nil {
				return nil, err
			}
			server.SupportsTrash = len(accounts) > 0 && accounts[0].SupportsTrash
			s.mu.Lock()
			defer s.mu.Unlock()
			if !s.protected.Load() {
				return nil, errors.New("access password required")
			}
			old, exists := s.servers[server.ID]
			previous := map[string]remoteServer{}
			for id, peer := range s.servers {
				if peer.Port == server.Port && strings.EqualFold(peer.Host, server.Host) {
					if !exists && server.Alias == "" {
						server.Alias = peer.Alias
					}
					previous[id] = peer
				}
			}
			for id, peer := range previous {
				peer.Alias = server.Alias
				s.servers[id] = peer
			}
			s.servers[server.ID] = server
			if err := s.saveServers(); err != nil {
				for id, peer := range previous {
					s.servers[id] = peer
				}
				if exists {
					s.servers[server.ID] = old
				} else {
					delete(s.servers, server.ID)
				}
				return nil, err
			}
			connected = true
			if exists && old != server {
				old.connection.close()
				s.disconnect(server.ID)
			}
			return server, nil
		}
		if in.Op == "forget" {
			s.mu.Lock()
			defer s.mu.Unlock()
			old, ok := s.servers[in.Source]
			if !ok {
				return nil, errors.New("unknown server")
			}
			server := old
			server.saved = nil
			server.Remember = false
			s.servers[in.Source] = server
			if err := s.saveServers(); err != nil {
				s.servers[in.Source] = old
				return nil, err
			}
			return map[string]bool{"forgotten": true}, nil
		}
		if in.Op == "remove" {
			s.mu.Lock()
			defer s.mu.Unlock()
			server, ok := s.servers[in.Source]
			if !ok {
				return nil, errors.New("unknown server")
			}
			delete(s.servers, in.Source)
			if err := s.saveServers(); err != nil {
				s.servers[in.Source] = server
				return nil, err
			}
			server.connection.close()
			s.disconnect(in.Source)
			return map[string]bool{"removed": true}, nil
		}
		return nil, errors.New("unknown server operation")
	case "/api/preferences":
		return s.manager.dispatch(path, in, r)
	case "/api/list", "/api/detail", "/api/action":
	default:
		return nil, errors.New("unknown route")
	}
	if path == "/api/list" && in.Op == "previews" {
		// Preview rows only contain revision and transcript summary.
		in.Notes = nil
	} else if path == "/api/list" || path == "/api/detail" {
		c, e := s.notes()
		if e != nil {
			return nil, e
		}
		in.Notes = c[s.shelf(in)]
		if path == "/api/detail" {
			a, ok := in.Notes[in.Key]
			in.Notes = nil
			if ok {
				in.Notes = map[string]annotation{in.Key: a}
			}
		}
	}
	if in.Source == "" && (in.Account == "" || in.Account == s.current.Name) {
		return s.manager.dispatch(path, in, r)
	}
	if in.Account != "" && !accountName.MatchString(in.Account) {
		return nil, errors.New("invalid account name")
	}
	if path == "/api/action" && (in.Op == "trash" || in.Op == "deletePermanent") && (in.viewer || in.readOnly || in.Source == "") {
		return nil, errors.New("this source is read-only")
	}
	var command func() *exec.Cmd
	var remoteBinary, remoteCommand string
	var selectedServer remoteServer
	if in.Source == "" {
		if !s.multiUser.Load() {
			return nil, errors.New("local multi-user access is disabled")
		}
		binary, err := localAccountHelper()
		if err != nil {
			return nil, err
		}
		command = func() *exec.Cmd {
			if os.Geteuid() == 0 {
				return exec.Command(binary, "--as", in.Account)
			}
			return exec.Command("sudo", "-n", "-k", "--", binary, "--as", in.Account)
		}
	} else {
		server, err := s.getServer(r.Context(), in.Source, path == "/api/list" && !in.viewer && !in.readOnly)
		if err != nil {
			return nil, err
		}
		remoteBinary = server.Binary
		selectedServer = server
		manage := server.SupportsTrash || server.Binary == systemReader || strings.HasSuffix(server.Binary, privateReaderSuffix)
		args := []string{"--worker"}
		if manage {
			args[0] = "--remote-worker"
		}
		if in.Account != "" && in.Account != server.User {
			if server.privateReader() {
				return nil, errors.New("the user-installed reader only supports the SSH login account")
			}
			args = []string{"--as", in.Account}
			if manage {
				args[0] = "--remote-as"
			}
		}
		remoteCommand = server.command(args...)
		if server.Auth == "key" {
			command = func() *exec.Cmd { return exec.Command("ssh", server.sshArgs(remoteCommand)...) }
		}
	}
	key := in.Source + "/" + in.Account
	if in.Source != "" {
		key += "/" + remoteBinary
	}
	s.mu.Lock()
	if (in.Source != "" && (!s.protected.Load() || s.servers[in.Source] != selectedServer)) || (in.Source == "" && !s.multiUser.Load()) {
		s.mu.Unlock()
		return nil, errors.New("server was disconnected or changed")
	}
	worker := s.workers[key]
	if worker == nil {
		worker = &sourceWorker{command: command, connection: selectedServer.connection, remoteCommand: remoteCommand, lastUsed: time.Now()}
		s.workers[key] = worker
	}
	worker.refs++
	s.mu.Unlock()
	defer func() { s.mu.Lock(); worker.refs--; s.mu.Unlock() }()
	return worker.request(r.Context(), workerRequest{Path: path, Input: in, AllowTrash: in.Source != "" && !in.viewer && !in.readOnly})
}
