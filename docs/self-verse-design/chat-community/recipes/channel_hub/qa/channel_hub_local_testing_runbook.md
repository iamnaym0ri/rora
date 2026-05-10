# Channel Hub Recipe — Local Testing Runbook

**Audience:** developer running the Rora codebase from a remote dev box and wanting to test channel_hub end-to-end **before** merging to main.
**Branch:** `phase11ux/chat-community`
**Live database:** Supabase project `tsghhaohnxlbdsrawsbc`

---

## 1. Verdict — can your usual setup test channel_hub?

**Probably no.** Two reasons:

1. **`rora-frontend/.env`** sets `VITE_BACKEND_URL=https://api.rorasocial.com`. That's the production API.
2. **`rora-frontend/vite.config.ts`** declares a hardcoded dev proxy:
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

```
┌─────────────────────────┐    HTTP     ┌──────────────────────────┐    pg over TLS    ┌────────────────────────────┐
│  vite dev server        │  ─────────→ │  node server.js          │ ────────────────→ │ Supabase (tsghhaohnxlbdsrawsbc) │
│  rora-frontend          │             │  backend-logic           │                   │ (verses, verse_chat_channels)   │
│  http://127.0.0.1:5173  │             │  http://127.0.0.1:5000   │                   │                                 │
└─────────────────────────┘             └──────────────────────────┘                   └────────────────────────────────┘
```

The migration was already applied to the live Supabase project on 2026-05-09, so no DB action is required.

---

## 3. One-time wiring change (required)

The hardcoded proxy must point at your local backend before you boot vite. Two options:

### Option A — point the proxy at your local backend

Edit `rora-frontend/vite.config.ts`:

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

### Option B — kill the proxy and rely on `VITE_BACKEND_URL`

Create `rora-frontend/.env.local` (gitignored by default in vite projects):

```
VITE_BACKEND_URL=http://127.0.0.1:5000
VITE_API_BASE_URL=http://127.0.0.1:5000
```

…and either delete the `proxy` block in `vite.config.ts` for your dev session, or leave it (the proxy only fires for `/verses/*` URLs requested *relative* to the dev origin; `axios.defaults.baseURL` makes the FE issue *absolute* requests against `VITE_BACKEND_URL` so the proxy is moot).

Option A is the lower-blast-radius change because the codebase already assumes `axios.defaults.baseURL` is the production host. If you go with Option B, double-check that nothing in the FE issues relative `/verses/...` fetches that depend on the proxy.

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
npm run dev -- --host 127.0.0.1 --port 5173
```

The default vite host is fine (`http://localhost:5173`). The flags above pin the port so the Playwright config and your bookmarks stay deterministic.

### Required envs

| File                          | Variable                       | Value                                                         |
|-------------------------------|--------------------------------|---------------------------------------------------------------|
| `backend-logic/.env`          | `DATABASE_URL`                 | live Supabase pooled connection string (already in repo)      |
| `backend-logic/.env`          | `SUPABASE_URL`                 | `https://tsghhaohnxlbdsrawsbc.supabase.co`                    |
| `backend-logic/.env`          | `SUPABASE_SERVICE_ROLE_KEY`    | service-role key (already in repo)                            |
| `backend-logic/.env`          | `SESSION_SECRET`               | already in repo                                               |
| `backend-logic/.env`          | `PORT`                         | `5000` (default)                                              |
| `rora-frontend/.env.local`    | `VITE_DEV_BACKEND_URL`         | `http://127.0.0.1:5000` (only if you used Option A)           |
| `rora-frontend/.env.local`    | `VITE_BACKEND_URL`             | `http://127.0.0.1:5000` (only if you used Option B)           |

---

## 5. Browser URL + manual test steps

Open: `http://127.0.0.1:5173/login` (or `http://localhost:5173/login`).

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
