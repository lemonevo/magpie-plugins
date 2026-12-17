package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"maps"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime/debug"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/yetone/magpie/internal/agent"
	"github.com/yetone/magpie/internal/plugin"
	"github.com/yetone/magpie/internal/sessions"
)

const defaultAddress = "127.0.0.1:48237"
const pageSize = 60

var mainstreamAgentIDs = map[string]bool{
	"claude":         true,
	"claude-desktop": true,
	"codex":          true,
	"cursor":         true,
	"cline":          true,
	"opencode":       true,
	"gemini":         true,
	"openclaw":       true,
	"hermes":         true,
	"grok":           true,
	"antigravity":    true,
	"agy":            true,
	"devin":          true,
	"pi":             true,
	"qoder":          true,
	"qoder-cn":       true,
	"kimi":           true,
	"minimax-code":   true,
	"zcode":          true,
	"stepcode":       true,
	"codebuddy":      true,
	"workbuddy":      true,
	"workbuddy-ai":   true,
	"dsh":            true,
}

type input struct {
	Agent, Query, Key, Op, Title, Format, Terminal, Language string
	Keys                                                     []string
	Page, Offset, Limit                                      int
	Grouped, Refresh                                         bool
}

type agentRow struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Icon       string `json:"icon"`
	Count      int    `json:"count"`
	Installed  bool   `json:"installed"`
	Reader     bool   `json:"reader"`
	Allowed    bool   `json:"allowed"`
	Mainstream bool   `json:"mainstream"`
}

type row struct {
	Revision   string     `json:"revision"`
	Key        string     `json:"key"`
	ID         string     `json:"id"`
	Agent      string     `json:"agent"`
	Cwd        string     `json:"cwd"`
	Title      string     `json:"title"`
	Model      string     `json:"model"`
	Created    *time.Time `json:"created"`
	Updated    *time.Time `json:"updated"`
	Last       string     `json:"last"`
	Resume     string     `json:"resume"`
	Rename     bool       `json:"rename"`
	Trash      bool       `json:"trash"`
	Reveal     bool       `json:"reveal"`
	Transcript bool       `json:"transcript"`
}

// projectInfo describes every matching session of one working directory,
// including rows on later list pages. Keys contains only sessions that the
// helper can safely move to the Trash; protected sessions are never listed.
type projectInfo struct {
	Total     int      `json:"total"`
	Deletable int      `json:"deletable"`
	Keys      []string `json:"keys"`
}

type preferences struct {
	Terminal string `json:"terminal"`
	Language string `json:"language"`
}

type summaryCacheEntry struct {
	revision string
	text     string
}

type searchResult struct {
	revision, query string
	found           bool
}

type manager struct {
	mu             sync.RWMutex
	refreshMu      sync.Mutex
	trashMu        sync.Mutex
	prefsMu        sync.Mutex
	summaryMu      sync.Mutex
	items          map[string]sessions.Managed
	agents         []agentRow
	titles         map[string]string
	agentOverrides map[string]string
	trashable      map[string]bool
	summaryCache   map[string]summaryCacheEntry
	searchCache    map[string]searchResult
	stateDir       string
	scanned        time.Time
	prefs          preferences
}

type managerView struct {
	items          map[string]sessions.Managed
	agents         []agentRow
	titles         map[string]string
	agentOverrides map[string]string
	trashable      map[string]bool
}

func keyOf(s sessions.Managed) string { return s.Agent + ":" + s.ID }
func nativeDisplayedAgent(s sessions.Managed) string {
	if s.App != "" {
		return s.App
	}
	return s.Agent
}

// displayedAgent applies a local classification correction without moving or
// modifying the original transcript. Magpie keys some legacy Qoder sessions
// by their storage directory, which can differ from the edition the user
// actually ran.
func displayedAgent(overrides map[string]string, s sessions.Managed) string {
	if id := overrides[keyOf(s)]; id != "" {
		return id
	}
	return nativeDisplayedAgent(s)
}

func (v managerView) displayedAgent(s sessions.Managed) string {
	return displayedAgent(v.agentOverrides, s)
}

