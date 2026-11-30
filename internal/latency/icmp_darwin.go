package latency

import (
	"fmt"
	"net"
	"syscall"

	"github.com/metacubex/mihomo/component/dialer"
)

func bindToPhysical(fd int) error {
	name := dialer.DefaultInterface.Load()
	if name == "" {
		return nil
	}
	iface, err := net.InterfaceByName(name)
	if err != nil {
		return fmt.Errorf("bind to %s: %w", name, err)
	}
	if err := syscall.SetsockoptInt(fd, syscall.IPPROTO_IP, syscall.IP_BOUND_IF, iface.Index); err != nil {
		return fmt.Errorf("bind to %s: %w", name, err)
	}
	return nil
}
