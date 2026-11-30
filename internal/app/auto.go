package app

import (
	"context"
	"log/slog"
	"maps"
	"time"

	"ctun/internal/config"
)

func (s *ProfileService) usesAuto(id string) bool {
	p, err := s.store.Get(id)
	if err != nil {
		return false
	}
	layer, err := s.store.Layer(id)
	if err != nil || config.AutoServers(layer) == nil {
		return false
	}
	selected := p.Selected[config.MainGroup(layer)]
	return selected == "" || selected == config.AutoGroup
}

func (s *ProfileService) autoServer(id string) string {
	s.autoMu.Lock()
	defer s.autoMu.Unlock()
	return s.autoPicks[id]
}

func (s *ProfileService) pickAuto(ctx context.Context, id string, keep bool) (string, error) {
	layer, err := s.store.Layer(id)
	if err != nil {
		return "", err
	}
	s.measure(ctx, id, layer, config.AutoServers(layer))
	return s.chooseAuto(id, config.AutoServers(layer), keep)
}

// With keep, the current pick stays unless another server is clearly faster, so near-equal servers do not trade places.
func (s *ProfileService) chooseAuto(id string, servers []string, keep bool) (string, error) {
	s.delaysMu.Lock()
	delays := maps.Clone(s.delays[id])
	s.delaysMu.Unlock()

	s.autoMu.Lock()
	defer s.autoMu.Unlock()
	s.autoTested = time.Now()
	best := fastest(servers, delays)
	if best == "" {
		return "", errNoServer
	}
	current := s.autoPicks[id]
	ratio := 1 - float64(s.core.settings.Get().AutoSwitchPercent)/100
	if keep && delays[current] > 0 && float64(delays[best]) >= float64(delays[current])*ratio {
		return current, nil
	}
	if best != current {
		slog.Info("auto server picked", "server", best, "delay", delays[best])
	}
	s.autoPicks[id] = best
	return best, nil
}

func (s *ProfileService) prepareStart(ctx context.Context) error {
	id := s.store.ActiveID()
	if !s.usesAuto(id) {
		return nil
	}
	_, err := s.pickAuto(ctx, id, false)
	return err
}

func (s *ProfileService) autoRetest(ctx context.Context) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		interval := time.Duration(s.core.settings.Get().AutoInterval) * time.Second
		client, _ := s.core.running()
		s.autoMu.Lock()
		due := interval > 0 && time.Since(s.autoTested) >= interval
		s.autoMu.Unlock()
		id := s.store.ActiveID()
		if client == nil || !due || !s.usesAuto(id) {
			continue
		}
		before := s.autoServer(id)
		server, err := s.pickAuto(ctx, id, true)
		s.applyAuto(ctx, id, before, server, err)
	}
}

func (s *ProfileService) applyAuto(ctx context.Context, id, before, server string, err error) {
	client, _ := s.core.running()
	if err != nil || server == before || client == nil {
		return
	}
	if err := client.SelectProxy(ctx, config.AutoGroup, server); err != nil {
		slog.Warn("switch auto server", "err", err)
		return
	}
	s.changed()
}

func (s *ProfileService) autoAfterManualTest(id string, layer *config.Profile) {
	if client, _ := s.core.running(); client == nil || id != s.store.ActiveID() || !s.usesAuto(id) {
		return
	}
	before := s.autoServer(id)
	server, err := s.chooseAuto(id, config.AutoServers(layer), false)
	ctx, cancel := context.WithTimeout(context.Background(), apiTimeout)
	defer cancel()
	s.applyAuto(ctx, id, before, server, err)
}
