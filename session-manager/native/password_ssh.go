package main

import (
	"context"
	"crypto/ed25519"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"sync/atomic"
	"time"

	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/knownhosts"
)

// Keep the authenticated transport, not a reusable login password. Each
// account reader runs on its own channel on that transport.
type sshConnection struct {
	client *ssh.Client
	closed atomic.Bool
}

func (c *sshConnection) close() {
	if c != nil && !c.closed.Swap(true) {
		_ = c.client.Close()
	}
}

func (s remoteServer) needsLogin() bool {
	return s.Auth == "password" && (s.connection == nil || s.connection.closed.Load())
}

const reconnectMessage = "SSH password required; reconnect from the local server menu"

func (s remoteServer) trustKeys() (ssh.HostKeyCallback, error) {
	if s.knownHosts != "" {
		return knownhosts.New(s.knownHosts)
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	var files []string
	for _, path := range []string{filepath.Join(home, ".ssh", "known_hosts"), "/etc/ssh/ssh_known_hosts"} {
		if _, err := os.Stat(path); err == nil {
			files = append(files, path)
		} else if !os.IsNotExist(err) {
			return nil, err
		}
	}
	return knownhosts.New(files...)
}

// Prefer algorithms of already trusted keys, including hashed host entries.
// The real key is always checked again during the handshake.
func trustedAlgorithms(check ssh.HostKeyCallback, address string, remote net.Addr) []string {
	probe, err := ssh.NewPublicKey(make(ed25519.PublicKey, ed25519.PublicKeySize))
	if err != nil {
		return nil
	}
	var mismatch *knownhosts.KeyError
	if !errors.As(check(address, remote, probe), &mismatch) {
		return nil
	}
	trusted := make(map[string]bool)
	for _, want := range mismatch.Want {
		kind := want.Key.Type()
		if kind == ssh.KeyAlgoRSA {
			trusted[ssh.KeyAlgoRSASHA256], trusted[ssh.KeyAlgoRSASHA512] = true, true
		} else {
			trusted[kind] = true
		}
	}
	var algorithms []string
	for _, algorithm := range ssh.SupportedAlgorithms().HostKeys {
		if trusted[algorithm] {
			algorithms = append(algorithms, algorithm)
		}
	}
	return algorithms
}

func (s *remoteServer) loginSSH(ctx context.Context, password string) error {
	if password == "" {
		return errors.New("SSH password required")
	}
	check, err := s.trustKeys()
	if err != nil {
		return err
	}
	address := net.JoinHostPort(s.Host, strconv.Itoa(s.Port))
	ctx, cancel := context.WithTimeout(ctx, 16*time.Second)
	defer cancel()
	raw, err := (&net.Dialer{}).DialContext(ctx, "tcp", address)
	if err != nil {
		return err
	}
	stop := context.AfterFunc(ctx, func() { _ = raw.Close() })
	defer stop()
	config := &ssh.ClientConfig{
		User: s.User, Auth: []ssh.AuthMethod{ssh.Password(password)},
		HostKeyAlgorithms: trustedAlgorithms(check, address, raw.RemoteAddr()),
		HostKeyCallback: func(host string, remote net.Addr, key ssh.PublicKey) error {
			if err := check(host, remote, key); err != nil {
				return fmt.Errorf("SSH host verification failed (%s): %w", ssh.FingerprintSHA256(key), err)
			}
			if s.Fingerprint != "" && ssh.FingerprintSHA256(key) != s.Fingerprint {
				return errors.New("SSH host fingerprint mismatch")
			}
			return nil
		},
	}
	conn, channels, requests, err := ssh.NewClientConn(raw, address, config)
	if err != nil {
		_ = raw.Close()
		return err
	}
	if !stop() {
		_ = conn.Close()
		return ctx.Err()
	}
	c := &sshConnection{client: ssh.NewClient(conn, channels, requests)}
	go func() { _ = c.client.Wait(); c.closed.Store(true) }()
	s.connection = c
	return nil
}

func (s remoteServer) output(ctx context.Context, command string, stdin io.Reader) ([]byte, error) {
	if s.Auth != "password" {
		cmd := exec.CommandContext(ctx, "ssh", s.sshArgs(command)...)
		cmd.Stdin = stdin
		return cmd.Output()
	}
	if s.needsLogin() {
		return nil, errors.New(reconnectMessage)
	}
	// SSH channel setup can stall before a session is available to close.
	deadline, ok := ctx.Deadline()
	if !ok {
		deadline = time.Now().Add(90 * time.Second)
	}
	abort := time.AfterFunc(time.Until(deadline), s.connection.close)
	defer abort.Stop()
	session, err := s.connection.client.NewSession()
	if err != nil {
		return nil, err
	}
	defer session.Close()
	stderr := &workerStderr{}
	session.Stdin, session.Stderr = stdin, stderr
	data, err := session.Output(command)
	if err != nil && stderr.String() != "" {
		return nil, fmt.Errorf("%w: %s", err, stderr.String())
	}
	return data, err
}

func (w *sourceWorker) startSSH(ctx context.Context) error {
	if w.connection == nil || w.connection.closed.Load() {
		return errors.New(reconnectMessage)
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	abort := time.AfterFunc(20*time.Second, w.connection.close)
	defer abort.Stop()
	session, err := w.connection.client.NewSession()
	if err != nil {
		return err
	}
	stdin, err := session.StdinPipe()
	if err != nil {
		session.Close()
		return err
	}
	stdout, err := session.StdoutPipe()
	if err != nil {
		session.Close()
		return err
	}
	stderr := &workerStderr{}
	session.Stderr = stderr
	if err := session.Start(w.remoteCommand); err != nil {
		session.Close()
		return err
	}
	go func() { _ = session.Wait() }()
	w.session, w.stdin, w.stderr = session, stdin, stderr
	w.encoder, w.decoder = json.NewEncoder(stdin), json.NewDecoder(stdout)
	return nil
}
