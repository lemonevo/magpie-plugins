package main

import (
	"bufio"
	"bytes"
	"compress/gzip"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/yetone/magpie/internal/sessions"
)

type titleSettings struct {
	Native bool `json:"native"`
	AI     bool `json:"ai"`
	Backup bool `json:"backup"`
}

const titleSettingsFile = "title-settings.json"

func (m *manager) titleSettings() (titleSettings, error) {
	prefs := titleSettings{true, true, true}
	data, err := os.ReadFile(filepath.Join(m.stateDir, titleSettingsFile))
	if os.IsNotExist(err) {
		return prefs, nil
	}
	if err != nil {
		return prefs, err
	}
	err = json.Unmarshal(data, &prefs)
	return prefs, err
}

func (s *sourceRegistry) syncTitle(r *http.Request, q input, name string, backup bool) (string, error) {
	agent, _, _ := strings.Cut(q.Key, ":")
	if agent != "pi" && agent != "claude" && agent != "codex" || q.Source == "" && q.Account != "" && q.Account != s.current.Name {
		return "display", nil
	}
	req, _ := http.NewRequestWithContext(r.Context(), "POST", "/api/action", nil)
	res, err := s.route(req, input{Source: q.Source, Account: q.Account, Op: "nativeTitle", Key: q.Key, Title: name, BackupTitle: backup})
	if err != nil {
		return "", err
	}
	var v map[string]string
	if err = decodeResult(res, &v); err != nil {
		return "", err
	}
	if v["sync"] == "" {
		return "", errors.New("请更新会话读取器")
	}
	return v["sync"], nil
}

func (m *manager) backupTitleFile(f *os.File, agent string) error {
	dir := filepath.Join(m.stateDir, "title-backups")
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	out, err := os.CreateTemp(dir, agent+"-"+time.Now().Format("20060102-150405")+"-*.jsonl.gz")
	if err != nil {
		return err
	}
	defer out.Close()
	z := gzip.NewWriter(out)
	z.Name = filepath.Base(f.Name())
	z.Comment = f.Name()
	if _, err = io.Copy(z, f); err != nil {
		return err
	}
	if err = z.Close(); err != nil {
		return err
	}
	return out.Sync()
}

func (m *manager) writeNativeTitle(in input) (map[string]string, error) {
	if in.viewer || in.readOnly || m.readOnly && !in.allowTrash {
		return nil, errors.New("read only")
	}
	name := strings.TrimSpace(in.Title)
	if name == "" || len([]rune(name)) > 300 || strings.ContainsAny(name, "\r\n\x00") {
		return nil, errors.New("invalid title")
	}
	m.trashMu.Lock()
	defer m.trashMu.Unlock()
	m.ensureFresh(false)
	v := m.snapshot()
	s, err := m.find(v, in.Key)
	if err != nil {
		return nil, err
	}
	fallback := map[string]string{"sync": "display"}
	if s.Agent != "pi" && s.Agent != "claude" && s.Agent != "codex" {
		return fallback, nil
	}
	paths, err := sessions.ManagerTrashFiles(s, v.trashDirs, true)
	if err != nil {
		return fallback, nil
	}
	path := paths[0]
	flags := os.O_RDWR | os.O_APPEND | syscall.O_NOFOLLOW | syscall.O_NONBLOCK
	if s.Agent == "codex" {
		root, e := filepath.EvalSymlinks(sessions.CodexDir())
		if e != nil {
			return nil, e
		}
		if !strings.HasPrefix(path, root+string(os.PathSeparator)) {
			return fallback, nil
		}
		path = filepath.Join(root, "session_index.jsonl")
		flags |= os.O_CREATE
	}
	f, err := os.OpenFile(path, flags, 0600)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return nil, err
	}
	st, ok := info.Sys().(*syscall.Stat_t)
	if !ok || !info.Mode().IsRegular() || st.Nlink != 1 || int(st.Uid) != os.Geteuid() {
		return nil, errors.New("不允许写入共享文件或其他用户的文件")
	}
	if err = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format("2006-01-02T15:04:05.000Z")
	var entry any
	switch s.Agent {
	case "pi":
		scan := bufio.NewScanner(f)
		scan.Buffer(make([]byte, 64<<10), 64<<20)
		header, parent := "", ""
		for scan.Scan() {
			if len(bytes.TrimSpace(scan.Bytes())) == 0 {
				continue
			}
			var line struct{ Type, ID string }
			if json.Unmarshal(scan.Bytes(), &line) != nil {
				return nil, errors.New("Pi 会话记录不完整")
			}
			if header == "" && line.Type == "session" {
				header = line.ID
				continue
			}
			parent = line.ID
		}
		if err = scan.Err(); err != nil {
			return nil, err
		}
		if header != s.ID || parent == "" {
			return nil, errors.New("无法确认 Pi 会话或最后一条记录")
		}
		var id [4]byte
		if _, err = rand.Read(id[:]); err != nil {
			return nil, err
		}
		entry = map[string]string{"type": "session_info", "id": fmt.Sprintf("%x", id), "name": name, "timestamp": now, "parentId": parent}
	case "claude":
		if filepath.Base(path) != s.ID+".jsonl" {
			return fallback, nil
		}
		entry = map[string]string{"type": "custom-title", "sessionId": s.ID, "customTitle": name}
	case "codex":
		entry = map[string]string{"id": s.ID, "thread_name": name, "updated_at": now}
	}
	data, err := json.Marshal(entry)
	if err != nil {
		return nil, err
	}
	if info.Size() > 0 {
		var tail [1]byte
		if _, err = f.ReadAt(tail[:], info.Size()-1); err != nil {
			return nil, err
		}
		if tail[0] != '\n' {
			if tail[0] != '}' {
				return nil, errors.New("会话末尾不完整，请稍后重试")
			}
			data = append([]byte{'\n'}, data...)
		}
	}
	if in.BackupTitle {
		if _, err = f.Seek(0, 0); err != nil {
			return nil, err
		}
		if err = m.backupTitleFile(f, s.Agent); err != nil {
			return nil, fmt.Errorf("备份失败，未修改标题: %w", err)
		}
	}
	current, err := os.Lstat(path)
	if err != nil || !os.SameFile(info, current) || current.Size() != info.Size() || !current.ModTime().Equal(info.ModTime()) {
		return nil, errors.New("文件已变化，请刷新后重试")
	}
	if _, err = f.Write(append(data, '\n')); err != nil {
		return nil, err
	}
	return map[string]string{"sync": "native"}, f.Sync()
}
