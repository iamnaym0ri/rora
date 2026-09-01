// Rora Tailnet split-DNS probe.
//
// The phase brief will not let the Railway bridges be pointed at
// data.rorasocial.com on the strength of "Tailscale supports split DNS". tsnet
// is userspace networking with its own DNS path, the split-DNS upstream in this
// design lives ON a Tailnet node, and that exact combination has produced real
// upstream defects. So the question — does the bridge runtime resolve the
// private name, correctly, every time — has to be answered by measurement from
// the bridge runtime itself.
//
// This binary is that measurement. It is built from the SAME go.mod (tailscale.com
// v1.86.5), the SAME Dockerfile and base image, runs in the SAME Railway
// userspace environment, and joins with the SAME tag:rora-backend-egress as the
// real bridges. What it observes is what they would observe.
//
// It is disposable. It writes its findings to stdout, then blocks, so the
// results can be read once from the deployment log without a restart loop
// scrolling them away.
package main

import (
	"context"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"sort"
	"strings"
	"time"

	"tailscale.com/ipn"
	"tailscale.com/tsnet"
)

const (
	privateName = "data.rorasocial.com"
	wantAddr    = "100.101.215.2"

	// The MagicDNS name the bridges use today. It is the control: if the private
	// name fails but this succeeds, the fault is name resolution and not the
	// tailnet path, the ACL, or the data host.
	magicName = "rora-data.tail3e8e6b.ts.net"

	// The tailnet's own DNS service address. A tsnet app that honours split-DNS
	// routes must answer for the private zone here.
	tailnetDNS = "100.100.100.100:53"

	// §15 sets the floor: 20 consecutive resolutions and 20 dials, no wrong
	// address, no public answer, no unauthorised fallback.
	iterations = 20
)

type result struct {
	name   string
	pass   bool
	detail string
}

var results []result

func check(name string, pass bool, format string, args ...any) bool {
	d := fmt.Sprintf(format, args...)
	results = append(results, result{name, pass, d})
	status := "FAIL"
	if pass {
		status = "PASS"
	}
	log.Printf("CHECK %-38s %s  %s", name, status, d)
	return pass
}

