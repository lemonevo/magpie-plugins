package main

import (
	"archive/zip"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

// Reuse the existing account-scoped export protocol, including older SSH
// readers. Only one transcript needs to be in memory at a time.
func (s *sourceRegistry) batchExport(w http.ResponseWriter, r *http.Request, in input) (any, bool, error) {
	if len(in.Keys) == 0 || (in.Format != "md" && in.Format != "json") {
		return nil, false, errors.New("select sessions and an export format")
	}
	desktop := !in.viewer && !in.readOnly && runtime.GOOS == "darwin" && os.Geteuid() != 0
	var output io.Writer = w
	var file *os.File
	var archive *zip.Writer
	var failed strings.Builder
	var count int
	started := false
	seen := map[string]bool{}
	keys := in.Keys
	in.Keys = nil
	in.Op = "export"
	in.readOnly = true
	in.Server = remoteServer{}
	req := r.Clone(r.Context())
	req.URL.Path = "/api/action"
	localGroup := in.Source == ""
	var view managerView
	if localGroup {
		s.manager.ensureFresh(false)
		view = s.manager.snapshot()
		view.readOnly = true
	}
	for _, key := range keys {
		if err := r.Context().Err(); err != nil {
			return nil, started, err
		}
		if seen[key] {
			continue
		}
		seen[key] = true
		q, resolveErr := in.resolve(key)
		if resolveErr != nil {
			return nil, started, resolveErr
		}
		localAccount := q.Source == "" && (q.Account == "" || q.Account == s.current.Name)
		var item struct{ Filename, Content string }
		var data []byte
		var err error
		if localAccount {
			session, e := s.manager.find(view, q.Key)
			err = e
			if err == nil {
				data, err = s.manager.exportData(view, session, in.Format)
				item.Filename = exportName(view, session) + "." + in.Format
			}
		} else {
			result, e := s.route(req, q)
			err = e
			if err == nil {
				if value, ok := result.(json.RawMessage); ok {
					err = json.Unmarshal(value, &item)
				} else {
					err = errors.New("invalid export response")
				}
			}
		}
		if !localAccount && err == nil && (in.Format == "md" && !strings.Contains(item.Content, "\n## ") || in.Format == "json" && strings.Contains(item.Content, `"messages": []`)) {
			err = errors.New("no readable messages")
		}
		if err == nil && item.Filename == "" {
			err = errors.New("missing export filename")
		}
		if err != nil {
			fmt.Fprintf(&failed, "%q: %s\n", key, err)
			continue
		}
		if archive == nil {
			if desktop {
				home, e := os.UserHomeDir()
				if e != nil {
					return nil, false, e
				}
				dir := filepath.Join(home, "Downloads")
				if e = os.MkdirAll(dir, 0700); e != nil {
					return nil, false, e
				}
				file, e = os.CreateTemp(dir, "Magpie-sessions-*.zip")
				if e != nil {
					return nil, false, e
				}
				defer func() {
					if file != nil {
						file.Close()
					}
				}()
				output = file
			} else {
				w.Header().Set("Content-Type", "application/zip")
				w.Header().Set("Content-Disposition", "attachment; filename=Magpie-sessions.zip")
				started = true
			}
			archive = zip.NewWriter(output)
		}
		name := fileName.ReplaceAllString(strings.TrimSuffix(item.Filename, "."+in.Format), "_")
		if len(in.Members) > 0 {
			name = q.Account + "-" + name
		}
		header := &zip.FileHeader{Name: fmt.Sprintf("%04d-%s.%s", count+1, name[:min(len(name), 120)], in.Format), Method: zip.Deflate, Modified: time.Now()}
		entry, e := archive.CreateHeader(header)
		if e == nil {
			if localAccount {
				_, e = entry.Write(data)
			} else {
				_, e = io.WriteString(entry, item.Content)
			}
		}
		if e != nil {
			return nil, started, e
		}
		count++
	}
	if archive == nil {
		return nil, false, errors.New(strings.SplitN(failed.String(), "\n", 2)[0])
	}
	if failed.Len() > 0 {
		report, e := archive.Create("export-errors.txt")
		if e == nil {
			_, e = io.WriteString(report, failed.String())
		}
		if e != nil {
			return nil, started, e
		}
	}
	if err := archive.Close(); err != nil {
		return nil, started, err
	}
	if started {
		return nil, true, nil
	}
	path := file.Name()
	err := file.Close()
	file = nil
	return map[string]any{"path": path, "count": count, "failed": len(seen) - count}, false, err
}
