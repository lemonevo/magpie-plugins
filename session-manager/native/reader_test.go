package main

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestManagementBoundary(t *testing.T) {
	const addr = "127.0.0.1:48237"
	svc := serviceController{token: "fixture", sources: &sourceRegistry{}}
	handler := svc.handler(addr, true, false)
	for _, tc := range []struct {
		host, token, origin string
		want                int
	}{
		{addr, "", "", 403}, {"wrong.invalid", "fixture", "", 403}, {addr, "fixture", "https://wrong.invalid", 403}, {addr, "fixture", "", 400},
	} {
		r := httptest.NewRequest("POST", "http://"+tc.host+"/api/action", strings.NewReader(`{"op":"nativeTitle","title":"example"}`))
		r.Header.Set("X-Session-Token", tc.token)
		r.Header.Set("Origin", tc.origin)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != tc.want {
			t.Errorf("status %d, want %d", w.Code, tc.want)
		}
	}
}

func TestPreviewDoesNotReadOrganizer(t *testing.T) {
	// An invalid state directory would make a catalog read fail.
	m := &manager{stateDir: "/dev/null", scanned: time.Now()}
	registry := sourceRegistry{manager: m}
	r := httptest.NewRequest("POST", "/api/list", nil)
	if _, err := registry.route(r, input{Op: "previews"}); err != nil {
		t.Fatal(err)
	}
	if _, err := registry.route(r, input{}); err == nil {
		t.Fatal("regular list ignored catalog error")
	}
}

func TestGroupKeyIsolation(t *testing.T) {
	query := input{Members: []member{{Source: "host", Account: "alpha"}, {Source: "host", Account: "beta"}}}
	for _, m := range query.Members {
		q, err := query.resolve(m.prefix() + "same")
		if err != nil || q.Key != "same" || q.Account != m.Account || q.Source != m.Source {
			t.Fatal("wrong session owner")
		}
	}
	if _, err := query.resolve("another/alpha/same"); err == nil {
		t.Fatal("accepted unrelated source")
	}
}

func TestReaderUpgrade(t *testing.T) {
	for _, tc := range []struct {
		user, path   string
		old, private bool
	}{
		{"alice", "/home/alice" + legacyPrivate + "-v033-title", true, true},
		{"root", remoteHelper + "-v033-title", true, false},
		{"alice", "/home/alice" + privateReaderSuffix, false, true},
		{"alice", "/opt/custom/reader", false, false},
	} {
		s := remoteServer{User: tc.user, Binary: tc.path}
		if s.oldReader() != tc.old || s.privateReader() != tc.private {
			t.Errorf("unexpected reader classification for %s", tc.path)
		}
	}
}
