package dnsserver

import (
	"context"
	"errors"
	"net/netip"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/miekg/dns"

	"fdns-backend/internal/models"
)

// fakeSource stands in for the database. Tests change its records and decide
// when it announces a change or drops the subscription.
type fakeSource struct {
	mu      sync.Mutex
	records []models.DNSRecord
	loadErr error

	loads         atomic.Int32  // DNSRecords calls
	subscriptions atomic.Int32  // ListenForDNSRecordChanges calls
	announce      chan struct{} // send to report a change to the listener
	drop          chan error    // send to break the subscription
	quiet         bool          // never report anything, like a missed notification
}

func newFakeSource(records ...models.DNSRecord) *fakeSource {
	return &fakeSource{
		records:  records,
		announce: make(chan struct{}),
		drop:     make(chan error),
	}
}

func record(hostname, ip string) models.DNSRecord {
	return models.DNSRecord{Hostname: hostname, IPv4: netip.MustParseAddr(ip)}
}

func (f *fakeSource) set(loadErr error, records ...models.DNSRecord) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.records, f.loadErr = records, loadErr
}

func (f *fakeSource) DNSRecords(context.Context) ([]models.DNSRecord, error) {
	f.loads.Add(1)
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.records, f.loadErr
}

func (f *fakeSource) ListenForDNSRecordChanges(ctx context.Context, changed func()) error {
	f.subscriptions.Add(1)
	if !f.quiet {
		changed()
	}
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-f.announce:
			changed()
		case err := <-f.drop:
			return err
		}
	}
}

// startSync loads a Cache from source and keeps it synced until the test ends.
func startSync(t *testing.T, source *fakeSource, reloadEvery time.Duration) *Cache {
	t.Helper()

	cache, err := NewCache(context.Background(), source)
	if err != nil {
		t.Fatalf("NewCache: %v", err)
	}
	cache.listenRetryDelay = time.Millisecond

	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		cache.Sync(ctx, reloadEvery)
		close(done)
	}()
	t.Cleanup(func() {
		cancel()
		<-done
	})
	return cache
}

// lookup returns the address the cache holds for hostname, or "" if none.
func lookup(t *testing.T, cache *Cache, hostname string) string {
	t.Helper()

	addr, found, err := cache.LookupIPv4(context.Background(), hostname)
	if err != nil {
		t.Fatalf("LookupIPv4(%q): %v", hostname, err)
	}
	if !found {
		return ""
	}
	return addr.String()
}

// eventually fails the test unless condition becomes true within two seconds.
func eventually(t *testing.T, what string, condition func() bool) {
	t.Helper()

	deadline := time.Now().Add(2 * time.Second)
	for !condition() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting until %s", what)
		}
		time.Sleep(2 * time.Millisecond)
	}
}

// never is a reload interval long enough that only a change announcement can
// cause a reload during a test.
const never = time.Hour

func TestCacheServesLoadedRecords(t *testing.T) {
	source := newFakeSource(
		record("drone1.frontline.local", "192.168.1.10"),
		record("JPhone.Frontline.Local.", "192.168.1.20"), // stored with capitals and a root dot
	)
	cache, err := NewCache(context.Background(), source)
	if err != nil {
		t.Fatalf("NewCache: %v", err)
	}

	if got := lookup(t, cache, "drone1.frontline.local"); got != "192.168.1.10" {
		t.Errorf("drone1 resolved to %q, want 192.168.1.10", got)
	}
	if got := lookup(t, cache, "jphone.frontline.local"); got != "192.168.1.20" {
		t.Errorf("jphone resolved to %q, want 192.168.1.20", got)
	}
	if got := lookup(t, cache, "nosuchhost.frontline.local"); got != "" {
		t.Errorf("unregistered hostname resolved to %q", got)
	}
}

func TestNewCacheFailsWhenRecordsCannotBeLoaded(t *testing.T) {
	source := newFakeSource()
	source.set(errors.New("database unavailable"))

	if _, err := NewCache(context.Background(), source); err == nil {
		t.Fatal("NewCache succeeded without any records loaded")
	}
}

