package main

import (
	"context"
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"crypto/tls"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

const serviceConfigFile = "service-config.json"
const defaultRemotePort = 48238

// Login must accept any password that fits in a settings request.
const maxAccessRequestBytes = 16 << 10

type serviceConfig struct {
	DeviceVault   string      `json:"deviceVault,omitempty"`
	Vault         *wrappedKey `json:"sshVault,omitempty"`
	PasswordHash  string      `json:"passwordHash,omitempty"`
	MultiUser     bool        `json:"multiUser"`
	RemoteEnabled bool        `json:"remoteEnabled"`
	RemoteHost    string      `json:"remoteHost"`
	RemotePort    int         `json:"remotePort"`
	TLSCert       string      `json:"tlsCert,omitempty"`
	TLSKey        string      `json:"tlsKey,omitempty"`
}

type serviceRequest struct {
	Device        string `json:"device"`
	ForgetDevice  bool   `json:"forgetDevice"`
	Op            string `json:"op"`
	Password      string `json:"password"`
	ClearPassword bool   `json:"clearPassword"`
	MultiUser     bool   `json:"multiUser"`
	RemoteEnabled bool   `json:"remoteEnabled"`
	RemoteHost    string `json:"remoteHost"`
	RemotePort    int    `json:"remotePort"`
	TLSCert       string `json:"tlsCert"`
	TLSKey        string `json:"tlsKey"`
}

type serviceController struct {
	pendingVault    *wrappedKey
	mu              sync.RWMutex
	config          serviceConfig
	manager         *manager
	sources         *sourceRegistry
	passwordEnv     string
	multiUserEnv    bool
	primaryAddress  string
	primaryExternal bool
	primaryTLS      bool
	token           string
	pageDir         string
	view            string
	remote          *http.Server
	remoteError     string
}

func randomToken() (string, error) {
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return "", err
	}
	return hex.EncodeToString(secret), nil
}

func makePasswordHash(password string) (string, error) {
	if password == "" {
		return "", errors.New("access password cannot be empty")
	}
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	hash, err := pbkdf2.Key(sha256.New, password, salt, 600000, 32)
	if err != nil {
		return "", err
	}
	return hex.EncodeToString(salt) + ":" + hex.EncodeToString(hash), nil
}

func checkPassword(hash, password string) bool {
	if password == "" {
		return false
	}
	saltText, hashText, ok := strings.Cut(hash, ":")
	if !ok {
		return false
	}
	salt, err := hex.DecodeString(saltText)
	if err != nil || len(salt) != 16 {
		return false
	}
	expected, err := hex.DecodeString(hashText)
	if err != nil || len(expected) != 32 {
		return false
	}
	actual, err := pbkdf2.Key(sha256.New, password, salt, 600000, 32)
	return err == nil && subtle.ConstantTimeCompare(expected, actual) == 1
}

func readServiceConfig(dir string) (serviceConfig, error) {
	config := serviceConfig{RemoteHost: "0.0.0.0", RemotePort: defaultRemotePort}
	data, err := os.ReadFile(filepath.Join(dir, serviceConfigFile))
	if os.IsNotExist(err) {
		return config, nil
	}
	if err != nil {
		return config, err
	}
	err = json.Unmarshal(data, &config)
	return config, err
}

func (s *serviceController) protected(config serviceConfig) bool {
	return s.passwordEnv != "" || config.PasswordHash != ""
}

func (s *serviceController) validate(config serviceConfig) error {
	if !s.protected(config) && (config.MultiUser || s.multiUserEnv || config.RemoteEnabled || s.primaryExternal || os.Geteuid() == 0) {
		return errors.New("set an access password before enabling root, multiple users or remote access")
	}
	if net.ParseIP(config.RemoteHost) == nil {
		return errors.New("remote bind address must be an IP address, such as 0.0.0.0")
	}
	if config.RemotePort < 1024 || config.RemotePort > 65535 {
		return errors.New("remote port must be between 1024 and 65535")
	}
	if config.RemoteEnabled && config.address() == s.primaryAddress {
		return errors.New("remote port must differ from the local service")
	}
	if (config.TLSCert == "") != (config.TLSKey == "") {
		return errors.New("both TLS certificate and key are required")
	}
	if config.TLSCert != "" && (!filepath.IsAbs(config.TLSCert) || !filepath.IsAbs(config.TLSKey)) {
		return errors.New("TLS certificate and key paths must be absolute")
	}
	return nil
}