func main() {
	log.SetFlags(0)
	authKey := strings.TrimSpace(os.Getenv("TS_AUTHKEY"))
	if authKey == "" {
		log.Fatal("rora-tail-dnsprobe: TS_AUTHKEY is required")
	}

	srv := &tsnet.Server{
		Hostname:  "rora-rail-dnsprobe",
		AuthKey:   authKey,
		Ephemeral: true,
		Dir:       "/tmp/rora-tail-dnsprobe",
		UserLogf:  func(f string, a ...any) { log.Printf("[tsnet] "+f, a...) },
	}
	defer srv.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()

	st, err := srv.Up(ctx)
	if err != nil {
		log.Fatalf("rora-tail-dnsprobe: failed to join the tailnet: %v", err)
	}
	log.Printf("joined tailnet as %s (%v)", st.Self.DNSName, st.TailscaleIPs)
	log.Println(strings.Repeat("=", 78))

	// A resolver that speaks to the tailnet's DNS service THROUGH the tsnet
	// netstack. This is the path a tsnet application actually takes, and it is
	// the path the split-DNS route has to reach.
	tsResolver := &net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
			return srv.Dial(ctx, network, tailnetDNS)
		},
	}

	// ── 0a. What the control plane actually delivered ────────────────────────
	// tsnet resolves a non-MagicDNS name from nm.DNS.ExtraRecords and nowhere
	// else, so before interpreting any dial result, read the netmap this node
	// was given and say plainly whether the record is in it.
	dumpNetmapDNS(ctx, srv)

	// ── 0. Control: the MagicDNS name the bridges use today ──────────────────
	cc0, cancel0 := context.WithTimeout(ctx, 15*time.Second)
	ctrl, ctrlErr := srv.Dial(cc0, "tcp", magicName+":8000")
	cancel0()
	ctrlAddr := ""
	if ctrlErr == nil {
		ctrlAddr = ctrl.RemoteAddr().String()
		ctrl.Close()
	}
	check("control.magicdns_dial", ctrlErr == nil && ctrlAddr == wantAddr+":8000",
		"dial %s:8000 -> remote=%q err=%v", magicName, ctrlAddr, errStr(ctrlErr))

	// ── 1. Repeated resolution through the tailnet DNS ───────────────────────
	seen := map[string]int{}
	var resolveErrs []string
	for i := 0; i < iterations; i++ {
		c, cc := context.WithTimeout(ctx, 10*time.Second)
		addrs, err := tsResolver.LookupHost(c, privateName)
		cc()
		if err != nil {
			resolveErrs = append(resolveErrs, err.Error())
			continue
		}
		sort.Strings(addrs)
		seen[strings.Join(addrs, ",")]++
	}
	distinct := make([]string, 0, len(seen))
	for k, n := range seen {
		distinct = append(distinct, fmt.Sprintf("%s x%d", k, n))
	}
	sort.Strings(distinct)
	check("dns.resolutions.attempted", len(resolveErrs) == 0,
		"%d/%d succeeded; errors=%v", iterations-len(resolveErrs), iterations, firstN(resolveErrs, 2))
	check("dns.answer.correct", len(seen) == 1 && seen[wantAddr] == iterations,
		"want %q x%d; got %v", wantAddr, iterations, distinct)

	// ── 2. Resolution must NOT be available on the host stack ────────────────
	// If the host resolver can answer, the address leaked somewhere it should
	// not be — public DNS, a baked /etc/hosts, or a container DNS override.
	hc, hcc := context.WithTimeout(ctx, 10*time.Second)
	hostAddrs, hostErr := net.DefaultResolver.LookupHost(hc, privateName)
	hcc()
	check("dns.host_stack.no_answer", hostErr != nil && len(hostAddrs) == 0,
		"host resolver -> addrs=%v err=%v", hostAddrs, errStr(hostErr))

	// ── 2b. Resolution as tsnet itself performs it ───────────────────────────
	// srv.Dial resolves internally, so a failure there is ambiguous between
	// "no address" and "no route". Ask the netmap path directly first, by
	// dialing a port nothing listens on: a resolution failure names the host, a
	// routing failure does not.
	rc, rcc := context.WithTimeout(ctx, 12*time.Second)
	_, nameErr := srv.Dial(rc, "tcp", privateName+":9")
	rcc()
	unresolved := nameErr != nil && (strings.Contains(nameErr.Error(), "no such host") ||
		strings.Contains(nameErr.Error(), "server misbehaving") ||
		strings.Contains(nameErr.Error(), "DNS lookup returned no results"))
	check("dns.tsnet_can_resolve", !unresolved,
		"dial %s:9 -> %v (a DNS-shaped error here means tsnet cannot resolve the name at all)",
		privateName, errStr(nameErr))

	// ── 3. Dial the authorised target by NAME, repeatedly ────────────────────
	var dialErrs []string
	remotes := map[string]int{}
	for i := 0; i < iterations; i++ {
		c, cc := context.WithTimeout(ctx, 15*time.Second)
		conn, err := srv.Dial(c, "tcp", privateName+":8000")
		cc()
		if err != nil {
			dialErrs = append(dialErrs, err.Error())
			continue
		}
		remotes[conn.RemoteAddr().String()]++
		conn.Close()
	}
	rem := make([]string, 0, len(remotes))
	for k, n := range remotes {
		rem = append(rem, fmt.Sprintf("%s x%d", k, n))
	}
	sort.Strings(rem)
	check("dial.gateway.attempted", len(dialErrs) == 0,
		"%d/%d connected; errors=%v", iterations-len(dialErrs), iterations, firstN(dialErrs, 2))
	check("dial.gateway.remote_addr", len(remotes) == 1 && remotes[wantAddr+":8000"] == iterations,
		"want %s:8000 x%d; got %v", wantAddr, iterations, rem)

	// ── 4. The dialed target must be the real Supabase gateway ───────────────
	client := &http.Client{
		Timeout:   20 * time.Second,
		Transport: &http.Transport{DialContext: srv.Dial},
	}
	ver, verErr := gatewayVersion(ctx, client)
	check("gateway.is_supabase", verErr == nil && ver != "",
		"GET http://%s:8000/ -> server=%q err=%v", privateName, ver, errStr(verErr))

	// ── 5. The transaction pool answers on the private name ──────────────────
	pgOK, pgDetail := pgHandshake(ctx, srv, privateName+":6543")
	check("dial.supavisor.handshake", pgOK, "%s", pgDetail)

	// ── 6. Negative: ports this identity is not granted ──────────────────────
	for _, p := range []string{"5432", "4367", "22"} {
		c, cc := context.WithTimeout(ctx, 8*time.Second)
		conn, err := srv.Dial(c, "tcp", privateName+":"+p)
		cc()
		if err == nil {
			conn.Close()
		}
		check("negative.port_"+p+"_blocked", err != nil, "dial %s:%s -> err=%v", privateName, p, errStr(err))
	}

	// ── 7. Negative: the name must not become a way to reach another node ────
	// A wrong split-DNS answer that pointed somewhere else would show up as a
	// successful dial to a different address; check 3 already covers that. This
	// covers the other direction: the compiled allowlist idea only holds if the
	// name maps to the data host and nothing else in the tailnet answers for it.
	check("dns.single_authority", len(seen) <= 1,
		"distinct answer sets observed: %d", len(seen))

	log.Println(strings.Repeat("=", 78))
	passed, failed := 0, 0
	for _, r := range results {
		if r.pass {
			passed++
		} else {
			failed++
		}
	}
	log.Printf("RESULT %d/%d checks passed", passed, passed+failed)
	if failed == 0 {
		log.Println("VERDICT GREEN — tsnet resolves the private name reliably from the bridge runtime")
	} else {
		log.Println("VERDICT RED — see failures above; §18 bounded fallback applies")
	}
	log.Println("probe complete; idling so the log can be read without a restart loop")
	select {}
}

