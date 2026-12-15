package monitor

import (
	"context"
	"errors"
	"net/netip"
	"sync"
	"testing"
	"time"

	"fdns-backend/internal/models"
)

// fakePinger answers from a fixed table; addresses not in it go unanswered.
type fakePinger struct {
	mu      sync.Mutex
	answers map[netip.Addr]bool
	errs    map[netip.Addr]error
	pinged  []netip.Addr
}

func (f *fakePinger) Ping(_ context.Context, addr netip.Addr) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.pinged = append(f.pinged, addr)
	return f.answers[addr], f.errs[addr]
}

// fakeStore records the last SetReachable call per device.
type fakeStore struct {
	mu        sync.Mutex
	targets   []models.PingTarget
	listErr   error
	reachable map[int]bool
}

func (f *fakeStore) PingTargets(context.Context) ([]models.PingTarget, error) {
	return f.targets, f.listErr
}

func (f *fakeStore) SetReachable(_ context.Context, id int, reachable bool) (models.DeviceStatus, bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.reachable == nil {
		f.reachable = map[int]bool{}
	}
	f.reachable[id] = reachable
	if reachable {
		return models.StatusOnline, true, nil
	}
	return models.StatusOffline, true, nil
}

func addr(s string) netip.Addr { return netip.MustParseAddr(s) }

func TestCheckAllRecordsEachDevice(t *testing.T) {
	store := &fakeStore{targets: []models.PingTarget{
		{ID: 1, IPv4: addr("10.0.0.1")},
		{ID: 2, IPv4: addr("10.0.0.2")},
		// Only the IPv6 address answers: still online.
		{ID: 3, IPv4: addr("10.0.0.3"), IPv6: addr("fd00::3")},
		// Neither answers.
		{ID: 4, IPv4: addr("10.0.0.4"), IPv6: addr("fd00::4")},
	}}
	pinger := &fakePinger{answers: map[netip.Addr]bool{
		addr("10.0.0.1"): true,
		addr("fd00::3"):  true,
	}}
	m := &Monitor{Store: store, Pinger: pinger, Workers: 2}

	if err := m.CheckAll(context.Background()); err != nil {
		t.Fatal(err)
	}
	want := map[int]bool{1: true, 2: false, 3: true, 4: false}
	for id, reachable := range want {
		got, ok := store.reachable[id]
		if !ok || got != reachable {
			t.Errorf("device %d: recorded reachable=%v (recorded: %v), want %v", id, got, ok, reachable)
		}
	}
}

func TestCheckSkipsIPv6WhenIPv4Answers(t *testing.T) {
	store := &fakeStore{targets: []models.PingTarget{
		{ID: 1, IPv4: addr("10.0.0.1"), IPv6: addr("fd00::1")},
	}}
	pinger := &fakePinger{answers: map[netip.Addr]bool{addr("10.0.0.1"): true}}
	m := &Monitor{Store: store, Pinger: pinger, Workers: 1}

	if err := m.CheckAll(context.Background()); err != nil {
		t.Fatal(err)
	}
	if len(pinger.pinged) != 1 {
		t.Errorf("pinged %v, want only the IPv4 address", pinger.pinged)
	}
}

func TestPingErrorLeavesStatusAlone(t *testing.T) {
	store := &fakeStore{targets: []models.PingTarget{
		// Sending failed and nothing else answered: unknown, not offline.
		{ID: 1, IPv4: addr("10.0.0.1")},
		// One address failed to send but the other answered: online.
		{ID: 2, IPv4: addr("10.0.0.2"), IPv6: addr("fd00::2")},
	}}
	pinger := &fakePinger{
		answers: map[netip.Addr]bool{addr("fd00::2"): true},
		errs: map[netip.Addr]error{
			addr("10.0.0.1"): errors.New("permission denied"),
			addr("10.0.0.2"): errors.New("permission denied"),
		},
	}
	m := &Monitor{Store: store, Pinger: pinger, Workers: 1}

	if err := m.CheckAll(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, ok := store.reachable[1]; ok {
		t.Error("device 1 status was changed although its ping could not be sent")
	}
	if !store.reachable[2] {
		t.Error("device 2 should be recorded online: its IPv6 address answered")
	}
}

func TestCheckAllReturnsListError(t *testing.T) {
	want := errors.New("database down")
	m := &Monitor{Store: &fakeStore{listErr: want}, Pinger: &fakePinger{}, Workers: 1}
	if err := m.CheckAll(context.Background()); !errors.Is(err, want) {
		t.Fatalf("CheckAll error = %v, want %v", err, want)
	}
}

func TestRunStopsWithContext(t *testing.T) {
	m := &Monitor{Store: &fakeStore{}, Pinger: &fakePinger{}, Interval: time.Hour, Workers: 1}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		m.Run(ctx)
		close(done)
	}()
	cancel()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("Run did not return after its context was canceled")
	}
}

// The tests below send real ICMP packets, so they skip where this process
// may not open an ICMP socket.

func newTestPinger(t *testing.T) *ICMPPinger {
	t.Helper()
	p, err := NewICMPPinger(2, 300*time.Millisecond)
	if err != nil {
		t.Skipf("no ICMP socket here: %v", err)
	}
	return p
}

func TestICMPPingerLoopbackAnswers(t *testing.T) {
	p := newTestPinger(t)
	ok, err := p.Ping(context.Background(), addr("127.0.0.1"))
	if err != nil || !ok {
		t.Fatalf("Ping(127.0.0.1) = %v, %v; want true, nil", ok, err)
	}
}

func TestICMPPingerUnusedAddressDoesNotAnswer(t *testing.T) {
	p := newTestPinger(t)
	// 192.0.2.0/24 (TEST-NET-1) is reserved for documentation and never routed.
	ok, err := p.Ping(context.Background(), addr("192.0.2.1"))
	if err != nil || ok {
		t.Fatalf("Ping(192.0.2.1) = %v, %v; want false, nil", ok, err)
	}
}
