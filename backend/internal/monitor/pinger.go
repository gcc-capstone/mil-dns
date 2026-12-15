package monitor

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"sync/atomic"
	"syscall"
	"time"

	"golang.org/x/net/icmp"
	"golang.org/x/net/ipv4"
	"golang.org/x/net/ipv6"
)

// ICMPPinger checks whether an address answers ICMP echo requests (ping).
//
// It prefers unprivileged ICMP sockets, which Linux allows for groups listed
// in the net.ipv4.ping_group_range sysctl, and falls back to raw sockets,
// which need root or the NET_RAW capability.
type ICMPPinger struct {
	// Attempts is how many echo requests are sent before an address is
	// considered unreachable. Any one reply counts as reachable.
	Attempts int
	// Timeout is how long to wait for the reply to each request.
	Timeout time.Duration

	privileged bool
}

// echoIDs gives each probe its own echo identifier, so that probes running at
// the same time on raw sockets, which all see every reply, can tell their
// replies apart. Unprivileged sockets have the kernel set the identifier and
// only receive their own replies.
var echoIDs atomic.Uint32

// NewICMPPinger returns a pinger that sends attempts requests of timeout
// each, or an error if this process may not open any kind of ICMP socket.
func NewICMPPinger(attempts int, timeout time.Duration) (*ICMPPinger, error) {
	p := &ICMPPinger{Attempts: attempts, Timeout: timeout}

	conn, unprivErr := icmp.ListenPacket("udp4", "0.0.0.0")
	if unprivErr == nil {
		conn.Close()
		return p, nil
	}
	conn, rawErr := icmp.ListenPacket("ip4:icmp", "0.0.0.0")
	if rawErr == nil {
		conn.Close()
		p.privileged = true
		return p, nil
	}
	return nil, fmt.Errorf("open ICMP socket: unprivileged: %v; raw: %v", unprivErr, rawErr)
}

// Ping reports whether addr answered any of the echo requests. The error is
// for failures that say nothing about addr, such as being unable to open a
// socket; an address with no route to it is unreachable, not an error.
func (p *ICMPPinger) Ping(ctx context.Context, addr netip.Addr) (bool, error) {
	for seq := 1; seq <= p.Attempts; seq++ {
		ok, err := p.echo(ctx, addr.Unmap(), seq)
		if err != nil || ok {
			return ok, err
		}
		if ctx.Err() != nil {
			return false, ctx.Err()
		}
	}
	return false, nil
}

// echo sends one echo request to addr and waits for its reply.
func (p *ICMPPinger) echo(ctx context.Context, addr netip.Addr, seq int) (bool, error) {
	network, listen, proto := "udp4", "0.0.0.0", 1
	var request, reply icmp.Type = ipv4.ICMPTypeEcho, ipv4.ICMPTypeEchoReply
	if addr.Is6() {
		network, listen, proto = "udp6", "::", 58
		request, reply = ipv6.ICMPTypeEchoRequest, ipv6.ICMPTypeEchoReply
	}
	if p.privileged {
		network = map[string]string{"udp4": "ip4:icmp", "udp6": "ip6:ipv6-icmp"}[network]
	}

	conn, err := icmp.ListenPacket(network, listen)
	if err != nil {
		return false, fmt.Errorf("open %s socket: %w", network, err)
	}
	defer conn.Close()
	// Unblock the read below as soon as the caller gives up.
	stop := context.AfterFunc(ctx, func() { conn.SetDeadline(time.Now()) })
	defer stop()

	deadline := time.Now().Add(p.Timeout)
	if d, ok := ctx.Deadline(); ok && d.Before(deadline) {
		deadline = d
	}
	if err := conn.SetDeadline(deadline); err != nil {
		return false, err
	}

	id := int(echoIDs.Add(1) & 0xffff)
	msg := icmp.Message{
		Type: request,
		Body: &icmp.Echo{ID: id, Seq: seq, Data: []byte("f-dns reachability check")},
	}
	// The kernel fills in the ICMPv6 checksum, so no pseudo-header is needed.
	packet, err := msg.Marshal(nil)
	if err != nil {
		return false, err
	}

	var dst net.Addr = &net.UDPAddr{IP: addr.AsSlice(), Zone: addr.Zone()}
	if p.privileged {
		dst = &net.IPAddr{IP: addr.AsSlice(), Zone: addr.Zone()}
	}
	if _, err := conn.WriteTo(packet, dst); err != nil {
		if isUnreachable(err) {
			return false, nil
		}
		return false, fmt.Errorf("send echo request to %s: %w", addr, err)
	}

	buf := make([]byte, 1500)
	for {
		n, peer, err := conn.ReadFrom(buf)
		if err != nil {
			var netErr net.Error
			if errors.As(err, &netErr) && netErr.Timeout() || isUnreachable(err) {
				return false, nil
			}
			return false, fmt.Errorf("read echo reply from %s: %w", addr, err)
		}
		if peerAddr(peer) != addr.WithZone("") {
			continue
		}
		got, err := icmp.ParseMessage(proto, buf[:n])
		if err != nil || got.Type != reply {
			continue
		}
		echo, ok := got.Body.(*icmp.Echo)
		if !ok || echo.Seq != seq || (p.privileged && echo.ID != id) {
			continue
		}
		return true, nil
	}
}

func peerAddr(peer net.Addr) netip.Addr {
	var ip net.IP
	switch a := peer.(type) {
	case *net.UDPAddr:
		ip = a.IP
	case *net.IPAddr:
		ip = a.IP
	}
	addr, _ := netip.AddrFromSlice(ip)
	return addr.Unmap()
}

// isUnreachable reports whether err means the network or host can't be
// reached, which is an answer about the address rather than a failure.
func isUnreachable(err error) bool {
	return errors.Is(err, syscall.ENETUNREACH) ||
		errors.Is(err, syscall.EHOSTUNREACH) ||
		errors.Is(err, syscall.EHOSTDOWN) ||
		errors.Is(err, syscall.EADDRNOTAVAIL)
}
