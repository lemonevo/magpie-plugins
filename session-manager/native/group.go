package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"sort"
	"strings"
	"sync"
)

// A session ID is unique only within its reader. Keep the login and target
// account in every key, including project actions and later pages.
type member struct {
	Source  string `json:"source"`
	Account string `json:"account"`
}

func (m member) prefix() string { return m.Source + "/" + m.Account + "/" }
func (s *sourceRegistry) validateGroup(in input, protected bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	base, exists := s.servers[in.Source]
	if in.Source != "" && (!exists || !protected || !s.protected.Load()) {
		return errors.New("unknown server")
	}
	seen := map[string]bool{}
	for _, m := range in.Members {
		if !accountName.MatchString(m.Account) || seen[m.Account] {
			return errors.New("invalid or duplicate account")
		}
		seen[m.Account] = true
		if in.Source == "" {
			if m.Source != "" || (m.Account != s.current.Name && (!protected || !s.multiUser.Load())) {
				return errors.New("local account unavailable")
			}
		} else {
			peer, ok := s.servers[m.Source]
			if !ok || peer.Port != base.Port || !strings.EqualFold(peer.Host, base.Host) {
				return errors.New("accounts must belong to the same server")
			}
		}
	}
	return nil
}

func (in input) forMember(m member) input {
	in.Source, in.Account = m.Source, m.Account
	in.Members = nil
	in.Key, _ = strings.CutPrefix(in.Key, m.prefix())
	in.Keys = nil
	return in
}

func (in input) resolve(key string) (input, error) {
	if len(in.Members) == 0 {
		in.Key = key
		return in, nil
	}
	for _, m := range in.Members {
		if strings.HasPrefix(key, m.prefix()) {
			in.Key = key
			return in.forMember(m), nil
		}
	}
	return input{}, errors.New("session is outside the selected accounts")
}

func decodeResult[T any](result any, dst *T) error {
	if value, ok := result.(T); ok {
		*dst = value
		return nil
	}
	if raw, ok := result.(json.RawMessage); ok {
		return json.Unmarshal(raw, dst)
	}
	return fmt.Errorf("unexpected reader result %T", result)
}

type selectionItem struct {
	Key        string `json:"key"`
	Trash      bool   `json:"trash"`
	Transcript bool   `json:"transcript"`
}

type selectionResult struct {
	Selection []selectionItem `json:"selection"`
}

type memberPage struct {
	PermanentOnly    bool                   `json:"permanentOnly,omitempty"`
	PermanentUsers   []string               `json:"permanentUsers,omitempty"`
	Rows             []row                  `json:"rows"`
	Selection        []selectionItem        `json:"selection,omitempty"`
	Agents           []agentRow             `json:"agents"`
	Projects         map[string]projectInfo `json:"projects"`
	Total            int                    `json:"total"`
	All              int                    `json:"all"`
	PageSize         int                    `json:"pageSize"`
	ReadOnly         bool                   `json:"readOnly"`
	RemoteTrash      bool                   `json:"remoteTrash"`
	SelectedRevision string                 `json:"selectedRevision"`
	Warning          string                 `json:"warning,omitempty"`
}

func (s *sourceRegistry) memberList(r *http.Request, in input, m member) (memberPage, error) {
	query := in.forMember(m)
	if !strings.HasPrefix(in.Key, m.prefix()) {
		query.Key = ""
	}
	if in.Op == "previews" {
		for _, key := range in.Keys[:min(len(in.Keys), 6)] {
			if raw, ok := strings.CutPrefix(key, m.prefix()); ok {
				query.Keys = append(query.Keys, raw)
			}
		}
		if len(query.Keys) == 0 {
			return memberPage{}, nil
		}
	}
	// Advance each reader only by entries consumed by the merged timeline.
	if in.Op == "stream" {
		query.Offset = max(0, in.MemberOffsets[m.Account])
		query.MemberOffsets = nil
	}
	var first memberPage
	for page := 0; ; page++ {
		if err := r.Context().Err(); err != nil {
			return memberPage{}, err
		}
		query.Page = page
		result, err := s.route(r, query)
		if err != nil {
			return memberPage{}, err
		}
		if selection, ok := result.(selectionResult); ok {
			return memberPage{Selection: selection.Selection}, nil
		}
		var next memberPage
		if err = decodeResult(result, &next); err != nil {
			return memberPage{}, err
		}
		if page == 0 {
			first = next
		} else {
			first.Rows = append(first.Rows, next.Rows...)
		}
		if in.Op == "previews" {
			break
		}
		if in.Op == "stream" {
			if first.PageSize == streamSize {
				break
			}
			// Legacy readers ignore offsets. Only continue through the requested window.
			start := min(query.Offset, max(0, first.Total))
			end := start + min(streamSize, max(0, first.Total-start))
			if len(first.Rows) >= end || len(next.Rows) == 0 {
				first.Rows = first.Rows[min(start, len(first.Rows)):min(end, len(first.Rows))]
				break
			}
			query.Refresh = false
			continue
		}
		// Older readers ignore the selection operation and return normal pages.
		if next.Selection != nil || len(next.Rows) == 0 || len(first.Rows) >= first.Total || (in.Op != "selection" && page >= in.Page) {
			break
		}
		query.Refresh = false
	}
	return first, nil
}