func (m *manager) snapshot() managerView {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return managerView{
		items:          maps.Clone(m.items),
		agents:         append([]agentRow(nil), m.agents...),
		titles:         maps.Clone(m.titles),
		agentOverrides: maps.Clone(m.agentOverrides),
		trashable:      maps.Clone(m.trashable),
	}
}

func (m *manager) overridesSnapshot() map[string]string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return maps.Clone(m.agentOverrides)
}

func (m *manager) needsRefresh(after time.Time) bool {
	m.mu.RLock()
	scanned := m.scanned
	m.mu.RUnlock()
	return scanned.IsZero() || scanned.Before(after)
}

func (m *manager) refresh() {
	m.refreshMu.Lock()
	defer m.refreshMu.Unlock()
	m.refreshOnce()
}

func (m *manager) ensureFresh(force bool) {
	// A requested refresh may share a concurrent scan, never an older result.
	var after time.Time
	if force {
		after = time.Now()
	}
	if !m.needsRefresh(after) {
		return
	}
	m.refreshMu.Lock()
	defer m.refreshMu.Unlock()
	if !m.needsRefresh(after) {
		return
	}
	m.refreshOnce()
}

func (m *manager) refreshOnce() {
	overrides := m.overridesSnapshot()
	counts := map[string]int{}
	nextItems := map[string]sessions.Managed{}
	for _, item := range sessions.ManagerSessions() {
		if item.ID != "" && sessions.Reads(item.Agent) {
			nextItems[keyOf(item)] = item
		}
	}
	for _, item := range nextItems {
		counts[displayedAgent(overrides, item)]++
	}
	nextTrashable := map[string]bool{}
	for key := range zCodeTrashable(nextItems) {
		nextTrashable[key] = true
	}
	readers := map[string]bool{}
	for _, id := range sessions.ManagerReaderIDs() {
		readers[id] = true
	}
	nextAgents := []agentRow{}
	for _, entry := range agent.AllKnown() {
		nextAgents = append(nextAgents, agentRow{
			ID: entry.ID, Name: entry.SharedName(), Icon: entry.Icon, Count: counts[entry.ID],
			Installed: entry.Detected(), Reader: readers[entry.ID] || counts[entry.ID] > 0,
			Allowed: sessions.Reads(entry.ID), Mainstream: mainstreamAgentIDs[entry.ID],
		})
		delete(counts, entry.ID)
	}
	for id, count := range counts {
		nextAgents = append(nextAgents, agentRow{
			ID: id, Name: id, Icon: id, Count: count, Reader: true,
			Allowed: sessions.Reads(id), Mainstream: mainstreamAgentIDs[id],
		})
	}
	sort.Slice(nextAgents, func(i, j int) bool { return nextAgents[i].Name < nextAgents[j].Name })
	scanned := time.Now()

	m.mu.Lock()
	m.items = nextItems
	m.agents = nextAgents
	m.trashable = nextTrashable
	m.scanned = scanned
	m.mu.Unlock()

	m.summaryMu.Lock()
	maps.DeleteFunc(m.searchCache, func(key string, _ searchResult) bool {
		_, exists := nextItems[key]
		return !exists
	})
	for key := range m.summaryCache {
		if _, ok := nextItems[key]; !ok {
			delete(m.summaryCache, key)
		}
	}
	m.summaryMu.Unlock()
}

func validTime(t time.Time) *time.Time {
	if t.IsZero() {
		return nil
	}
	return &t
}

func (m *manager) row(v managerView, s sessions.Managed, last string) row {
	title := v.titles[keyOf(s)]
	if title == "" {
		title = s.Title
	}
	model := ""
	if len(s.Models) > 0 {
		model = s.Models[0].Model
	}
	canReveal := false
	if filepath.IsAbs(s.Path) {
		if info, err := os.Stat(filepath.Dir(s.Path)); err == nil {
			canReveal = info.IsDir()
		}
	}
	return row{
		Revision: sessionRevision(s),
		Key:      keyOf(s), ID: s.ID, Agent: v.displayedAgent(s), Cwd: s.Cwd,
		Title: title, Model: model, Created: validTime(s.Start), Updated: validTime(s.Last),
		Last: last, Resume: s.Resume, Rename: true, Trash: v.canTrash(s),
		Reveal: canReveal, Transcript: s.Transcript,
	}
}

