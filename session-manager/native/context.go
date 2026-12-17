// This file is added to Magpie's internal/sessions package at build time.
package sessions

import (
	"bytes"
	"encoding/json"
	"strings"

	"github.com/tidwall/gjson"
)

// Codex records base instructions in the rollout header, separately from
// AGENTS.md messages. Read only the header, even for very large rollouts.
func managerCodexContext(path string, visit func(Part) bool) bool {
	more := true
	_, _ = scanAt(path, 0, nil, func(line []byte, _, _ int64) bool {
		if gjson.GetBytes(line, "type").Str == "session_meta" {
			value := gjson.GetBytes(line, "payload.base_instructions")
			if value.IsObject() {
				value = value.Get("text")
			}
			if strings.TrimSpace(value.Str) != "" {
				more = visit(Part{Role: "system", Kind: "context", Name: "codex_base", Text: value.Str})
			}
		}
		return false
	})
	return more
}

// Claude stores prompt snapshots and system-role request blocks separately.
// Group them before the transcript, retaining distinct versions in file order.
// Never replay API user messages, tool schemas or unrelated attachments.
func managerClaudeContext(path string, visit func(Part) bool) bool {
	seen := make(map[string]bool)
	more := true
	_, _ = scanAt(path, 0, nil, func(line []byte, _, _ int64) bool {
		var name string
		var content gjson.Result
		switch gjson.GetBytes(line, "type").Str {
		case "attachment":
			if gjson.GetBytes(line, "attachment.type").Str != "prompt_snapshot" {
				return true
			}
			name = "claude_snapshot"
			content = gjson.GetBytes(line, "attachment.systemPrompt")
		case "api-request-blob":
			if gjson.GetBytes(line, "message.role").Str != "system" {
				return true
			}
			name = "claude_system"
			content = gjson.GetBytes(line, "message.content")
		default:
			return true
		}
		if gjson.GetBytes(line, "isSidechain").Bool() {
			return true
		}
		var sections []string
		for _, part := range content.Array() {
			if part.IsObject() {
				part = part.Get("text")
			}
			if strings.TrimSpace(part.Str) != "" {
				sections = append(sections, part.Str)
			}
		}
		text := strings.Join(sections, "\n\n")
		if text == "" || seen[text] {
			return true
		}
		seen[text] = true
		more = visit(Part{Role: "system", Kind: "context", Name: name, Text: text})
		return more
	})
	return more
}

// managerPiParts follows Pi's active parent chain while retaining the
// message.sections field the built-in transcript reader does not decode.
func managerPiParts(path string, visit func(Part) bool) error {
	type entry struct {
		Type     string `json:"type"`
		ID       string `json:"id"`
		ParentID string `json:"parentId"`
		Summary  string `json:"summary"`
		Message  *struct {
			Role     string          `json:"role"`
			ToolName string          `json:"toolName"`
			Model    string          `json:"model"`
			Content  json.RawMessage `json:"content"`
			Sections json.RawMessage `json:"sections"`
		} `json:"message"`
	}
	byID := map[string]entry{}
	last := ""
	_, err := scanAt(path, 0, nil, func(b []byte, _, _ int64) bool {
		var node entry
		if json.Unmarshal(b, &node) != nil || node.ID == "" || node.Type == "session" || node.Type == "title" {
			return true
		}
		byID[node.ID], last = node, node.ID
		return true
	})
	if err != nil {
		return err
	}
	var branch []entry
	for id, n := last, 0; id != "" && n <= len(byID); n++ {
		node, ok := byID[id]
		if !ok {
			break
		}
		branch = append(branch, node)
		id = node.ParentID
	}
	for i := len(branch) - 1; i >= 0; i-- {
		node := branch[i]
		if node.Type == "message" && node.Message != nil && node.Message.Role == "system" {
			if text := managerPiSystemContext(node.Message.Content, node.Message.Sections); text != "" {
				if !visit(Part{Role: "user", Kind: "context", Text: text}) {
					return nil
				}
			}
			continue
		}
		official := piEntry{Type: node.Type, ID: node.ID, ParentID: node.ParentID, Summary: node.Summary}
		if node.Message != nil {
			official.Message = &struct {
				Role     string          `json:"role"`
				ToolName string          `json:"toolName"`
				Model    string          `json:"model"`
				Content  json.RawMessage `json:"content"`
			}{
				Role: node.Message.Role, ToolName: node.Message.ToolName,
				Model: node.Message.Model, Content: node.Message.Content,
			}
		}
		for _, part := range piParts(official) {
			if part.Role == "assistant" && official.Message != nil {
				part.Model = official.Message.Model
			}
			if !visit(part) {
				return nil
			}
		}
	}
	return nil
}