func (c serviceConfig) address() string {
	return net.JoinHostPort(c.RemoteHost, strconv.Itoa(c.RemotePort))
}

func (s *serviceController) prepareRemote(config serviceConfig) (*http.Server, net.Listener, error) {
	var tlsConfig *tls.Config
	if config.TLSCert != "" {
		cert, err := tls.LoadX509KeyPair(config.TLSCert, config.TLSKey)
		if err != nil {
			return nil, nil, err
		}
		tlsConfig = &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}
	}
	address := config.address()
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return nil, nil, err
	}
	if tlsConfig != nil {
		listener = tls.NewListener(listener, tlsConfig)
	}
	server := &http.Server{Addr: address, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second,
		Handler: s.handler(address, false, true)}
	return server, listener, nil
}

func (s *serviceController) launchRemote(server *http.Server, listener net.Listener) {
	go func() {
		if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("Session Manager remote listener: %v", err)
			s.mu.Lock()
			if s.remote == server {
				s.remote = nil
				s.remoteError = err.Error()
			}
			s.mu.Unlock()
		}
	}()
}

// Called only with the configuration lock held, after an interrupted swap.
func (s *serviceController) restoreRemote() {
	if !s.config.RemoteEnabled || s.primaryExternal {
		return
	}
	server, listener, err := s.prepareRemote(s.config)
	if err != nil {
		s.remote = nil
		s.remoteError = err.Error()
		return
	}
	s.remote = server
	s.launchRemote(server, listener)
}