func (v managerView) canTrash(s sessions.Managed) bool {
	if _, err := sessions.ManagerTrashFiles(s); err == nil {
		return true
	}
	return v.trashable[keyOf(s)]
}

func sample(text string) string {
	flat := strings.Join(strings.Fields(text), " ")
	chars := []rune(flat)
	if len(chars) > 180 {
		return string(chars[:180]) + "…"
	}
	return flat
}

func summarize(s sessions.Managed) string {
	last := ""
	_ = sessions.ManagerSummaryParts(s.Session, func(p sessions.Part) bool {
		if (p.Role == "user" || p.Role == "assistant") && (p.Kind == "" || p.Kind == "text") && strings.TrimSpace(p.Text) != "" {
			last = p.Text
		}
		return true
	})
	return sample(last)
}

func fileRevision(path string, info os.FileInfo) string {
	return fmt.Sprintf("%s|%d|%d", path, info.Size(), info.ModTime().UnixNano())
}

func summaryRevision(s sessions.Managed) string {
	if info, err := os.Stat(s.Path); err == nil {
		return fileRevision(s.Path, info)
	}
	if path, _, ok := strings.Cut(s.Path, "#"); ok {
		if info, err := os.Stat(path); err == nil {
			return fileRevision(path, info)
		}
	}
	return s.Path + "|" + s.Last.UTC().Format(time.RFC3339Nano)
}

// A timestamp alone misses tool output, same-second appends and SQLite
// changes still in the write-ahead log. Keep local paths out of API tokens.
func sessionRevision(s sessions.Managed) string {
	revision := summaryRevision(s)
	path, _, virtual := strings.Cut(s.Path, "#")
	if virtual || strings.HasSuffix(path, ".sqlite") || strings.HasSuffix(path, ".db") {
		if info, err := os.Stat(path + "-wal"); err == nil {
			revision += fileRevision(path+"-wal", info)
		}
	}
	hash := sha256.Sum256([]byte(fmt.Sprintf("%s|%d|%d", revision, s.Size, s.Last.UnixNano())))
	return hex.EncodeToString(hash[:16])
}

func (m *manager) summary(s sessions.Managed, revision string) string {
	key := keyOf(s)
	m.summaryMu.Lock()
	entry, ok := m.summaryCache[key]
	m.summaryMu.Unlock()
	if ok && entry.revision == revision {
		return entry.text
	}
	text := summarize(s)
	m.summaryMu.Lock()
	if m.summaryCache == nil {
		m.summaryCache = map[string]summaryCacheEntry{}
	}
	m.summaryCache[key] = summaryCacheEntry{revision: revision, text: text}
	m.summaryMu.Unlock()
	return text
}

func (m *manager) matches(ctx context.Context, v managerView, s sessions.Managed, q string) bool {
	if q == "" {
		return true
	}
	for _, field := range []string{s.Title, s.Cwd, s.ID, v.titles[keyOf(s)]} {
		if strings.Contains(strings.ToLower(field), q) {
			return true
		}
	}
	// Codex rollouts are standalone. Database and branch readers can depend
	// on other files, so their transcript matches must be checked afresh.
	key := keyOf(s)
	revision := ""
	if s.Agent == "codex" && len(q) <= 256 {
		if info, err := os.Stat(s.Path); err == nil && info.Mode().IsRegular() {
			revision = fileRevision(s.Path, info)
			m.summaryMu.Lock()
			cached, ok := m.searchCache[key]
			m.summaryMu.Unlock()
			if ok && cached.revision == revision && (cached.query == q || !cached.found && strings.Contains(q, cached.query)) {
				return cached.found
			}
		}
	}
	found := false
	err := sessions.ManagerParts(s.Session, func(p sessions.Part) bool {
		if ctx.Err() != nil {
			return false
		}
		found = strings.Contains(p.Text, q) || strings.Contains(strings.ToLower(p.Text), q)
		return !found
	})
	if revision != "" && err == nil && ctx.Err() == nil && revision == summaryRevision(s) {
		m.summaryMu.Lock()
		if m.searchCache == nil {
			m.searchCache = make(map[string]searchResult)
		}
		m.searchCache[key] = searchResult{revision: revision, query: q, found: found}
		m.summaryMu.Unlock()
	}
	return found
}

