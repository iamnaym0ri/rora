// Rora Tailnet egress bridge.
//
// A Railway-private TCP listener that forwards every accepted connection to ONE
// fixed destination on the Rora Tailnet, over Tailscale userspace networking.
//
//	Rora backend ──► Railway private network ──► this bridge ──► Tailnet ──► rora-data:<port>
//
// WHY THIS EXISTS AT ALL
//
// Railway's container runtime does not give an application the privilege model
// for kernel-mode Tailscale (/dev/net/tun + CAP_NET_ADMIN). Tailscale can run in
// userspace inside such a container, but then outbound application traffic has
// to go through a SOCKS5/HTTP proxy — and Rora needs raw TCP to Supavisor, so
// teaching the Node PostgreSQL client to speak SOCKS5 would be the wrong fix in
// the wrong layer. A dedicated forwarder keeps the backend's clients completely
// ordinary: they dial a Railway-private host:port and know nothing about
// Tailscale.
//
// WHY NOT railtail
//
// railtail (half0wl/railtail) does the same core job and its approach is sound —
// tsnet, a fixed target, a plain TCP splice. Three things made it the wrong
// dependency for a security boundary in this program:
//
//   - it hardcodes Ephemeral: false, so every Railway redeploy would leave a
//     permanently registered Tailnet node behind, and the tag's membership would
//     grow without bound;
//   - it carries no LICENSE file at all;
//   - it has no tags or releases, so there is nothing to pin but a raw commit,
//     and it had not been pushed in nine months at the time of writing.
//
// So this is a Rora-owned equivalent, deliberately smaller, with one capability
// railtail does not have and that this program specifically needs:
//
// THE DESTINATION ALLOWLIST IS COMPILED IN.
//
// TARGET_ADDR is configuration, but it is checked against a constant list in
// this binary. A bridge that is handed rora-data:5432, the SSH port, or any
// other Tailnet node REFUSES TO START. That turns "the bridge only dials one
// place" from an operational promise into a property of the artifact — which
// matters because the whole point of the two-bridge design is that a compromised
// backend cannot talk the bridge into dialing somewhere else.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/http/pprof"
	"os"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"

	"tailscale.com/ipn"
	"tailscale.com/tsnet"
)

// RECON INSTRUMENTATION — candidate-only, and inert unless explicitly switched on.
//
// Both the benchmark and the pprof handlers are registered ONLY when
// RORA_BRIDGE_RECON is set, and only on the health port, which has no public
// domain and is reachable solely over Railway private networking. A profiling
// endpoint on a security boundary is a liability, so it is opt-in per deploy and
// the production bridges never set the variable.
const reconEnvVar = "RORA_BRIDGE_RECON"

func reconEnabled() bool { return strings.TrimSpace(os.Getenv(reconEnvVar)) != "" }

// The only destinations any Rora bridge may ever dial.
//
// This is the security control. It is a constant, not configuration: changing it
// is a code change that goes through review, not an environment variable that a
// compromised Railway account can flip. `:5432` (the Supavisor session pool) and
// the SSH port are absent deliberately — the program's frozen topology grants
// neither to this identity.
var allowedTargets = []string{
	"rora-data.tail3e8e6b.ts.net:8000", // Supabase gateway
	"rora-data.tail3e8e6b.ts.net:6543", // Supavisor, transaction pool

	// The OVH VPS while it is a CANDIDATE.
	//
	// CORRECTED 2026-09-03: this comment previously claimed the tailnet gave
	// tag:rora-backend-egress no grant to tag:rora-data-candidate, so that a
	// bridge holding this TARGET_ADDR would still be refused at the network. The
	// operator has since granted exactly that reach on TCP 8000 and 6543 to allow
	// the cutover, so the second control is no longer in force and this list is
	// now the ONLY thing standing between a bridge and the candidate host.
	//
	// Restoring the second control is part of the post-cutover policy cleanup:
	// once the VPS is promoted, these two lines are removed (not edited) because
	// it becomes rora-data and the first two entries already cover it.
	//
	// The MagicDNS name is used rather than data.rorasocial.com because the split
	// DNS route still resolves that name to the WSL host, and tsnet cannot consume
	// the split-DNS route in any case (proven in an earlier phase).
	"rora-data-vps.tail3e8e6b.ts.net:8000", // Supabase gateway (candidate)
	"rora-data-vps.tail3e8e6b.ts.net:6543", // Supavisor transaction pool (candidate)
}

