// Package monitor pings every device on a timer and records in the database
// whether it is online or offline.
package monitor

import (
	"context"
	"log"
	"net/netip"
	"sync"
	"time"

	"fdns-backend/internal/models"
)

// Store is the part of the database the monitor reads and writes.
type Store interface {
	// PingTargets returns every device with the addresses to ping.
	PingTargets(ctx context.Context) ([]models.PingTarget, error)
	// SetReachable records the outcome of a check. It reports the device's
	// new status, and changed is false if the status was already right.
	SetReachable(ctx context.Context, deviceID int, reachable bool) (status models.DeviceStatus, changed bool, err error)
}

// Pinger checks whether one address answers.
type Pinger interface {
	Ping(ctx context.Context, addr netip.Addr) (bool, error)
}

// Monitor checks every device's reachability once per Interval.
type Monitor struct {
	Store    Store
	Pinger   Pinger
	Interval time.Duration
	// Workers is how many devices are checked at the same time.
	Workers int
}

// Run checks every device right away and then once per Interval, until ctx
// is done. A round that takes longer than Interval delays the next one
// instead of overlapping it.
func (m *Monitor) Run(ctx context.Context) {
	ticker := time.NewTicker(m.Interval)
	defer ticker.Stop()
	for {
		if err := m.CheckAll(ctx); err != nil && ctx.Err() == nil {
			log.Printf("reachability check: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// CheckAll pings every device once and records which are online. It only
// fails if the device list can't be loaded; problems with single devices
// are logged and leave that device's status as it was.
func (m *Monitor) CheckAll(ctx context.Context) error {
	targets, err := m.Store.PingTargets(ctx)
	if err != nil {
		return err
	}

	work := make(chan models.PingTarget)
	var wg sync.WaitGroup
	for range max(m.Workers, 1) {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for target := range work {
				m.check(ctx, target)
			}
		}()
	}
	for _, target := range targets {
		select {
		case work <- target:
		case <-ctx.Done():
		}
	}
	close(work)
	wg.Wait()
	return nil
}

// check pings one device's IPv4 address, then its IPv6 address if the first
// got no answer. The device is online if either answers.
func (m *Monitor) check(ctx context.Context, target models.PingTarget) {
	addrs := []netip.Addr{target.IPv4}
	if target.IPv6.IsValid() {
		addrs = append(addrs, target.IPv6)
	}

	reachable, failed := false, 0
	for _, addr := range addrs {
		ok, err := m.Pinger.Ping(ctx, addr)
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			log.Printf("ping %s (device %d): %v", addr, target.ID, err)
			failed++
			continue
		}
		if ok {
			reachable = true
			break
		}
	}
	// "Unreachable" needs every address to have actually gone unanswered,
	// not just failed to send.
	if !reachable && failed > 0 {
		return
	}

	status, changed, err := m.Store.SetReachable(ctx, target.ID, reachable)
	if err != nil {
		if ctx.Err() == nil {
			log.Printf("record reachability of device %d: %v", target.ID, err)
		}
		return
	}
	if changed {
		log.Printf("device %d (%s, %s) is now %s", target.ID, target.Name, target.IPv4, status)
	}
}
