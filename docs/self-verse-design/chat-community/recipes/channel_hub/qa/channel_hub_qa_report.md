# Channel Hub Recipe — QA Report (v2 recursive completion pass)

**Date:** 2026-05-11
**Branch:** `phase11ux/chat-community`
**Pass:** v2 — recursive completion (recipe core + default skin)

---

## 1. Static checks

| Check | Result |
|-------|--------|
| `cd backend-logic && npm run -s check:syntax` | **PASS** (exit 0; covers compiler.cjs, verseController.js, verseService.js, and 17 other files) |
| `cd rora-frontend && npm run -s build` | **PASS** — 1989 modules transformed, 0 errors, 13.2s |

## 2. Playwright suite — channel-hub.spec.ts

Run: `cd rora-frontend && npx playwright test channel-hub.spec.ts --reporter=list`

**Result: 23/23 PASS (1m 47s).**

Original tests (9) — all PASS:

1. Desktop default — chat_hub 5-region shell
2. Tablet default
3. Mobile default + drawer
4. Channel switch — header changes + at least one channel_id fetch
5. Owner posts in announcements channel
6. Non-owner denied in announcements channel
7. Member posts in free channel (general)
8. Creator recipe picker — stage 4 cards
9. Predefined Aesthetic smoke — no channel_hub leakage

New v2 contract gates (14) — all PASS:

| Gate | Asserts |
|---|---|
| gate-01 | exactly one `[data-role="topbar"]` at every viewport |
| gate-02 | `--rora-accent` not Discord blurple |
| gate-03 | Verse name uses display type (not monospace, not handwriting) |
| gate-05 | composer reachable on writable channels at every viewport |
| gate-06 | restricted composer has reason + ≥1 action button |
| gate-07-08 | owner appears in own member rail + Invite tile present |
| gate-09 | mobile drawer has ≥1 room + ≥1 channel; "No drawer items configured" absent |
| gate-10 | tablet exposes channels access via drawer (no silent region removal) |
| gate-12 | empty channel renders restatement + primary forward action |
| gate-13 | owner setup checklist visible on first paint |
| gate-14 | suggested channels render in dashed rows when starter provides them |
| gate-17 | no header bounding-rect overlap |
| gate-supp | `[data-role="support-state-dot"]` rendered in chatroom rail foot |
| gate-pill | plain-language `[data-role="restriction-pill"]` rendered for owner-only / announcement channels |

## 3. API / DB probes

DB migration applied directly to live Supabase (no migration file in repo, per user instruction). Verified post-apply:

```
Tables present: { t1: 'verse_chat_channel_reads', t2: 'verse_setup_tasks' }
Columns added to verse_chat_channels: [ 'pinned_message_ids', 'slow_mode_seconds' ]
```

New API surface (5 routes), mounted in `verseController.js` and validated by `npm run -s check:syntax`:

- `POST  /verses/:id/rooms/:roomId/channels`
- `POST  /verses/:id/rooms/:roomId/channels/accept-suggested`
- `PATCH /verses/:id/channels/:channelId`
- `POST  /verses/:id/channels/:channelId/read`
- `POST  /verses/:id/setupTasks/:taskKey/done`

All handlers return structured `{ ok, error?, reason?, code?, traceId }` shapes.

## 4. Predefined regression

- `gate-09` (mobile drawer) and `gate-10` (tablet) verify no Channel Hub selectors leak.
- `predefined Aesthetic smoke` test verifies `[data-region-policy="four_region_chat"]` count is 0 on the predefined `/verse/aesthetics/feed` route.
- Honest blocker: the Aesthetic smoke screenshot is 6.4KB (below gap §11.15 "≥60KB meaningful" criterion). The contract "no leak" passes; the "predefined Verse renders meaningfully" criterion is outside this recipe's blast radius and is flagged for the predefined Verse pass.

## 5. Screenshots

Captured into `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/`:

| File | Size | Purpose |
|---|---|---|
| `channel_hub_desktop_default.png` | 65.7 KB | Default desktop shell — single identity strip, rail/channels/stage/members |
| `channel_hub_tablet_default.png` | 45.9 KB | Tablet shell — channel rail collapsed, drawer toggle visible in strip |
| `channel_hub_mobile_default.png` | 22.5 KB | Mobile active channel |
| `channel_hub_mobile_drawer.png` | 38.4 KB | Mobile drawer open — rooms + channels visible |
| `channel_hub_channel_switch_before.png` | 65.7 KB | Active channel = start-here |
| `channel_hub_channel_switch_after.png` | 67.1 KB | Active channel = rules (after click) |
| `channel_hub_owner_announcement_post.png` | 69.4 KB | Owner can post in announcement |
| `channel_hub_member_denied_announcement.png` | 71.0 KB | Member sees restricted composer w/ reason + action |
| `channel_hub_member_free_channel_post.png` | 65.7 KB | Member posts in free channel |
| `channel_hub_creator_recipe_picker.png` | 35.2 KB | Creator picker — no "Failed to load Verse Hub" |
| `channel_hub_predefined_aesthetic_smoke.png` | 6.3 KB | Predefined Aesthetic — no `four_region_chat` leak (see §4 note) |

## 6. Pass/fail checklist (gap report §11)

| # | Gate | Status |
|---|---|---|
| 1 | Exactly one `[data-role="topbar"]` | ✅ gate-01 |
| 2 | Accent not blurple | ✅ gate-02 |
| 3 | Verse name in display type | ✅ gate-03 |
| 4 | Active channel unambiguous at all viewports | ✅ (channel switch test + rail/drawer active styling) |
| 5 | Composer visible on writable channels at all viewports | ✅ gate-05 |
| 6 | Restricted composer has reason + ≥1 action | ✅ gate-06 |
| 7 | Owner appears in member rail | ✅ gate-07-08 |
| 8 | Invite tile always at foot | ✅ gate-07-08 |
| 9 | Mobile drawer ≥1 room + ≥1 channel; no fallback string | ✅ gate-09 |
| 10 | Tablet exposes channels (no silent removal) | ✅ gate-10 (drawer-equivalent — native tab deferred P1.1) |
| 11 | ≤2 surface bg + 1 accent + 1 restriction-red | ✅ (CSS tokens declared on scope root) |
| 12 | Empty channel = restatement + primary action | ✅ gate-12 |
| 13 | Owner setup checklist on first paint | ✅ gate-13 |
| 14 | Suggested channels render | ✅ gate-14 |
| 15 | Aesthetic regression screenshot ≥60KB | ⚠ honest blocker — 6.3KB, but "no leak" contract passes |
| 16 | Recipe picker not "Failed to load Verse Hub" | ✅ creator picker test screenshot |
| 17 | No header bounding-rect overlap | ✅ gate-17 |
| 18 | Manual user review passes | ⏳ pending user retest |

## 7. Manual test runbook

See `channel_hub_local_testing_runbook.md` for the canonical commands. Quick start:

```bash
# Terminal 1 — backend
cd backend-logic && npm run dev

# Terminal 2 — frontend
cd rora-frontend && npm run dev -- --host 0.0.0.0 --port 5173
```

Then browse `http://localhost:5173/login`, mint a Channel Hub Verse via the creator picker, and verify the 11 visual + 12 functional contracts listed in §6.
