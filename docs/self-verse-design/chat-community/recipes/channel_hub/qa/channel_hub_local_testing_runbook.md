# Channel Hub Recipe — Local Testing Runbook

**Audience:** developer running the Rora codebase from a remote dev box and wanting to test channel_hub end-to-end **before** merging to main.
**Branch:** `phase11ux/chat-community`
**Live database:** Supabase project `tsghhaohnxlbdsrawsbc`

---

## 1. Verdict — can your usual setup test channel_hub?

**Probably no.** Two reasons:

1. **`rora-frontend/.env`** sets `VITE_BACKEND_URL=https://api.rorasocial.com`. That's the production API.
2. **`rora-frontend/vite.config.js`** used to declare a hardcoded dev proxy:
   ```js
   server.proxy["/verses"].target = "http://rora-production-94a0.up.railway.app"
   ```
   So even when running `npm run dev`, requests starting with `/verses` (which are *every* channel_hub call) bypass `VITE_BACKEND_URL` and go to the **deployed Railway backend** — which has not been deployed with the v2 channel_hub backend code.

So the historical "local frontend → production backend" posture covers most surfaces but **silently breaks for any branch that adds backend code**, channel_hub included. You'd be able to mint a verse through the UI, but:

- The verse-create handler would not seed `verse_chat_channels` rows (the seed loop only exists in the branch backend).
- `GET /verses/:id/rooms` would not embed `channels[]`.
- `GET /verses/chat/messages?channel_id=…` would silently ignore the parameter.
- `POST /verses/chat/send` would not enforce write_policy or stamp `channel_id`.
- The recipe picker would post `recipe: 'channel_hub'`, but the prod compiler doesn't know about it yet → warning log + fallback to base archetype layout.

The right posture for branch testing is **local frontend → local backend → live Supabase**. Both halves of the branch run on your dev box; the Supabase migration is already live so the schema is correct.

---

## 2. Recommended topology

Use Vite as a same-origin proxy. For the current remote dev-box setup, the
browser should only need to reach the frontend port:

```
Browser
  http://100.70.158.44:5173
        |
        v
Vite dev server
  proxies /rora, /verses, /api, /uploads
        |
        v
backend-logic
  http://127.0.0.1:5000
        |
        v
Supabase (tsghhaohnxlbdsrawsbc)
```

The migration was already applied to the live Supabase project on 2026-05-09, so no DB action is required.

Do not open the frontend on `http://100.70.158.44:5173` while pointing
`VITE_BACKEND_URL` at backend port `5000`. Some devices can reach the Vite port
but not the backend port directly, which causes login timeouts. Keep browser API
calls on `:5173` and let Vite proxy to `127.0.0.1:5000`.

## Auth / CSRF local dev setup

Recommended Tailscale-direct values in `rora-frontend/.env.local`:

```
VITE_BACKEND_URL=http://100.70.158.44:5173
VITE_API_BASE_URL=http://100.70.158.44:5173
VITE_API_URL=http://100.70.158.44:5173
VITE_DEV_BACKEND_URL=http://127.0.0.1:5000
```

`VITE_BACKEND_URL`, `VITE_API_BASE_URL`, and `VITE_API_URL` should all use
`http://100.70.158.44:5173`; the direct backend target belongs only in
`VITE_DEV_BACKEND_URL`.

Backend requirements:

- `backend-logic/server.js` must listen on `0.0.0.0:5000`.
- CORS must allow `http://100.70.158.44:5173` and send credentials.
- Local HTTP cookies must use explicit non-secure dev settings. Set
  `ALLOW_INSECURE_LOCAL_COOKIES=1` in ignored `backend-logic/.env`.
  Without that opt-in, cookies use production-compatible
  `secure: true` and `sameSite: "none"`.
- `REDIS_URL` should be empty in ignored `backend-logic/.env` for this local
  dev box unless a reachable Redis instance is available. The Railway internal
  Redis hostname is not reachable locally and causes login-rate-limit timeout
  noise before the in-memory fallback takes over.
- The backend must be able to resolve and connect to
  `https://tsghhaohnxlbdsrawsbc.supabase.co`. If `/rora/main/login` returns
  `500` and backend logs show `TypeError: fetch failed` with
  `UND_ERR_CONNECT_TIMEOUT`, the local box has an upstream Supabase DNS/HTTPS
  connectivity blocker rather than an auth/CSRF failure.

Start commands:

```
cd backend-logic
npm run dev

cd ../rora-frontend
npm run dev -- --host 0.0.0.0 --port 5173
```

Browser URL:

```
http://100.70.158.44:5173/login
```

Before retesting auth, clear browser cookies/storage for:

- `100.70.158.44`
- `127.0.0.1`
- `localhost`

Network-tab checks:

- Login page debug text should show backend `http://100.70.158.44:5173` and
  frontend `http://100.70.158.44:5173`.
- `GET /rora/main/csrf` should run before the login POST.
- The CSRF response should set `XSRF-TOKEN`.
- The login POST should include `X-CSRF-Token` and cookies.
- The login POST should go to `http://100.70.158.44:5173/rora/main/login`.
  Vite then proxies it to backend `127.0.0.1:5000`.
- The preflight/login response should include
  `Access-Control-Allow-Origin: http://100.70.158.44:5173` and
  `Access-Control-Allow-Credentials: true`.

Common failures:

- Frontend is opened on the Tailscale IP but `VITE_BACKEND_URL` points to
  `127.0.0.1`. That mixes browser-visible hosts and can produce
  `CSRF token missing or invalid`.
- Frontend is opened on `:5173` but `VITE_BACKEND_URL` points to
  `100.70.158.44:5000`. If the device cannot reach backend port `5000`, login
  times out before auth or CSRF can run.

SSH-tunnel alternative:

```
ssh -N -L 5173:127.0.0.1:5173 -L 5000:127.0.0.1:5000 <user>@<TAILSCALE_IP>
```

Then open `http://localhost:5173/login` and prefer matching frontend env values:

```
VITE_BACKEND_URL=http://localhost:5173
VITE_API_BASE_URL=http://localhost:5173
VITE_API_URL=http://localhost:5173
VITE_DEV_BACKEND_URL=http://127.0.0.1:5000
```

---

## 3. One-time wiring change (required)

The hardcoded proxy must point at your local backend before you boot vite. Two options:

### Option A — point the proxy at your local backend

Edit `rora-frontend/vite.config.js`:

```diff
   server: {
     watch: { usePolling: true, interval: 100 },
     proxy: {
       "/verses": {
-        target: "http://rora-production-94a0.up.railway.app",
+        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
         changeOrigin: true,
         secure: false,
       },
     },
   },
```

Do not commit this change. Stash it before pushing, or set `VITE_DEV_BACKEND_URL` instead and leave the file untouched.

### Option B — same-origin Vite proxy

Create `rora-frontend/.env.local` (gitignored by default in vite projects):

```
VITE_BACKEND_URL=http://100.70.158.44:5173
VITE_API_BASE_URL=http://100.70.158.44:5173
VITE_API_URL=http://100.70.158.44:5173
VITE_DEV_BACKEND_URL=http://127.0.0.1:5000
```

Keep the proxy block enabled. Axios points at Vite's origin, and Vite forwards
API paths to the backend.

Option B is the recommended remote-dev setup because the browser only needs to
reach Vite on port `5173`; Vite handles the backend hop to `127.0.0.1:5000`.

---

## 4. Boot sequence

Open two terminals on the dev box.

### Terminal 1 — backend

```
cd backend-logic
npm install        # first time only
npm run dev        # nodemon server.js — reloads on changes
```

You should see:

```
[…] INFO: Supabase client initialized
       host: "tsghhaohnxlbdsrawsbc.supabase.co"
[…] INFO: Server listening
       port: 5000
```

### Terminal 2 — frontend

```
cd rora-frontend
npm install        # first time only
npm run dev -- --host 0.0.0.0 --port 5173
```

The flags above expose Vite to the Tailscale interface and pin the port so the browser URL stays deterministic.

### Required envs

| File                          | Variable                       | Value                                                         |
|-------------------------------|--------------------------------|---------------------------------------------------------------|
| `backend-logic/.env`          | `DATABASE_URL`                 | live Supabase pooled connection string (already in repo)      |
| `backend-logic/.env`          | `SUPABASE_URL`                 | `https://tsghhaohnxlbdsrawsbc.supabase.co`                    |
| `backend-logic/.env`          | `SUPABASE_SERVICE_ROLE_KEY`    | service-role key (already in repo)                            |
| `backend-logic/.env`          | `SESSION_SECRET`               | already in repo                                               |
| `backend-logic/.env`          | `PORT`                         | `5000` (default)                                              |
| `backend-logic/.env`          | `ALLOW_INSECURE_LOCAL_COOKIES` | `1` for local HTTP dev only                                   |
| `backend-logic/.env`          | `REDIS_URL`                    | empty for local dev unless Redis is reachable                 |
| `rora-frontend/.env.local`    | `VITE_DEV_BACKEND_URL`         | `http://127.0.0.1:5000`                                      |
| `rora-frontend/.env.local`    | `VITE_BACKEND_URL`             | `http://100.70.158.44:5173`                                  |
| `rora-frontend/.env.local`    | `VITE_API_BASE_URL`            | `http://100.70.158.44:5173`                                  |

