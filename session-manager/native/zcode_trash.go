package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/yetone/magpie/internal/appdir"
	"github.com/yetone/magpie/internal/sessions"
	_ "github.com/yetone/magpie/internal/sqlitedb"
)

var zcodeSessionID = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_.-]{0,255}$`)

func zcodeStore(s sessions.Managed) (string, string, bool) {
	if s.Agent != "zcode" || !zcodeSessionID.MatchString(s.ID) {
		return "", "", false
	}
	path := filepath.Join(sessions.ZCodeDir(), "cli", "db", "db.sqlite")
	if s.Path != path+"#"+s.ID {
		return "", "", false
	}
	return path, s.ID, true
}

func zcodeDSN(path, query string) string {
	return (&url.URL{Scheme: "file", Path: filepath.ToSlash(path), RawQuery: query}).String()
}

func zcodeAppRunning() bool {
	for _, name := range []string{"ZCode", "zcode"} {
		if exec.Command("/usr/bin/pgrep", "-x", name).Run() == nil {
			return true
		}
	}
	return false
}

func zcodeSet(db *sql.DB, query string) (map[string]bool, error) {
	rows, err := db.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}

// zCodeTrashable checks ZCode's own database once per refresh. A row can be
// removed only when its file is still the native database, no runtime holds
// it, and no interrupted native purge owns it.
func zCodeTrashable(items map[string]*sessions.Managed) map[string]bool {
	eligible := map[string]bool{}
	if len(items) == 0 {
		return eligible
	}
	dbPath := ""
	type candidate struct{ key, id string }
	var candidates []candidate
	for key, item := range items {
		path, id, ok := zcodeStore(*item)
		if !ok {
			continue
		}
		if dbPath == "" {
			dbPath = path
		}
		if dbPath != path {
			continue
		}
		candidates = append(candidates, candidate{key: key, id: id})
	}
	if len(candidates) == 0 || zcodeAppRunning() {
		return eligible
	}
	if info, err := os.Lstat(dbPath); err != nil || !info.Mode().IsRegular() {
		return eligible
	}
	db, err := sql.Open("sqlite", zcodeDSN(dbPath, "mode=ro&_pragma=busy_timeout(1500)"))
	if err != nil {
		return eligible
	}
	defer db.Close()
	present, err := zcodeSet(db, `SELECT id FROM session`)
	if err != nil {
		return eligible
	}
	runtime, err := zcodeSet(db, `SELECT session_id FROM session_runtime_presence`)
	if err != nil {
		return eligible
	}
	purging, err := zcodeSet(db, `SELECT session_id FROM session_purge`)
	if err != nil {
		return eligible
	}
	for _, item := range candidates {
		if present[item.id] && !runtime[item.id] && !purging[item.id] {
			eligible[item.key] = true
		}
	}
	return eligible
}

func zcodePlaceholders(n int) string {
	return strings.TrimSuffix(strings.Repeat("?,", n), ",")
}

func zcodeArgs(ids []string) []any {
	out := make([]any, len(ids))
	for i, id := range ids {
		out[i] = id
	}
	return out
}

func zcodeTree(db *sql.DB, roots []string) ([]string, error) {
	seen := map[string]bool{}
	for _, root := range roots {
		rows, err := db.Query(`WITH RECURSIVE tree(id) AS (
			SELECT id FROM session WHERE id = ?
			UNION
			SELECT s.id FROM session s JOIN tree t ON s.parent_id = t.id
		) SELECT id FROM tree`, root)
		if err != nil {
			return nil, err
		}
		found := false
		for rows.Next() {
			var id string
			if err := rows.Scan(&id); err != nil {
				rows.Close()
				return nil, err
			}
			if id == root {
				found = true
			}
			seen[id] = true
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return nil, err
		}
		if !found {
			return nil, fmt.Errorf("ZCode session %s is no longer in its database", root)
		}
	}
	out := make([]string, 0, len(seen))
	for id := range seen {
		out = append(out, id)
	}
	sort.Strings(out)
	return out, nil
}

func preflightZCodeTrash(items []sessions.Managed) error {
	if len(items) == 0 {
		return nil
	}
	if zcodeAppRunning() {
		return errors.New("ZCode is running; quit it before moving sessions to Trash")
	}
	dbPath := ""
	var roots []string
	for _, item := range items {
		path, id, ok := zcodeStore(item)
		if !ok {
			return fmt.Errorf("session %s is not a ZCode database record", item.ID)
		}
		if dbPath == "" {
			dbPath = path
		}
		if path != dbPath {
			return errors.New("ZCode sessions are stored in more than one database")
		}
		roots = append(roots, id)
	}
	info, err := os.Lstat(dbPath)
	if err != nil || !info.Mode().IsRegular() {
		return errors.New("ZCode database is unavailable")
	}
	db, err := sql.Open("sqlite", zcodeDSN(dbPath, "mode=ro&_pragma=busy_timeout(2000)"))
	if err != nil {
		return err
	}
	defer db.Close()
	tree, err := zcodeTree(db, roots)
	if err != nil {
		return err
	}
	placeholders := zcodePlaceholders(len(tree))
	args := zcodeArgs(tree)
	var busy int
	if err := db.QueryRow(`SELECT
		(SELECT COUNT(*) FROM session_runtime_presence WHERE session_id IN (`+placeholders+`)) +
		(SELECT COUNT(*) FROM session_purge WHERE session_id IN (`+placeholders+`))`,
		append(args, args...)...).Scan(&busy); err != nil {
		return err
	}
	if busy != 0 {
		return errors.New("ZCode session is active or already being purged")
	}
	return nil
}

func zcodeTasksIndexPath() string {
	home, err := os.UserHomeDir()
	if err != nil {
		return ""
	}
	return filepath.Join(appdir.ZCodeDataIn(appdir.ZCodeHome(home)), ".zcode", "v2", "tasks-index.sqlite")
}

func sqliteSnapshot(source, destination string) error {
	info, err := os.Lstat(source)
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("%s is not a regular file", source)
	}
	db, err := sql.Open("sqlite", zcodeDSN(source, "mode=ro&_pragma=busy_timeout(5000)"))
	if err != nil {
		return err
	}
	defer db.Close()
	quoted := strings.ReplaceAll(destination, "'", "''")
	_, err = db.Exec("VACUUM INTO '" + quoted + "'")
	return err
}

func (m *manager) backupZCodeSessions(dbPath string, roots, tree []string) (string, error) {
	short := strings.TrimPrefix(roots[0], "sess_")
	if len(short) > 8 {
		short = short[:8]
	}
	prefix := "ZCode Session Backup " + time.Now().Format("2006-01-02 15-04-05") + " " + short + " "
	dir, err := os.MkdirTemp(m.stateDir, prefix+"*")
	if err != nil {
		return "", err
	}
	if err := sqliteSnapshot(dbPath, filepath.Join(dir, "db.sqlite")); err != nil {
		return "", fmt.Errorf("could not back up ZCode database: %w", err)
	}
	tasksPath := zcodeTasksIndexPath()
	tasksCopied := false
	if tasksPath != "" {
		if info, err := os.Lstat(tasksPath); err == nil && info.Mode().IsRegular() {
			if err := sqliteSnapshot(tasksPath, filepath.Join(dir, "tasks-index.sqlite")); err != nil {
				return "", fmt.Errorf("could not back up ZCode task index: %w", err)
			}
			tasksCopied = true
		}
	}
	manifest := map[string]any{
		"created": time.Now().Format(time.RFC3339), "agent": "zcode",
		"requestedRoots": roots, "removedSessionsIncludingChildren": tree,
		"database": dbPath, "tasksIndex": tasksPath, "tasksIndexBackedUp": tasksCopied,
		"restore": "Quit ZCode before replacing db.sqlite or tasks-index.sqlite with these snapshots.",
	}
	data, err := json.MarshalIndent(manifest, "", "  ")
	if err != nil {
		return "", err
	}
	if err := os.WriteFile(filepath.Join(dir, "backup.json"), append(data, '\n'), 0600); err != nil {
		return "", err
	}
	return dir, nil
}

func moveBackupToTrash(path string) error {
	output, err := exec.Command("/usr/bin/trash", path).CombinedOutput()
	if err != nil {
		detail := strings.TrimSpace(string(output))
		if detail != "" {
			return fmt.Errorf("trash failed; ZCode database was not changed: %w (%s)", err, detail)
		}
		return fmt.Errorf("trash failed; ZCode database was not changed: %w", err)
	}
	if _, err := os.Lstat(path); !os.IsNotExist(err) {
		return errors.New("trash reported success but the ZCode backup is still at its original path; database was not changed")
	}
	return nil
}

func zcodeSessionColumns(tx *sql.Tx, ids []string) ([]string, error) {
	rows, err := tx.Query(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
	if err != nil {
		return nil, err
	}
	var tables []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			rows.Close()
			return nil, err
		}
		tables = append(tables, name)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	placeholders := zcodePlaceholders(len(ids))
	args := zcodeArgs(ids)
	var leftovers []string
	for _, table := range tables {
		if table == "session" || table == "session_purge" || table == "sqlite_sequence" {
			continue
		}
		escaped := strings.ReplaceAll(table, `"`, `""`)
		columns, err := tx.Query(`PRAGMA table_info("` + escaped + `")`)
		if err != nil {
			return nil, err
		}
		hasSession := false
		for columns.Next() {
			var cid, notNull, primary int
			var name, kind string
			var fallback sql.NullString
			if err := columns.Scan(&cid, &name, &kind, &notNull, &fallback, &primary); err != nil {
				columns.Close()
				return nil, err
			}
			if name == "session_id" {
				hasSession = true
			}
		}
		err = columns.Err()
		columns.Close()
		if err != nil {
			return nil, err
		}
		if !hasSession {
			continue
		}
		var count int
		if err := tx.QueryRow(`SELECT COUNT(*) FROM "`+escaped+`" WHERE session_id IN (`+placeholders+`)`, args...).Scan(&count); err != nil {
			return nil, err
		}
		if count != 0 {
			leftovers = append(leftovers, fmt.Sprintf("%s=%d", table, count))
		}
	}
	if len(leftovers) != 0 {
		return nil, fmt.Errorf("session-linked rows remain: %s", strings.Join(leftovers, ", "))
	}
	return tables, nil
}

