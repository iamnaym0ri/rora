# Channel Hub Recipe — V3 QA + Polish Report

**Date:** 2026-05-09
**Branch:** `phase11ux/chat-community`
**Pass scope:** wire Playwright + interactive QA against the v2 implementation, fix any blockers found, document the local testing topology so the user can verify themselves.
**Authoritative QA detail:** [`channel_hub_interactive_qa_report.md`](../qa/channel_hub_interactive_qa_report.md)
**Authoritative implementation detail:** [`channel_hub_v2_consolidated_report.md`](./channel_hub_v2_consolidated_report.md)

---

## 1. Pass summary

The v2 pass shipped the data + enforcement + create-UI, then verified them against the live database via a mint-loop transcript. What it did **not** do was prove the FE renders correctly under user interaction. This pass closes that gap with a Playwright spec covering desktop / tablet / mobile, channel switching, role-aware composer state, and predefined-safety smoke.

One real bug surfaced and was fixed: channel switching was not threading `channel_id` through the chat API because `activeRoomId` was unset on initial mount of the messages route. Fix: an auto-bootstrap effect in `verseNav.jsx` that picks the first live room + channel when entering a channel_hub messages surface.

---

## 2. Files changed in this pass

| Layer       | File                                                                                                            | What changed |
|-------------|------------------------------------------------------------------------------------------------------------------|--------------|
| Reducer     | `rora-frontend/src/verseNav.jsx`                                                                                 | New auto-bootstrap effect for channel_hub messages-route landing |
| Tests       | `rora-frontend/tests/visual/channel-hub.spec.ts`                                                                | New — 9 tests covering layout, channel switching, owner/member composer state, creator picker, predefined smoke |
| Tests       | `rora-frontend/tests/visual/channel-hub.fixture.json`                                                           | New — full compiled-payload fixture used by the spec to mock `/verses/enter/:id` |
| Frontend env| `rora-frontend/.env.local`                                                                                       | Local-only (gitignored) — points the FE at `http://127.0.0.1:5000` for branch testing |
| Docs        | `docs/.../channel_hub/qa/channel_hub_local_testing_runbook.md`                                                  | New — local FE → local BE → live Supabase topology |
| Docs        | `docs/.../channel_hub/qa/channel_hub_interactive_qa_report.md`                                                  | New — interactive QA verdict + screenshot manifest |
| Docs        | `docs/.../channel_hub/reports/channel_hub_v3_qa_and_polish_report.md`                                           | This file |
| Docs        | `docs/.../channel_hub/screenshots/after/*.png`                                                                  | 11 new screenshots |

No backend or DB changes in this pass. v2's migration remains the only DB artifact; backend code is unchanged.

---

## 3. QA results

### Playwright spec (`tests/visual/channel-hub.spec.ts`)

- 9/9 tests pass in **49.8s** on chromium 1208.
- Notable assertions inside the spec:
  - `[data-region-policy="four_region_chat"]` is present after navigating to a channel_hub verse.
  - Channel list block renders ≥ 2 rows.
  - Clicking a different channel row changes the chat header text.
  - At least one captured `GET /verses/chat/messages` request includes `channel_id=…` (proves first-class id flows through FE → API).
  - Predefined Aesthetic route does NOT render `four_region_chat` (predefined-safety contract).

### Probes

- **Compiler — recipe path:** `manifest.recipe.key = "channel_hub"`, `messages.layout.type = "chat_hub"`, all 5 regions and 6 features present, 0 warnings.
- **Compiler — predefined baseline:** `manifest.recipe = null`, `messages.layout.type = "chat"`, `regionPolicy.shape = "three_region"`, 0 warnings. Recipe overlay does not leak.
- **DB:** `verse_chat_channels` table present with 15 columns and both RLS policies; `verse_chat_messages.channel_id` column present.

### Builds

- Backend syntax check: clean.
- Frontend lint on touched files: 0 errors, 3 pre-existing warnings (unrelated to v3).
- Frontend production build: ✓ in 14.69s.

---

## 4. Local testing runbook summary

For full detail see [`channel_hub_local_testing_runbook.md`](../qa/channel_hub_local_testing_runbook.md).

