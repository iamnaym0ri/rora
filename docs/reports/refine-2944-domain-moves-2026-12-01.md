# #2944: domain moves + project deletions (manifest r6, 1 Dec): STOPPED after the first move, rolled back

**Request:** move `landing.rorasocial.com` (from rora-landing-page) and `join.rorasocial.com` (from rora-waitlist)
onto the `rora` project by API (Production, no Vercel redirect), one at a time with verification; check DNS; then
delete both old projects; re-check the rest of the website.

**Outcome:**

| Step | Status |
|---|---|
| 1. Move landing. | **Done, then rolled back.** Moved at 02:08:38 UTC; verification failed on `/`; moved back at 02:10:49 UTC. |
| 1. Move join. | **Not done.** Never touched (the rule is to verify each domain before moving the next). |
| 2. 308 verification | **Failed for `/`** on landing (200 with rora's SPA). Deep paths: 308 correct. |
| 3. DNS | **No owner change needed.** Vercel reported landing as valid on rora with today's CNAME (details in §3). |
| 4. Delete the 2 projects | **Not done** (it requires step 2 to pass). The inventory is recorded in §4. |
| 5. Re-check | **PASS, 0 differences** from the z.16 post-release snapshot. |
| Fix | **Prepared, not deployed:** `fa8042b82` on `server/refine`. It needs a website release. |

Timestamps are UTC, 1 Dec 2026. Evidence: `refine-2944-domain-moves-2026-12-01/` (beside this file; the Vercel team slug
in alias URLs is redacted as `<team>`).

## 1. What happened

- **check_go `web-domain-move`:** go, twice (once for the move, once for the rollback). `web-project-delete` was
  never asked for, because step 4 was never reached.
- **Pre-check (`snap-before.json`, `move-dry-landing.json`):**
  - rora's production was `dpl_CEVPi6dx` (z.16);
  - landing. was on rora-landing-page, verified, with no redirect;
  - landing. was not on rora (404).
- **02:08:38, move (`move-run-landing.json`):** `POST /v1/projects/prj_8S4E…/domains/landing.rorasocial.com/move
  {projectId: rora}` answered 200. On rora the domain was verified, with no redirect and no git branch (Production).
  The old project then answered 404 for the domain.
- **Verification (`verify-landing-moved.json`):**
  - **`https://landing.rorasocial.com/` answered 200 with rora's SPA `index.html`.** The response was an edge-cache
    HIT (age 579 s), meaning no redirect rule matched.
  - `/favicon.png` → `308 https://rorasocial.com/landing/favicon.png`, and
    `/fonts/pacifico-latin.woff2?v=1` → `308 …/landing/fonts/pacifico-latin.woff2?v=1`: correct.
  - The domain was on rora, `misconfigured: false`.
  - For comparison, `post.rorasocial.com/` answered `308 https://rorasocial.com/` at the same time.
- **02:10:49, rollback (`moveback-landing.json`):** the same endpoint, from rora back to rora-landing-page, answered 200.
  The domain sits on the old project again, aliased to its production `dpl_A8g1sENt…` as before.
  - Checked right after: `/` answered 200 with the old landing page ("Rora — Your people. Your place."), and
    `/favicon.png` (image/png) and the Pacifico font (font/woff2) answered 200.
  - Visitor impact: for about 2 min 11 s, `landing.rorasocial.com/` showed the Rora web app instead of the landing page.
    No error, no 404, no downtime.

## 2. Root cause and the prepared fix

- **Cause:** Vercel compiles a redirect `source` with path-to-regexp in **strict** mode.
  - Proved from the CLI's bundle (`@vercel/static-build` → `sourceToRegex`: `strict: true, sensitive: true,
    delimiter: "/"`).
  - In that mode `/:path*` compiles to `^(?:\/((?:[^\/]+?)(?:\/(?:[^\/]+?))*))?$`.
  - That regex matches `/x` and `/a/b.woff2`, **but not `/`**.
  - `/:path(.*)` compiles to `^(?:\/(.*))$` and matches all three (proved with path-to-regexp 6.3.0, the version
    Vercel uses).
- **Why z.16's tests missed it:**
  - `release2219kShortLinks.test.mjs` simulates `/:name*` leniently, as `/(.*)`.
  - The domains could not be attached to a preview, so the live rule had never run.
- **Fix `fa8042b82` (`server/refine`, pushed `[skip ci]`, not deployed):**
  - `rora-frontend/vercel.json`: the 2 host redirects change from `source "/:path*"` to `source "/:path(.*)"`, and
    their destinations from `…/landing/:path*` to `…/landing/:path` (the same for `/waitlist/`).
  - Nothing else changes in the file: CSP, rewrites and the other hosts are untouched.
  - `rora-frontend/scripts/securityHeaders.test.mjs`: the pin is updated, plus a guard that no whole-host redirect
    uses a `/:name*` source.
- **Tests:**
  - `node --test scripts/securityHeaders.test.mjs`: 5/5.
  - `node --test tests/contracts/sweep225Associations.test.mjs`: 3/3.
  - backend `npx vitest run tests/mainBatch5R2LinkRouting.test.mjs tests/release2219kShortLinks.test.mjs`: 2 files,
    74/74.
- **Shipping the fix:** it needs a small website-only release (vercel.json only: no API, no phone file, no
  freeze re-record expected). Then rerun this request as is.

## 3. DNS (read while landing. sat on rora)

- **Vercel's domain config for landing. on rora:** `misconfigured: false`, configured by A (the CNAME chain), with
  CNAME `3b1b8265d0a8f26f.vercel-dns-017.com` → `216.198.79.65`, `64.29.17.65`.
  - Recommended CNAME: `6d0df3247e854f9a.vercel-dns-017.com` (app.'s).
  - The domain served via rora (deep paths 308'd from rora's rules). **So no Cloudflare change is needed.**
- **`*.vercel-dns-017.com` is a wildcard:** a made-up label (`0123456789abcdef.vercel-dns-017.com`) resolves to
  Vercel's `216.198.79.1` / `64.29.17.1`.
  - So today's per-project CNAME targets keep resolving after the old projects are deleted.
  - Vercel routes by host, so they keep serving.
- **join. (not moved):** from rora's view it is also `misconfigured: false`, with CNAME
  `ceca79666aeb8817.vercel-dns-017.com`.
- **Optional tidy-up for the owner** (not needed, not a blocker): set the Cloudflare `landing` and `join` CNAMEs to
  `6d0df3247e854f9a.vercel-dns-017.com`, DNS only, like `app`.

## 4. Deletion inventory (recorded for the deletions; nothing deleted)

| Project | Id | Last production deployment | Domains | Env vars | Crons | Deploy hooks | Other |
|---|---|---|---|---|---|---|---|
| rora-landing-page | `prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5` | `dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2` (`77ffc6d8a`, 5 Oct) | landing.rorasocial.com, rora-landing-page.vercel.app | 0 (none) | 0 definitions | 0 | Git link to rora/main; no custom environments, Edge Config, trusted IPs or password |
| rora-waitlist | `prj_IGIU03GjYxdsStlsnzaRfM8A6x1N` | `dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF` (`77ffc6d8a`, 5 Oct) | join.rorasocial.com, rora-waitlist.vercel.app | 0 (none) | 0 definitions | 0 | same |

- Neither project holds anything beyond its own domain and its default `.vercel.app`.
- So the deletions have no blocker other than the fix release.

## 5. Re-check (`snap-recheck-2944.json` vs z.16's `snap-after.json`): 0 differences

Taken at 02:12:21 UTC, after the rollback.

- rora's production is still `dpl_CEVPi6dx`, on the same aliases.
- AASA and assetlinks: 18/18 identical (6 hosts × 3 paths).
- The 6 pages: same status, title, hash and CSP.
- The SPA entry and CSS: the same on 3 hosts.
- Short hosts:
  - `post.` `/` and `/123`, `invite.` `/` and `/somewhere`, `profile.` `/` and `/robots.txt`: the same.
  - `/landing`, `/landing/`, `/waitlist`, `/waitlist/`, `/robots.txt`, `/sitemap.xml`: the same.
- API `/health`: the same.
- Projects (`snap-after.json`): rora's domain list is back to its 7 entries, and each old project holds its domain again.

## 6. To finish after the fix ships (the same tools, in `refine-2944-domain-moves-2026-12-01/`)

1. Run check_go `web-domain-move`.
2. `node move-one.mjs run landing.rorasocial.com`, then `node verify.mjs landing <label>`.
   - `verify.mjs` now uses landing files that exist (`favicon-32.png`, `fonts/pacifico-subset.woff2?v=1`).
   - z.16's `favicon.png` and `pacifico-latin.woff2` are not in the refreshed landing, so they 308 to the SPA's
     HTML fallback.
   - For asset paths, it also rejects an HTML final response.
3. The same for `join.rorasocial.com`, then `node verify.mjs both <label>`: `ALL OK: true` is required.
4. Run check_go `web-project-delete`. Then `DELETE /v9/projects/{id}` for both projects; afterwards their
   `/v9/projects` reads answer 404.
5. Re-check with `snap.mjs` against z.16's `snap-after.json`.

## Status summary

- **Fixed (source only):** the landing./join. root redirect (`fa8042b82`), not yet live.
- **Deferred:** the join. move, both moves' final verification, and both project deletions, all waiting for the fix
  release.
- **Audit mismatch:** z.16's receipt said the two host rules were "ready to activate on the move". They were not
  ready for `/`. z.16's verify-308 deep-path cases named files the refreshed landing no longer has.
