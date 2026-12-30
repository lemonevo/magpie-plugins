package main

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"fmt"
	"math/bits"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/yetone/magpie/internal/sessions"
	"golang.org/x/sys/unix"
)

// One index per reader account. FTS stores sets of hashed Unicode n-grams,
// never message text or positions. A hit is only a candidate: always verify
// against ManagerParts so collisions, token order and scope cannot add results.
type searchIndex struct {
	mu             sync.Mutex
	running, dirty bool
}

func indexKey(s sessions.Managed) string {
	h := sha256.Sum256([]byte(keyOf(s)))
	return string(h[:16])
}

// Restrict negative filtering to readers whose entire input is a single file.
// In particular, a branch may also change when its parent is edited.
func indexRevision(s sessions.Managed) string {
	if s.BranchOf != "" || s.Path == "" || !s.Transcript {
		return ""
	}
	switch s.Agent {
	case "claude", "codex", "pi", "raft", "cindy", "stepcode", "omp":
	default:
		return ""
	}
	var st unix.Stat_t
	if unix.Stat(s.Path, &st) != nil || st.Mode&unix.S_IFMT != unix.S_IFREG {
		return ""
	}
	h := sha256.Sum256([]byte(fmt.Sprintf("%s:%d:%d:%d:%d:%d", s.Path, st.Dev, st.Ino, st.Size, st.Mtim.Nano(), st.Ctim.Nano())))
	return string(h[:16])
}

type gramSet [1024]uint64

// Use the same Unicode case conversion for indexing and verification.
// Keep single characters separate so one-character Chinese searches work.
func grams(text string, emit func(uint16) bool) {
	var a, b uint32
	n := 0
	for _, r := range text {
		c := uint32(unicode.ToLower(r))
		if !emit(uint16(c % 4096)) {
			return
		}
		if n > 0 && !emit(uint16(4096+(b*16777619^c*2654435761)%24576)) {
			return
		}
		// Bigram matches are already selective in multilingual text. Only
		// spend space on trigrams for small-alphabet ASCII identifiers.
		if n > 1 && (a|b|c) < 128 && !emit(uint16(28672+((a*16777619^b)*16777619^c*2654435761)%36864)) {
			return
		}
		a, b = b, c
		n++
	}
}

func gramToken(dst []byte, g uint16) []byte {
	const hex = "0123456789abcdef"
	return append(dst, hex[g>>12], hex[g>>8&15], hex[g>>4&15], hex[g&15])
}

func indexTerms(s sessions.Managed) (string, error) {
	var set gramSet
	err := sessions.ManagerParts(s.Session, func(p sessions.Part) bool {
		grams(p.Text, func(g uint16) bool { set[g/64] |= 1 << (g % 64); return true })
		return true
	})
	if err != nil {
		return "", err
	}
	n := 0
	for _, word := range set {
		n += bits.OnesCount64(word)
	}
	buf := make([]byte, 0, 5*n)
	for i, v := range set {
		for ; v != 0; v &= v - 1 {
			buf = append(gramToken(buf, uint16(i*64+bits.TrailingZeros64(v))), ' ')
		}
	}
	return string(buf), nil
}

func indexQuery(q string) string {
	var terms []string
	seen := make(map[uint16]bool, 24)
	grams(q, func(g uint16) bool {
		if !seen[g] {
			seen[g] = true
			terms = append(terms, string(gramToken(nil, g)))
		}
		return len(terms) < 24
	})
	return strings.Join(terms, " AND ")
}

func (m *manager) openIndex(create bool) (*sql.DB, error) {
	dir := filepath.Join(m.stateDir, "search-v1")
	if create {
		if err := os.MkdirAll(dir, 0700); err != nil {
			return nil, err
		}
	}
	path := filepath.Join(dir, "terms.sqlite")
	if dirInfo, err := os.Lstat(dir); err != nil || !dirInfo.IsDir() || dirInfo.Mode().Perm()&0077 != 0 {
		return nil, os.ErrPermission
	}
	if create {
		f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err == nil {
			f.Close()
		} else if !os.IsExist(err) {
			return nil, err
		}
	}
	info, err := os.Lstat(path)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() || info.Mode().Perm()&0077 != 0 {
		return nil, os.ErrPermission
	}
	u := url.URL{Scheme: "file", Path: path}
	mode := "ro"
	if create {
		mode = "rw"
	}
	u.RawQuery = "mode=" + mode + "&_pragma=busy_timeout(100)&_pragma=cache_size(-1024)&_pragma=mmap_size(0)"
	db, err := sql.Open("sqlite", u.String())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if create {
		_, err = db.Exec(`PRAGMA page_size=4096;
   PRAGMA max_page_count=8192;
   CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY,k BLOB UNIQUE NOT NULL,rev BLOB NOT NULL);
   CREATE VIRTUAL TABLE IF NOT EXISTS terms USING fts5(grams,content='',contentless_delete=1,detail=none,tokenize='ascii');`)
		if err != nil {
			db.Close()
			return nil, err
		}
	}
	return db, nil
}

