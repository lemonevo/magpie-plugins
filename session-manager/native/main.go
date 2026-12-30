package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"maps"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"runtime/debug"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/yetone/magpie/internal/agent"
	"github.com/yetone/magpie/internal/plugin"
	"github.com/yetone/magpie/internal/sessions"
)

const defaultAddress = "127.0.0.1:48237"
const pageSize = 60
const streamSize = 16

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
	TitlePrefs                                                            *titleSettings `json:"titlePrefs,omitempty"`
	BackupTitle                                                           bool
	generated                                                             bool
	Archived, Force                                                       bool
	Model, Sample                                                         string
	Notes                                                                 map[string]annotation `json:"notes,omitempty"`
	MemberOffsets                                                         map[string]int        `json:"memberOffsets,omitempty"`
	PermanentUsers                                                        []string              `json:"permanentUsers,omitempty"`
	ChatOnly                                                              *bool                 `json:"chatOnly,omitempty"`
	Members                                                               []member              `json:"members,omitempty"`
	Agent, Query, SearchScope, Key, Op, Title, Format, Terminal, Language string
	Source, Account                                                       string
	Server                                                                remoteServer
	Keys                                                                  []string
	Page, Offset, Limit                                                   int
	Grouped, Refresh                                                      bool
	allowTrash, readOnly, viewer                                          bool
	sshPassword                                                           string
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
	Owner      string     `json:"owner,omitempty"`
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
	CanResume  bool       `json:"canResume"`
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
	ChatOnly bool   `json:"chatOnly"`
	Terminal string `json:"terminal"`
	Language string `json:"language"`
}

type summaryCacheEntry struct {
	revision string
	text     string
}

type manager struct {
	index             searchIndex
	readOnly          bool
	mu                sync.RWMutex
	refreshMu         sync.Mutex
	trashMu           sync.Mutex
	prefsMu           sync.Mutex
	summaryMu         sync.Mutex
	items             map[string]*sessions.Managed
	byTime, byProject []*sessions.Managed
	agents            []agentRow
	titles            map[string]string
	agentOverrides    map[string]string
	trashable         map[string]bool
	trashDirs         map[string]string
	summaryCache      map[string]summaryCacheEntry
	stateDir          string
	scanned           time.Time
	prefs             preferences
}

type managerView struct {
	notes             map[string]annotation
	allowTrash        bool
	readOnly          bool
	items             map[string]*sessions.Managed
	byTime, byProject []*sessions.Managed
	agents            []agentRow
	titles            map[string]string
	agentOverrides    map[string]string
	trashable         map[string]bool
	trashDirs         map[string]string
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
		readOnly: m.readOnly,
		// Refresh and rename publish replacements. Published maps and slices are immutable.
		items: m.items, byTime: m.byTime, byProject: m.byProject,
		agents:         m.agents,
		titles:         m.titles,
		agentOverrides: m.agentOverrides,
		trashable:      m.trashable, trashDirs: m.trashDirs,
	}
}

