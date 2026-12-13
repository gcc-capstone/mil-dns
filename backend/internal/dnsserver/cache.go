package dnsserver

import (
	"context"
	"fmt"
	"log"
	"maps"
	"net/netip"
	"sync/atomic"
	"time"

	"fdns-backend/internal/models"
)

// reloadTimeout bounds how long one reload may wait on the RecordSource.
const reloadTimeout = 5 * time.Second

// defaultListenRetryDelay is how long Sync waits before subscribing to changes
// again after the subscription breaks.
const defaultListenRetryDelay = 5 * time.Second

// RecordSource is where the DNS records are kept: the database.
type RecordSource interface {
	// DNSRecords returns every registered hostname and its address.
	DNSRecords(ctx context.Context) ([]models.DNSRecord, error)

	// ListenForDNSRecordChanges blocks until ctx is done or the subscription
	// breaks. It calls changed once it is listening, and again after every
	// change to the records, always from the calling goroutine.
	ListenForDNSRecordChanges(ctx context.Context, changed func()) error
}

// Cache is an in-memory copy of the records in a RecordSource. The DNS server
// answers from the copy, so a query never waits on the database and hostnames
// keep resolving while the database is unreachable.
//
// Sync keeps the copy current. Every update replaces the whole copy, so a
// lookup sees either the old set of records or the new one, never a mix.
type Cache struct {
	source           RecordSource
	records          atomic.Pointer[map[string]netip.Addr]
	listenRetryDelay time.Duration
}

// NewCache returns a Cache holding the records currently in source. It fails
// if they cannot be loaded, so the server never starts out answering NXDOMAIN
// for hostnames that exist.
func NewCache(ctx context.Context, source RecordSource) (*Cache, error) {
	c := &Cache{source: source, listenRetryDelay: defaultListenRetryDelay}
	if err := c.Reload(ctx); err != nil {
		return nil, err
	}
	return c, nil
}

// LookupIPv4 implements Resolver from the in-memory copy. It never fails.
func (c *Cache) LookupIPv4(_ context.Context, hostname string) (netip.Addr, bool, error) {
	addr, found := (*c.records.Load())[hostname]
	return addr, found, nil
}

// Reload replaces the copy with the records now in the source. If the source
// cannot be read, the copy is left as it was.
func (c *Cache) Reload(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, reloadTimeout)
	defer cancel()

	loaded, err := c.source.DNSRecords(ctx)
	if err != nil {
		return fmt.Errorf("load DNS records: %w", err)
	}

	records := make(map[string]netip.Addr, len(loaded))
	for _, r := range loaded {
		name := normalize(r.Hostname)
		// Hostnames that differ only by case are the same DNS name; the
		// first one the source returns wins.
		if _, duplicate := records[name]; !duplicate {
			records[name] = r.IPv4
		}
	}

	previous := c.records.Swap(&records)
	if previous == nil || !maps.Equal(*previous, records) {
		log.Printf("dns: records updated, now serving %d hostnames", len(records))
	}
	return nil
}

// Sync keeps the copy current until ctx is done. It reloads as soon as the
// source reports a change, and also every reloadEvery, which covers any change
// notification that was missed (for example while the database connection was
// down).
func (c *Cache) Sync(ctx context.Context, reloadEvery time.Duration) {
	// A buffer of one collapses a burst of changes into a single reload: any
	// change that arrives during a reload leaves one more reload pending.
	changed := make(chan struct{}, 1)
	go c.listen(ctx, func() {
		select {
		case changed <- struct{}{}:
		default:
		}
	})

	ticker := time.NewTicker(reloadEvery)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-changed:
		case <-ticker.C:
		}
		if err := c.Reload(ctx); err != nil && ctx.Err() == nil {
			log.Printf("dns: keeping the records already loaded: %v", err)
		}
	}
}

// listen subscribes to changes in the source, resubscribing whenever the
// subscription breaks, until ctx is done.
func (c *Cache) listen(ctx context.Context, changed func()) {
	lost := false
	for {
		err := c.source.ListenForDNSRecordChanges(ctx, func() {
			if lost {
				log.Print("dns: change notifications restored")
				lost = false
			}
			changed()
		})
		if ctx.Err() != nil {
			return
		}
		if !lost {
			log.Printf("dns: change notifications lost, retrying every %s: %v", c.listenRetryDelay, err)
			lost = true
		}

		select {
		case <-ctx.Done():
			return
		case <-time.After(c.listenRetryDelay):
		}
	}
}