func TestCacheReloadsWhenSourceAnnouncesChange(t *testing.T) {
	source := newFakeSource(record("drone1.frontline.local", "192.168.1.10"))
	cache := startSync(t, source, never)

	// A hostname is added.
	source.set(nil,
		record("drone1.frontline.local", "192.168.1.10"),
		record("relay.frontline.local", "192.168.1.40"),
	)
	source.announce <- struct{}{}
	eventually(t, "the added hostname resolves", func() bool {
		return lookup(t, cache, "relay.frontline.local") == "192.168.1.40"
	})

	// A device moves to another address.
	source.set(nil,
		record("drone1.frontline.local", "192.168.1.11"),
		record("relay.frontline.local", "192.168.1.40"),
	)
	source.announce <- struct{}{}
	eventually(t, "the hostname resolves to its new address", func() bool {
		return lookup(t, cache, "drone1.frontline.local") == "192.168.1.11"
	})

	// A hostname is removed.
	source.set(nil, record("drone1.frontline.local", "192.168.1.11"))
	source.announce <- struct{}{}
	eventually(t, "the removed hostname stops resolving", func() bool {
		return lookup(t, cache, "relay.frontline.local") == ""
	})
}

func TestCacheReloadsPeriodicallyWithoutAnnouncement(t *testing.T) {
	source := newFakeSource(record("drone1.frontline.local", "192.168.1.10"))
	source.quiet = true
	cache := startSync(t, source, 5*time.Millisecond)

	source.set(nil, record("relay.frontline.local", "192.168.1.40"))

	eventually(t, "the unannounced change is picked up", func() bool {
		return lookup(t, cache, "relay.frontline.local") == "192.168.1.40" &&
			lookup(t, cache, "drone1.frontline.local") == ""
	})
}

func TestCacheKeepsRecordsWhileSourceIsDown(t *testing.T) {
	source := newFakeSource(record("drone1.frontline.local", "192.168.1.10"))
	cache := startSync(t, source, never)

	// The database goes down: reloads fail, the loaded records stay.
	source.set(errors.New("database unavailable"))
	loadsBefore := source.loads.Load()
	source.announce <- struct{}{}
	eventually(t, "a reload is attempted", func() bool { return source.loads.Load() > loadsBefore })
	if got := lookup(t, cache, "drone1.frontline.local"); got != "192.168.1.10" {
		t.Fatalf("after a failed reload drone1 resolved to %q, want 192.168.1.10", got)
	}

	// It comes back with different records.
	source.set(nil, record("drone1.frontline.local", "192.168.1.99"))
	source.announce <- struct{}{}
	eventually(t, "the records are reloaded after recovery", func() bool {
		return lookup(t, cache, "drone1.frontline.local") == "192.168.1.99"
	})
}

func TestCacheResubscribesAndReloadsAfterSubscriptionBreaks(t *testing.T) {
	source := newFakeSource(record("drone1.frontline.local", "192.168.1.10"))
	cache := startSync(t, source, never)
	eventually(t, "the cache subscribes", func() bool { return source.subscriptions.Load() == 1 })

	// The record changes while nobody is listening, so it is never announced.
	source.set(nil, record("drone1.frontline.local", "192.168.1.50"))
	source.drop <- errors.New("connection reset")

	eventually(t, "the cache subscribes again", func() bool { return source.subscriptions.Load() >= 2 })
	eventually(t, "the change made during the gap is picked up", func() bool {
		return lookup(t, cache, "drone1.frontline.local") == "192.168.1.50"
	})
}

func TestServerAnswersFromSyncedCache(t *testing.T) {
	source := newFakeSource(record("drone1.frontline.local", "192.168.1.10"))
	cache := startSync(t, source, never)
	addr := startServer(t, "udp", cache)

	if reply := query(t, "udp", addr, "relay.frontline.local.", dns.TypeA); reply.Rcode != dns.RcodeNameError {
		t.Fatalf("before the hostname is added: rcode = %s, want NXDOMAIN", dns.RcodeToString[reply.Rcode])
	}

	source.set(nil,
		record("drone1.frontline.local", "192.168.1.10"),
		record("relay.frontline.local", "192.168.1.40"),
	)
	source.announce <- struct{}{}

	eventually(t, "the DNS server resolves the added hostname", func() bool {
		reply := query(t, "udp", addr, "relay.frontline.local.", dns.TypeA)
		return reply.Rcode == dns.RcodeSuccess && len(reply.Answer) == 1 &&
			reply.Answer[0].(*dns.A).A.String() == "192.168.1.40"
	})
}
