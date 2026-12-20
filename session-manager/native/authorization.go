package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

func privilegedReader() string {
	return "/Library/PrivilegedHelperTools/com.magpie.session-manager." + strconv.Itoa(os.Getuid())
}

func localAccountHelper() (string, error) {
	if path := os.Getenv("SESSION_MANAGER_ACCOUNT_HELPER"); path != "" {
		if !filepath.IsAbs(path) {
			return "", errors.New("SESSION_MANAGER_ACCOUNT_HELPER must be absolute")
		}
		return path, nil
	}
	for _, path := range []string{privilegedReader(), remoteHelper} {
		if info, err := os.Stat(path); err == nil && info.Mode().IsRegular() && info.Mode().Perm()&0111 != 0 {
			return path, nil
		}
	}
	return os.Executable()
}

func rootAuthorized(ctx context.Context) bool {
	if os.Geteuid() == 0 {
		return true
	}
	binary, err := localAccountHelper()
	if err != nil {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	return exec.CommandContext(ctx, "sudo", "-n", "-k", "--", binary, "--check-root").Run() == nil
}

func readerRulePath() string {
	return "/etc/sudoers.d/magpie-session-manager-" + strconv.Itoa(os.Getuid())
}

func hasReaderRule() bool {
	if runtime.GOOS != "darwin" || os.Geteuid() == 0 {
		return false
	}
	info, err := os.Lstat(readerRulePath())
	return err == nil && info.Mode().IsRegular()
}

func askAdministrator(ctx context.Context, script string) error {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, "/usr/bin/osascript", "-e", "on run argv\n do shell script (item 1 of argv) with administrator privileges\nend run", script)
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("administrator authorization: %s", strings.TrimSpace(string(output)))
	}
	return nil
}

// Files containing a dot are ignored by sudoers @includedir. Keep the
// disabled rule for auditing, without modifying any other sudo policy.
func revokeMac(ctx context.Context) error {
	if !hasReaderRule() {
		return errors.New("no plugin-managed rule found")
	}
	path := readerRulePath()
	disabled := path + ".disabled"
	script := "set -eu; /usr/sbin/visudo -c >/dev/null; /bin/mv -f " + quoteShell(path) + " " + quoteShell(disabled) + "; /usr/sbin/visudo -c >/dev/null"
	if err := askAdministrator(ctx, script); err != nil {
		return err
	}
	if hasReaderRule() {
		return errors.New("reader rule is still active")
	}
	return nil
}

// This runs only on the user's explicit Authorize action. macOS presents
// its own administrator dialog; the plugin never receives the OS password.
// The installed sudo rule permits the root-owned reader's two constrained
// commands, not a shell or arbitrary sudo commands.
func authorizeMac(ctx context.Context) error {
	if runtime.GOOS != "darwin" {
		return errors.New("administrator authorization on this platform must be granted from the terminal")
	}
	if os.Geteuid() == 0 {
		return nil
	}
	binary, err := os.Executable()
	if err != nil {
		return err
	}
	f, err := os.Open(binary)
	if err != nil {
		return err
	}
	defer f.Close()
	hash := sha256.New()
	if _, err := io.Copy(hash, f); err != nil {
		return err
	}
	digest := hex.EncodeToString(hash.Sum(nil))
	uid := strconv.Itoa(os.Getuid())
	target := privilegedReader()
	rulePath := readerRulePath()
	rule := "#" + uid + " ALL=(root) NOPASSWD: " + target + " --check-root, " + target + " --as *"
	// Both temporary files are in root-owned directories; verify the executable
	// and the sudoers syntax before activating either one.
	script := "set -eu; if [ ! -d /Library/PrivilegedHelperTools ]; then /usr/bin/install -d -m 0755 /Library/PrivilegedHelperTools; fi; " +
		"reader=$(/usr/bin/mktemp /Library/PrivilegedHelperTools/.magpie-session-manager.XXXXXX); " +
		"/usr/bin/install -o root -g wheel -m 0755 " + quoteShell(binary) + " \"$reader\"; " +
		"actual=$(/usr/bin/shasum -a 256 \"$reader\"); test \"${actual%% *}\" = " + quoteShell(digest) + "; " +
		"if [ ! -d /etc/sudoers.d ]; then /usr/bin/install -d -m 0755 /etc/sudoers.d; fi; rule=$(/usr/bin/mktemp /etc/sudoers.d/.magpie-session-manager.XXXXXX); " +
		"/usr/bin/printf '%s\\n' " + quoteShell(rule) + " > \"$rule\"; /usr/sbin/chown root:wheel \"$rule\"; /bin/chmod 0440 \"$rule\"; " +
		"/usr/sbin/visudo -c -f \"$rule\" >/dev/null; /bin/mv -f \"$reader\" " + quoteShell(target) + "; " +
		"/bin/mv -f \"$rule\" " + quoteShell(rulePath) + "; /usr/sbin/visudo -c >/dev/null"
	if err := askAdministrator(ctx, script); err != nil {
		return err
	}
	if !rootAuthorized(ctx) {
		return errors.New("authorization was installed, but passwordless reader access could not be verified; check sudo configuration")
	}
	return nil
}
