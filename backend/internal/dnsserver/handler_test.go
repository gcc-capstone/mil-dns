package dnsserver

import (
	"context"
	"errors"
	"net"
	"net/netip"
	"testing"

	"github.com/miekg/dns"
)

// staticResolver is a fixed hostname -> IPv4 table standing in for the database.
type staticResolver map[string]netip.Addr

func (s staticResolver) LookupIPv4(_ context.Context, hostname string) (netip.Addr, bool, error) {
	addr, found := s[hostname]
	return addr, found, nil
}

// testRecords mirror the sample devices in database/seed.sql.
var testRecords = staticResolver{
	"drone1.frontline.local":  netip.MustParseAddr("192.168.1.10"),
	"jphone.frontline.local":  netip.MustParseAddr("192.168.1.20"),
	"claptop.frontline.local": netip.MustParseAddr("192.168.1.30"),
}

// startServer runs a Handler on a free localhost port and returns its address.
func startServer(t *testing.T, network string, resolver Resolver) string {
	t.Helper()

	started := make(chan struct{})
	srv := &dns.Server{
		Net:               network,
		Handler:           NewHandler(resolver),
		NotifyStartedFunc: func() { close(started) },
	}

	var addr string
	switch network {
	case "udp":
		conn, err := net.ListenPacket("udp", "127.0.0.1:0")
		if err != nil {
			t.Fatalf("listen: %v", err)
		}
		srv.PacketConn = conn
		addr = conn.LocalAddr().String()
	case "tcp":
		ln, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			t.Fatalf("listen: %v", err)
		}
		srv.Listener = ln
		addr = ln.Addr().String()
	}

	go func() { _ = srv.ActivateAndServe() }()
	<-started
	t.Cleanup(func() { _ = srv.Shutdown() })
	return addr
}

func query(t *testing.T, network, addr, name string, qtype uint16) *dns.Msg {
	t.Helper()

	m := new(dns.Msg)
	m.SetQuestion(name, qtype)
	reply, _, err := (&dns.Client{Net: network}).Exchange(m, addr)
	if err != nil {
		t.Fatalf("query %s %s: %v", name, dns.TypeToString[qtype], err)
	}
	return reply
}

func TestRegisteredHostnamesResolve(t *testing.T) {
	for _, network := range []string{"udp", "tcp"} {
		t.Run(network, func(t *testing.T) {
			addr := startServer(t, network, testRecords)

			for hostname, want := range testRecords {
				reply := query(t, network, addr, hostname+".", dns.TypeA)

				if reply.Rcode != dns.RcodeSuccess {
					t.Fatalf("%s: rcode = %s, want NOERROR", hostname, dns.RcodeToString[reply.Rcode])
				}
				if !reply.Authoritative {
					t.Errorf("%s: reply is not marked authoritative", hostname)
				}
				if len(reply.Answer) != 1 {
					t.Fatalf("%s: got %d answers, want 1", hostname, len(reply.Answer))
				}
				a, ok := reply.Answer[0].(*dns.A)
				if !ok {
					t.Fatalf("%s: answer is %T, want *dns.A", hostname, reply.Answer[0])
				}
				if got, _ := netip.AddrFromSlice(a.A.To4()); got != want {
					t.Errorf("%s: resolved to %s, want %s", hostname, got, want)
				}
				if a.Hdr.Ttl != recordTTL {
					t.Errorf("%s: ttl = %d, want %d", hostname, a.Hdr.Ttl, recordTTL)
				}
			}
		})
	}
}

func TestLookupIsCaseInsensitive(t *testing.T) {
	addr := startServer(t, "udp", testRecords)

	reply := query(t, "udp", addr, "DRONE1.Frontline.LOCAL.", dns.TypeA)

	if reply.Rcode != dns.RcodeSuccess || len(reply.Answer) != 1 {
		t.Fatalf("rcode = %s with %d answers, want NOERROR with 1",
			dns.RcodeToString[reply.Rcode], len(reply.Answer))
	}
	if got := reply.Answer[0].(*dns.A).A.String(); got != "192.168.1.10" {
		t.Errorf("resolved to %s, want 192.168.1.10", got)
	}
}

func TestUnknownHostnameIsNXDOMAIN(t *testing.T) {
	addr := startServer(t, "udp", testRecords)

	reply := query(t, "udp", addr, "nosuchhost.frontline.local.", dns.TypeA)

	if reply.Rcode != dns.RcodeNameError {
		t.Errorf("rcode = %s, want NXDOMAIN", dns.RcodeToString[reply.Rcode])
	}
	if len(reply.Answer) != 0 {
		t.Errorf("got %d answers, want 0", len(reply.Answer))
	}
}

func TestKnownHostnameOtherTypeIsEmptyNOERROR(t *testing.T) {
	addr := startServer(t, "udp", testRecords)

	reply := query(t, "udp", addr, "drone1.frontline.local.", dns.TypeAAAA)

	if reply.Rcode != dns.RcodeSuccess {
		t.Errorf("rcode = %s, want NOERROR", dns.RcodeToString[reply.Rcode])
	}
	if len(reply.Answer) != 0 {
		t.Errorf("got %d answers, want 0", len(reply.Answer))
	}
}

type failingResolver struct{}

func (failingResolver) LookupIPv4(context.Context, string) (netip.Addr, bool, error) {
	return netip.Addr{}, false, errors.New("database unavailable")
}

func TestResolverErrorIsSERVFAIL(t *testing.T) {
	addr := startServer(t, "udp", failingResolver{})

	reply := query(t, "udp", addr, "drone1.frontline.local.", dns.TypeA)

	if reply.Rcode != dns.RcodeServerFailure {
		t.Errorf("rcode = %s, want SERVFAIL", dns.RcodeToString[reply.Rcode])
	}
}