func deleteZCodeSessions(dbPath string, roots []string) ([]string, error) {
	dsn := zcodeDSN(dbPath, "mode=rw&_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)&_txlock=immediate")
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	tx, err := db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var foreignKeys int
	if err := tx.QueryRow(`PRAGMA foreign_keys`).Scan(&foreignKeys); err != nil || foreignKeys != 1 {
		return nil, errors.New("SQLite foreign-key cascades could not be enabled")
	}
	rows, err := tx.Query(`WITH RECURSIVE tree(id) AS (
		SELECT id FROM session WHERE id IN (`+zcodePlaceholders(len(roots))+`)
		UNION
		SELECT s.id FROM session s JOIN tree t ON s.parent_id = t.id
	) SELECT id FROM tree`, zcodeArgs(roots)...)
	if err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		seen[id] = true
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	for _, root := range roots {
		if !seen[root] {
			return nil, fmt.Errorf("ZCode session %s is no longer in its database", root)
		}
	}
	ids := make([]string, 0, len(seen))
	for id := range seen {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	placeholders := zcodePlaceholders(len(ids))
	args := zcodeArgs(ids)

	var active int
	if err := tx.QueryRow(`SELECT COUNT(*) FROM session_runtime_presence WHERE session_id IN (`+placeholders+`)`, args...).Scan(&active); err != nil {
		return nil, err
	}
	if active != 0 {
		return nil, errors.New("ZCode session became active; nothing was removed")
	}
	var purging int
	if err := tx.QueryRow(`SELECT COUNT(*) FROM session_purge WHERE session_id IN (`+placeholders+`)`, args...).Scan(&purging); err != nil {
		return nil, err
	}
	if purging != 0 {
		return nil, errors.New("ZCode is already purging this session; nothing was removed")
	}
	for _, cleanup := range []string{
		`DELETE FROM dwf_run WHERE parent_session_id IN (` + placeholders + `)`,
		`DELETE FROM input_history WHERE session_id IN (` + placeholders + `)`,
		`DELETE FROM dwf_actor WHERE session_id IN (` + placeholders + `)`,
	} {
		if _, err := tx.Exec(cleanup, args...); err != nil {
			return nil, err
		}
	}
	result, err := tx.Exec(`DELETE FROM session WHERE id IN (`+placeholders+`)`, args...)
	if err != nil {
		return nil, err
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return nil, err
	}
	if affected != int64(len(ids)) {
		return nil, fmt.Errorf("ZCode removed %d of %d session rows; transaction was rolled back", affected, len(ids))
	}
	if _, err := zcodeSessionColumns(tx, ids); err != nil {
		return nil, fmt.Errorf("ZCode integrity check refused the change: %w", err)
	}
	constraints, err := tx.Query(`PRAGMA foreign_key_check`)
	if err != nil {
		return nil, err
	}
	violation := constraints.Next()
	checkErr := constraints.Err()
	constraints.Close()
	if checkErr != nil {
		return nil, checkErr
	}
	if violation {
		return nil, errors.New("ZCode foreign-key check failed; transaction was rolled back")
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return ids, nil
}

func markZCodeTasksDeleted(path string, ids []string) error {
	if path == "" || len(ids) == 0 {
		return nil
	}
	if info, err := os.Lstat(path); err != nil || !info.Mode().IsRegular() {
		return nil
	}
	db, err := sql.Open("sqlite", zcodeDSN(path, "mode=rw&_pragma=busy_timeout(5000)&_txlock=immediate"))
	if err != nil {
		return err
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var tableCount int
	if err := tx.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'tasks'`).Scan(&tableCount); err != nil {
		return err
	}
	if tableCount == 0 {
		return nil
	}
	placeholders := zcodePlaceholders(len(ids))
	args := append([]any{time.Now().UnixMilli()}, zcodeArgs(ids)...)
	if _, err := tx.Exec(`UPDATE tasks SET deleted = 1, updated_at = ? WHERE task_id IN (`+placeholders+`)`, args...); err != nil {
		return err
	}
	return tx.Commit()
}

func (m *manager) recordZCodeTrash(backup string, roots, removed []string, indexErr error) {
	receipt := map[string]any{
		"trashedAt": time.Now().Format(time.RFC3339),
		"backup":    filepath.Base(backup),
		"roots":     roots,
		"removed":   removed,
	}
	if indexErr != nil {
		receipt["desktopIndexError"] = indexErr.Error()
	}
	data, err := json.Marshal(receipt)
	if err != nil {
		return
	}
	file, err := os.OpenFile(filepath.Join(m.stateDir, "zcode-trash.jsonl"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
	if err != nil {
		return
	}
	_, _ = file.Write(append(data, '\n'))
	_ = file.Close()
}

func (m *manager) trashZCodeSessions(items []sessions.Managed) error {
	if len(items) == 0 {
		return nil
	}
	if err := preflightZCodeTrash(items); err != nil {
		return err
	}
	dbPath := ""
	var roots []string
	seen := map[string]bool{}
	for _, item := range items {
		path, id, ok := zcodeStore(item)
		if !ok {
			return fmt.Errorf("session %s is not a ZCode database record", item.ID)
		}
		if dbPath == "" {
			dbPath = path
		}
		if path != dbPath {
			return errors.New("ZCode sessions are stored in more than one database")
		}
		if !seen[id] {
			seen[id] = true
			roots = append(roots, id)
		}
	}
	sort.Strings(roots)
	inspect, err := sql.Open("sqlite", zcodeDSN(dbPath, "mode=ro&_pragma=busy_timeout(2000)"))
	if err != nil {
		return err
	}
	tree, err := zcodeTree(inspect, roots)
	inspect.Close()
	if err != nil {
		return err
	}
	backup, err := m.backupZCodeSessions(dbPath, roots, tree)
	if err != nil {
		return err
	}
	if err := moveBackupToTrash(backup); err != nil {
		return err
	}
	removed, err := deleteZCodeSessions(dbPath, roots)
	if err != nil {
		m.recordZCodeTrash(backup, roots, nil, err)
		return fmt.Errorf("%w; the untouched ZCode backup is in the Trash", err)
	}
	indexErr := markZCodeTasksDeleted(zcodeTasksIndexPath(), removed)
	m.recordZCodeTrash(backup, roots, removed, indexErr)
	if indexErr != nil {
		return fmt.Errorf("ZCode sessions were removed, but the desktop task index could not be updated: %w", indexErr)
	}
	return nil
}