// safeTunnelMTU is the tsnet tunnel MTU this bridge runs with, and it is a
// correctness fix rather than a tuning knob.
//
// Tailscale defaults the tunnel to 1280 bytes. On Railway's egress path that
// produces WireGuard datagrams (~1280 + 32 WireGuard + 28 UDP/IP) that are
// silently dropped, and because no ICMP "fragmentation needed" comes back, path
// MTU discovery never learns. The result is a blackhole with a very specific
// signature, measured from inside Railway before this constant existed:
//
//	HTTP through the gateway bridge : 512 B crossed in 88ms, 1024 B HUNG forever
//	PG through the pg bridge        : 1 KiB crossed,        16 KiB HUNG forever
//
// Every proof this program had run until then moved only small payloads — a
// version header, a `select 1`, a session row — so the fault was invisible and
// had been latent since the bridges were built. A 2.45 MiB image did not
// transfer at all; three attempts each hung for undici's full 300s body timeout.
//
// 1100 is chosen with margin, not as the measured maximum. At this value the
// same sweep crosses every size from 512 B to 64 KiB over HTTP and up to 1 MiB
// of PostgreSQL result, in well under a second each.
//
// TS_DEBUG_MTU is Tailscale's own knob for this (net/tstun/mtu.go). It is set
// here rather than left to an environment variable so the correction travels
// with the artifact: a fresh deploy is right without anyone remembering to
// configure it. An explicitly set environment variable still wins, so the value
// can be raised or lowered without a rebuild while investigating.
const safeTunnelMTU = "1100"

const (
	// Readiness is deliberately more than "the process is up". A bridge whose
	// tailnet session is unauthenticated, or whose one permitted destination is
	// unreachable, forwards nothing — it is a process that answers TCP and then
	// hangs, which is the worst failure to present to a load balancer.
	//
	// The check is bounded and read-only: tailnet state, then a TCP dial of the
	// compiled destination, then for the gateway an HTTP request whose STATUS is
	// read and whose body is discarded. It creates nothing and writes nothing.
	healthCacheFor  = 5 * time.Second
	healthDialLimit = 5 * time.Second

	dialTimeout      = 10 * time.Second
	shutdownGrace    = 5 * time.Second
	maxConcurrent    = 512 // bounded: a bridge must not become an unbounded fan-out
	tailscaleStateIn = "/tmp/rora-tail-bridge"
)