func (s *serviceController) apply(request serviceRequest, token string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if subtle.ConstantTimeCompare([]byte(token), []byte(s.token)) != 1 {
		return errors.New("session expired; reload the page")
	}
	next := s.config
	if request.Password != "" || request.ClearPassword {
		if s.passwordEnv != "" {
			return errors.New("password is managed by the server environment")
		}
		if request.Password != "" && request.ClearPassword {
			return errors.New("choose a new password or clear it")
		}
		if request.ClearPassword {
			next.Vault = nil
			if hasReaderRule() {
				return errors.New("revoke the reader authorization before removing the access password")
			}
			s.sources.mu.Lock()
			hasServers := len(s.sources.servers) != 0
			s.sources.mu.Unlock()
			if hasServers {
				return errors.New("remove saved SSH servers before removing the access password")
			}
			next.PasswordHash = ""
		} else {
			hash, err := makePasswordHash(request.Password)
			if err != nil {
				return err
			}
			if next.Vault != nil {
				s.sources.mu.Lock()
				key := s.sources.vaultKey
				saved := false
				for _, server := range s.sources.servers {
					if server.saved != nil {
						saved = true
						break
					}
				}
				s.sources.mu.Unlock()
				next.Vault = nil
				if saved || len(key) != 0 {
					next.Vault, err = wrapKey(request.Password, key)
					if err != nil {
						return err
					}
				}
			}
			next.PasswordHash = hash
		}
	}
	next.MultiUser = request.MultiUser
	if !s.primaryExternal {
		next.RemoteEnabled = request.RemoteEnabled
		next.RemoteHost = strings.TrimSpace(request.RemoteHost)
		next.RemotePort = request.RemotePort
		next.TLSCert = strings.TrimSpace(request.TLSCert)
		next.TLSKey = strings.TrimSpace(request.TLSKey)
	}
	if err := s.validate(next); err != nil {
		return err
	}
	var deviceKey []byte
	if request.ForgetDevice || next.PasswordHash != s.config.PasswordHash {
		next.DeviceVault = ""
	}
	if request.Device != "" {
		if next.PasswordHash == "" || s.passwordEnv != "" {
			return errors.New("set a local access password first")
		}
		secret, err := hex.DecodeString(request.Device)
		if err != nil || len(secret) != 32 {
			return errors.New("invalid device key")
		}
		s.sources.mu.Lock()
		deviceKey = s.sources.vaultKey
		s.sources.mu.Unlock()
		if next.Vault == nil {
			if request.Password != "" {
				deviceKey = make([]byte, 32)
				if _, err = rand.Read(deviceKey); err != nil {
					return err
				}
				next.Vault, err = wrapKey(request.Password, deviceKey)
				if err != nil {
					return err
				}
			} else {
				next.Vault = s.pendingVault
			}
		}
		if next.Vault == nil || len(deviceKey) != 32 {
			return errLocked
		}
		next.DeviceVault, err = sealSecret(secret, deviceKey, "device:"+next.PasswordHash)
		if err != nil {
			return err
		}
	}
	newToken := s.token
	if next.PasswordHash != s.config.PasswordHash {
		var err error
		newToken, err = randomToken()
		if err != nil {
			return err
		}
	}
	shouldListen := next.RemoteEnabled && !s.primaryExternal
	changed := s.config.address() != next.address() || s.config.TLSCert != next.TLSCert || s.config.TLSKey != next.TLSKey
	old := s.remote
	var server *http.Server
	var listener net.Listener
	stoppedOld := false
	if shouldListen && (old == nil || changed) {
		// On the same port an HTTP/TLS change needs to release the listener first.
		// Validate certificate paths before closing the running service.
		if next.TLSCert != "" {
			if _, err := tls.LoadX509KeyPair(next.TLSCert, next.TLSKey); err != nil {
				return err
			}
		}
		if old != nil && s.config.RemotePort == next.RemotePort {
			_ = old.Close()
			s.remote = nil
			stoppedOld = true
		}
		var err error
		server, listener, err = s.prepareRemote(next)
		if err != nil {
			if stoppedOld {
				s.restoreRemote()
			}
			return fmt.Errorf("open remote listener: %w", err)
		}
	}
	if err := s.manager.store(serviceConfigFile, next); err != nil {
		if listener != nil {
			_ = listener.Close()
		}
		if stoppedOld {
			s.restoreRemote()
		}
		return err
	}
	if next.PasswordHash != s.config.PasswordHash {
		s.pendingVault = nil
		if next.Vault == nil {
			s.sources.mu.Lock()
			s.sources.vaultKey = nil
			s.sources.mu.Unlock()
		}
	}
	if deviceKey != nil {
		s.sources.mu.Lock()
		s.sources.vaultKey = deviceKey
		s.sources.mu.Unlock()
		s.pendingVault = nil
	}
	s.config = next
	s.token = newToken
	s.sources.setPolicy(s.protected(next), next.MultiUser || s.multiUserEnv)
	if !shouldListen || server != nil {
		if old != nil && !stoppedOld {
			_ = old.Close()
		}
		s.remote = server
		if server != nil {
			s.launchRemote(server, listener)
		}
	}
	s.remoteError = ""
	return nil
}

func (s *serviceController) configView(ctx context.Context, canManage bool) map[string]any {
	s.mu.RLock()
	config := s.config
	protected := s.protected(config)
	remoteActive := s.remote != nil || s.primaryExternal
	remoteAddress := config.address()
	remoteTLS := config.TLSCert != ""
	if s.primaryExternal {
		remoteAddress = s.primaryAddress
		remoteTLS = s.primaryTLS
	}
	result := map[string]any{
		"deviceEnabled": config.DeviceVault != "", "canManage": canManage, "passwordSet": protected, "passwordLocked": s.passwordEnv != "",
		"multiUser": config.MultiUser || s.multiUserEnv, "multiUserLocked": s.multiUserEnv,
		"remoteEnabled": config.RemoteEnabled || s.primaryExternal, "remoteLocked": s.primaryExternal,
		"remoteHost": config.RemoteHost, "remotePort": config.RemotePort, "remoteActive": remoteActive,
		"remoteAddress": remoteAddress, "remoteTLS": remoteTLS, "remoteError": s.remoteError,
		"tlsCert": config.TLSCert, "tlsKey": config.TLSKey, "platform": runtime.GOOS,
	}
	s.mu.RUnlock()
	if canManage {
		result["rootAuthorized"] = rootAuthorized(ctx)
		result["readerRule"] = hasReaderRule()
		if path, err := localAccountHelper(); err == nil {
			result["accountHelper"] = path
		}
	}
	return result
}

