// This file is added to Magpie's internal/sessions package at build time.
package sessions

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"

	"github.com/tidwall/gjson"
	"github.com/yetone/magpie/internal/provider"
)

// ManagerReaderIDs comes from the same discovery pass as the built-in page.
// This list describes the listers registered in allFilesWith at the pinned revision.
func ManagerReaderIDs() []string {
	ids := strings.Fields("claude claude-desktop codex opencode pi raft cindy stepcode omp zcode dsh cline qoder qoder-cn grok workbuddy workbuddy-ai codebuddy droid cursor hermes alma openmausbot catpaw dim liveagent kimi agy antigravity devin")
	for _, a := range managerAdapters {
		ids = append(ids, a.id)
	}
	return ids
}

// ManagerSessions enumerates every native row with a single pass over the
// official file registry, including sessions with no recorded token usage.
func ManagerSessions() []Managed {
	alias := provider.UsageAlias()
	storeMu.RLock()
	defer storeMu.RUnlock()
	mu.Lock()
	defer mu.Unlock()
	loadCache()
	defer useDBs()()

	all := allFiles()
	agents := map[string]bool{}
	for _, f := range all {
		agents[f.agent] = true
	}
	var out []Managed
	for agent := range agents {
		rows := listAgentWith(agent, all, false)
		aliasManaged(rows, alias)
		rollUpManaged(rows)
		out = append(out, rows...)
	}
	for _, a := range managerAdapters {
		if Reads(a.id) {
			out = append(out, a.list()...)
		}
	}
	return out
}

// ManagerSummaryParts skips decoding Codex tool payloads (including inline
// images). Only message records can contribute to the last text preview.
func ManagerSummaryParts(s Session, visit func(Part) bool) error {
	if (s.Agent != "codex" && s.Agent != "claude") || !Reads(s.Agent) || !readable(s) || s.Path == "" {
		return ManagerParts(s, visit)
	}
	if s.Agent == "claude" {
		return readTranscript(s, func(_ bool, p Part) bool { return visit(p) })
	}
	return readTranscriptOf(s, func(line []byte) bool {
		return gjson.GetBytes(line, "payload.type").Str == "message"
	}, func(_ bool, p Part) bool { return visit(p) })
}

// ManagerParts reads the native transcript without display truncation.
func ManagerParts(s Session, visit func(Part) bool) error {
	if !Reads(s.Agent) {
		return ErrNotRead
	}
	for _, a := range managerAdapters {
		if s.Agent == a.id {
			return a.read(s, visit)
		}
	}
	if s.Path != "" {
		switch s.Agent {
		case "pi":
			return managerPiParts(s.Path, visit)
		case "qoder", "qoder-cn":
			return managerQoderParts(s, visit)
		case "zcode":
			return managerZCodeParts(s, visit)
		}
	}
	if !readable(s) || s.Path == "" {
		return ErrNoTranscript
	}
	switch s.Agent {
	case "claude":
		if !managerClaudeContext(s.Path, visit) {
			return nil
		}
	case "codex":
		if !managerCodexContext(s.Path, visit) {
			return nil
		}
	}
	return readTranscript(s, func(_ bool, p Part) bool { return visit(p) })
}

// ManagerTrashFiles deliberately exposes only complete, standalone regular
// files. Magpie's database and multi-file deletion paths require extra writes.
func ManagerTrashFiles(s Managed, dirs map[string]string, recheck bool) ([]string, error) {
	if !Reads(s.Agent) || !s.Deletable || s.Forget || s.ReadOnly || s.WSL != "" ||
		s.Files != 1 || len(s.Copies) != 0 || len(s.Subagents) != 0 || s.BranchOf != "" {
		return nil, errors.New("session is not a standalone file")
	}
	if !slices.Contains([]string{"pi", "claude", "codex", "qoder", "qoder-cn", "raft", "cindy", "stepcode", "omp"}, s.Agent) ||
		filepath.Ext(s.Path) != ".jsonl" || !filepath.IsAbs(s.Path) {
		return nil, errors.New("session has no supported standalone file")
	}
	info, err := os.Lstat(s.Path)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() || filepath.Clean(s.Path) != s.Path {
		return nil, errors.New("session path is not a regular file at its recorded location")
	}
	dir := filepath.Dir(s.Path)
	// Pin the directory from discovery. A link may lead to another volume,
	// but the final file must be a regular file owned by this reader.
	resolved := dirs[dir]
	if !filepath.IsAbs(resolved) {
		return nil, errors.New("unresolved session directory")
	}
	if resolved != dir {
		st, ok := info.Sys().(*syscall.Stat_t)
		if !ok || int(st.Uid) != os.Geteuid() || st.Nlink != 1 {
			return nil, errors.New("linked session is shared or owned by another account")
		}
	}
	target := filepath.Join(resolved, filepath.Base(s.Path))
	if recheck {
		now, err := filepath.EvalSymlinks(dir)
		actual, e := os.Lstat(target)
		if err != nil || now != resolved || e != nil || !actual.Mode().IsRegular() || !os.SameFile(info, actual) {
			return nil, errors.New("会话目录已变化，请刷新后重试")
		}
	}
	return []string{target}, nil
}

func managerClaudeMessage(line []byte) bool {
	kind := gjson.GetBytes(line, "type").Str
	return kind == "user" || kind == "assistant"
}
