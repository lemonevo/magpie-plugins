package sessions

import (
	"database/sql"
	"encoding/json"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/yetone/magpie/internal/appdir"
	"github.com/yetone/magpie/internal/proc"
)

func managerMiniMaxDB(path string) (*sql.DB, error) {
	if _, err := os.Stat(path); err != nil {
		return nil, err
	}
	uri := url.URL{Scheme: "file", Path: path, RawQuery: "mode=ro"}
	return sql.Open("sqlite", uri.String())
}

func managerMiniMaxList() []Managed {
	home, _ := os.UserHomeDir()
	root := appdir.Getenv("MINIMAX_DATA_DIR")
	if root == "" {
		root = appdir.Getenv("MAVIS_DATA_DIR")
	}
	if root == "" {
		root = filepath.Join(home, ".minimax")
	}
	if strings.HasPrefix(root, "~/") {
		root = filepath.Join(home, root[2:])
	}
	if !filepath.IsAbs(root) {
		return nil
	}
	path := filepath.Join(root, "v2", "sqlite", "runtime-state.sqlite")
	db, err := managerMiniMaxDB(path)
	if err != nil {
		return nil
	}
	defer db.Close()
	rows, err := db.Query(`SELECT session_id, title, workspace_dir, created_at_ms, updated_at_ms
		FROM local_runtime_sessions WHERE visibility <> 'hidden' AND archived = 0
		AND parent_session_id IS NULL AND session_kind NOT IN ('peek', 'channel', 'cron')`)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []Managed
	_, cliErr := proc.LookPath("mcode")
	for rows.Next() {
		var id string
		var name, cwd sql.NullString
		var created, updated sql.NullInt64
		if err := rows.Scan(&id, &name, &cwd, &created, &updated); err != nil || id == "" {
			continue
		}
		s := Session{Agent: "minimax-code", Path: path, ID: id, Cwd: cwd.String, Title: name.String, Transcript: true, ReadOnly: true}
		if created.Valid {
			s.Start = time.UnixMilli(created.Int64)
		}
		if updated.Valid {
			s.Last = time.UnixMilli(updated.Int64)
		}
		if cliErr == nil && safeID.MatchString(id) {
			s.Resume = "env MINIMAX_DATA_DIR=" + shellQuote(root) + " mcode --session " + id
			if filepath.IsAbs(s.Cwd) {
				s.Resume = "cd " + shellQuote(s.Cwd) + " && " + s.Resume
			}
		}
		out = append(out, Managed{Session: s})
	}
	return out
}

func managerMiniMaxRead(s Session, visit func(Part) bool) error {
	db, err := managerMiniMaxDB(s.Path)
	if err != nil {
		return err
	}
	defer db.Close()
	rows, err := db.Query(`WITH display AS (
		SELECT role, data_json, id AS seq FROM local_runtime_message_rows
		WHERE session_id = ?1 AND EXISTS (SELECT 1 FROM local_runtime_message_row_migrations WHERE session_id = ?1)
		UNION ALL
		SELECT json_extract(item.value, '$.role'), item.value, item.key
		FROM local_runtime_messages, json_each(display_messages_json) AS item
		WHERE session_id = ?1 AND NOT EXISTS (SELECT 1 FROM local_runtime_message_row_migrations WHERE session_id = ?1)
	) SELECT role, data_json FROM display ORDER BY seq`, s.ID)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var role, data string
		if err := rows.Scan(&role, &data); err != nil {
			return err
		}
		var message struct {
			Content json.RawMessage `json:"msg_content"`
		}
		if json.Unmarshal([]byte(data), &message) != nil {
			continue
		}
		text := rawManagerText(message.Content)
		if text != "" && !visit(Part{Role: role, Kind: "text", Text: text}) {
			return nil
		}
	}
	return rows.Err()
}
