package profile

import (
	"encoding/json"
	"fmt"

	"go.yaml.in/yaml/v3"

	"ctun/internal/config"
)

func document(p *config.Profile) clashDocument {
	return clashDocument{
		Proxies:        p.Proxies,
		ProxyGroups:    p.ProxyGroups,
		ProxyProviders: p.ProxyProviders,
		RuleProviders:  p.RuleProviders,
		Rules:          p.Rules,
	}
}

func Encode(p *config.Profile) ([]byte, error) {
	out, err := yaml.Marshal(document(p))
	if err != nil {
		return nil, fmt.Errorf("profile: encode config: %w", err)
	}
	return out, nil
}

func EncodeJSON(p *config.Profile) ([]byte, error) {
	out, err := json.MarshalIndent(document(p), "", "  ")
	if err != nil {
		return nil, fmt.Errorf("profile: encode config: %w", err)
	}
	return out, nil
}
