package app

import (
	"context"
	"log/slog"
	"time"

	"ctun/internal/config"
	"ctun/internal/latency"
)

const latencyBudget = 2 * time.Minute

func (s *ProfileService) TestLatency(id, group string) ([]GroupView, error) {
	layer, err := s.store.Layer(id)
	if err != nil {
		return nil, err
	}
	s.measure(context.Background(), id, layer, groupServers(layer, group))
	s.autoAfterManualTest(id, layer)
	return s.Groups(id)
}

func (s *ProfileService) testActive() {
	if client, _ := s.core.running(); client == nil {
		return
	}
	id := s.store.ActiveID()
	layer, err := s.store.Layer(id)
	if err != nil {
		return
	}
	groups, err := s.Groups(id)
	if err != nil {
		return
	}
	_, server := activeServer(groups)
	if !proxyNames(layer)[server.Name] {
		return
	}
	slog.Info("testing the active server", "server", server.Name)
	s.measure(context.Background(), id, layer, []string{server.Name})
}

func (s *ProfileService) measure(ctx context.Context, id string, layer *config.Profile, names []string) {
	opts := s.core.settings.Get()
	test := latency.Direct(layer.Proxies, opts.DNS.Servers, latency.Probe{
		Method:  latency.Method(opts.Latency.Method),
		URL:     opts.Latency.URL,
		Unified: opts.Latency.Unified,
	})
	ctx, cancel := context.WithTimeout(ctx, latencyBudget)
	defer cancel()
	limits := latency.Limits{
		Timeout:     time.Duration(opts.Latency.TimeoutMs) * time.Millisecond,
		Concurrency: opts.Latency.Concurrency,
	}
	latency.Run(ctx, names, test, limits, func(name string, delay int) {
		s.delaysMu.Lock()
		if s.delays[id] == nil {
			s.delays[id] = map[string]int{}
		}
		s.delays[id][name] = delay
		s.delaysMu.Unlock()
		emit(EventLatency, LatencyEvent{ProfileID: id, Name: name, Delay: delay})
	})
}

func groupServers(layer *config.Profile, group string) []string {
	known := proxyNames(layer)
	var names []string
	for _, g := range config.Groups(layer) {
		if g.Name != group {
			continue
		}
		for _, name := range g.Proxies {
			if known[name] {
				names = append(names, name)
			}
		}
	}
	return names
}

func proxyNames(layer *config.Profile) map[string]bool {
	names := make(map[string]bool, len(layer.Proxies))
	for _, proxy := range layer.Proxies {
		if name, ok := proxy["name"].(string); ok {
			names[name] = true
		}
	}
	return names
}
