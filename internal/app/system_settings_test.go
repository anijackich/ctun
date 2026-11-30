package app

import (
	"testing"

	"ctun/internal/core"
	"ctun/internal/settings"
)

func TestSystemProxyTarget(t *testing.T) {
	s := newTestService(t, func(st *settings.Settings) {
		st.TunnelMode = settings.TunnelProxy
	}, false)
	if got := s.systemProxyTarget(); got != (proxyTarget{}) {
		t.Fatalf("stopped core → %+v, want off", got)
	}
	s.client, s.creds = new(core.Client), runtimeCreds{port: 7890}
	if got := s.systemProxyTarget(); got != (proxyTarget{port: 7890, bypassLAN: true}) {
		t.Fatalf("running core → %+v", got)
	}
	p := s.routes.Active()
	p.ProxyLAN = true
	if _, err := s.routes.Save(p); err != nil {
		t.Fatal(err)
	}
	if got := s.systemProxyTarget(); got != (proxyTarget{port: 7890}) {
		t.Fatalf("proxied local network → %+v", got)
	}
	if _, err := s.settings.Update(func(st *settings.Settings) { st.TunnelMode = settings.TunnelTUN }); err != nil {
		t.Fatal(err)
	}
	if got := s.systemProxyTarget(); got.port != 0 {
		t.Fatalf("TUN mode → %+v, want off", got)
	}
}
