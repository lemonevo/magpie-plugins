package main

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strings"
	"sync"
	"sync/atomic"
)

// The access password wraps an independent random data key. Changing the
// access password only rewrites service-config.json, atomically with its hash.
// Neither the stored login verifier nor any API token can decrypt the key.
const vaultLabel = "magpie-session-manager/ssh/v1"

var errLocked = errors.New("saved SSH passwords unavailable; unlock with the original access password or forget the saved passwords")

func sealSecret(key, plaintext []byte, label string) (string, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	aead, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(aead.Seal(nil, nil, plaintext, []byte(label))), nil
}

func openSecret(key []byte, value, label string) ([]byte, error) {
	raw, err := base64.StdEncoding.DecodeString(value)
	if err != nil {
		return nil, errLocked
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, errLocked
	}
	aead, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil || len(raw) < aead.Overhead() {
		return nil, errLocked
	}
	data, err := aead.Open(nil, nil, raw, []byte(label))
	if err != nil {
		return nil, errLocked
	}
	return data, nil
}

type wrappedKey struct {
	Salt  []byte `json:"salt"`
	Value string `json:"value"`
}

func (v *wrappedKey) derive(password string) ([]byte, error) {
	if password == "" || len(v.Salt) != 16 {
		return nil, errLocked
	}
	return pbkdf2.Key(sha256.New, password, append([]byte(vaultLabel), v.Salt...), 600000, 32)
}

func wrapKey(password string, dataKey []byte) (*wrappedKey, error) {
	if len(dataKey) != 32 {
		return nil, errLocked
	}
	v := &wrappedKey{Salt: make([]byte, 16)}
	if _, err := rand.Read(v.Salt); err != nil {
		return nil, err
	}
	key, err := v.derive(password)
	if err != nil {
		return nil, err
	}
	defer clear(key)
	v.Value, err = sealSecret(key, dataKey, vaultLabel)
	return v, err
}

// Only called after successful access-password authentication. Keep a new
// envelope in memory until a local user actually opts into password storage.
func (s *serviceController) unlockVault(hash, password string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if hash != s.config.PasswordHash {
		return
	}
	s.sources.mu.Lock()
	defer s.sources.mu.Unlock()
	if len(s.sources.vaultKey) != 0 {
		return
	}
	if v := s.config.Vault; v != nil {
		key, err := v.derive(password)
		if err != nil {
			return
		}
		defer clear(key)
		data, err := openSecret(key, v.Value, vaultLabel)
		if err == nil && len(data) == 32 {
			s.sources.vaultKey = data
			return
		}
		// An environment password may have been replaced outside the UI.
		// Only recover automatically if no saved credentials depend on it.
		for _, server := range s.sources.servers {
			if server.saved != nil {
				return
			}
		}
		s.config.Vault = nil
	}
	data := make([]byte, 32)
	if _, err := rand.Read(data); err != nil {
		return
	}
	wrapped, err := wrapKey(password, data)
	if err == nil {
		s.pendingVault = wrapped
		s.sources.vaultKey = data
	}
}

func (s *serviceController) persistVault(token string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.token != token || !s.protected(s.config) {
		return errLocked
	}
	if s.config.Vault != nil {
		return nil
	}
	if s.pendingVault == nil {
		return errLocked
	}
	next := s.config
	next.Vault = s.pendingVault
	if err := s.manager.store(serviceConfigFile, next); err != nil {
		return err
	}
	s.config = next
	s.pendingVault = nil
	return nil
}

// Only this disk representation contains encrypted credentials. API and
// worker JSON encode remoteServer, where the saved value is private.
type storedServer struct {
	remoteServer
	Encrypted string `json:"encryptedPassword,omitempty"`
}
type savedCredential struct {
	encrypted string
	mu        sync.Mutex
	failed    atomic.Bool
}

func (s remoteServer) secretLabel() string {
	return vaultLabel + "/" + s.ID + "/" + s.Fingerprint
}

func (s *sourceRegistry) saveServers() error {
	list := []storedServer{}
	for _, server := range s.serversList() {
		item := storedServer{remoteServer: server}
		if server.saved != nil {
			item.Encrypted = server.saved.encrypted
		}
		list = append(list, item)
	}
	return s.manager.store("servers.json", list)
}

func (s *sourceRegistry) passwordFor(server remoteServer) (string, error) {
	s.mu.Lock()
	old, ok := s.servers[server.ID]
	key := s.vaultKey
	s.mu.Unlock()
	if !ok || old.saved == nil || server.Fingerprint != old.Fingerprint || !s.protected.Load() {
		return "", errors.New("SSH password required")
	}
	plain, err := openSecret(key, old.saved.encrypted, server.secretLabel())
	if err != nil {
		return "", err
	}
	defer clear(plain)
	return string(plain), nil
}

func (s *sourceRegistry) remember(server *remoteServer, password string) error {
	s.mu.Lock()
	key := s.vaultKey
	s.mu.Unlock()
	if len(key) != 32 {
		return errLocked
	}
	encrypted, err := sealSecret(key, []byte(password), server.secretLabel())
	if err != nil {
		return err
	}
	server.saved = &savedCredential{encrypted: encrypted}
	return nil
}

// Reconnect lazily. Serialize reconnects per server and stop after an error
// so polling never repeatedly submits a stale password.
func (s *sourceRegistry) getServer(ctx context.Context, id string, upgrade bool) (remoteServer, error) {
	server, err := s.connectedServer(ctx, id)
	if err != nil || !upgrade || !(strings.HasSuffix(server.Binary, legacyPrivate) || server.Binary == remoteHelper && server.User == "root") {
		return server, err
	}
	old := server
	if err = server.ensureReader(ctx); err != nil {
		return old, nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.servers[id] != old || !s.protected.Load() {
		return remoteServer{}, errors.New("server changed")
	}
	s.servers[id] = server
	if err = s.saveServers(); err != nil {
		s.servers[id] = old
		return old, err
	}
	return server, nil
}

func (s *sourceRegistry) connectedServer(ctx context.Context, id string) (remoteServer, error) {
	s.mu.Lock()
	server, ok := s.servers[id]
	s.mu.Unlock()
	if !ok || !s.protected.Load() {
		return remoteServer{}, errors.New("unknown server")
	}
	if !server.needsLogin() {
		return server, nil
	}
	saved := server.saved
	if saved == nil {
		return remoteServer{}, errors.New(reconnectMessage)
	}
	saved.mu.Lock()
	defer saved.mu.Unlock()
	s.mu.Lock()
	server, ok = s.servers[id]
	s.mu.Unlock()
	if !ok || server.saved != saved || !s.protected.Load() {
		return remoteServer{}, errors.New("server was disconnected or changed")
	}
	if !server.needsLogin() {
		return server, nil
	}
	if saved.failed.Load() {
		return remoteServer{}, errors.New(reconnectMessage)
	}
	password, err := s.passwordFor(server)
	if err == nil {
		err = server.loginSSH(ctx, password)
	}
	if err != nil {
		if ctx.Err() == nil {
			saved.failed.Store(true)
		}
		return remoteServer{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.servers[id].saved != saved || !s.protected.Load() {
		server.connection.close()
		return remoteServer{}, errors.New("server was disconnected or changed")
	}
	s.disconnect(id)
	s.servers[id] = server
	return server, nil
}
