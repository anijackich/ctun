//go:build darwin || linux

package latency

import (
	"context"
	"errors"
	"fmt"
	"math/rand/v2"
	"net"
	"os"
	"syscall"
	"time"

	"golang.org/x/net/icmp"
	"golang.org/x/net/ipv4"
)

func icmpDelay(ctx context.Context, addr string) (time.Duration, error) {
	ip, _, err := resolveServer(ctx, addr)
	if err != nil {
		return 0, err
	}
	if ip = ip.Unmap(); !ip.Is4() {
		return 0, errors.New("ICMP ping needs an IPv4 server address")
	}
	conn, err := icmpSocket()
	if err != nil {
		return 0, err
	}
	defer conn.Close()
	if deadline, ok := ctx.Deadline(); ok {
		_ = conn.SetDeadline(deadline)
	}

	seq := rand.N(1 << 16)
	request, err := (&icmp.Message{
		Type: ipv4.ICMPTypeEcho,
		Body: &icmp.Echo{ID: os.Getpid() & 0xffff, Seq: seq, Data: []byte("ctun")},
	}).Marshal(nil)
	if err != nil {
		return 0, fmt.Errorf("ping: %w", err)
	}
	dst := &net.UDPAddr{IP: ip.AsSlice()}
	start := time.Now()
	if _, err := conn.WriteTo(request, dst); err != nil {
		return 0, fmt.Errorf("ping: %w", err)
	}
	buf := make([]byte, 1500)
	for {
		n, from, err := conn.ReadFrom(buf)
		if err != nil {
			return 0, fmt.Errorf("ping: %w", err)
		}
		if src, ok := from.(*net.UDPAddr); !ok || !src.IP.Equal(dst.IP) {
			continue
		}
		reply, err := icmp.ParseMessage(1, withoutIPv4Header(buf[:n]))
		if err != nil || reply.Type != ipv4.ICMPTypeEchoReply {
			continue
		}
		if echo, ok := reply.Body.(*icmp.Echo); ok && echo.Seq == seq {
			return time.Since(start), nil
		}
	}
}

func icmpSocket() (net.PacketConn, error) {
	fd, err := syscall.Socket(syscall.AF_INET, syscall.SOCK_DGRAM, syscall.IPPROTO_ICMP)
	if err != nil {
		return nil, fmt.Errorf("icmp socket: %w", err)
	}
	if err := bindToPhysical(fd); err != nil {
		_ = syscall.Close(fd)
		return nil, err
	}
	f := os.NewFile(uintptr(fd), "icmp")
	defer f.Close()
	conn, err := net.FilePacketConn(f)
	if err != nil {
		return nil, fmt.Errorf("icmp socket: %w", err)
	}
	return conn, nil
}

func withoutIPv4Header(b []byte) []byte {
	if len(b) > 0 && b[0]>>4 == 4 {
		if size := int(b[0]&0x0f) * 4; len(b) >= size {
			return b[size:]
		}
	}
	return b
}
