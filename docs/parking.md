Rora Cloudflare CDN Program

Claude Opus Execution Brief — Public Media CDN + Cache Safety + Benchmark Certification

Executor: Claude Opus
Mode: Begin only after Cloudflare reports the rorasocial.com zone ACTIVE.
Purpose: Put Cloudflare in front of api.rorasocial.com, cache only Rora's explicitly public Media Gateway responses, prove that all dynamic/private API traffic remains uncached, benchmark MISS vs HIT behavior, and leave the CDN production-ready before the final managed-Supabase → OVH cutover.

This is a public delivery/CDN phase. It is not a private-data-plane migration phase.

0. WAIT GATE — DO NOT MUTATE UNTIL CLOUDFLARE IS ACTIVE

The operator has already:

added rorasocial.com to Cloudflare Free
changed Namecheap nameservers to:
    hazel.ns.cloudflare.com
    isaac.ns.cloudflare.com

configured Cloudflare DNS so:
    rorasocial.com       DNS-only
    www.rorasocial.com   DNS-only
    api.rorasocial.com   PROXIED

At the time this brief was prepared, Cloudflare was still waiting for registrar propagation.

Before doing anything else, prove:

Cloudflare zone status = active
authoritative NS = Cloudflare nameservers
api.rorasocial.com is proxied through Cloudflare
rorasocial.com remains DNS-only to Vercel
www.rorasocial.com remains DNS-only to Vercel
MX/TXT mail records remain DNS-only

Use both Cloudflare zone state and external DNS resolution.

If the zone is not ACTIVE:

STOP WITH WAITING_FOR_CLOUDFLARE_ACTIVATION.

Do not partially configure caching against a pending zone.

1. Locked Rora Architecture

Do not change the platform separation:

USER
  |
  +--------------------------+
  |                          |
  v                          v
rorasocial.com          api.rorasocial.com
Vercel                  Cloudflare
frontend                    |
                            v
                         Railway
                         backend
                            |
                    private Rora transport
                            |
                            v
                        data plane

Current production authority during this phase:

Managed Supabase = production PRIMARY

Certified future data plane:

OVH rora-data-vps = certified candidate

Cloudflare must not know or connect directly to:

OVH VPS
Tailscale
PostgreSQL
Supavisor
Supabase Storage origin
Railway-private bridge names
private DNS

Cloudflare's origin is the normal public Rora application authority:

https://api.rorasocial.com

The Railway backend remains the sole application boundary to private data.

2. What The Prior Infrastructure Program Already Proved

Do not recreate candidate infrastructure.

The OVH private data plane has already been certified GREEN.

Latest direct-bind certification established approximately:

real Rora integration             27/27 PASS
fixtures                          0 leaked

API p50                           ~20 ms
PG select p50                     ~17 ms
PG connect                        ~71–73 ms
40 MiB origin transfer            ~723–792 Mbit/s
post-reboot 40 MiB                ~735 Mbit/s

public :8000                      blocked
public :6543                      blocked
public :5432                      blocked
Tailscale Serve                   disabled
direct Tailnet bind               certified
TS_DEBUG_MTU                      1100 required

The private origin path is production-class.

A CDN is now an optimization for:

global public-media delivery;

origin offload;

repeated reads;

edge latency;

resilience to demand spikes.

It is not being installed to hide a broken origin.

3. Do Not Depend On Candidate Railway Services

A Codex cleanup pass may remove:

rora-tail-gateway-vps
rora-tail-pg-vps
rora-vps-probe
rora-rail-gateway-vps-*
rora-rail-pg-vps-*

This Cloudflare phase must not require them.

Cloudflare testing happens against:

api.rorasocial.com

which is the real public Rora API authority.

If a later final cutover replaces the data source behind Railway, the public URL remains unchanged.

4. Cloudflare Free-Plan Constraints / Capabilities

Assume current Cloudflare Free plan unless live account state proves otherwise.

Current Cloudflare platform facts to respect:

Cache Rules available on Free
Free Cache Rules count: 10
only GET / HEAD are cacheable
default cache key includes full URL + query string
Free/Pro/Business maximum cacheable file size: 512 MB
Tiered Cache available on Free
purge by URL available on all tiers

Do not enable paid features without operator approval.

Specifically do NOT buy/enable automatically:

Cache Reserve
Argo Smart Routing
Advanced Certificate Manager
paid Workers
paid image/video products

Workers are not required for this design.

