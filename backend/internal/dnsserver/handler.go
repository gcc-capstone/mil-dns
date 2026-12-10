// Package dnsserver answers DNS queries for the hostnames managed by F-DNS.
package dnsserver

import (
	"context"
	"log"
	"time"

	"github.com/miekg/dns"
)

// recordTTL is how long clients may cache an answer, in seconds. It is kept
// short because records are expected to change as devices are added and moved.
const recordTTL = 60

// lookupTimeout bounds how long a single query may wait on the Resolver.
const lookupTimeout = 2 * time.Second

// Handler answers A queries from a Resolver. It acts as the authority for
// every name it is asked about and never recurses to other DNS servers:
//
//   - registered hostname, A query     -> NOERROR with one A record
//   - registered hostname, other type  -> NOERROR with no records
//   - unregistered hostname            -> NXDOMAIN
type Handler struct {
	resolver Resolver
}

func NewHandler(resolver Resolver) *Handler {
	return &Handler{resolver: resolver}
}

func (h *Handler) ServeDNS(w dns.ResponseWriter, r *dns.Msg) {
	reply := new(dns.Msg)
	reply.SetReply(r)
	reply.Authoritative = true

	switch {
	case r.Opcode != dns.OpcodeQuery:
		reply.Rcode = dns.RcodeNotImplemented
	case len(r.Question) != 1:
		reply.Rcode = dns.RcodeFormatError
	default:
		h.answer(reply, r.Question[0])
	}

	if err := w.WriteMsg(reply); err != nil {
		log.Printf("dns: writing reply to %s: %v", w.RemoteAddr(), err)
	}
}

func (h *Handler) answer(reply *dns.Msg, q dns.Question) {
	if q.Qclass != dns.ClassINET {
		reply.Rcode = dns.RcodeRefused
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), lookupTimeout)
	defer cancel()

	addr, found, err := h.resolver.LookupIPv4(ctx, normalize(q.Name))
	if err != nil {
		log.Printf("dns: looking up %q: %v", q.Name, err)
		reply.Rcode = dns.RcodeServerFailure
		return
	}
	if !found {
		reply.Rcode = dns.RcodeNameError // NXDOMAIN
		return
	}
	if q.Qtype != dns.TypeA {
		return // the name exists, but we hold no records of this type
	}

	reply.Answer = append(reply.Answer, &dns.A{
		Hdr: dns.RR_Header{Name: q.Name, Rrtype: dns.TypeA, Class: dns.ClassINET, Ttl: recordTTL},
		A:   addr.AsSlice(),
	})
}