func (m *manager) list(in input, r *http.Request) any {
	m.ensureFresh(in.Refresh)
	v := m.snapshot()
	query := strings.ToLower(in.Query)
	var matches []sessions.Managed
	for _, s := range v.items {
		if r.Context().Err() != nil {
			break
		}
		if (in.Agent == "" || in.Agent == v.displayedAgent(s)) && m.matches(r.Context(), v, s, query) {
			matches = append(matches, s)
		}
	}
	sort.Slice(matches, func(i, j int) bool {
		a, b := matches[i], matches[j]
		if in.Grouped && a.Cwd != b.Cwd {
			return a.Cwd < b.Cwd
		}
		if !a.Last.Equal(b.Last) {
			return a.Last.After(b.Last)
		}
		return keyOf(a) < keyOf(b)
	})
	projects := map[string]projectInfo{}
	if in.Grouped {
		for _, s := range matches {
			info := projects[s.Cwd]
			if info.Keys == nil {
				info.Keys = []string{}
			}
			info.Total++
			if v.canTrash(s) {
				info.Deletable++
				info.Keys = append(info.Keys, keyOf(s))
			}
			projects[s.Cwd] = info
		}
	}
	p := min(max(in.Page, 0), len(matches)/pageSize)
	rows := []row{}
	for _, s := range matches[p*pageSize : min((p+1)*pageSize, len(matches))] {
		if r.Context().Err() != nil {
			break
		}
		item := m.row(v, s, "")
		item.Last = m.summary(s, item.Revision)
		rows = append(rows, item)
	}
	// The open conversation can move off the current page as other rows arrive.
	var selectedRevision string
	if selected, ok := v.items[in.Key]; ok {
		selectedRevision = sessionRevision(selected)
	}
	return map[string]any{
		"selectedRevision": selectedRevision,
		"rows":             rows, "agents": v.agents, "projects": projects,
		"total": len(matches), "all": len(v.items), "pageSize": pageSize,
	}
}

func (m *manager) find(v managerView, key string) (sessions.Managed, error) {
	s, ok := v.items[key]
	if !ok || !sessions.Reads(s.Agent) {
		return s, errors.New("session unavailable")
	}
	return s, nil
}

func (m *manager) findLocked(key string) (sessions.Managed, error) {
	s, ok := m.items[key]
	if !ok || !sessions.Reads(s.Agent) {
		return s, errors.New("session unavailable")
	}
	return s, nil
}

type detail struct {
	Session  row             `json:"session"`
	More     bool            `json:"more,omitempty"`
	Messages []sessions.Part `json:"messages"`
}

func (m *manager) detail(ctx context.Context, v managerView, s sessions.Managed, offset, limit int) (detail, error) {
	d := detail{Session: m.row(v, s, ""), Messages: []sessions.Part{}}
	if !s.Transcript {
		return d, nil
	}
	err := sessions.ManagerParts(s.Session, func(p sessions.Part) bool {
		if ctx.Err() != nil {
			return false
		}
		if offset > 0 {
			offset--
			return true
		}
		if limit > 0 && len(d.Messages) >= limit {
			d.More = true
			return false
		}
		d.Messages = append(d.Messages, p)
		return true
	})
	return d, err
}

func (m *manager) store(filename string, value any) error {
	data, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return err
	}
	temp, err := os.CreateTemp(m.stateDir, filename+"-*")
	if err != nil {
		return err
	}
	_, err = temp.Write(data)
	closeErr := temp.Close()
	if err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(temp.Name(), filepath.Join(m.stateDir, filename))
}

func (m *manager) renameSession(key, title string) error {
	m.ensureFresh(false)
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, err := m.findLocked(key); err != nil {
		return err
	}
	title = strings.TrimSpace(title)
	if title == "" || len([]rune(title)) > 300 {
		return errors.New("title must contain 1–300 characters")
	}
	next := make(map[string]string, len(m.titles)+1)
	for k, v := range m.titles {
		next[k] = v
	}
	next[key] = title
	if err := m.store("titles.json", next); err != nil {
		return err
	}
	m.titles = next
	return nil
}