5. Credential Model

Never use the Cloudflare Global API Key.

Prefer scoped API tokens.

5A. Configuration token

If Opus will configure the zone through API, require a short-lived/scoped token restricted as tightly as Cloudflare permits to rorasocial.com.

Likely required capabilities include:

Zone Read
DNS Read
Zone Settings Edit            # if SSL/TLS setting needs mutation
Cache Rules Edit
Cache Purge

Cloudflare's Cache Rules API currently also documents these permissions:

Zone > Cache Rules > Edit
Account Rulesets > Edit
Account Filter Lists > Edit

Use only the permissions actually required by the API route being called.

Do not request DNS Write unless a real DNS correction is necessary.

Do not store this configuration token in:

repository;

Vercel;

frontend;

VPS;

logs.

If no suitable API token exists, stop at:

CREDENTIAL_GATE

and report the exact minimum permissions the operator must create.

5B. Runtime purge token

If this phase implements automatic cache purge on media removal/moderation, use a separate runtime token with only:

Cache Purge
resource: rorasocial.com only

Store that runtime token only as a Railway server-side secret.

Never expose it to the browser.

Do not reuse the broad setup/configuration token at runtime.

6. DNS Recon — Preserve Existing Hosting

Before changing Cloudflare configuration, read the live DNS zone and compare it to the pre-Cloudflare intent.

Required shape:

rorasocial.com
    -> Vercel
    Proxy: DNS only

www.rorasocial.com
    -> Vercel
    Proxy: DNS only

api.rorasocial.com
    -> Railway custom-domain target
    Proxy: Proxied / orange cloud

MX / SPF / DKIM / DMARC / Resend records
    Proxy: DNS only

Do not casually alter:

mail records;

Vercel records;

Railway origin target.

Report any discrepancy before mutation.

7. Cloudflare Proxy Baseline Before Cache Rules

Once the zone is active and api is proxied, prove ordinary API traffic survives Cloudflare before caching changes.

Test:

api.rorasocial.com resolves to Cloudflare anycast
HTTPS handshake succeeds
Cloudflare response headers exist (for example CF-Ray / server evidence)
normal safe API GET works
api.rorasocial.com health works
CORS behavior remains correct
Realtime/SSE endpoint remains functional
large response streaming remains functional
no redirect loop
no 52x Cloudflare origin error

Record pre-rule latency.

If proxying breaks the API:

identify the cause;

prefer a reversible Cloudflare fix;

if necessary, temporarily make api DNS-only to restore production;

do not continue into caching while the base proxy path is unhealthy.

8. SSL/TLS — Use Full (Strict) If Origin Supports It

Railway already serves api.rorasocial.com over HTTPS with a normal public certificate.

Verify Cloudflare → Railway origin certificate validity first.

Target:

Visitor -> Cloudflare       HTTPS
Cloudflare -> Railway       HTTPS with certificate validation

Preferred Cloudflare encryption mode:

Full (strict)

Do NOT use Flexible SSL.

Before changing the zone setting, prove the Railway origin:

accepts HTTPS on 443;

presents an unexpired publicly trusted certificate;

certificate matches the relevant hostname/target.

After Full (strict), re-test:

API health;

no redirect loop;

no Cloudflare 525/526;

normal HTTPS behavior.

Because rorasocial.com and www are DNS-only, the main proxied hostname affected here is api.rorasocial.com.

Do not deploy Cloudflare Origin CA to Railway unless there is a concrete need.

9. Understand The Existing Rora Media Contract Before Caching

Read the real Media Gateway implementation and tests.

Frozen public contract:

GET /media/v1/o/<opaque-reference>
HEAD /media/v1/o/<opaque-reference>

optional query:
    ?v=...
    &dl=1

The gateway already supports:

streaming;

Range;

HEAD;

conditional semantics;

opaque signed references;

strict Storage URL parsing;

no SSRF;

provider-origin containment.

Private media/resource routes are separate.

Do not assume path semantics from this brief if code differs.

Map:

PUBLIC CACHEABLE MEDIA ROUTE(S)
PRIVATE / AUTHENTICATED MEDIA ROUTE(S)
CHANNEL ATTACHMENT ROUTE(S)
RESOURCE CORE PRIVATE ROUTE(S)

Only explicitly public media may ever become CDN-cacheable.

10. Safety Principle — Default API Bypass

Cloudflare must behave as:

api.rorasocial.com/*
    DEFAULT = BYPASS CACHE

Then make one narrow exception:

api.rorasocial.com/media/v1/o/*
    GET / HEAD only
    explicitly public media
    ELIGIBLE FOR CACHE

This protects:

API JSON;

sessions;

authenticated endpoints;

Realtime/SSE;

Admin;

mutations;

private resources;

private channel attachments;

any future API route added under the same hostname.

Do not rely only on Cloudflare's default static-extension behavior.

Create an explicit default-bypass rule for the API hostname.

11. Cache Rule Ordering — CRITICAL

Cloudflare Cache Rules are stackable and the last matching rule wins for conflicting settings.

Use this conceptual order:

RULE 1 — Rora API Default Bypass
match:
    host == api.rorasocial.com
action:
    Bypass cache


RULE 2 — Rora Public Media Cache
match:
    host == api.rorasocial.com
    path starts with /media/v1/o/
    method in GET, HEAD
action:
    Eligible for cache

The media rule must be ordered AFTER the broad API bypass so it overrides bypass only for the narrow public media contract.

Verify final expression syntax using live Cloudflare Rules language/API.

Do not create a broad "cache everything on api.rorasocial.com" rule.

12. Preserve The Default Cache Key Initially

Do not create a custom cache key in the first production rollout.

Cloudflare's default cache key includes:

scheme;

hostname;

URI path;

query string;

selected request headers.

This is desirable initially because Rora's route may use:

?v=...
&dl=1

Keep query strings distinct.

Do NOT use:

Ignore Query String;

custom cookie key;

custom header key;

device-specific cache key.

This keeps purge semantics straightforward and prevents accidental collision between different media variants/dispositions.

If dl=1 only changes response headers, separate entries are still safer than incorrectly sharing them during initial rollout.

13. Origin-Owned Cache Headers

Prefer having the Rora Media Gateway express the cache contract explicitly.

Do not force caching by telling Cloudflare to ignore all origin cache-control.

For PUBLIC media, inspect the existing response headers and introduce a deliberate policy if needed.

Conceptual target:

Cache-Control:
    browser-facing conservative public TTL

Cloudflare-CDN-Cache-Control:
    explicit Cloudflare edge TTL / stale behavior

Do not blindly copy example numbers.

First determine:

whether public media references are immutable/versioned;

how deletion/moderation works;

how quickly removed media must disappear;

whether a purge hook can identify every public URL for an object.

Initial safety preference:

short/moderate browser TTL
longer edge TTL only when invalidation is proven

Do not add immutable unless URL immutability and removal semantics justify it.

For PRIVATE / AUTHENTICATED media:

Cache-Control: private, no-store

or the existing equivalent must remain authoritative.

Never send public CDN cache headers from a private route.

14. Cacheability Guards

For the public Media Gateway, prove before enabling a long-lived cache:

no Set-Cookie on public media responses
response does not vary by user identity
same opaque URL always returns same public bytes while valid
authorization/session does not change the public representation
Content-Length is correct where required
Content-Type is correct
Content-Disposition behavior for dl=1 is correct

If the public media response varies by authentication or cookie, STOP and redesign the cache contract before caching.

Do not strip Set-Cookie merely to force cacheability unless the gateway is first proven not to need it.

15. Invalidation / Moderation Safety — MUST BE EXPLICIT

A CDN can continue serving a public object after the origin would stop serving it.

This matters for:

deletion;

moderation removal;

owner removal;

replacement;

access-policy change.

Before declaring CDN GREEN, classify Rora public media invalidation.

Preferred case: versioned immutable public references

If:

new media bytes produce a new reference/version;

old public media removal can identify the old public URL;

then:

use versioning for normal updates;

use Cloudflare purge-by-URL for removals/moderation.

If exact purge cannot yet be guaranteed

Use a conservative Cloudflare edge TTL so the maximum stale-removal window is bounded and documented.

Do not use a day/week/month-long edge TTL while deletion semantics are unresolved.

If automatic purge is practical

Implement the smallest server-side hook:

Rora media becomes invalid/publicly unavailable
    ->
server computes exact public Media Gateway URL(s)
    ->
Cloudflare purge-by-URL

Runtime token:

Cache Purge only;

rorasocial.com only;

Railway secret;

never browser-visible.

Purge failure must:

be logged/observable;

not restore content at origin;

retry safely if current Rora job infrastructure permits.

Do not make Cloudflare availability a prerequisite for the actual DB deletion/moderation transaction.

Cloudflare purge is cache invalidation, not source-of-truth mutation.

16. Purge Runbook Regardless Of Automatic Hook

Even if automatic purge is implemented, create an operator runbook for:

purge one public media URL
purge a set of URLs
emergency purge of /media/v1/o/ prefix if plan/API supports and needed
emergency purge of api hostname / full zone only as last resort

Prefer single-file/URL purge.

Do not routinely use Purge Everything.

Record Cloudflare Free purge limits, but do not optimize prematurely; current Rora media volume is small.

17. Tiered Cache

After basic cache correctness is GREEN, evaluate enabling Cloudflare Tiered Cache.

Current Cloudflare Free plan supports Tiered Cache / Smart Tiered Cache.

Goal:

edge MISS
    ->
upper tier
    ->
Railway origin only when required

Benefits:

fewer requests to Railway;

higher global hit ratio;

less repeated origin media transfer.

Enable only if:

available on the current zone;

no paid add-on is required;

basic MISS/HIT behavior is already correct.

Do not enable Cache Reserve.

Do not provide a cloud-region hint unless the real Railway origin/provider mapping is known and justified.

18. No CDN Caching For These Surfaces

Explicitly verify repeated requests NEVER become shared-cache HITs for:

normal JSON API
sessions
login/auth
Admin routes
write/mutation endpoints
private Resource Core media
Channel Hub private attachments
private member/owner media
Realtime / SSE
WebSocket upgrades if any
error responses containing user-specific data

Use repeated requests and inspect:

CF-Cache-Status
Age
Cache-Control
Set-Cookie
Vary

The correct result may be:

DYNAMIC
BYPASS

depending on Cloudflare's response-time/request-time decision.

The unacceptable result is a shared HIT for user-specific/private content.

19. Browser / Provider Containment

Cloudflare does not change Rora's trust model.

Re-prove that normal browser-facing media URLs remain:

https://api.rorasocial.com/media/v1/o/...

and never reveal:

managed Supabase origin;

VPS IP;

Tailscale;

Railway-private hostname;

Storage origin;

Supavisor;

PostgreSQL.

Cloudflare response headers such as CF-Ray are expected.

Do not leak internal origin values in:

redirects;

Location headers;

error bodies;

CORS;

Content-Disposition;

cache diagnostics.

The operator separately plans to remove unused:

VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY

from the Vercel build.

If they are still present when this brief executes, report them but do not let that unrelated cleanup block public-media cache certification unless the user has specifically delegated the removal to this session.

20. CDN Benchmark Harness — ISOLATED FROM PRIVATE-DATA-PLANE CERTIFICATION

Do not recreate the old Railway candidate benchmark services.

The private origin is already certified.

Create/reuse a lightweight test harness from an ordinary public client that exercises:

https://api.rorasocial.com/media/v1/o/<test-public-reference>

Use a real public Rora media object or safe public fixture.

Benchmark sizes where available:

~1 MiB
~5 MiB
~40 MiB

If current public media inventory does not naturally contain all sizes, create only safe temporary public fixtures through existing Rora test tooling and remove them afterward.

Do not expose private fixtures.

21. CDN Cache Lifecycle Benchmark

For each representative public object:

A. Purge / cold state

Purge the exact URL.

Verify the next request is not a HIT.

Record:

CF-Cache-Status
Age
CF-Ray / colo
TTFB
total duration
Mbit/s
response size
hash

Expected cold behavior is typically:

MISS

or another documented cold/revalidation status.

B. Warm same-edge state

Immediately request the exact same URL repeatedly.

Require:

CF-Cache-Status: HIT
Age increasing where applicable
identical bytes/hash
correct Content-Type
correct Content-Length

Measure:

TTFB;

total time;

throughput.

Run enough repetitions to show stable behavior.

C. Purge again

Purge exact URL.

Next request must cease being a HIT and repopulate.

This proves invalidation works, not just caching.

22. Benchmark Query Semantics

Test separately:

/media/v1/o/<ref>
/media/v1/o/<ref>?v=<existing-version>
/media/v1/o/<ref>?dl=1

where the current Rora contract supports them.

Because the default Cloudflare cache key includes the query string, these should not accidentally collide.

Verify:

correct disposition for dl=1;

version query semantics;

no stale variant crossing.

Do not optimize query keys during this phase.

23. HEAD Certification

Cloudflare can serve cacheable HEAD requests from the same cached representation as GET and may internally fetch GET on a cold HEAD.

Test:

cold HEAD
warm HEAD
GET after HEAD
HEAD after GET

Verify:

no body returned to caller for HEAD;

correct Content-Length;

correct Content-Type;

cache state behaves consistently;

no private header leakage.

24. Range / 206 Certification

Rora Media Gateway already supports byte ranges.

Cloudflare edge caching must preserve useful range behavior.

Test on a representative media object:

Range: bytes=0-99
Range: middle slice
Range: final slice
invalid/out-of-range request

Verify:

206 where appropriate
Content-Range correct
Content-Length correct
bytes/hash slice correct
416 where appropriate

Test both:

cold cache;

warm cache/HIT.

Determine whether Cloudflare serves the warm range entirely from edge cache.

Do not mark CDN GREEN if range behavior regresses.

25. Conditional / Revalidation Behavior

Where the gateway emits validators:

ETag
Last-Modified

test:

normal GET;

If-None-Match;

If-Modified-Since.

Ensure Cloudflare behavior does not break existing conditional semantics.

If validators are intentionally absent, document that rather than inventing them.

26. Error Caching Safety

Test safe errors on the media route:

invalid opaque reference
nonexistent reference
expired/invalid reference if supported
removed object fixture if safe

Do not accidentally long-cache authorization or not-found states in a way that would survive a newly valid object/reference.

Inspect cache status and TTL.

Prefer conservative/no caching for:

401;

403;

dynamic authorization failures;

sensitive 404s.

Do not set broad status-code TTL overrides unless required and proven safe.

27. Real API Regression Suite Through Cloudflare

After cache rules are active, exercise the real public API through Cloudflare.

At minimum:

health
representative public GET
representative authenticated GET if test credentials exist
safe write fixture
session lifecycle
Realtime/SSE connect + event
Media Gateway
Range
HEAD

All writes/fixtures must clean up.

Cloudflare proxying must not change:

API status codes;

cookies;

auth headers;

SSE delivery;

request bodies;

CORS.

28. Cache Security Regression Tests

Attempt to prove the dangerous failure modes do NOT occur.

Test:

request private route as unauthenticated
request same route authenticated
repeat from separate cookie/session context
inspect CF-Cache-Status

Ensure one user's response can never be served to another.

If practical, test different:

Cookie;

Authorization;

Origin.

No private/user-specific response may produce a shared cache HIT.

29. Performance Comparison To Record

Report at least:

ORIGIN / COLD MISS
    Cloudflare edge -> Railway -> current production data source

WARM HIT
    Cloudflare edge only

For each:

TTFB
total duration
Mbit/s
CF-Cache-Status
edge colo

Do not compare Cloudflare HIT throughput to the previous private Railway→VPS benchmark as if they are the same layer.

They answer different questions.

Current private-origin baseline remains recorded separately:

OVH certified origin ~700+ Mbit/s on large single streams

CDN success is:

repeat public reads terminate at Cloudflare edge
origin receives fewer bytes/requests
user-facing delivery remains correct and fast

30. Optional Cross-Colo Observation

A cache entry normally lives in the Cloudflare location serving a request.

If safe/easy, use a second geographically distinct public vantage to observe:

first request at second colo
subsequent HIT
Tiered Cache behavior if enabled

Do not provision paid infrastructure solely for this.

A same-colo MISS→HIT proof is sufficient for GREEN.

31. Observability

Add/document enough visibility to answer:

Is media being cached?
What is HIT ratio?
What is origin offload?
Are requests BYPASS/DYNAMIC unexpectedly?
Are purges succeeding?
Are private routes ever HIT?

Use available Cloudflare analytics/Cache Analytics on the Free plan where present.

Do not ship Cloudflare API secrets into analytics.

If runtime purge is implemented, add narrow server-side logging:

media reference/id, not secret token;

purge outcome;

timestamp;

retry/failure classification.

32. Rollback

Before changing rules/settings, save:

current DNS record state;

current Cloudflare rulesets;

current SSL/TLS mode;

current cache settings;

backend header behavior/diff.

Fast rollback must be documented.

For a cache-rule defect:

disable/remove public-media cache rule
keep broad API bypass
purge affected URLs or hostname

For a broader Cloudflare proxy defect:

set api.rorasocial.com to DNS-only

only as an emergency rollback.

Do not change nameservers back to Namecheap merely to undo a cache-rule mistake.

Cloudflare can remain authoritative DNS while api is DNS-only.

33. Repository Authority

Any backend cache-header/purge changes must live in the normal Rora repository.

Do not put Cloudflare secrets in Git.

Add infrastructure docs/config under an appropriate existing location, for example:

infra/cloudflare/
docs/reports/infrastructure/

Record:

rule names;

rule expressions;

rule order;

TTL rationale;

purge strategy;

rollback;

DNS/proxy contract;

SSL mode.

If Cloudflare configuration is API-created but not represented declaratively, at minimum export/document the live rules precisely so future automation can reproduce them.

34. Suggested Rule Names

Use clear names, e.g.:

Rora API — Default Bypass
Rora Public Media — CDN Cache

Avoid generic names like:

cache-rule-1
media
prod

Human beings eventually have to read these things after everyone has forgotten why they exist.

35. Cloudflare Final Architecture

Target:

                         PUBLIC INTERNET

                              User
                               |
                +--------------+--------------+
                |                             |
                v                             v
        rorasocial.com                api.rorasocial.com
          DNS-only                       PROXIED
             |                              |
             v                              v
           Vercel                      Cloudflare
                                          |
                         +----------------+----------------+
                         |                                 |
                         | normal/private API              | public media
                         | BYPASS                          | HIT when warm
                         v                                 |
                      Railway <----------------------------+
                         |
                    on MISS only
                         |
                 normal backend logic
                         |
                  private data plane

After the later VPS cutover, only the data source behind Railway changes:

Cloudflare -> Railway -> private bridge -> OVH

Cloudflare rules and public URLs should not need redesign.

36. GREEN Criteria

Return GREEN only if all applicable items pass:

Cloudflare zone is ACTIVE.

authoritative nameservers are Cloudflare.

apex and www remain DNS-only to Vercel.

api.rorasocial.com is proxied.

normal API works through Cloudflare.

TLS mode is Full (strict) or an explicitly justified secure equivalent.

no redirect/525/526 issue exists.

broad api.rorasocial.com cache policy is BYPASS.

only the public Media Gateway route is explicitly cache-eligible.

media rule order correctly overrides the broad bypass only for public GET/HEAD.

private API/resource/channel/session routes never produce shared cache HITs.

default query-string-sensitive cache key is preserved.

public media cache headers are explicit and safe.

private routes retain private/no-store semantics.

invalidation/moderation stale-content behavior is explicitly solved or safely bounded.

purge-by-URL is proven.

cold request proves MISS/non-HIT and correct origin bytes.

repeat request proves HIT.

cache HIT bytes/hash equal origin bytes.

HEAD behavior passes.

Range/206 behavior passes on cold and warm cache.

dl=1 / version query behavior does not collide.

error caching is safe.

API/session/SSE regression tests pass.

browser/provider containment remains intact.

no Cloudflare credential leaks.

no paid Cloudflare product was enabled without approval.

rollback procedure is documented and tested where safe.

production managed Supabase remains primary.

no final VPS production cutover occurred.

37. Required Report

Write:

docs/reports/infrastructure/cloudflare-public-media-cdn-certification.md

Required sections:

Executive Summary
Activation / Nameserver Proof
DNS / Proxy State
Credential Model
SSL/TLS
Pre-Rule API Baseline
Media Gateway Recon
Public vs Private Route Classification
Cache Rules / Ordering
Cache Key
Origin Cache Headers
Invalidation / Purge Strategy
Tiered Cache
API Bypass Proof
Private Cache Safety
MISS / HIT Benchmark
Query Variant Tests
HEAD
Range / 206
Conditional Requests
Error Caching
Real API Regression
Browser Containment
Observability
Rollback
Repository Authority
Remaining Pre-Cutover Items
Verdict
Evidence Index

38. STOP

When the CDN is GREEN:

STOP BEFORE FINAL DATA CUTOVER.

Do not:

migrate the final managed database;

switch Railway production data-plane variables to OVH;

rename rora-data-vps;

promote its Tailnet tag;

retire managed Supabase;

retire the old WSL data node.

The next major infrastructure phase after Cloudflare is the final production cutover:

fresh managed production state
    ->
certified OVH data plane
    ->
atomic production runtime switch
    ->
live verification
    ->
rollback window
    ->
backup / DR establishment

At CDN GREEN, report that the public delivery layer is ready and stop.