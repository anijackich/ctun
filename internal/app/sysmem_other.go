//go:build !darwin && !linux

package app

func totalMemory() uint64 { return 0 }