func env(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

// targetAllowed reports whether addr is one of the compiled-in destinations.
// Exact string match on purpose: no normalisation, no prefix matching, no
// "close enough". A destination this binary does not already know about is not
// a destination it may dial.
func targetAllowed(addr string) bool {
	for _, allowed := range allowedTargets {
		if addr == allowed {
			return true
		}
	}
	return false
}

func main() {
	log.SetFlags(0)

	target := strings.TrimSpace(os.Getenv("TARGET_ADDR"))
	if target == "" {
		log.Fatalf("rora-tail-bridge: TARGET_ADDR is required (one of: %s)", strings.Join(allowedTargets, ", "))
	}
	if !targetAllowed(target) {
		// The refusal names the permitted set, because an operator debugging a
		// typo needs that, and it discloses nothing an attacker does not already
		// have by reading this file.
		log.Fatalf("rora-tail-bridge: REFUSED — TARGET_ADDR %q is not an allowed destination. Allowed: %s",
			target, strings.Join(allowedTargets, ", "))
	}

	listenPort := env("LISTEN_PORT", env("PORT", ""))
	if listenPort == "" {
		log.Fatal("rora-tail-bridge: LISTEN_PORT (or PORT) is required")
	}

	// Before any tsnet machinery reads it. See safeTunnelMTU for why this is not
	// optional.
	if os.Getenv("TS_DEBUG_MTU") == "" {
		if err := os.Setenv("TS_DEBUG_MTU", safeTunnelMTU); err != nil {
			log.Fatalf("rora-tail-bridge: could not set the tunnel MTU: %v", err)
		}
	}

	hostname := env("TS_HOSTNAME", "rora-rail-bridge")
	authKey := strings.TrimSpace(os.Getenv("TS_AUTHKEY"))
	if authKey == "" {
		log.Fatal("rora-tail-bridge: TS_AUTHKEY is required")
	}

	srv := &tsnet.Server{
		Hostname: hostname,
		AuthKey:  authKey,
		// Ephemeral is the reason this binary exists rather than railtail.
		// Railway replaces containers on every deploy; a non-ephemeral node
		// would leave a registered machine behind each time, and the set of
		// devices carrying the egress tag would grow forever. An ephemeral node
		// is removed by the control plane shortly after it goes away.
		Ephemeral: true,
		// Userspace networking: no /dev/net/tun, no CAP_NET_ADMIN, which is
		// precisely what a Railway container can offer.
		UserLogf: func(format string, args ...any) { log.Printf("[tsnet] "+format, args...) },
		Dir:      tailscaleStateIn,
	}
	defer srv.Close()

	if _, err := srv.Up(context.Background()); err != nil {
		log.Fatalf("rora-tail-bridge: failed to join the tailnet: %v", err)
	}

	// Listen on the Railway PRIVATE network only. Railway assigns no public
	// domain unless one is explicitly created, and none is created for these
	// services; binding [::] here is the container's own interface, not the
	// internet.
	listener, err := net.Listen("tcp", "[::]:"+listenPort)
	if err != nil {
		log.Fatalf("rora-tail-bridge: failed to listen on :%s: %v", listenPort, err)
	}
	defer listener.Close()

	// The auth key is never logged, here or anywhere.
	log.Printf("rora-tail-bridge ready — hostname=%s listen=:%s target=%s (allowlisted) tunnelMTU=%s",
		hostname, listenPort, target, os.Getenv("TS_DEBUG_MTU"))

	// Health listens on its own port. The forwarding port carries raw TCP — for
	// the gateway that is HTTP bound for envoy, for the pg bridge it is the
	// PostgreSQL wire protocol — so answering health there would mean parsing
	// and possibly corrupting proxied traffic. A separate port keeps the
	// forwarder a forwarder.
	if hp := strings.TrimSpace(os.Getenv("HEALTH_PORT")); hp != "" {
		go serveHealth(srv, hp, target)
	}

	sem := make(chan struct{}, maxConcurrent)
	var wg sync.WaitGroup

	for {
		conn, err := listener.Accept()
		if err != nil {
			if errors.Is(err, net.ErrClosed) {
				break
			}
			log.Printf("accept error: %v", err)
			continue
		}

		select {
		case sem <- struct{}{}:
		default:
			// Refuse rather than queue without bound. A backend that opens more
			// than maxConcurrent connections has a problem the bridge must not
			// absorb into memory.
			log.Printf("refusing connection: %d concurrent forwards already open", maxConcurrent)
			_ = conn.Close()
			continue
		}

		wg.Add(1)
		go func(c net.Conn) {
			defer wg.Done()
			defer func() { <-sem }()
			if err := forward(srv, c, target); err != nil {
				log.Printf("forward error: %v", err)
			}
		}(conn)
	}

	done := make(chan struct{})
	go func() { wg.Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(shutdownGrace):
	}
}

// forward splices one accepted connection to the fixed Tailnet destination.
//
// `target` is the allowlisted constant resolved at startup — it is never taken
// from the connection, from a header, or from anything the caller can influence.
// There is no protocol parsing here at all, which is what lets the same binary
// carry both HTTP to the Supabase gateway and the PostgreSQL wire protocol to
// Supavisor without understanding either.
func forward(srv *tsnet.Server, client net.Conn, target string) error {
	defer client.Close()

	ctx, cancel := context.WithTimeout(context.Background(), dialTimeout)
	defer cancel()

	upstream, err := srv.Dial(ctx, "tcp", target)
	if err != nil {
		return fmt.Errorf("dial %s over tailnet: %w", target, err)
	}
	defer upstream.Close()

	// Copy both directions and stop as soon as either side finishes, so a closed
	// client cannot leave a half-open connection to the data host.
	errc := make(chan error, 2)
	go func() { _, err := io.Copy(upstream, client); errc <- err }()
	go func() { _, err := io.Copy(client, upstream); errc <- err }()

	if err := <-errc; err != nil && !errors.Is(err, net.ErrClosed) && !errors.Is(err, io.EOF) {
		return err
	}
	return nil
}


// ── Readiness ────────────────────────────────────────────────────────────────

type healthReport struct {
	OK        bool   `json:"ok"`
	Hostname  string `json:"hostname"`
	Tailnet   string `json:"tailnet"`          // the backend state, e.g. "Running"
	Target    string `json:"target"`           // the compiled destination
	DialMs    int64  `json:"dial_ms"`
	HTTPCode  int    `json:"http_status,omitempty"`
	Detail    string `json:"detail,omitempty"` // why it is not ok, never a credential
	CheckedAt string `json:"checked_at"`
}

var (
	healthMu   sync.Mutex
	healthLast healthReport
	healthWhen time.Time
)

// serveHealth exposes GET /health. Railway probes it to gate a deploy, and the
// standby health tooling reads the same endpoint, so the two never disagree.
func serveHealth(srv *tsnet.Server, port, target string) {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		rep := checkHealth(srv, target)
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		if !rep.OK {
			w.WriteHeader(http.StatusServiceUnavailable)
		}
		_ = json.NewEncoder(w).Encode(rep)
	})
	if reconEnabled() {
		// GET /recon/fetch?path=/storage/v1/...&n=3
		//
		// Downloads the object through tsnet FROM INSIDE THIS PROCESS and discards
		// the bytes. That is the measurement the ladder is missing: it uses the same
		// tsnet stack and the same WAN path as a forwarded connection, but it never
		// touches the accept loop, the Railway-internal TCP hop, or the io.Copy
		// pair. If this is as slow as a forwarded transfer, the forwarding code is
		// exonerated and the ceiling is tsnet or the path; if it is much faster, the
		// forwarding code is implicated.
		mux.HandleFunc("/recon/fetch", func(w http.ResponseWriter, r *http.Request) {
			path := r.URL.Query().Get("path")
			reps := 1
			if n := r.URL.Query().Get("n"); n != "" { fmt.Sscanf(n, "%d", &reps) }
			apikey := r.Header.Get("x-recon-apikey")
			client := &http.Client{
				Timeout: 5 * time.Minute,
				// Keep-alives ON: a fresh TCP handshake per repetition would measure
				// connection setup, and reuse is what a real transfer gets.
				Transport: &http.Transport{DialContext: srv.Dial},
			}
			type run struct {
				Bytes int64   `json:"bytes"`
				Ms    int64   `json:"ms"`
				TTFB  int64   `json:"ttfb_ms"`
				Mbps  float64 `json:"mbit_s"`
				Code  int     `json:"http_status"`
				Err   string  `json:"error,omitempty"`
			}
			out := []run{}
			// Process CPU time across the whole set of transfers. This is the number
			// that separates "the userspace stack cannot go faster" from "something
			// else is throttling us": moving 40 MiB in ~10s while burning a whole
			// core means CPU-bound; doing it at a few percent means we are waiting.
			var ru0 syscall.Rusage
			_ = syscall.Getrusage(syscall.RUSAGE_SELF, &ru0)
			wall0 := time.Now()
			for i := 0; i < reps; i++ {
				t0 := time.Now()
				req, _ := http.NewRequest("GET", "http://"+target+path, nil)
				if apikey != "" {
					req.Header.Set("apikey", apikey)
					req.Header.Set("authorization", "Bearer "+apikey)
				}
				resp, err := client.Do(req)
				if err != nil { out = append(out, run{Err: err.Error()}); continue }
				ttfb := time.Since(t0)
				n, _ := io.Copy(io.Discard, resp.Body)
				resp.Body.Close()
				d := time.Since(t0)
				out = append(out, run{Bytes: n, Ms: d.Milliseconds(), TTFB: ttfb.Milliseconds(),
					Mbps: float64(n*8) / d.Seconds() / 1e6, Code: resp.StatusCode})
			}
			var ru1 syscall.Rusage
			_ = syscall.Getrusage(syscall.RUSAGE_SELF, &ru1)
			cpuSec := func(a, b syscall.Timeval) float64 {
				return float64(b.Sec-a.Sec) + float64(b.Usec-a.Usec)/1e6
			}
			userS := cpuSec(ru0.Utime, ru1.Utime)
			sysS := cpuSec(ru0.Stime, ru1.Stime)
			wallS := time.Since(wall0).Seconds()

			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"cpu_user_s": userS, "cpu_sys_s": sysS, "wall_s": wallS,
				"cores_busy": (userS + sysS) / wallS,
				"target": target, "mtu": os.Getenv("TS_DEBUG_MTU"),
				"gomaxprocs": runtime.GOMAXPROCS(0), "numcpu": runtime.NumCPU(),
				"goroutines": runtime.NumGoroutine(), "runs": out,
			})
		})
		mux.HandleFunc("/debug/pprof/", pprof.Index)
		mux.HandleFunc("/debug/pprof/profile", pprof.Profile)
		log.Printf("RECON ENABLED — /recon/fetch and /debug/pprof on :%s (private network only)", port)
	}

	s := &http.Server{
		Addr:              "[::]:" + port,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Printf("health endpoint on :%s/health", port)
	if err := s.ListenAndServe(); err != nil {
		log.Printf("health endpoint stopped: %v", err)
	}
}

