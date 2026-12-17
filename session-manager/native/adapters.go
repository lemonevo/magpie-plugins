package sessions

import (
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/yetone/magpie/internal/appdir"
	"github.com/yetone/magpie/internal/proc"
)

type managerAdapter struct {
	id   string
	list func() []Managed
	read func(Session, func(Part) bool) error
}

var managerAdapters = []managerAdapter{
	{"gemini", managerGeminiList, managerGeminiRead},
	{"openclaw", managerOpenClawList, managerOpenClawRead},
	{"minimax-code", managerMiniMaxList, managerMiniMaxRead},
}

type geminiManagerHeader struct {
	SessionID   string
	Cwd         string
	StartTime   time.Time
	LastUpdated time.Time
}

func managerGemini(path string) (geminiManagerHeader, geminiTraceState, error) {
	header := geminiManagerHeader{}
	state := geminiTraceState{messages: map[string]*geminiTraceMessage{}, managerFull: true}
	file, err := os.Open(path)
	if err != nil {
		return header, state, err
	}
	defer file.Close()
	decoder := json.NewDecoder(file)
	for {
		var raw json.RawMessage
		err = decoder.Decode(&raw)
		if errors.Is(err, io.EOF) {
			err = nil
			break
		}
		if err != nil {
			break
		}
		var meta struct {
			geminiManagerHeader
			Set *geminiManagerHeader `json:"$set"`
		}
		if json.Unmarshal(raw, &meta) == nil {
			for _, h := range []*geminiManagerHeader{&meta.geminiManagerHeader, meta.Set} {
				if h == nil {
					continue
				}
				if h.SessionID != "" {
					header.SessionID = h.SessionID
				}
				if filepath.IsAbs(h.Cwd) {
					header.Cwd = h.Cwd
				}
				if !h.StartTime.IsZero() {
					header.StartTime = h.StartTime
				}
				if !h.LastUpdated.IsZero() {
					header.LastUpdated = h.LastUpdated
				}
			}
		}
		state.line(raw, true)
	}
	return header, state, err
}

func managerGeminiList() []Managed {
	var rows []Managed
	for _, f := range geminiTraceFiles() {
		h, state, _ := managerGemini(f.path)
		id := state.session
		if id == "" {
			id = h.SessionID
		}
		if id == "" {
			continue
		}
		s := Session{Agent: "gemini", ID: id, Cwd: h.Cwd, Start: h.StartTime, Last: h.LastUpdated, Path: f.path, Transcript: true}
		for _, id := range state.order {
			message := state.messages[id]
			if s.Start.IsZero() {
				s.Start = message.Timestamp
			}
			if message.Timestamp.After(s.Last) {
				s.Last = message.Timestamp
			}
			if s.Title == "" && message.prompt {
				s.Title = resultText(message.Content)
			}
			if message.Model != "" {
				s.Models = []Model{{Model: message.Model}}
			}
		}
		if s.Last.IsZero() {
			s.Last = f.mod.Time()
		}
		s.Title = title(s.Title)
		if _, err := proc.LookPath("gemini"); err == nil && s.Cwd != "" && safeID.MatchString(s.ID) {
			s.Resume = "cd " + shellQuote(s.Cwd) + " && gemini --resume " + s.ID
		}
		rows = append(rows, Managed{Session: s, Files: 1, Size: f.size})
	}
	return rows
}

func rawManagerText(raw json.RawMessage) string {
	if len(raw) == 0 || string(raw) == "null" {
		return ""
	}
	if text := resultText(raw); text != "" {
		return text
	}
	return string(raw)
}

func managerGeminiRead(s Session, visit func(Part) bool) error {
	_, state, err := managerGemini(s.Path)
	for _, id := range state.order {
		message := state.messages[id]
		role := message.Type
		if role == "gemini" || role == "model" {
			role = "assistant"
		}
		if text := rawManagerText(message.Content); text != "" {
			if !visit(Part{Role: role, Kind: "text", Text: text, Model: message.Model}) {
				return nil
			}
		}
		for _, tool := range message.ToolCalls {
			if !visit(Part{Role: "assistant", Kind: "tool_use", Name: tool.Name, Text: rawManagerText(tool.Args)}) {
				return nil
			}
			if text := rawManagerText(tool.Result); text != "" {
				if !visit(Part{Role: "tool", Kind: "tool_result", Name: tool.Name, Text: text}) {
					return nil
				}
			}
		}
	}
	return err
}

func managerOpenClawList() []Managed {
	home, _ := os.UserHomeDir()
	roots, _ := filepath.Glob(filepath.Join(home, ".openclaw-*"))
	roots = append(roots, filepath.Join(home, ".openclaw"))
	if root := appdir.Getenv("OPENCLAW_STATE_DIR"); root != "" {
		if strings.HasPrefix(root, "~/") {
			root = filepath.Join(home, root[2:])
		}
		roots = append(roots, root)
	}
	seen := map[string]bool{}
	var rows []Managed
	for _, root := range roots {
		if !filepath.IsAbs(root) {
			continue
		}
		paths, _ := SessionGlob(filepath.Join(root, "agents", "*", "sessions", "*.jsonl"))
		for _, path := range paths {
			if seen[path] {
				continue
			}
			seen[path] = true
			file, err := os.Open(path)
			if err != nil {
				continue
			}
			var header struct {
				Type, ID, Cwd string
				Timestamp     time.Time
			}
			err = json.NewDecoder(file).Decode(&header)
			info, statErr := file.Stat()
			_ = file.Close()
			if err != nil || statErr != nil || header.Type != "session" || header.ID == "" {
				continue
			}
			s := Session{Agent: "openclaw", ID: header.ID, Cwd: header.Cwd, Start: header.Timestamp, Last: info.ModTime(), Path: path, Transcript: true}
			_ = managerOpenClawRead(s, func(p Part) bool {
				if s.Title == "" && p.Role == "user" && p.Kind == "text" {
					s.Title = title(p.Text)
				}
				if p.Model != "" {
					s.Models = []Model{{Model: p.Model}}
				}
				return true
			})
			rows = append(rows, Managed{Session: s, Files: 1, Size: info.Size()})
		}
	}
	return rows
}

func managerOpenClawRead(s Session, visit func(Part) bool) error {
	return piTranscript(s.Path, func(_ bool, p Part) bool { return visit(p) })
}