func (s *sourceRegistry) groupList(r *http.Request, in input) (any, error) {
	pages := make([]memberPage, len(in.Members))
	errs := make([]error, len(pages))
	var wg sync.WaitGroup
	slots := make(chan struct{}, 4)
	for i, m := range in.Members {
		select {
		case slots <- struct{}{}:
		case <-r.Context().Done():
			wg.Wait()
			return nil, r.Context().Err()
		}
		wg.Add(1)
		go func() { defer wg.Done(); defer func() { <-slots }(); pages[i], errs[i] = s.memberList(r, in, m) }()
	}
	wg.Wait()
	rows := []row{}
	agents := []agentRow{}
	index := map[string]int{}
	projects := map[string]projectInfo{}
	total, all := 0, 0
	revision := ""
	writable := false
	var failures, permanentUsers []string
	selection := []selectionItem{}
	for i, p := range pages {
		m := in.Members[i]
		if errs[i] != nil {
			failures = append(failures, m.Account)
			continue
		}
		prefix := m.prefix()
		if in.Op == "selection" {
			for _, item := range p.Selection {
				selection = append(selection, selectionItem{prefix + item.Key, item.Trash, item.Transcript})
			}
			for _, item := range p.Rows {
				if item.Trash || item.Transcript {
					selection = append(selection, selectionItem{prefix + item.Key, item.Trash, item.Transcript})
				}
			}
			continue
		}
		if p.SelectedRevision != "" {
			revision = p.SelectedRevision
		}
		total += p.Total
		all += p.All
		if p.PermanentOnly {
			permanentUsers = append(permanentUsers, m.Account)
		}
		writable = writable || !p.ReadOnly || p.RemoteTrash
		for _, item := range p.Rows {
			item.Key = prefix + item.Key
			item.Owner = m.Account
			rows = append(rows, item)
		}
		for _, a := range p.Agents {
			if j, ok := index[a.ID]; ok {
				b := &agents[j]
				b.Count += a.Count
				b.Installed = b.Installed || a.Installed
				b.Allowed = b.Allowed || a.Allowed
				b.Reader = b.Reader || a.Reader
			} else {
				index[a.ID] = len(agents)
				agents = append(agents, a)
			}
		}
		for path, info := range p.Projects {
			combined := projects[path]
			combined.Total += info.Total
			combined.Deletable += info.Deletable
			for _, key := range info.Keys {
				combined.Keys = append(combined.Keys, prefix+key)
			}
			projects[path] = combined
		}
	}
	warning := ""
	if len(failures) > 0 {
		warning = "无法读取以下用户的会话：" + strings.Join(failures, "、")
		if len(failures) == len(pages) || in.Op == "selection" {
			return nil, errors.New(warning)
		}
	}
	if in.Op == "selection" {
		return selectionResult{selection}, nil
	}
	sort.Slice(rows, func(i, j int) bool {
		a, b := rows[i], rows[j]
		if in.Grouped && a.Cwd != b.Cwd {
			return a.Cwd < b.Cwd
		}
		if a.Updated != nil && b.Updated != nil && !a.Updated.Equal(*b.Updated) {
			return a.Updated.After(*b.Updated)
		}
		if (a.Updated == nil) != (b.Updated == nil) {
			return b.Updated == nil
		}
		return a.Key < b.Key
	})
	size := pageSize
	if in.Op == "stream" {
		size = streamSize
		in.Page = 0
	}
	start := max(0, min(in.Page, len(rows)/size)) * size
	return memberPage{PermanentUsers: permanentUsers, Rows: rows[start:min(start+size, len(rows))], Projects: projects, Agents: agents, Total: total, All: all, PageSize: size, SelectedRevision: revision, Warning: warning, ReadOnly: !writable, RemoteTrash: in.Source != "" && writable}, nil
}

func (s *sourceRegistry) groupRoute(r *http.Request, in input) (any, error) {
	switch r.URL.Path {
	case "/api/list":
		return s.groupList(r, in)
	case "/api/detail":
		q, err := in.resolve(in.Key)
		if err != nil {
			return nil, err
		}
		raw, err := s.route(r, q)
		if err != nil {
			return nil, err
		}
		var d detail
		if err = decodeResult(raw, &d); err != nil {
			return nil, err
		}
		d.Session.Owner = q.Account
		d.Session.Key = in.Key
		return d, nil
	case "/api/action":
		if in.Op != "trash" && in.Op != "deletePermanent" {
			q, err := in.resolve(in.Key)
			if err != nil {
				return nil, err
			}
			return s.route(r, q)
		}
		if in.readOnly || in.viewer || len(in.Keys) == 0 {
			return nil, errors.New("invalid trash request")
		}
		byUser := map[string][]string{}
		for _, key := range in.Keys {
			q, err := in.resolve(key)
			if err != nil {
				return nil, err
			}
			if q.Source == "" && q.Account != s.current.Name {
				return nil, errors.New("other local users are read-only")
			}
			byUser[q.Account] = append(byUser[q.Account], q.Key)
		}
		moved := 0
		for _, m := range in.Members {
			keys := byUser[m.Account]
			if len(keys) == 0 {
				continue
			}
			q := in.forMember(m)
			q.Keys = keys
			if in.Op == "deletePermanent" && !slices.Contains(in.PermanentUsers, m.Account) {
				q.Op = "trash"
			}
			if _, err := s.route(r, q); err != nil {
				return nil, fmt.Errorf("已处理 %d 项，用户 %s 操作失败：%w", moved, m.Account, err)
			}
			moved += len(keys)
		}
		return map[string]string{}, nil
	}
	return nil, errors.New("invalid group request")
}