// Only a complete successful query may exclude files. Missing, busy, stale,
// read-only or unsupported indexes leave the original full scan intact.
func (m *manager) exclusions(ctx context.Context, q string) map[string]string {
	expr := indexQuery(q)
	if expr == "" {
		return nil
	}
	db, err := m.openIndex(false)
	if err != nil {
		return nil
	}
	defer db.Close()
	rows, err := db.QueryContext(ctx, `SELECT k,rev FROM docs WHERE id NOT IN (SELECT rowid FROM terms WHERE terms MATCH ?)`, expr)
	if err != nil {
		return nil
	}
	defer rows.Close()
	skip := make(map[string]string)
	for rows.Next() {
		var key, rev string
		if rows.Scan(&key, &rev) != nil {
			return nil
		}
		skip[key] = rev
	}
	if rows.Err() != nil {
		return nil
	}
	return skip
}

func (m *manager) scheduleIndex() {
	x := &m.index
	x.mu.Lock()
	defer x.mu.Unlock()
	if x.running {
		x.dirty = true
		return
	}
	x.running = true
	go func() {
		for {
			time.Sleep(750 * time.Millisecond)
			x.mu.Lock()
			x.dirty = false
			x.mu.Unlock()
			m.syncIndex()
			x.mu.Lock()
			if !x.dirty {
				x.running = false
				x.mu.Unlock()
				return
			}
			x.mu.Unlock()
		}
	}()
}

func (m *manager) syncIndex() {
	v := m.snapshot()
	db, err := m.openIndex(true)
	if err != nil {
		return
	}
	defer db.Close()
	rows, err := db.Query("SELECT k,rev FROM docs")
	if err != nil {
		return
	}
	known := map[string]string{}
	for rows.Next() {
		var k, rev string
		if rows.Scan(&k, &rev) != nil {
			rows.Close()
			return
		}
		known[k] = rev
	}
	if rows.Err() != nil || rows.Close() != nil {
		return
	}
	// Drop obsolete keys first. Changed documents are replaced in one
	// transaction, so a partial read never publishes an incomplete posting.
	pending := make([]*sessions.Managed, 0)
	for _, item := range v.byTime {
		k := indexKey(*item)
		rev := indexRevision(*item)
		if rev == "" {
			continue
		}
		if known[k] != rev {
			pending = append(pending, item)
		}
		delete(known, k)
	}
	for key := range known {
		if replaceTerms(db, key, "", "") != nil {
			return
		}
	}
	var free unix.Statfs_t
	if unix.Statfs(m.stateDir, &free) == nil && uint64(free.Bavail)*uint64(free.Bsize) < 64<<20 {
		return
	}
	var pages, unused int
	if db.QueryRow("PRAGMA page_count").Scan(&pages) != nil || db.QueryRow("PRAGMA freelist_count").Scan(&unused) != nil || pages-unused >= 8128 {
		return
	}
	for _, item := range pending {
		key := indexKey(*item)
		rev := indexRevision(*item)
		if rev == "" {
			continue
		}
		terms, err := indexTerms(*item)
		if err != nil || indexRevision(*item) != rev {
			continue
		}
		if replaceTerms(db, key, rev, terms) != nil {
			return
		}
		time.Sleep(8 * time.Millisecond)
	}
}

// Keep the file revision and FTS postings atomic across crashes and workers.
func replaceTerms(db *sql.DB, key, rev, terms string) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("DELETE FROM terms WHERE rowid=(SELECT id FROM docs WHERE k=?)", []byte(key)); err != nil {
		return err
	}
	if _, err = tx.Exec("DELETE FROM docs WHERE k=?", []byte(key)); err != nil {
		return err
	}
	if rev != "" {
		res, err := tx.Exec("INSERT INTO docs(k,rev) VALUES(?,?)", []byte(key), []byte(rev))
		if err != nil {
			return err
		}
		id, err := res.LastInsertId()
		if err != nil {
			return err
		}
		if _, err = tx.Exec("INSERT INTO terms(rowid,grams) VALUES(?,?)", id, terms); err != nil {
			return err
		}
	}
	return tx.Commit()
}