func (m *manager) preference(in input) (preferences, error) {
	m.prefsMu.Lock()
	defer m.prefsMu.Unlock()
	next := m.prefs
	if in.Terminal != "" {
		switch in.Terminal {
		case "Ghostty", "Terminal", "iTerm":
			next.Terminal = in.Terminal
		default:
			return m.prefs, errors.New("terminal is unavailable")
		}
	}
	if in.Language != "" {
		if in.Language != "en" && in.Language != "zh" {
			return m.prefs, errors.New("language is unavailable")
		}
		next.Language = in.Language
	}
	if next != m.prefs {
		if err := m.store("preferences.json", next); err != nil {
			return m.prefs, err
		}
		m.prefs = next
	}
	return m.prefs, nil
}

func quoteShell(value string) string {
	return "'" + strings.ReplaceAll(value, "'", "'\\''") + "'"
}

func resume(s sessions.Managed, terminal string) error {
	if s.Resume == "" {
		return errors.New("resume is unavailable")
	}
	switch terminal {
	case "Ghostty":
		for _, base := range []string{"/Applications", filepath.Join(os.Getenv("HOME"), "Applications")} {
			binary := filepath.Join(base, "Ghostty.app", "Contents", "MacOS", "ghostty")
			if info, err := os.Stat(binary); err != nil || info.IsDir() {
				continue
			}
			path := "export PATH=" + quoteShell(os.Getenv("PATH")) + ":\"$PATH\"; "
			command := exec.Command(binary, "--shell-integration=none", "-e", "/bin/zsh", "-c", path+s.Resume)
			if filepath.IsAbs(s.Cwd) {
				command.Dir = s.Cwd
			}
			if err := command.Start(); err != nil {
				return err
			}
			go func() { _ = command.Wait() }()
			return nil
		}
		return errors.New("Ghostty.app is unavailable in Applications")
	case "Terminal":
		return exec.Command("/usr/bin/osascript", "-e", `on run argv
tell application "Terminal"
activate
do script (item 1 of argv)
end tell
end run`, s.Resume).Run()
	case "iTerm":
		return exec.Command("/usr/bin/osascript", "-e", `on run argv
tell application "iTerm"
activate
create window with default profile command ("/bin/zsh -lc " & quoted form of (item 1 of argv))
end tell
end run`, s.Resume).Run()
	default:
		return errors.New("terminal is unavailable")
	}
}

var fileName = regexp.MustCompile("[^A-Za-z0-9_.-]+")