### Login 500 diagnostic

If login reaches `/rora/main/login` but returns `500`, check backend logs before
changing auth code. The known local blocker is upstream Supabase connectivity:

```
TypeError: fetch failed
Caused by: ConnectTimeoutError: Connect Timeout Error
attempted address: tsghhaohnxlbdsrawsbc.supabase.co:443
```

Confirm from the dev box:

```
curl -I --max-time 10 https://tsghhaohnxlbdsrawsbc.supabase.co
curl -I --max-time 10 https://tsghhaohnxlbdsrawsbc.supabase.co/rest/v1/
```

If those time out during DNS resolution or connect, local login cannot complete
until DNS/egress to Supabase is fixed or a reachable network path is used. CSRF
can still be verified independently with dummy credentials.

---

## 5. Browser URL + manual test steps

Open: `http://100.70.158.44:5173/login`.

If you're SSH'd into the remote dev box, forward port 5173 (and optionally 5000) to your local machine:

```
# from your laptop
ssh -L 5173:127.0.0.1:5173 -L 5000:127.0.0.1:5000 <user>@<dev-box>
```

Then open `http://localhost:5173/login` from your laptop browser.

### Manual interactive checks (channel_hub)

Step **0** — log in with a real Rora account on the live Supabase project. The session lands you at `/app`.

Step **1** — open the verse creator (the "+" / "create" affordance).

| Action                                                                 | Expectation                                                                                                                |
|------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------|
| Stage 1: name = `phase11-channelhub-qa-<timestamp>`                    | Slug auto-fills, "Available" pill appears                                                                                  |
| Stage 2: archetype = **Chat Community**                                | Archetype card lights up; preset auto-applies tone/style                                                                   |
| Stage 3: defaults are fine                                             | —                                                                                                                          |
| Stage 4: a **Room recipe** section is present                          | Three cards: Manual rooms / Room Network / (per-archetype). Room Network shows "Discord-style hub: rooms with channels…"   |
| Pick **Room Network**                                                  | A **Starter structure** sub-grid appears with Cozy Crew / Topic Network / Staff & Stage; Topic Network is selected by default |
| Pick **Topic Network** + advance to Stage 5                            | Review row reads `Recipe: Room Network · Topic Network`                                                                    |
| Hit **Create my Verse**                                                | Toast or redirect to `/verse/<slug>/messages`                                                                               |

Step **2** — on the freshly minted verse, you should see the 5-region channel_hub shell:

```
┌──────────────────────────────────────────────────────────────────────────┐
│  topbar (verse navbar + identity strip)                                  │
├────┬────────────┬──────────────────────────────────┬─────────────────────┤
│ R  │ # general  │  conversation area               │  Active members     │
│ a  │ # rules    │  (channelStage)                  │  (chatroomMembers)  │
│ i  │ # …        │                                  │                     │
│ l  │            │                                  │                     │
└────┴────────────┴──────────────────────────────────┴─────────────────────┘
```

| Action                                                | Expectation                                                                       |
|-------------------------------------------------------|-----------------------------------------------------------------------------------|
| Click another room glyph in the rail                  | Channel list updates; first channel of that room becomes active                   |
| Click another channel in the left list                | Conversation header swaps to `#<channel>`; messages refetch (network: GET with new `channel_id`) |
| In a free channel as the owner, send a message        | Message appears; `POST /verses/chat/send` returns 200; row in `verse_chat_messages` carries `channel_id` |
| In an announcements channel as a non-owner            | Composer is replaced by "Announcements only" notice                               |
| Resize browser to ≤1024px                             | Channel column collapses; rail + conversation remain (tablet shape, deferred polish) |
| Resize browser to ≤640px                              | Conversation goes full-width; rail/right hidden                                   |

Step **3** — `npx supabase ...` not required. Verify state with the SQL editor in the Supabase dashboard:

```sql
SELECT room_id, slug, write_policy, posting_mode
FROM public.verse_chat_channels
WHERE verse_id = (SELECT verse_id FROM public.verses WHERE slug = 'phase11-channelhub-qa-<timestamp>');
```

You should see seven rows for Topic Network (3 Welcome + 3 Community + 1 Media), with the policies documented in `references/channel_hub_db_contract.md`.

---

## 6. Known caveats