func (s *serviceController) configRoute(w http.ResponseWriter, r *http.Request, canManage bool, token string) (any, error) {
	var request serviceRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxAccessRequestBytes)).Decode(&request); err != nil {
		return nil, err
	}
	switch request.Op {
	case "", "get", "check":
	case "save":
		if !canManage {
			return nil, errors.New("settings must be changed from the local Magpie page")
		}
		if err := s.apply(request, token); err != nil {
			return nil, err
		}
		// The frontend reloads whenever a password is changed so old page tokens
		// are never kept after a new access password takes effect.
	case "authorize", "revoke":
		if !canManage {
			return nil, errors.New("administrator authorization must be requested from the local Magpie page")
		}
		s.mu.RLock()
		protected := s.protected(s.config) && subtle.ConstantTimeCompare([]byte(token), []byte(s.token)) == 1
		s.mu.RUnlock()
		if !protected {
			return nil, errors.New("set an access password first")
		}
		if request.Op == "revoke" {
			if s.sources.multiUser.Load() {
				return nil, errors.New("disable local multi-user access first")
			}
			if err := revokeMac(r.Context()); err != nil {
				return nil, err
			}
		} else if err := authorizeMac(r.Context()); err != nil {
			return nil, err
		}
	default:
		return nil, errors.New("unknown settings operation")
	}
	return s.configView(r.Context(), canManage), nil
}

func (s *serviceController) authState() (string, string, string) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.token, s.passwordEnv, s.config.PasswordHash
}