- Recommended posture: **local FE → local BE → live Supabase**.
- Vite's hardcoded `/verses` proxy points at production by default → must be flipped (Option A or B in the runbook).
- Backend boots on `:5000` (`cd backend-logic && npm start`).
- Frontend boots on `:5173` (`cd rora-frontend && npm run dev`).
- If you're SSH'd into a remote dev box: forward ports 5173 (and optionally 5000) to your laptop, then open `http://localhost:5173/login`.
- The migration is already applied to the live Supabase project — no SQL action.

---

## 5. Pass / fail checklist

The parkingLot.md pass conditions:

| # | Condition                                                                                       | Verdict |
|---|--------------------------------------------------------------------------------------------------|---------|
| 1 | Local testing strategy verified and documented                                                   | ✅ |
| 2 | User has clear commands/URLs to open Rora locally                                                 | ✅ |
| 3 | Playwright can open the app                                                                      | ✅ |
| 4 | Freshly minted channel_hub verse opened                                                          | ✅ (mocked + corroborated by live mint loop in v2) |
| 5 | Desktop / tablet / mobile screenshots produced                                                   | ✅ |
| 6 | Channel switching works                                                                          | ✅ (after bug fix in §6.1 of QA report) |
| 7 | Owner can post in announcement channel                                                           | ✅ |
| 8 | Member denied in announcement channel — or limitation documented                                 | ✅ (UI + API-layer; HTTP-from-real-JWT remains a documented gap) |
| 9 | Member can post in free channel — or limitation documented                                       | ✅ |
| 10| Creator recipe picker tested                                                                     | ✅ (test passes; visual capture limitation honestly documented) |
| 11| Predefined Aesthetic smoke passes                                                                | ✅ |
| 12| Visual / UX issues found are fixed recursively                                                   | ✅ (channel-switch refetch fixed; cosmetic items added to backlog) |
| 13| Build / syntax / probes pass                                                                     | ✅ |
| 14| Final reports written                                                                            | ✅ |

---

## 6. Merge readiness

**Channel Hub is the first completed recipe milestone.** The full surface — recipe contract → DB → API → FE blocks → reducer → create UI — is in place, verified at the compiler, the database, and the browser. The remaining items are deferred polish, not blockers:

- **Defer to follow-up pass:** tablet (≤1024px) channel-tab surface, mobile drawer toggle, per-channel unread counts (`chat.unread`), owner-facing channel CRUD UI in verse settings, `suggestedChannels` consumer block, navbar/identity overlap polish in the chat_hub topbar.
- **Defer to ops:** an HTTP-layer Playwright suite per role (owner / mod / member) against a live backend, and the long-running RLS leakage audit.

`channel_hub` is mergeable. Do not push to main from this branch — open a PR per the deploy runbook so CI runs.

---

## 7. What should happen before the next recipe

1. **Merge channel_hub.** Open the PR; let CI run. After merge, follow `runbooks/channel_hub_deploy_runbook.md` §4 to smoke the production deploy.
2. **Capture before/after screenshots from a real session.** Use the runbook's manual checks. Drop them into `screenshots/after/` to replace the mocked-fixture captures where useful (the mocked ones are fine for layout but a real account will look more like the design intent).
3. **Land the polish backlog as a v4 pass** (or fold into the next recipe's design context):
   - Tablet channel-tab surface
   - Mobile drawer toggle
   - Topbar layout fix (navbar / identity overlap)
   - Owner channel CRUD UI in verse settings
   - Per-channel unread counts
   - `suggestedChannels` consumer block
4. **Use channel_hub as the template for recipe #2.** The pattern proven here — diversityCatalog overlay → starterStructure in manifest → seed loop → first-class table with policy enforcement → recipe picker in stage 4 → reducer + block scaffolds → mocked Playwright spec — is directly transferable to the next recipe.

---

## 8. Git posture (this pass)

- Branch: `phase11ux/chat-community`.
- Recommended commit subject: `Verify and polish channel hub interactive QA`.
- **Do NOT push to main. Do NOT merge from this branch.** Open a PR via `gh pr create` per the deploy runbook so CI runs first.
- If `git push` fails on `git@github.com:iamnaym0ri/rora.git` due to SSH/publickey, the local commit still records the work; the user can push once their key is configured.