func (m *manager) export(v managerView, s sessions.Managed, format string) (string, error) {
	if !s.Transcript {
		return "", sessions.ErrNoTranscript
	}
	d, err := m.detail(context.Background(), v, s, 0, 0)
	if err != nil {
		return "", err
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	var data []byte
	switch format {
	case "json":
		data, err = json.MarshalIndent(d, "", "  ")
	case "md":
		var body strings.Builder
		fmt.Fprintf(&body, "# %s\n\n%s · %s\n\n", d.Session.Title, v.displayedAgent(s), s.ID)
		for _, part := range d.Messages {
			fmt.Fprintf(&body, "## %s\n\n%s\n\n", part.Role, part.Text)
		}
		data = []byte(body.String())
	default:
		return "", errors.New("unknown export format")
	}
	if err != nil {
		return "", err
	}
	prefix := fileName.ReplaceAllString(v.displayedAgent(s)+"-"+s.ID, "_")
	if len(prefix) > 100 {
		prefix = prefix[:100]
	}
	f, err := os.CreateTemp(filepath.Join(home, "Downloads"), prefix+"-*."+format)
	if err != nil {
		return "", err
	}
	_, err = f.Write(data)
	closeErr := f.Close()
	if err == nil {
		err = closeErr
	}
	return f.Name(), err
}

func (m *manager) moveToTrash(keys []string) error {
	if len(keys) == 0 {
		return errors.New("no sessions selected")
	}
	m.trashMu.Lock()
	defer m.trashMu.Unlock()
	m.ensureFresh(false)
	v := m.snapshot()
	var paths []string
	seen := map[string]os.FileInfo{}
	var zcode []sessions.Managed
	for _, key := range keys {
		s, err := m.find(v, key)
		if err != nil {
			return err
		}
		if s.Agent == "zcode" {
			zcode = append(zcode, s)
			continue
		}
		files, err := sessions.ManagerTrashFiles(s)
		if err != nil {
			return err
		}
		for _, path := range files {
			if seen[path] == nil {
				info, err := os.Lstat(path)
				if err != nil {
					return err
				}
				paths = append(paths, path)
				seen[path] = info
			}
		}
	}
	if err := preflightZCodeTrash(zcode); err != nil {
		return err
	}
	for i, path := range paths {
		old := seen[path]
		current, err := os.Lstat(path)
		if err != nil || !os.SameFile(old, current) || old.Size() != current.Size() || !old.ModTime().Equal(current.ModTime()) {
			m.refresh()
			return fmt.Errorf("session file changed after checking it; moved %d of %d files", i, len(paths))
		}
		if err := exec.Command("/usr/bin/trash", path).Run(); err != nil {
			m.refresh()
			return fmt.Errorf("trash failed after moving %d of %d files: %w", i, len(paths), err)
		}
	}
	if err := m.trashZCodeSessions(zcode); err != nil {
		m.refresh()
		return err
	}
	m.refresh()
	return nil
}

func (m *manager) action(in input) (map[string]string, error) {
	result := map[string]string{}
	if in.Op == "trash" {
		return result, m.moveToTrash(in.Keys)
	}
	if in.Op == "rename" {
		return result, m.renameSession(in.Key, in.Title)
	}
	m.ensureFresh(false)
	v := m.snapshot()
	s, err := m.find(v, in.Key)
	if err != nil {
		return nil, err
	}
	switch in.Op {
	case "copyID", "copyResume":
		value := s.ID
		if in.Op == "copyResume" {
			value = s.Resume
		}
		if value == "" {
			return nil, errors.New("copy is unavailable")
		}
		command := exec.Command("/usr/bin/pbcopy")
		command.Stdin = strings.NewReader(value)
		err = command.Run()
	case "resume":
		err = resume(s, in.Terminal)
	case "reveal":
		if !m.row(v, s, "").Reveal {
			return nil, errors.New("session folder unavailable")
		}
		err = exec.Command("/usr/bin/open", filepath.Dir(s.Path)).Run()
	case "export":
		result["path"], err = m.export(v, s, in.Format)
	default:
		err = errors.New("unknown action")
	}
	return result, err
}

func (m *manager) route(w http.ResponseWriter, r *http.Request) (any, error) {
	var in input
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<20)).Decode(&in); err != nil {
		return nil, err
	}
	if r.URL.Path == "/api/preferences" {
		return m.preference(in)
	}
	switch r.URL.Path {
	case "/api/list":
		return m.list(in, r), nil
	case "/api/detail":
		m.ensureFresh(false)
		v := m.snapshot()
		s, err := m.find(v, in.Key)
		if err != nil {
			return nil, err
		}
		return m.detail(r.Context(), v, s, in.Offset, in.Limit)
	case "/api/action":
		return m.action(in)
	default:
		return nil, errors.New("unknown route")
	}
}

