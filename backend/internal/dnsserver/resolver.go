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
// The DNS server uses Cache, an in-memory copy of the records in the database.
type Resolver interface {
	LookupIPv4(ctx context.Context, hostname string) (addr netip.Addr, found bool, err error)
}

// normalize converts a name from a DNS question ("Drone1.Frontline.Local.")
// into the form a Resolver expects ("drone1.frontline.local"). DNS names are
// case-insensitive, and on the wire they always end with the root dot.
func normalize(qname string) string {
	return strings.ToLower(strings.TrimSuffix(qname, "."))
}