func (s *serviceController) handler(address string, local, readOnly bool) http.Handler {
	// Only the loopback service (including Magpie's authenticated proxy)
	// can configure SSH, privileges and network listeners.
	loginSlots := make(chan struct{}, 3)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if local && r.Host != address {
			http.Error(w, "invalid host", http.StatusForbidden)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if r.URL.Path == "/ping" && r.Method == "GET" {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		token, password, hash := s.authState()
		protected := password != "" || hash != ""
		if !local {
			mac := hmac.New(sha256.New, []byte(token))
			mac.Write([]byte("viewer:" + address))
			token = hex.EncodeToString(mac.Sum(nil))
		}
		if strings.HasPrefix(r.URL.Path, "/api/") {
			origin := r.Header.Get("Origin")
			scheme := "http"
			if r.TLS != nil {
				scheme = "https"
			}
			if origin != "" && origin != scheme+"://"+r.Host && origin != "null" {
				http.Error(w, "invalid origin", 403)
				return
			}
			if origin == "null" {
				w.Header().Set("Access-Control-Allow-Origin", "null")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Session-Token")
				w.Header().Set("Access-Control-Allow-Methods", "POST")
			}
			if r.Method == "OPTIONS" {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			if r.URL.Path == "/api/login" && r.Method == "POST" && protected {
				select {
				case loginSlots <- struct{}{}:
					defer func() { <-loginSlots }()
				default:
					http.Error(w, "too many login attempts", http.StatusTooManyRequests)
					return
				}
				var login struct {
					Device   string `json:"device"`
					Password string `json:"password"`
				}
				if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxAccessRequestBytes)).Decode(&login); err != nil {
					http.Error(w, "invalid password", 401)
					return
				}
				valid := false
				if login.Device != "" {
					if local && password == "" && hash != "" {
						s.mu.RLock()
						if s.config.DeviceVault != "" && s.token == token {
							secret, err := hex.DecodeString(login.Device)
							if err == nil && len(secret) == 32 {
								key, err := openSecret(secret, s.config.DeviceVault, "device:"+hash)
								if err == nil && len(key) == 32 {
									s.sources.mu.Lock()
									s.sources.vaultKey = key
									s.sources.mu.Unlock()
									valid = true
								}
							}
						}
						s.mu.RUnlock()
					}
				} else if password != "" {
					valid = subtle.ConstantTimeCompare([]byte(password), []byte(login.Password)) == 1
				} else {
					valid = checkPassword(hash, login.Password)
				}
				if !valid {
					time.Sleep(500 * time.Millisecond)
					http.Error(w, "invalid password", 401)
					return
				}
				if login.Device == "" {
					s.unlockVault(hash, login.Password)
				}
				w.Header().Set("Content-Type", "application/json; charset=utf-8")
				_ = json.NewEncoder(w).Encode(map[string]string{"token": token})
				return
			}
			if r.Method != "POST" || subtle.ConstantTimeCompare([]byte(token), []byte(r.Header.Get("X-Session-Token"))) != 1 || (!local && !protected) {
				http.Error(w, "invalid request", 403)
				return
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			var result any
			var err error
			if !local && (r.URL.Path == "/api/servers" || r.URL.Path == "/api/service-config") {
				http.Error(w, "management requires the local Magpie page", http.StatusForbidden)
				return
			}
			if r.URL.Path == "/api/service-config" {
				result, err = s.configRoute(w, r, local, token)
			} else {
				var in input
				if r.URL.Path == "/api/servers" {
					// Only the local management endpoint accepts a login secret.
					// Never put it in the serialized server or worker protocol.
					payload := struct {
						*input
						SSHPassword string `json:"sshPassword"`
					}{input: &in}
					err = json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&payload)
					in.sshPassword = payload.SSHPassword
					if err == nil && in.Op == "add" && in.Server.Auth == "password" && in.Server.Remember {
						err = s.persistVault(token)
					}
				} else {
					err = json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<20)).Decode(&in)
				}
				if err == nil {
					in.readOnly = readOnly
					in.viewer = !local
					// A request authorized before the first password is saved may
					// finish only with the privileges of the original local view.
					if in.Op == "nativeTitle" {
						// Only the organizer may dispatch this internal reader action
						// after applying the user's sync and backup preferences.
						err = errors.New("use the title organizer")
					} else if !local && r.URL.Path == "/api/preferences" && (in.Terminal != "" || in.Language != "" || in.ChatOnly != nil) {
						err = errors.New("preferences can only be saved locally")
					} else if !protected && (in.Source != "" || (in.Account != "" && in.Account != s.sources.current.Name) || r.URL.Path == "/api/servers") {
						err = errors.New("access password required")
					} else if !protected && r.URL.Path == "/api/accounts" {
						result = []account{s.sources.current}
					} else if !protected && r.URL.Path == "/api/sources" {
						result = map[string]any{"current": s.sources.current, "canAddServer": false, "multiUser": false, "servers": []remoteServer{}}
					} else {
						if len(in.Members) > 0 {
							err = s.sources.validateGroup(in, protected)
						}
						if err != nil {
							http.Error(w, `{"error":"invalid server group"}`, 400)
							return
						}
						if r.URL.Path == "/api/organize" {
							result, err = s.sources.organize(r, in)
						} else if r.URL.Path == "/api/batch-export" {
							var streamed bool
							result, streamed, err = s.sources.batchExport(w, r, in)
							if streamed {
								if err != nil {
									panic(http.ErrAbortHandler)
								}
								return
							}
						} else if len(in.Members) > 0 {
							result, err = s.sources.groupRoute(r, in)
						} else {
							result, err = s.sources.route(r, in)
						}
					}
				}
			}
			if r.Context().Err() != nil {
				return
			}
			if err != nil {
				w.WriteHeader(http.StatusBadRequest)
				result = map[string]string{"error": err.Error()}
			}
			_ = json.NewEncoder(w).Encode(result)
			return
		}
		if r.Method != "GET" {
			http.Error(w, "method not allowed", 405)
			return
		}
		switch r.URL.Path {
		case "/":
			localCSPSource := ""
			if local && r.TLS == nil {
				localCSPSource = " http://" + address
			}
			w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors wails: 'self'; script-src 'self'"+localCSPSource+"; style-src 'self'"+localCSPSource+"; connect-src 'self'"+localCSPSource+"; img-src 'self'"+localCSPSource+" data:; base-uri 'none'; form-action 'none'")
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			pageToken := token
			if protected || !local {
				pageToken = ""
			}
			s.mu.RLock()
			trusted := local && s.config.DeviceVault != "" && password == ""
			s.mu.RUnlock()
			view := strings.ReplaceAll(s.view, "__DEVICE_LOGIN__", strconv.FormatBool(trusted))
			_, _ = io.WriteString(w, strings.ReplaceAll(strings.ReplaceAll(view, "__SESSION_TOKEN__", pageToken), "__LOCAL_PAGE__", strconv.FormatBool(local)))
		case "/app.js", "/theme.js", "/translations.js", "/preview.js", "/markdown.js", "/style.css":
			w.Header().Set("Cache-Control", "private, no-cache")
			w.Header().Set("Access-Control-Allow-Origin", "*")
			http.ServeFile(w, r, filepath.Join(s.pageDir, filepath.Base(r.URL.Path)))
		case "/icons/manifest.json":
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			http.ServeFile(w, r, filepath.Join(s.pageDir, "icons", "manifest.json"))
		default:
			if strings.HasPrefix(r.URL.Path, "/icons/") {
				w.Header().Set("Cache-Control", "private, no-cache")
				w.Header().Set("Access-Control-Allow-Origin", "*")
				http.StripPrefix("/icons/", http.FileServer(http.Dir(filepath.Join(s.pageDir, "icons")))).ServeHTTP(w, r)
				return
			}
			http.NotFound(w, r)
		}
	})
}