func main() {
	// Bound idle heap growth after large transcripts while respecting host tuning.
	if os.Getenv("GOMEMLIMIT") == "" {
		debug.SetMemoryLimit(128 << 20)
	}
	if len(os.Args) != 2 {
		log.Fatal("usage: session-manager HELPER_PAGE_DIRECTORY")
	}
	address := defaultAddress
	if value := os.Getenv("SESSION_MANAGER_TEST_PORT"); value != "" {
		if port, err := strconv.Atoi(value); err == nil && port > 1024 && port <= 65535 {
			address = "127.0.0.1:" + strconv.Itoa(port)
		}
	}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		log.Fatal(err)
	}
	defer listener.Close()
	// Session Manager is explicitly installed to list every local agent
	// history. This in-process override does not change Magpie's own
	// session-read settings on disk.
	if err := os.Setenv("SESSION_MANAGER_READ_ALL", "1"); err != nil {
		log.Fatal(err)
	}
	parent := os.Getppid()
	go func() {
		for range time.NewTicker(200 * time.Millisecond).C {
			if os.Getppid() != parent {
				os.Exit(0)
			}
		}
	}()
	home, err := os.UserHomeDir()
	if err != nil {
		log.Fatal(err)
	}
	dir := os.Getenv("SESSION_MANAGER_STATE_DIR")
	if !filepath.IsAbs(dir) {
		dir = filepath.Join(home, "Library", "Application Support", "Magpie Session Manager")
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		log.Fatal(err)
	}
	if err := os.Setenv("SESSION_MANAGER_CACHE_DIR", dir); err != nil {
		log.Fatal(err)
	}
	m := manager{
		stateDir: dir, titles: map[string]string{}, agentOverrides: map[string]string{},
		summaryCache: map[string]summaryCacheEntry{}, prefs: preferences{Terminal: "Ghostty"},
	}
	if data, err := os.ReadFile(filepath.Join(dir, "preferences.json")); err == nil {
		if err := json.Unmarshal(data, &m.prefs); err != nil {
			log.Print("Session Manager: could not read preferences")
		}
	}
	if data, err := os.ReadFile(filepath.Join(dir, "titles.json")); err == nil {
		if err := json.Unmarshal(data, &m.titles); err != nil {
			log.Fatal(err)
		}
	}
	if m.titles == nil {
		m.titles = map[string]string{}
	}
	if data, err := os.ReadFile(filepath.Join(dir, "agent-overrides.json")); err == nil {
		if err := json.Unmarshal(data, &m.agentOverrides); err != nil {
			log.Print("Session Manager: could not read local agent classifications")
		}
	}
	if m.agentOverrides == nil {
		m.agentOverrides = map[string]string{}
	}
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		log.Fatal(err)
	}
	token := hex.EncodeToString(secret)
	view, err := os.ReadFile(filepath.Join(os.Args[1], "view.html"))
	if err != nil {
		log.Fatal(err)
	}

	server := &http.Server{Addr: address, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
	server.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address {
			http.Error(w, "invalid host", http.StatusForbidden)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			origin := r.Header.Get("Origin")
			if origin != "" && origin != "null" && origin != "http://"+address {
				http.Error(w, "invalid origin", http.StatusForbidden)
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
			if r.Method != "POST" || subtle.ConstantTimeCompare([]byte(token), []byte(r.Header.Get("X-Session-Token"))) != 1 {
				http.Error(w, "invalid request", http.StatusForbidden)
				return
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			result, err := m.route(w, r)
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
		case "/ping":
			w.WriteHeader(http.StatusNoContent)
		case "/":
			w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors wails:; script-src http://"+address+"; style-src http://"+address+"; connect-src http://"+address+"; img-src http://"+address+" data:; base-uri 'none'; form-action 'none'")
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = io.WriteString(w, strings.ReplaceAll(string(view), "__SESSION_TOKEN__", token))
		case "/app.js", "/style.css":
			w.Header().Set("Access-Control-Allow-Origin", "*")
			http.ServeFile(w, r, filepath.Join(os.Args[1], filepath.Base(r.URL.Path)))
		case "/icons/manifest.json":
			w.Header().Set("Cache-Control", "public, max-age=86400")
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			http.ServeFile(w, r, filepath.Join(os.Args[1], "icons", "manifest.json"))
		default:
			if strings.HasPrefix(r.URL.Path, "/icons/") {
				w.Header().Set("Cache-Control", "public, max-age=86400")
				http.StripPrefix("/icons/", http.FileServer(http.Dir(filepath.Join(os.Args[1], "icons")))).ServeHTTP(w, r)
				return
			}
			http.NotFound(w, r)
		}
	})
	go func() {
		// This process only reads local histories. Cached() otherwise starts a
		// background Magpie plugin host, and that host would load this plug-in
		// again and launch another helper in a loop.
		plugin.ListInBackground(false)
		m.ensureFresh(false)
	}()
	log.Fatal(server.Serve(listener))
}