- **Vite proxy default is wrong for branch testing.** Without applying §3, you'll silently hit the production backend.
- **Service-role key is in `backend-logic/.env`.** This is the live secret. Do not deploy your local backend to the public internet (e.g. don't expose `0.0.0.0` over a tunnel without auth).
- **Channel-aware FE blocks need the manifest's recipe key to be present.** A verse minted before this branch's compiler ran (i.e. on prod) will not show the channel_hub layout even if you point the FE at local backend.
- **Tablet (≤1024px) channel surface is still deferred polish** — the channel column collapses; the design calls for a tab strip.
- **No automated browser tests against live backend.** Playwright in this repo uses route mocks (see `tests/visual/helpers.ts`); the channel_hub spec ships with mocks that simulate the seeded verse.

---

## 7. Local testing — sufficiency checklist

| Capability                                                  | Local FE → Local BE → Live DB | Local FE → Prod BE       |
|-------------------------------------------------------------|-------------------------------|--------------------------|
| Verse creation with recipe picker                           | ✅                             | ❌ (no compiler awareness)|
| Channel seeding into `verse_chat_channels`                  | ✅                             | ❌                        |
| `listVerseRooms` embedding `channels[]`                     | ✅                             | ❌                        |
| `SELECT_CHANNEL` reducer + stage refetch                    | ✅                             | ⚠️ (FE works but BE returns no channel data) |
| API write enforcement (`CHANNEL_WRITE_DENIED`)              | ✅                             | ❌                        |
| Predefined Aesthetic regression smoke                       | ✅                             | ✅                        |

If you can only run "local FE → prod BE" you can validate the Aesthetic regression and the predefined safety story but **not** any channel_hub-specific behaviour. For that you need the local-backend topology in §2.

---

## 8. v2 recursive-completion-pass additions (2026-05-11)

These changes ride alongside the v1 runbook; commands and topology are unchanged.

**New backend routes (mounted in `verseController.js`):**

```
POST  /verses/:id/rooms/:roomId/channels
POST  /verses/:id/rooms/:roomId/channels/accept-suggested
PATCH /verses/:id/channels/:channelId
POST  /verses/:id/channels/:channelId/read
POST  /verses/:id/setupTasks/:taskKey/done
```

Quick smoke tests once both servers are up:

```bash
# Create a channel under an existing room (owner-only — replace TOKEN/VERSE_ID/ROOM_ID).
curl -X POST "http://127.0.0.1:5000/verses/$VERSE_ID/rooms/$ROOM_ID/channels" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"slug":"smoke-test","name":"smoke-test","kind":"text"}'

# Mark a channel read for the current user.
curl -X POST "http://127.0.0.1:5000/verses/$VERSE_ID/channels/$CHANNEL_ID/read" \
  -H "Authorization: Bearer $TOKEN"

# Complete a first-run setup task.
curl -X POST "http://127.0.0.1:5000/verses/$VERSE_ID/setupTasks/pin-welcome/done" \
  -H "Authorization: Bearer $TOKEN"
```

**New DB objects (already applied to live Supabase):**

- `public.verse_chat_channel_reads` (channel_id, user_id, verse_id, last_read_at, muted)
- `public.verse_setup_tasks` (verse_id, user_id, task_key, completed_at)
- `public.verse_chat_channels.slow_mode_seconds INTEGER DEFAULT 0`
- `public.verse_chat_channels.pinned_message_ids JSONB DEFAULT '[]'`

Verify quickly via Supabase SQL editor:

```sql
SELECT to_regclass('public.verse_chat_channel_reads') AS reads_table,
       to_regclass('public.verse_setup_tasks')        AS tasks_table;

SELECT column_name FROM information_schema.columns
 WHERE table_schema='public' AND table_name='verse_chat_channels'
   AND column_name IN ('slow_mode_seconds','pinned_message_ids');
```

**New frontend visual gates (rewritten `tests/visual/channel-hub.spec.ts`):**

```bash
cd rora-frontend
npx playwright test channel-hub.spec.ts --reporter=list
# expects: 23 passed
```

Captured screenshots land under `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/`.

**Manual user acceptance — what to look for on first mint:**

- Topbar shows **one** identity row with Verse glyph + name (display type) + Rora-teal `Invite` button + `Owner ▾` (or presence dot for members).
- Stage shows the owner setup checklist (3 tasks) until dismissed; pinned welcome appears in `#start-here` once the owner posts it.
- Channel list shows live channels + a `SUGGESTED` cluster of dashed rows the owner can crystallize.
- Member rail shows the owner's own row in `OWNERS · 1` plus an `Invite` tile at the foot.
- Drawer toggle (`≡`) in the verse strip opens a 75% drawer with rooms + channels.
- Resize to 834×1112: channel rail collapses but the drawer toggle stays visible.
- Resize to 390×844: full-width chat + composer remains docked; `Invite` and `Owner ▾` still in the topbar.