// checkHealth answers the three questions separately, and says which one failed.
// Results are cached briefly: a health probe every few seconds must not become a
// source of load on a tunnel whose whole point is that it is narrow.
func checkHealth(srv *tsnet.Server, target string) healthReport {
	healthMu.Lock()
	if time.Since(healthWhen) < healthCacheFor && healthLast.CheckedAt != "" {
		defer healthMu.Unlock()
		return healthLast
	}
	healthMu.Unlock()

	rep := healthReport{
		Hostname:  env("TS_HOSTNAME", "rora-rail-bridge"),
		Target:    target,
		CheckedAt: time.Now().UTC().Format(time.RFC3339),
	}

	// 1. Is the tailnet session actually authenticated? A tsnet server that is
	//    still NeedsLogin will accept connections and fail every dial.
	ctx, cancel := context.WithTimeout(context.Background(), healthDialLimit)
	defer cancel()
	if lc, err := srv.LocalClient(); err == nil {
		if st, err := lc.StatusWithoutPeers(ctx); err == nil {
			rep.Tailnet = st.BackendState
		}
	}
	if rep.Tailnet != ipn.Running.String() {
		rep.Detail = "tailnet not running"
		return remember(rep)
	}

	// 2. Can the one permitted destination be reached?
	t0 := time.Now()
	conn, err := srv.Dial(ctx, "tcp", target)
	rep.DialMs = time.Since(t0).Milliseconds()
	if err != nil {
		rep.Detail = "target dial failed"
		return remember(rep)
	}

	// 3. For the gateway, prove something speaks HTTP on the other end. Any
	//    status is success — envoy answers an unauthenticated GET with 401, and
	//    that is a healthier signal than 200 would be. The body is discarded and
	//    never logged; it names buckets and keys.
	if strings.HasSuffix(target, ":8000") {
		conn.Close()
		client := &http.Client{
			Timeout:   healthDialLimit,
			Transport: &http.Transport{DialContext: srv.Dial, DisableKeepAlives: true},
		}
		resp, err := client.Get("http://" + target + "/")
		if err != nil {
			rep.Detail = "gateway did not answer HTTP"
			return remember(rep)
		}
		io.Copy(io.Discard, io.LimitReader(resp.Body, 1024))
		resp.Body.Close()
		rep.HTTPCode = resp.StatusCode
	} else {
		conn.Close()
	}

	rep.OK = true
	return remember(rep)
}

func remember(rep healthReport) healthReport {
	healthMu.Lock()
	healthLast, healthWhen = rep, time.Now()
	healthMu.Unlock()
	return rep
}