func serve(pageDir string) error {
	address := defaultAddress
	if value := os.Getenv("SESSION_MANAGER_LISTEN"); value != "" {
		address = value
	}
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return err
	}
	loopback := net.ParseIP(host) != nil && net.ParseIP(host).IsLoopback()
	password := os.Getenv("SESSION_MANAGER_PASSWORD")
	if path := os.Getenv("SESSION_MANAGER_PASSWORD_FILE"); path != "" {
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		password = strings.TrimRight(string(data), "\r\n")
	}
	cert, key := os.Getenv("SESSION_MANAGER_TLS_CERT"), os.Getenv("SESSION_MANAGER_TLS_KEY")
	if (cert == "") != (key == "") {
		return errors.New("both TLS certificate and key are required")
	}
	dir, err := stateDirectory()
	if err != nil {
		return err
	}
	config, err := readServiceConfig(dir)
	if err != nil {
		return err
	}
	token, err := randomToken()
	if err != nil {
		return err
	}
	view, err := os.ReadFile(filepath.Join(pageDir, "view.html"))
	if err != nil {
		return err
	}
	s := &serviceController{config: config, passwordEnv: password, multiUserEnv: os.Getenv("SESSION_MANAGER_ENABLE_USERS") == "1",
		primaryAddress: address, primaryExternal: !loopback, primaryTLS: cert != "", token: token, pageDir: pageDir, view: string(view)}
	if err := s.validate(config); err != nil {
		return err
	}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return err
	}
	defer listener.Close()
	m, err := newManager(runtime.GOOS != "darwin" || !loopback || os.Geteuid() == 0 || cert != "", false)
	if err != nil {
		return err
	}
	s.manager = m
	s.sources, err = newSources(m, s.protected(config), config.MultiUser || s.multiUserEnv)
	if err != nil {
		return err
	}
	if config.RemoteEnabled && loopback {
		remote, remoteListener, err := s.prepareRemote(config)
		if err != nil {
			s.remoteError = err.Error()
			log.Printf("Session Manager remote listener: %v", err)
		} else {
			s.remote = remote
			s.launchRemote(remote, remoteListener)
		}
	}
	server := &http.Server{Addr: address, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second, Handler: s.handler(address, loopback, !loopback || cert != "")}
	if !s.protected(config) {
		go m.ensureFresh(false)
	}
	if cert != "" {
		return server.ServeTLS(listener, cert, key)
	}
	return server.Serve(listener)
}
