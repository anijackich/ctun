//go:build !darwin && !linux

package latency

import (
	"context"
	"errors"
	"time"
)

func icmpDelay(context.Context, string) (time.Duration, error) {
	return 0, errors.New("ICMP ping is not supported on this platform")
}