func (m *manager) overridesSnapshot() map[string]string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.agentOverrides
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
	all := sessions.ManagerSessions()
	nextItems := make(map[string]*sessions.Managed, len(all))
	dirs := map[string]string{}
	for i := range all {
		item := &all[i]
		if item.ID != "" && sessions.Reads(item.Agent) {
			nextItems[keyOf(*item)] = item
			if item.Deletable && filepath.Ext(item.Path) == ".jsonl" {
				dir := filepath.Dir(item.Path)
				if _, seen := dirs[dir]; !seen {
					dirs[dir], _ = filepath.EvalSymlinks(dir)
				}
			}
		}
	}
	byTime := make([]*sessions.Managed, 0, len(nextItems))
	for _, item := range nextItems {
		counts[displayedAgent(overrides, *item)]++
		byTime = append(byTime, item)
	}
	sort.Slice(byTime, func(i, j int) bool {
		a, b := byTime[i], byTime[j]
		if !a.Last.Equal(b.Last) {
			return a.Last.After(b.Last)
		}
		return keyOf(*a) < keyOf(*b)
	})
	byProject := append([]*sessions.Managed(nil), byTime...)
	sort.SliceStable(byProject, func(i, j int) bool { return byProject[i].Cwd < byProject[j].Cwd })
	nextTrashable := map[string]bool{}
	if !m.readOnly {
		for key := range zCodeTrashable(nextItems) {
			nextTrashable[key] = true
		}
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
	m.byTime, m.byProject = byTime, byProject
	m.agents = nextAgents
	m.trashable = nextTrashable
	m.trashDirs = dirs
	m.scanned = scanned
	m.mu.Unlock()
	m.scheduleIndex()

	m.summaryMu.Lock()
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

func (v managerView) displayTitle(s sessions.Managed) string {
	if a := v.notes[keyOf(s)]; a.Title != "" {
		return a.Title
	}
	title := v.titles[keyOf(s)]
	if title == "" {
		title = s.Title
	}
	if title == "" {
		return s.ID
	}
	return title
}
func (m *manager) row(v managerView, s sessions.Managed, last string) row {
	title := v.displayTitle(s)
	model := ""
	if len(s.Models) > 0 {
		model = s.Models[0].Model
	}
	canReveal := false
	if !v.readOnly && filepath.IsAbs(s.Path) {
		if info, err := os.Stat(filepath.Dir(s.Path)); err == nil {
			canReveal = info.IsDir()
		}
	}
	return row{
		Revision: sessionRevision(s),
		Key:      keyOf(s), ID: s.ID, Agent: v.displayedAgent(s), Cwd: s.Cwd,
		Title: title, Model: model, Created: validTime(s.Start), Updated: validTime(s.Last),
		Last: last, Resume: s.Resume, CanResume: !v.readOnly && s.Resume != "", Rename: !v.readOnly, Trash: v.canTrash(s),
		Reveal: canReveal, Transcript: s.Transcript,
	}
}

func (v managerView) canTrash(s sessions.Managed) bool {
	if v.readOnly && !v.allowTrash {
		return false
	}
	if _, err := sessions.ManagerTrashFiles(s, v.trashDirs, false); err == nil {
		return true
	}
	return v.trashable[keyOf(s)]
}

func sample(text string) string {
	// Bound work and retained storage even for multi-megabyte messages.
	var out strings.Builder
	space := false
	n := 0
	for _, c := range text {
		if unicode.IsSpace(c) {
			space = n > 0
			continue
		}
		if space && n < 180 {
			out.WriteByte(' ')
			n++
		}
		if n == 180 {
			out.WriteRune('…')
			break
		}
		space = false
		out.WriteRune(c)
		n++
	}
	return out.String()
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

func (m *manager) summary(s sessions.Managed, revision string, cachedOnly bool) string {
	key := keyOf(s)
	m.summaryMu.Lock()
	entry, ok := m.summaryCache[key]
	m.summaryMu.Unlock()
	if ok && entry.revision == revision {
		return entry.text
	}
	if cachedOnly {
		return ""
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

func (m *manager) matches(ctx context.Context, v managerView, s sessions.Managed, q, scope string, skip map[string]string) bool {
	if q == "" {
		return true
	}
	if scope == "title" {
		return strings.Contains(strings.ToLower(v.displayTitle(s)), q)
	}
	if scope != "chat" {
		for _, field := range []string{v.displayTitle(s), s.Cwd, s.ID, v.titles[keyOf(s)]} {
			if strings.Contains(strings.ToLower(field), q) {
				return true
			}
		}
	}
	if len(skip) > 0 {
		if rev := skip[indexKey(s)]; rev != "" && rev == indexRevision(s) {
			return false
		}
	}
	found := false
	_ = sessions.ManagerParts(s.Session, func(p sessions.Part) bool {
		if found || ctx.Err() != nil {
			return false
		}
		if scope == "chat" && ((p.Role != "user" && p.Role != "assistant") || (p.Kind != "" && p.Kind != "text")) {
			return true
		}
		found = strings.Contains(p.Text, q) || strings.Contains(strings.ToLower(p.Text), q)
		return !found
	})
	return found
}

func (m *manager) list(in input, r *http.Request) any {
	// Discover newly created sessions even when automatic refresh is off.
	// Later pages reuse this snapshot, as do title-only filters.
	m.ensureFresh(in.Refresh || (in.Query != "" && in.SearchScope != "title" && in.Page == 0))
	v := m.snapshot()
	v.notes = in.Notes
	v.readOnly = v.readOnly || in.readOnly
	v.allowTrash = in.allowTrash

	if in.Op == "previews" {
		rows := []row{}
		for _, key := range in.Keys[:min(6, len(in.Keys))] {
			if r.Context().Err() != nil {
				break
			}
			if item := v.items[key]; item != nil {
				rev := sessionRevision(*item)
				rows = append(rows, row{Key: key, Revision: rev, Last: m.summary(*item, rev, false)})
			}
		}
		return memberPage{Rows: rows}
	}
	query := strings.ToLower(in.Query)
	matches := v.byTime
	if in.Grouped {
		matches = v.byProject
	}
	if in.Agent != "" || query != "" || in.Archived || len(in.Notes) > 0 {
		filtered := make([]*sessions.Managed, 0, len(matches))
		ctx := r.Context()
		var skip map[string]string
		if query != "" && in.SearchScope != "title" {
			skip = m.exclusions(ctx, query)
		}
		for _, s := range matches {
			if ctx.Err() != nil {
				break
			}
			if in.Notes[keyOf(*s)].Archived != in.Archived {
				continue
			}
			if (in.Agent == "" || in.Agent == v.displayedAgent(*s)) && m.matches(ctx, v, *s, query, in.SearchScope, skip) {
				filtered = append(filtered, s)
			}
		}
		matches = filtered
	}
	if in.Op == "selection" {
		selection := make([]selectionItem, 0, len(matches))
		for _, session := range matches {
			trash := v.canTrash(*session)
			if session.Transcript || trash {
				selection = append(selection, selectionItem{keyOf(*session), trash, session.Transcript})
			}
		}
		return selectionResult{selection}
	}
	projects := map[string]projectInfo{}
	if in.Grouped {
		for _, s := range matches {
			info := projects[s.Cwd]
			if info.Keys == nil {
				info.Keys = []string{}
			}
			info.Total++
			if v.canTrash(*s) {
				info.Deletable++
				info.Keys = append(info.Keys, keyOf(*s))
			}
			projects[s.Cwd] = info
		}
	}
	p := min(max(in.Page, 0), len(matches)/pageSize)
	start, size := p*pageSize, pageSize
	if in.Op == "stream" {
		start, size = min(max(0, in.Offset), len(matches)), streamSize
	}
	rows := make([]row, 0, min(len(matches), size))
	for _, s := range matches[start:min(start+size, len(matches))] {
		if r.Context().Err() != nil {
			break
		}
		item := m.row(v, *s, "")
		item.Last = m.summary(*s, item.Revision, in.Op == "stream")
		rows = append(rows, item)
	}
	// The open conversation can move off the current page as other rows arrive.
	var selectedRevision string
	if selected, ok := v.items[in.Key]; ok {
		selectedRevision = sessionRevision(*selected)
	}
	return memberPage{PermanentOnly: in.allowTrash && missingTrash(), Rows: rows, Agents: v.agents, Projects: projects, Total: len(matches), All: len(v.items), PageSize: size, SelectedRevision: selectedRevision, ReadOnly: v.readOnly, RemoteTrash: v.allowTrash}
}

func (m *manager) find(v managerView, key string) (sessions.Managed, error) {
	s := v.items[key]
	if s == nil || !sessions.Reads(s.Agent) {
		return sessions.Managed{}, errors.New("session unavailable")
	}
	return *s, nil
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
	if _, err := m.find(managerView{items: m.items}, key); err != nil {
		return err
	}
	title = strings.TrimSpace(title)
	if title == "" || len([]rune(title)) > 300 {
		return errors.New("title must contain 1–300 characters")
	}
	next := maps.Clone(m.titles)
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
	if in.ChatOnly != nil {
		next.ChatOnly = *in.ChatOnly
	}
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

func (m *manager) exportData(v managerView, s sessions.Managed, format string) ([]byte, error) {
	if !s.Transcript {
		return nil, sessions.ErrNoTranscript
	}
	d, err := m.detail(context.Background(), v, s, 0, 0)
	if err != nil {
		return nil, err
	}
	if len(d.Messages) == 0 {
		return nil, sessions.ErrNoTranscript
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
		return nil, errors.New("unknown export format")
	}
	if err != nil {
		return nil, err
	}
	return data, err
}

func exportName(v managerView, s sessions.Managed) string {
	prefix := fileName.ReplaceAllString(v.displayedAgent(s)+"-"+s.ID, "_")
	if len(prefix) > 100 {
		prefix = prefix[:100]
	}
	return prefix
}

func (m *manager) export(v managerView, s sessions.Managed, format string) (string, error) {
	data, err := m.exportData(v, s, format)
	if err != nil {
		return "", err
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	f, err := os.CreateTemp(filepath.Join(home, "Downloads"), exportName(v, s)+"-*."+format)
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

// Never downgrade an execution failure into irreversible deletion.
func missingTrash() bool {
	if runtime.GOOS != "linux" {
		return false
	}
	_, err := exec.LookPath("trash")
	return errors.Is(err, exec.ErrNotFound)
}

func (m *manager) moveToTrash(keys []string, permanent bool) error {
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
		files, err := sessions.ManagerTrashFiles(s, v.trashDirs, true)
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
	command := "/usr/bin/trash"
	if permanent {
		if !missingTrash() || len(zcode) > 0 || len(paths) == 0 {
			return errors.New("删除方式已变化，请刷新后重试")
		}
		command = "/bin/rm"
	} else if runtime.GOOS == "linux" {
		var err error
		command, err = exec.LookPath("trash")
		if err != nil {
			return errors.New("未找到可用的 trash 命令，请刷新会话或更新远程读取器")
		}
	}
	for i, path := range paths {
		old := seen[path]
		current, err := os.Lstat(path)
		resolved, resolveErr := filepath.EvalSymlinks(path)
		if err != nil || resolveErr != nil || resolved != path || !os.SameFile(old, current) || old.Size() != current.Size() || !old.ModTime().Equal(current.ModTime()) {
			m.refresh()
			return fmt.Errorf("会话文件已变化，已处理 %d/%d 项", i, len(paths))
		}
		args := []string{path}
		if permanent {
			args = []string{"--", path}
		}
		if err := exec.Command(command, args...).Run(); err != nil {
			m.refresh()
			return fmt.Errorf("%s 执行失败，已处理 %d/%d 项: %w", filepath.Base(command), i, len(paths), err)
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
	if in.Op == "nativeTitle" {
		return m.writeNativeTitle(in)
	}
	if in.Op == "deletePermanent" && !in.allowTrash {
		return nil, errors.New("permanent deletion requires an authorized SSH reader")
	}
	if in.allowTrash && (in.Op == "trash" || in.Op == "deletePermanent") {
		for _, key := range in.Keys {
			if strings.HasPrefix(key, "zcode:") {
				return nil, errors.New("remote database deletion is disabled")
			}
		}
		return result, m.moveToTrash(in.Keys, in.Op == "deletePermanent")
	}
	if m.readOnly || in.readOnly {
		m.ensureFresh(false)
		v := m.snapshot()
		v.readOnly = true
		s, err := m.find(v, in.Key)
		if err != nil {
			return nil, err
		}
		switch in.Op {
		case "copyID":
			result["text"] = s.ID
		case "copyResume":
			result["text"] = s.Resume
		case "export":
			data, err := m.exportData(v, s, in.Format)
			if err != nil {
				return nil, err
			}
			result["content"] = string(data)
			result["filename"] = exportName(v, s) + "." + in.Format
		default:
			return nil, errors.New("this session source is read-only")
		}
		return result, nil
	}
	if in.Op == "trash" {
		return result, m.moveToTrash(in.Keys, false)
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

func (m *manager) dispatch(path string, in input, r *http.Request) (any, error) {
	switch path {
	case "/api/preferences":
		return m.preference(in)
	case "/api/list":
		return m.list(in, r), nil
	case "/api/detail":
		m.ensureFresh(false)
		v := m.snapshot()
		v.readOnly = v.readOnly || in.readOnly
		v.allowTrash = in.allowTrash
		s, err := m.find(v, in.Key)
		if err != nil {
			return nil, err
		}
		v.notes = in.Notes
		return m.detail(r.Context(), v, s, in.Offset, in.Limit)
	case "/api/action":
		return m.action(in)
	default:
		return nil, errors.New("unknown route")
	}
}

func newManager(readOnly, worker bool) (*manager, error) {
	if err := os.Setenv("SESSION_MANAGER_READ_ALL", "1"); err != nil {
		return nil, err
	}
	dir, err := stateDirectory()
	if err != nil {
		return nil, err
	}
	if worker {
		if err := os.Setenv("SESSION_MANAGER_NO_DISK_CACHE", "1"); err != nil {
			return nil, err
		}
	} else if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	if err := os.Setenv("SESSION_MANAGER_CACHE_DIR", dir); err != nil {
		return nil, err
	}
	plugin.ListInBackground(false)
	m := &manager{
		readOnly: readOnly, stateDir: dir, titles: map[string]string{}, agentOverrides: map[string]string{},
		summaryCache: map[string]summaryCacheEntry{}, prefs: preferences{Terminal: "Ghostty"},
	}
	if data, err := os.ReadFile(filepath.Join(dir, "preferences.json")); err == nil {
		if err := json.Unmarshal(data, &m.prefs); err != nil {
			log.Print("Session Manager: could not read preferences")
		}
	}
	if data, err := os.ReadFile(filepath.Join(dir, "titles.json")); err == nil {
		if err := json.Unmarshal(data, &m.titles); err != nil {
			return nil, err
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
	return m, nil
}

func stateDirectory() (string, error) {
	if dir := os.Getenv("SESSION_MANAGER_STATE_DIR"); filepath.IsAbs(dir) {
		return dir, nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	if runtime.GOOS == "darwin" {
		return filepath.Join(home, "Library", "Application Support", "Magpie Session Manager"), nil
	}
	base := os.Getenv("XDG_STATE_HOME")
	if !filepath.IsAbs(base) {
		base = filepath.Join(home, ".local", "state")
	}
	return filepath.Join(base, "magpie-session-manager"), nil
}

func main() {
	if os.Getenv("GOMEMLIMIT") == "" {
		debug.SetMemoryLimit(128 << 20)
	}
	if len(os.Args) >= 2 {
		switch os.Args[1] {
		case "--accounts":
			accounts, err := localAccounts()
			if err != nil {
				log.Fatal(err)
			}
			for i := range accounts {
				accounts[i].SupportsTrash = true
			}
			if err := json.NewEncoder(os.Stdout).Encode(accounts); err != nil {
				log.Fatal(err)
			}
			return
		case "--worker", "--remote-worker":
			if err := runWorker(os.Args[1] == "--remote-worker"); err != nil {
				log.Fatal(err)
			}
			return
		case "--check-root":
			if len(os.Args) != 2 || os.Geteuid() != 0 {
				log.Fatal("root authorization required")
			}
			return
		case "--as", "--remote-as":
			if len(os.Args) != 3 {
				log.Fatal("usage: session-manager --as USER")
			}
			if err := runAsAccount(os.Args[2], os.Args[1] == "--remote-as"); err != nil {
				log.Fatal(err)
			}
			return
		}
	}
	args := os.Args[1:]
	if len(args) == 2 && args[0] == "--plugin" {
		parent := os.Getppid()
		go func() {
			for range time.NewTicker(200 * time.Millisecond).C {
				if os.Getppid() != parent {
					os.Exit(0)
				}
			}
		}()
		args = args[1:]
	}
	if len(args) != 1 {
		log.Fatal("usage: session-manager [--plugin] PAGE_DIRECTORY")
	}
	if err := serve(args[0]); err != nil {
		log.Fatal(err)
	}
}
