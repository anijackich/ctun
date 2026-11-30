package app

import (
	"errors"
	"strings"
	"testing"
)

func TestEditLocalServer(t *testing.T) {
	s := newTestService(t, proxyMode, false)
	ps := NewProfileService(s.profiles, s)
	link := "vless://00000000-0000-0000-0000-000000000000@nl.example.com:443?type=ws&security=tls&sni=nl.example.com#NL"
	view, err := ps.Import(link)
	if err != nil {
		t.Fatal(err)
	}
	if text, err := ps.Config(view.ID); err != nil || !strings.HasPrefix(text, "{") || !strings.Contains(text, `"uuid"`) {
		t.Fatalf("config = %q, %v", text, err)
	}

	server, err := ps.Server(view.ID, "NL")
	if err != nil {
		t.Fatal(err)
	}
	server["port"] = float64(8443)
	if err := ps.SaveServer(view.ID, "NL", server); err != nil {
		t.Fatal(err)
	}
	if saved, _ := ps.Server(view.ID, "NL"); saved["port"] != 8443 {
		t.Fatalf("port = %#v", saved["port"])
	}

	server["type"] = "bogus"
	if err := ps.SaveServer(view.ID, "NL", server); err == nil {
		t.Error("an invalid server must be rejected")
	}
	if _, err := ps.Server(view.ID, "missing"); !errors.Is(err, errServerNotFound) {
		t.Errorf("missing server: %v", err)
	}
}

func TestSubscriptionServersAreReadOnly(t *testing.T) {
	s := newTestService(t, proxyMode, true)
	ps := NewProfileService(s.profiles, s)
	id := s.profiles.ActiveID()
	server, err := ps.Server(id, "Germany 🇩🇪")
	if err != nil {
		t.Fatal(err)
	}
	if err := ps.SaveServer(id, "Germany 🇩🇪", server); !errors.Is(err, errReadOnlyServer) {
		t.Fatalf("err = %v", err)
	}
}
