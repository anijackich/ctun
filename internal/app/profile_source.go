package app

import (
	"fmt"
	"math"
	"slices"

	"github.com/metacubex/mihomo/adapter"

	"ctun/internal/profile"
)

func (s *ProfileService) Config(id string) (string, error) {
	layer, err := s.store.Layer(id)
	if err != nil {
		return "", err
	}
	text, err := profile.EncodeJSON(layer)
	return string(text), err
}

func (s *ProfileService) Server(id, name string) (map[string]any, error) {
	layer, err := s.store.Layer(id)
	if err != nil {
		return nil, err
	}
	i := slices.IndexFunc(layer.Proxies, func(p map[string]any) bool { return p["name"] == name })
	if i < 0 {
		return nil, errServerNotFound
	}
	return layer.Proxies[i], nil
}

func (s *ProfileService) SaveServer(id, name string, server map[string]any) error {
	p, err := s.store.Get(id)
	if err != nil {
		return err
	}
	if p.URL != "" {
		return errReadOnlyServer
	}
	layer, err := s.store.Layer(id)
	if err != nil {
		return err
	}
	i := slices.IndexFunc(layer.Proxies, func(p map[string]any) bool { return p["name"] == name })
	if i < 0 {
		return errServerNotFound
	}
	server = wholeNumbers(server).(map[string]any)
	server["name"] = name
	if _, err := adapter.ParseProxy(server); err != nil {
		return fmt.Errorf("invalid server: %w", err)
	}
	layer.Proxies[i] = server
	body, err := profile.Encode(layer)
	if err != nil {
		return err
	}
	if err := s.store.Put(p, body); err != nil {
		return err
	}
	s.changed()
	if id == s.store.ActiveID() {
		return s.core.reload()
	}
	return nil
}

// wholeNumbers turns JSON's float64 back into ints, as YAML configs and mihomo expect for ports and the like.
func wholeNumbers(v any) any {
	switch v := v.(type) {
	case float64:
		if v == math.Trunc(v) {
			return int(v)
		}
	case map[string]any:
		for k, item := range v {
			v[k] = wholeNumbers(item)
		}
	case []any:
		for i, item := range v {
			v[i] = wholeNumbers(item)
		}
	}
	return v
}
