# Private Data Plane — Pre-Change Snapshot

**Captured:** 2026-08-31, immediately before the Private DNS + Exposure Lockdown phase.
**Purpose:** rollback reference. Every mutation this phase makes is reversible to the
state recorded here. Secrets are redacted throughout — no value in this file is a
credential.

---

## Host identity

```
kernel hostname : rora-Server
tailnet name    : rora-data
tailnet IPv4    : 100.101.215.2
tailnet IPv6    : fd7a:115c:a1e0::df32:d703
tailnet tag     : tag:rora-data-host
```

## Docker container port bindings (before)

```
supabase-pooler  0.0.0.0:5432->5432/tcp, [::]:5432->5432/tcp, 0.0.0.0:6543->6543/tcp, [::]:6543->6543/tcp
supabase-storage  5000/tcp
supabase-edge-functions
realtime-dev.supabase-realtime
supabase-meta  8080/tcp
supabase-auth
supabase-rest  3000/tcp
supabase-envoy  0.0.0.0:8000->8000/tcp, [::]:8000->8000/tcp, 10000/tcp
supabase-db  5432/tcp
supabase-studio  3000/tcp
supabase-imgproxy  8080/tcp
```

The three data ports are published on **all interfaces**. This is the exposure this
phase closes.

## Compose port declarations (before)

```
api-gw     ports: ${API_GW_HTTP_PORT:-${KONG_HTTP_PORT:-8000}}:8000/tcp    -> published "8000", no host_ip
supavisor  ports: ${POSTGRES_PORT}:5432                                    -> published "5432", no host_ip
supavisor  ports: ${POOLER_PROXY_PORT_TRANSACTION}:6543                    -> published "6543", no host_ip
```

`POSTGRES_PORT` is **not** a binding-only variable: it is interpolated into the internal
connection URIs of auth, rest, storage, meta, analytics and supavisor itself
(lines 34, 135, 262, 306, 369, 428, 464, 513-514, 560, 564 of docker-compose.yml).
Narrowing the binding therefore MUST NOT be done by rewriting that variable.

## Listening sockets (before)

```
State  Recv-Q Send-Q               Local Address:Port  Peer Address:PortProcess
LISTEN 0      4096                       0.0.0.0:6543       0.0.0.0:*
LISTEN 0      4096                 127.0.0.53%lo:53         0.0.0.0:*
LISTEN 0      4096                       0.0.0.0:8000       0.0.0.0:*
LISTEN 0      4096                       0.0.0.0:4367       0.0.0.0:*
LISTEN 0      4096                       0.0.0.0:5432       0.0.0.0:*
LISTEN 0      4096                    127.0.0.54:53         0.0.0.0:*
LISTEN 0      4096                          [::]:6543          [::]:*
LISTEN 0      4096                          [::]:8000          [::]:*
LISTEN 0      4096                          [::]:5432          [::]:*
--- udp ---
State  Recv-Q Send-Q Local Address:Port  Peer Address:PortProcess
UNCONN 0      0         127.0.0.54:53         0.0.0.0:*
UNCONN 0      0      127.0.0.53%lo:53         0.0.0.0:*
UNCONN 0      0            0.0.0.0:41641      0.0.0.0:*
UNCONN 0      0               [::]:41641         [::]:*
```

`systemd-resolved` already owns `127.0.0.53:53` and `127.0.0.54:53` on loopback. The
private resolver must therefore bind the Tailnet address, not a wildcard.

## Tailscale state (before)

```
--- tailscale status ---
100.101.215.2   rora-data            rora-data.tail3e8e6b.ts.net  linux    -
100.110.63.1    josh-laptop          iamnaym0ri@                  windows  -
100.121.142.28  rora-rail-gateway-1  tagged-devices               linux    offline, last seen 1m ago
100.124.147.78  rora-rail-gateway-2  tagged-devices               linux    -
100.92.35.3     rora-rail-gateway    tagged-devices               linux    offline, last seen 43m ago
100.108.95.10   rora-rail-pg-1       tagged-devices               linux    -
100.90.213.57   rora-rail-pg         tagged-devices               linux    offline, last seen 1m ago

--- tailscale serve status ---
No serve config
--- tailscale funnel status ---
No serve config
```

## Tailnet DNS configuration (before)

```
GET dns/nameservers  -> {"dns":[]}
GET dns/preferences  -> {"magicDNS":true}
GET dns/searchpaths  -> {"searchPaths":[]}
GET dns/split-dns    -> {}
GET dns/config       -> {"resolvers":null,"fallbackResolvers":null,"routes":null,
                         "domains":null,"proxied":true,"nameservers":null}
```

No global nameserver, no split DNS, no search path. MagicDNS on. **Zero DNS
configuration exists to roll back to — the rollback is "delete what this phase adds".**

## Tailnet policy (before)

Byte-identical copy preserved at `infra/tailnet/policy.before-privatedns.hujson`.

```
tagOwners : tag:rora-data-host, tag:rora-backend-egress
grants    : 4
  autogroup:member        -> autogroup:self        *
  100.110.63.1            -> tag:rora-data-host    tcp:4367
  tag:rora-backend-egress -> tag:rora-data-host    tcp:8000
  tag:rora-backend-egress -> tag:rora-data-host    tcp:6543
tests     : 2
```

## Railway bridge configuration (before)

```
rora-tail-gateway  TARGET_ADDR=rora-data.tail3e8e6b.ts.net:8000  LISTEN_PORT=8080
rora-tail-pg       TARGET_ADDR=rora-data.tail3e8e6b.ts.net:6543  LISTEN_PORT=6543
```

## Production `rora` service data-plane origins (before — MUST NOT CHANGE)

```
SUPABASE_URL   https://tsghhaohnxlbdsrawsbc.supabase.co      (managed Supabase)
DATABASE_URL   postgresql://aws-0-us-west-2.pooler.supabase.com:5432  (managed pooler)
REDIS_URL      redis://redis.railway.internal:6379           (Railway-local)
```

69 variables total on the production service. None are modified by this phase.

## Rollback procedure

1. `docker compose -f docker-compose.yml up -d api-gw supavisor` with the override file
   removed restores `0.0.0.0` bindings.
2. `sudo tailscale serve reset` removes all Serve forwards.
3. `PUT dns/split-dns` with `{}` removes the restricted nameserver route.
4. `docker rm -f rora-private-dns` removes the resolver.
5. `POST acl` with `infra/tailnet/policy.before-privatedns.hujson` restores the policy.
6. Set each bridge `TARGET_ADDR` back to the `.ts.net` value above.