func managerPiSystemContext(content, sections json.RawMessage) string {
	fields := managerPiSectionFields(sections)
	var body strings.Builder
	body.WriteString("# Pi context")
	if len(fields) == 0 {
		if text := strings.TrimSpace(managerRawText(content)); text != "" {
			body.WriteString("\n\n")
			body.WriteString(text)
		}
		return strings.TrimSpace(body.String())
	}
	for _, field := range fields {
		body.WriteString("\n\n## ")
		body.WriteString(field[0])
		body.WriteString("\n\n")
		body.WriteString(strings.TrimSpace(field[1]))
	}
	return strings.TrimSpace(body.String())
}

func managerPiSectionFields(raw json.RawMessage) [][2]string {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return nil
	}
	decoder := json.NewDecoder(bytes.NewReader(trimmed))
	token, err := decoder.Token()
	if err != nil {
		return nil
	}
	delim, ok := token.(json.Delim)
	if !ok || delim != '{' {
		return nil
	}
	var fields [][2]string
	for decoder.More() {
		keyToken, err := decoder.Token()
		if err != nil {
			break
		}
		key, ok := keyToken.(string)
		if !ok {
			break
		}
		var value json.RawMessage
		if decoder.Decode(&value) != nil {
			break
		}
		text := strings.TrimSpace(managerRawText(value))
		if text != "" {
			fields = append(fields, [2]string{key, text})
		}
	}
	return fields
}

func managerRawText(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	var compact bytes.Buffer
	if json.Compact(&compact, raw) == nil {
		return compact.String()
	}
	return strings.TrimSpace(string(raw))
}

// managerQoderParts classifies the continuation messages Qoder writes after
// compaction. The built-in Claude-format reader already emits their text but
// loses the isCompactSummary flag, so adjacent blocks are combined here.
func managerQoderParts(s Session, visit func(Part) bool) error {
	compact := managerCompactSummaryTexts(s.Path, s.BranchOf)
	var pending []string
	flush := func() bool {
		if len(pending) == 0 {
			return true
		}
		text := strings.Join(pending, "\n\n")
		pending = nil
		return visit(Part{Role: "user", Kind: "context", Text: text})
	}
	err := readTranscript(s, func(_ bool, part Part) bool {
		if _, ok := compact[part.Text]; ok {
			pending = append(pending, part.Text)
			return true
		}
		if !flush() {
			return false
		}
		return visit(part)
	})
	if err == nil {
		flush()
	}
	return err
}

func managerCompactSummaryTexts(paths ...string) map[string]struct{} {
	out := map[string]struct{}{}
	for _, path := range paths {
		if path == "" {
			continue
		}
		_, _ = scanAt(path, 0, nil, func(b []byte, _, _ int64) bool {
			var line struct {
				Type             string `json:"type"`
				IsCompactSummary bool   `json:"isCompactSummary"`
				Message          struct {
					Content json.RawMessage `json:"content"`
				} `json:"message"`
			}
			if json.Unmarshal(b, &line) != nil || line.Type != "user" || !line.IsCompactSummary {
				return true
			}
			for _, part := range claudeParts(line.Message.Content, "user") {
				if strings.TrimSpace(part.Text) != "" {
					out[part.Text] = struct{}{}
				}
			}
			return true
		})
	}
	return out
}

