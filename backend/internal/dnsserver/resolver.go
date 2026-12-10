package dnsserver

import (
	"context"
	"net/netip"
	"strings"
)

// Resolver looks up the IPv4 address registered for a hostname. The hostname
// is always passed in normalized form (see normalize). found is false when the
// hostname is not registered.
//
// The DNS handler only depends on this interface, so the hardcoded table below
// can be swapped for a database-backed implementation without touching it.
type Resolver interface {
	LookupIPv4(ctx context.Context, hostname string) (addr netip.Addr, found bool, err error)
}

// StaticResolver is a fixed hostname -> IPv4 table. Keys must be normalized:
// lower case with no trailing dot.
type StaticResolver map[string]netip.Addr

func (s StaticResolver) LookupIPv4(_ context.Context, hostname string) (netip.Addr, bool, error) {
	addr, found := s[hostname]
	return addr, found, nil
}

// HardcodedRecords are the dummy records served until the DNS server is linked
// to the database. They mirror the sample devices in database/seed.sql.
var HardcodedRecords = StaticResolver{
	"drone1.frontline.local":  netip.MustParseAddr("192.168.1.10"),
	"jphone.frontline.local":  netip.MustParseAddr("192.168.1.20"),
	"claptop.frontline.local": netip.MustParseAddr("192.168.1.30"),
}

// normalize converts a name from a DNS question ("Drone1.Frontline.Local.")
// into the form hostnames are stored in ("drone1.frontline.local"). DNS names
// are case-insensitive, and on the wire they always end with the root dot.
func normalize(qname string) string {
	return strings.ToLower(strings.TrimSuffix(qname, "."))
}