// gatewayVersion asks the Supabase gateway for anything at all and reports the
// header that identifies it. A TCP connect proves routing; only a real response
// proves the thing on the other end is the data plane.
func gatewayVersion(ctx context.Context, c *http.Client) (string, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", "http://"+privateName+":8000/", nil)
	if err != nil {
		return "", err
	}
	resp, err := c.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if s := resp.Header.Get("Server"); s != "" {
		return s, nil
	}
	return fmt.Sprintf("status=%d", resp.StatusCode), nil
}

// pgHandshake sends a PostgreSQL SSLRequest and reads the single-byte reply.
// 'S' or 'N' both prove a real PostgreSQL-protocol speaker is listening; anything
// else means the connection reached something that is not Supavisor.
func pgHandshake(ctx context.Context, srv *tsnet.Server, addr string) (bool, string) {
	c, cc := context.WithTimeout(ctx, 15*time.Second)
	defer cc()
	conn, err := srv.Dial(c, "tcp", addr)
	if err != nil {
		return false, fmt.Sprintf("dial %s -> %v", addr, err)
	}
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(10 * time.Second))
	// length 8, then the SSLRequest magic 80877103.
	if _, err := conn.Write([]byte{0, 0, 0, 8, 4, 210, 22, 47}); err != nil {
		return false, fmt.Sprintf("write SSLRequest -> %v", err)
	}
	buf := make([]byte, 1)
	if _, err := io.ReadFull(conn, buf); err != nil {
		return false, fmt.Sprintf("read SSLRequest reply -> %v", err)
	}
	ok := buf[0] == 'S' || buf[0] == 'N'
	return ok, fmt.Sprintf("%s replied %q to SSLRequest (remote=%s)", addr, string(buf), conn.RemoteAddr())
}

func errStr(e error) string {
	if e == nil {
		return "<nil>"
	}
	return e.Error()
}

func firstN(s []string, n int) []string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}


// dumpNetmapDNS reports the DNS section of the netmap this node received. It is
// the difference between "the record is missing" and "the record is present but
// tsnet ignored it", and those have opposite remedies.
func dumpNetmapDNS(ctx context.Context, srv *tsnet.Server) {
	lc, err := srv.LocalClient()
	if err != nil {
		check("netmap.readable", false, "LocalClient: %v", err)
		return
	}
	c, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	w, err := lc.WatchIPNBus(c, ipn.NotifyInitialNetMap)
	if err != nil {
		check("netmap.readable", false, "WatchIPNBus: %v", err)
		return
	}
	defer w.Close()
	for {
		n, err := w.Next()
		if err != nil {
			check("netmap.readable", false, "netmap notify: %v", err)
			return
		}
		if n.NetMap == nil {
			continue
		}
		d := n.NetMap.DNS
		log.Printf("netmap.DNS.Domains       = %v", d.Domains)
		log.Printf("netmap.DNS.Resolvers     = %v", d.Resolvers)
		log.Printf("netmap.DNS.Routes keys   = %v", mapKeys(d.Routes))
		log.Printf("netmap.DNS.ExtraRecords  = %+v", d.ExtraRecords)
		found := false
		for _, r := range d.ExtraRecords {
			if strings.EqualFold(strings.TrimSuffix(r.Name, "."), privateName) {
				found = true
				log.Printf("  -> matching record: Name=%q Type=%q Value=%q", r.Name, r.Type, r.Value)
			}
		}
		check("netmap.has_extra_record", found,
			"%d extra record(s) delivered; %q present = %v", len(d.ExtraRecords), privateName, found)
		return
	}
}

func mapKeys[V any](m map[string]V) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}