// managerZCodeParts mirrors the native ZCode row walk but keeps synthetic user
// text parts as folded context. Those rows are runtime reminders, task notices
// and available-agent lists that ZCode persists alongside the conversation.
func managerZCodeParts(s Session, visit func(Part) bool) error {
	storeMu.RLock()
	defer storeMu.RUnlock()
	mu.Lock()
	release := useDBs()
	f, ok := zcodeFileOf(s)
	mu.Unlock()
	defer func() {
		mu.Lock()
		release()
		mu.Unlock()
	}()
	if !ok {
		return ErrNoTranscript
	}
	z, ok := f.m().oc.(zcDB)
	if !ok {
		return ErrNoTranscript
	}
	return managerZCodeTranscriptRows(z, s.ID, visit)
}

func managerZCodeTranscriptRows(zc zcDB, sid string, visit func(Part) bool) error {
	order := zcodeOrderBy(zc.db, "message")
	rows, err := zc.db.Query(`SELECT id, data FROM message WHERE session_id = ? ORDER BY `+order, sid)
	if err != nil {
		return err
	}
	type messageRow struct {
		id, model string
		role      string
		said      bool
	}
	var messages []messageRow
	var environment string
	for rows.Next() {
		var m messageRow
		var data []byte
		if err := rows.Scan(&m.id, &data); err != nil {
			continue
		}
		var doc ocMessage
		if json.Unmarshal(data, &doc) != nil {
			continue
		}
		if environment == "" && doc.Role == "user" {
			env := gjson.GetBytes(data, "contextSnapshot.envInfo")
			if env.IsObject() && len(env.Map()) > 0 {
				var pretty bytes.Buffer
				if json.Indent(&pretty, []byte(env.Raw), "", "  ") == nil {
					environment = "```json\n" + pretty.String() + "\n```"
				}
			}
		}
		m.role, m.model = doc.Role, doc.ModelID
		m.said = m.role == "user" && doc.Semantics != nil && doc.Semantics.Origin == "real_user"
		messages = append(messages, m)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()

	if environment != "" && !visit(Part{Role: "system", Kind: "context", Name: "zcode_env", Text: environment}) {
		return nil
	}

	partOrder := zcodeOrderBy(zc.db, "part")
	const chunkSize = 128
	for start := 0; start < len(messages); start += chunkSize {
		chunk := messages[start:min(start+chunkSize, len(messages))]
		args := make([]any, 1, 1+len(chunk))
		args[0] = zcodeMaxPart
		seen := make(map[string]struct{}, len(chunk))
		for _, m := range chunk {
			if _, duplicate := seen[m.id]; !duplicate {
				seen[m.id] = struct{}{}
				args = append(args, m.id)
			}
		}
		query := `SELECT message_id, CASE WHEN octet_length(data) > ? THEN NULL ELSE data END FROM part WHERE message_id IN (?` +
			strings.Repeat(",?", len(args)-2) + `) ORDER BY ` + partOrder
		rows, err := zc.db.Query(query, args...)
		if err != nil {
			return err
		}
		byMessage := make(map[string][][]byte, len(seen))
		for rows.Next() {
			var messageID string
			var raw []byte
			if err := rows.Scan(&messageID, &raw); err != nil {
				continue
			}
			if len(raw) == 0 || len(raw) > zcodeMaxPart {
				continue
			}
			byMessage[messageID] = append(byMessage[messageID], append([]byte(nil), raw...))
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return err
		}
		for _, m := range chunk {
			for _, raw := range byMessage[m.id] {
				if !managerZCodeTranscriptPart(m.role, m.model, raw, func(input bool, part Part) bool {
					if part.Role == "user" && part.Kind == "text" && !m.said {
						part.Kind = "context"
					}
					return visit(part)
				}) {
					return nil
				}
			}
		}
	}
	return nil
}

func managerZCodeTranscriptPart(role, model string, raw []byte, add func(bool, Part) bool) bool {
	var part struct {
		Type      string `json:"type"`
		Text      string `json:"text"`
		Synthetic bool   `json:"synthetic"`
		Ignored   bool   `json:"ignored"`
	}
	if json.Unmarshal(raw, &part) == nil && part.Synthetic && !part.Ignored &&
		part.Type == "text" && role == "user" && strings.TrimSpace(part.Text) != "" {
		return add(true, Part{Role: "user", Kind: "context", Name: "zcode_runtime", Text: part.Text})
	}
	return openCodeTranscriptPart(role, model, raw, add)
}
