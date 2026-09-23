# Isolated local staging

Prepared and running as Docker Compose project `rora-b2-trial`. The reusable
components were existing Supabase/PostgREST/Storage/Node images and the current
public schema. No deployed staging service was found. New volumes/keys/accounts
are isolated from production. Docker's internal network contains the data plane;
only the gateway joins an edge network and binds `127.0.0.1:8443`.

- API: `https://api.rora-trial.test:8443`
- Browser site: `https://rora-trial.test:8443`
- CA certificate: `.local/trial-root.crt` (public certificate only)
- Backend/config/fixture credentials: `.local/backend.env`, `.local/compose.env`,
  `.local/accounts.json`, mode 0600 under a mode-0700 directory; never copy into
  frontend config, reports or messages.
- Database, Redis and Supabase gateway: internal Docker services, no host ports.
- Domain association responses exist as empty JSON resources until actual
  signing identities are supplied; they make no association claim.

Three ordinary synthetic adult accounts exist: `b2_owner`, `b2_member`,
`b2_outsider`. All have independent generated passwords in the restricted account
file. The fixture contains 60 text posts, a two-account conversation with 10 messages,
and a real Reader Verse (`b2-reading-room`, ID 1) created through the existing
compiler. Its member joined by explicitly accepting an ordinary invite; member
read and owner-only publication checks pass. Long Reader works are added in
batches within the normal publishing rate limit.
The retained B2 private post is now denied to an unrelated viewer; see the Phase 1
report and `phase1-privacy.mjs` regression proof. These accounts are local engineering fixtures, not founding-community
activity or a store reviewer demo. No email is sent to the `.test` addresses.

## Start / stop the existing installation

From the worktree root:

```sh
docker compose --env-file docs/mobile/staging/.local/compose.env \
  -f docs/mobile/staging/compose.yml up -d
curl --cacert docs/mobile/staging/.local/trial-root.crt \
  --resolve api.rora-trial.test:8443:127.0.0.1 \
  https://api.rora-trial.test:8443/health
node docs/mobile/staging/smoke.mjs
```

The smoke command retains its original private-post assertion and now passes.
Run `node docs/mobile/staging/phase1-privacy.mjs` for the broader audience,
mutation, pagination, preview-revocation and media-generation proof. Its SQL
mutations target only the named synthetic Compose database.
It uses real HTTPS sessions, CSRF, service routes and the isolated database; it
does not emulate native browser cookie policy. Re-running preserves existing conversation messages and adds up to four Reader
works toward twelve; wait at least a minute between these fixture batches. Do not use this helper against any other environment.

```sh
docker compose --env-file docs/mobile/staging/.local/compose.env \
  -f docs/mobile/staging/compose.yml stop
```

`stop` preserves fixtures. No scheduled service or public deployment was added.
Do not use `down -v` unless deliberately discarding this trial's data.

## Fresh setup on another machine

Install backend dependencies and create the ordinary frontend build **before**
starting Compose, so Docker does not create a root-owned empty `dist` directory.
Build the browser target with its explicit staging API origin:

```sh
cd rora-frontend
VITE_BACKEND_URL=https://api.rora-trial.test:8443 \
VITE_RORA_REALTIME=1 npm run build
cd ..
node docs/mobile/staging/prepare.mjs
docker compose --env-file docs/mobile/staging/.local/compose.env \
  -f docs/mobile/staging/compose.yml up -d db redis
python3 docs/mobile/staging/restore.py /approved/path/current-public-schema.sql
docker compose --env-file docs/mobile/staging/.local/compose.env \
  -f docs/mobile/staging/compose.yml up -d
docker exec rora-b2-trial-api-1 node /app/docs/mobile/staging/seed.mjs
docker cp rora-b2-trial-gateway-1:/data/caddy/pki/authorities/local/root.crt \
  docs/mobile/staging/.local/trial-root.crt
```

The schema artifact used here is `.local/current-public-schema.sql`, SHA-256
`f4d8606e63ef319c2650e5f6ece11bbd0c1a56cfe75e69e6fd2a544836627d53`.
It contains 229 public tables and no copied user records. It was captured with
`pg_dump --schema-only --schema=public --no-owner --no-comments` and
`default_transaction_read_only=on` through existing configured access. The
September 3 export was insufficient and is not the accepted baseline. The
restore script accepts only the inspected hash, only the fixed Compose project,
and refuses to replace a database containing accounts. It initializes the media
generation counter using the existing migration's initial value. Public legal
catalog bytes are seeded from the repository; selected policies are unchanged.
The metadata artifact remains local; obtain it through the workspace's authorized
file access rather than a public download. Fresh capture requires existing
read-only schema access; do not copy production `.env` into this environment.

## Current limitations

Password login, `/me`, CSRF writes, Redis handoff attempt/cancel, ordinary legal
acceptance, same-cookie SSE readiness, conversation authorization and logout have
local HTTP evidence. Provider credentials, remote push, LiveKit and phone access
are absent. No externally reachable test host or verified association exists.

Private media delivery remains closed by the existing media-runtime gate because
this isolated environment has no approved CDN purge provider/cleanup configuration.
No fake provider key or bypass was installed. The remaining engineering choice is
a reviewed cache-free local provider mode, or a real isolated CDN/provider setup;
then run private image/Range/resource/revocation tests. Empty caches do not justify
claiming production removal behavior. Other account cleanup schedulers are off
for these fixtures. The Reader identity is prepared; media-heavy feed/Reader content still needs
completion before the physical experience checkpoint. Current exact fixture
counts and immutable Reader identity are recorded in the report evidence.

All local server secrets are fresh. Supabase account-level authorization still
runs through the existing backend. This local stack is a testing environment,
not a production operations, backup, high-availability or deletion-readiness proof.

## Construction continuity

Phase 1 reuses the existing schema-only input (SHA-256 `f4d8606e63ef319c2650e5f6ece11bbd0c1a56cfe75e69e6fd2a544836627d53`), keys and volumes. It did not recapture production or run a migration. At Phase 1 the API/frontend binds pointed at that worktree. Current inspection
on September 23, 2026 confirms API source/dependencies/shared/docs and gateway
frontend/config/association binds point at **`rora-p2-auth-networking`**. Phase 4
did not rebind them. When switching worktrees, set `TRIAL_BACKEND_NODE_MODULES` in the restricted `.local/compose.env` to that worktree’s installed backend directory; never use `down -v`. `prepare.mjs` is for a fresh local installation and deliberately refuses existing keys. Keep using the retained approved schema input.

Media runtime remains closed until its operational dependencies are satisfied; see [local media design](../media-local-design.md). No fake CDN credentials, public buckets, or global authorization bypass were added.


## Phase 4 media evidence boundary

Phase 4 builds and Android compilation use its isolated checkout. Its
`rora-frontend/tests/helpers/phase4-browser-proof.mjs` creates temporary loopback
HTTPS fixture servers and mounts the production storage streamer with synthetic
authority/storage; it proves browser streaming/seek/refusal, not the Compose
database or a live provider. See [transport decision](../phase4-transport.md).
The Compose media operational gate remains closed. Satisfy its actual provider
requirements and bind an explicitly chosen implementation checkout before the
Phase 8 integrated replay; never bypass the gate or erase shared volumes.
