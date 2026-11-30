package app

import "golang.org/x/sys/unix"

func totalMemory() uint64 {
	size, _ := unix.SysctlUint64("hw.memsize")
	return size
}
