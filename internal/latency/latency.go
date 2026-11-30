package latency

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/metacubex/mihomo/adapter"
	"github.com/metacubex/mihomo/component/dialer"
	"github.com/metacubex/mihomo/component/resolver"
	C "github.com/metacubex/mihomo/constant"
	"github.com/metacubex/mihomo/dns"

	"ctun/internal/config"
)

type Tester func(ctx context.Context, name string) (int, error)

type Limits struct {
	Timeout     time.Duration
	Concurrency int
}

func Run(ctx context.Context, names []string, test Tester, limits Limits, report func(name string, delay int)) {
	sem := make(chan struct{}, max(1, limits.Concurrency))
	var wg sync.WaitGroup
	for _, name := range names {
		select {
		case sem <- struct{}{}:
		case <-ctx.Done():
			return
		}
		wg.Add(1)
		go func() {
			defer func() { <-sem; wg.Done() }()
			testCtx, cancel := context.WithTimeout(ctx, limits.Timeout)
			defer cancel()
			delay, err := test(testCtx, name)
			if err != nil {
				delay = 0
			}
			report(name, delay)
		}()
	}
	wg.Wait()
}

var (
	dnsMu        sync.Mutex
	installedDNS string
)

func useServerDNS(nameservers []string) {
	dnsMu.Lock()
	defer dnsMu.Unlock()
	key := strings.Join(nameservers, "\n")
	if key == installedDNS {
		return
	}
	installedDNS = key
	servers := make([]dns.NameServer, 0, len(nameservers))
	for _, raw := range nameservers {
		if ns, err := config.ParseNameserver(raw); err == nil {
			servers = append(servers, mihomoNameserver(ns))
		}
	}
	r := dns.NewResolver(dns.Config{Main: servers})
	resolver.DefaultResolver = r
	resolver.ProxyServerHostResolver = r.Resolver
	resolver.DirectHostResolver = r.Resolver
}

func mihomoNameserver(ns config.Nameserver) dns.NameServer {
	addr := ns.Addr.String()
	switch ns.Scheme {
	case "udp":
		return dns.NameServer{Addr: addr}
	case "https":
		return dns.NameServer{Net: "https", Addr: (&url.URL{Scheme: "https", Host: addr, Path: ns.Path}).String()}
	default:
		return dns.NameServer{Net: ns.Scheme, Addr: addr}
	}
}

// bindPhysical pins in-process dials to the physical uplink. With TUN on, the app's own
// traffic would otherwise enter our tunnel and measure servers through the current one.
func bindPhysical() {
	dialer.DefaultInterface.Store(physicalInterface())
}

func physicalInterface() string {
	ifaces, err := net.Interfaces()
	if err != nil {
		return ""
	}
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&(net.FlagLoopback|net.FlagPointToPoint) != 0 {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			if ipnet, ok := addr.(*net.IPNet); ok && ipnet.IP.To4() != nil && !ipnet.IP.IsLinkLocalUnicast() {
				return iface.Name
			}
		}
	}
	return ""
}

const maxDrainBytes = 64 << 10

type Method string

const (
	Head Method = "head"
	Get  Method = "get"
	TCP  Method = "tcp"
	ICMP Method = "icmp"
)

type Probe struct {
	Method Method
	URL    string
	// Unified times a second request on the already open connection, leaving out the handshakes.
	Unified bool
}

func Direct(proxies []map[string]any, nameservers []string, probe Probe) Tester {
	useServerDNS(nameservers)
	bindPhysical()
	outbounds := make(map[string]C.Proxy, len(proxies))
	for _, mapping := range proxies {
		name, _ := mapping["name"].(string)
		if p, err := adapter.ParseProxy(mapping); err == nil && name != "" {
			outbounds[name] = p
		}
	}
	return func(ctx context.Context, name string) (int, error) {
		p, ok := outbounds[name]
		if !ok {
			return 0, fmt.Errorf("latency: no proxy %q", name)
		}
		var (
			elapsed time.Duration
			err     error
		)
		switch probe.Method {
		case TCP:
			elapsed, err = tcpDelay(ctx, p.Addr())
		case ICMP:
			elapsed, err = icmpDelay(ctx, p.Addr())
		case Get:
			elapsed, err = requestDelay(ctx, p, http.MethodGet, probe)
		default:
			elapsed, err = requestDelay(ctx, p, http.MethodHead, probe)
		}
		if err != nil {
			return 0, fmt.Errorf("latency: %s: %w", name, err)
		}
		return max(1, int(elapsed.Milliseconds())), nil
	}
}

func requestDelay(ctx context.Context, p C.Proxy, method string, probe Probe) (time.Duration, error) {
	u, err := url.Parse(probe.URL)
	if err != nil {
		return 0, fmt.Errorf("test url: %w", err)
	}
	port := u.Port()
	if port == "" {
		port = map[string]string{"http": "80", "https": "443"}[u.Scheme]
	}
	var target C.Metadata
	if err := target.SetRemoteAddress(net.JoinHostPort(u.Hostname(), port)); err != nil {
		return 0, fmt.Errorf("test url: %w", err)
	}
	start := time.Now()
	conn, err := p.DialContext(ctx, &target)
	if err != nil {
		return 0, fmt.Errorf("connect: %w", err)
	}
	defer conn.Close()
	transport := &http.Transport{
		DialContext: func(context.Context, string, string) (net.Conn, error) { return conn, nil },
	}
	defer transport.CloseIdleConnections()
	client := http.Client{
		Transport:     transport,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	send := func() error {
		req, err := http.NewRequestWithContext(ctx, method, probe.URL, nil)
		if err != nil {
			return fmt.Errorf("test url: %w", err)
		}
		resp, err := client.Do(req)
		if err != nil {
			return fmt.Errorf("request: %w", err)
		}
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, maxDrainBytes))
		_ = resp.Body.Close()
		return nil
	}
	if err := send(); err != nil {
		return 0, err
	}
	elapsed := time.Since(start)
	if probe.Unified {
		again := time.Now()
		if send() == nil {
			elapsed = time.Since(again)
		}
	}
	return elapsed, nil
}

func resolveServer(ctx context.Context, addr string) (netip.Addr, string, error) {
	host, port, err := net.SplitHostPort(addr)
	if err != nil {
		return netip.Addr{}, "", fmt.Errorf("server address: %w", err)
	}
	ip, err := resolver.ResolveIPWithResolver(ctx, host, resolver.ProxyServerHostResolver)
	if err != nil {
		return netip.Addr{}, "", fmt.Errorf("resolve %s: %w", host, err)
	}
	return ip, port, nil
}

func tcpDelay(ctx context.Context, addr string) (time.Duration, error) {
	ip, port, err := resolveServer(ctx, addr)
	if err != nil {
		return 0, err
	}
	start := time.Now()
	conn, err := dialer.DialContext(ctx, "tcp", net.JoinHostPort(ip.String(), port))
	if err != nil {
		return 0, fmt.Errorf("connect: %w", err)
	}
	elapsed := time.Since(start)
	_ = conn.Close()
	return elapsed, nil
}
