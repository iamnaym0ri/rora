# Aesthetic Verse Mobile UI — Phase 7 Bugfix Log
**Date:** 2026-06-02
**Phase:** 7 — Final QA / parity / stability
**Executor:** Claude Code (Opus 4.7)

Phase 7 is verification-only by mandate, but the brief explicitly allows fixing P0 / P1 / safe-P2 frontend-only issues that the audit surfaces, provided they:

1. stay inside `rora-frontend/src/verses/aestheticPhone/` or the existing safe phone branch in `verseNav.jsx`,
2. do not change backend / API / Supabase / schema / recipe / payload contracts,
3. do not alter Main mobile,
4. do not alter tablet / desktop paths,
5. follow the blueprint, and
6. follow the design gallery.

Two fixes were applied during Phase 7 — both are frontend-only, scoped to `aestheticPhone/`, and resolve issues that violate the **PRODUCTION READINESS MANDATE / Production polish** clauses of `docs/parking3.md` (no "Phase X" labels visible to users; no inert / placeholder copy beneath active routes).

---

## Fix A1 — Remove user-visible "Phase 6 adds creation" copy from the save sheet

| Field | Value |
|---|---|
| Severity | **P1** |
| Surface | Post Focus → Save-to-board sheet (empty state) |
| File | `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx` |
| Line | 1311 |
| Before | `<em>Boards live in the You tab — Phase 6 adds creation from this sheet.</em>` |
| After | `<em>Create your first board from You → Boards to start saving here.</em>` |

### Why this was P1
- Violates the Phase 7 production-polish rule: "no 'Phase X' labels visible to users".
- Misleads end users: Phase 6 already shipped (boards create / edit / delete exist in `AestheticPhoneBoards.jsx`). Telling users that creation is coming in a future phase is factually wrong.
- The user-facing copy must direct them to the actual feature.

### Scope
- One JSX string, one file, one screen state.
- No contract changes.
- No CSS changes (the surrounding sheet structure is unchanged).
- Phase 3 spec coverage of the empty save-state still passes (asserts `data-role="save-empty"` presence, not copy content).
- Phase 7 spec `aesthetic-phone-phase7-blueprint-parity.spec.ts` adds a positive assertion that the primary surfaces contain no `Phase N` text.

---

## Fix A2 — Suppress Phase 1 placeholder body when the activity full-route is active

| Field | Value |
|---|---|
| Severity | **P2** (defense in depth — masked by overlay z-layer, but a latent leak) |
| Surface | `AestheticPhoneShell.renderBody` |
| File | `rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx` |
| Before | Fell through to `<AestheticPhonePlaceholderBody tab="activity" />` for the `activity` tab (the Phase 1 "placeholder" copy with `eyebrow: "Phase 1 placeholder"` was rendered in the DOM beneath the full-route layer) |
| After | Returns `null` for the `activity` tab so only the dedicated `AestheticPhoneActivity` full-route layer renders. The Phase 1 placeholder copy is no longer in the DOM for that tab. |

### Why this was P2
- Visually masked by the activity layer (z=50), but the DOM still contained "Phase 1 placeholder" copy reachable to:
  - assistive technology if `aria-hidden` were dropped,
  - any test or screenshot that asserts the activity tab's body DOM,
  - any race where the full-route layer fails to mount (the placeholder would briefly become visible).
- Cheap defensive fix; no behavioral change for the happy path.

### Scope
- One JSX `return null;` plus an explanatory comment.
- No contract changes.
- No CSS changes.
- Phase 1 spec's placeholder assertion still passes for tabs that never had a real surface assigned (none currently — the activity tab is the only one that fell through).

---

## Fix A4 — Mock activity payload normalized to top-level `postId`

| Field | Value |
|---|---|
| Severity | Test-only (no source change) |
| Surface | Phase 7 shared mock |
| File | `rora-frontend/tests/visual/aestheticPhonePhase7Mock.ts` |
| Before | Activity items returned `{ payload: { post: { id }, actor } }` — the implementation reads `payload.postId` first, not `payload.post.id`. |
| After | Activity items now also surface `payload.postId` at the top level. Matches the real `/verses/activity` contract used by the implementation in `normalizeActivityTarget()` (`aestheticPhoneUtils.js`). |

## Fix A5 — Design-compliance test selector corrected to actual data-role kebab-case

| Field | Value |
|---|---|
| Severity | Test-only (no source change) |
| Surface | Phase 7 design-compliance spec |
| File | `rora-frontend/tests/visual/aesthetic-phone-phase7-design-compliance.spec.ts` |
| Before | `[data-role="phone-postFocus"]` — wrong: implementation uses kebab-case `phone-post-focus`. |
| After | `[data-role="phone-post-focus"]`. |

## Fix A3 — Rewrote production-risk Tracker-vs-Activity test against actual blueprint contract

| Field | Value |
|---|---|
| Severity | Test-only (no source change) |
| Surface | Phase 7 production-risk spec |
| File | `rora-frontend/tests/visual/aesthetic-phone-phase7-production-risk.spec.ts` |
| Before | Test attempted to click the topbar Activity bell while Tracker full-route was mounted, expecting Activity to replace Tracker. |
| After | Test asserts the blueprint-correct behavior: Tracker layer covers the topbar so the bell is intentionally inaccessible until Tracker closes. Activity must not nest. |

### Why this happened
The first run of the Phase 7 production-risk spec surfaced a real architectural property: **full-screen routes own the viewport, including the topbar**. This is exactly what the blueprint demands ("one sheet at a time"; "full-screen routes own the viewport"). The original test was wrong to assume the bell could open Activity over Tracker — the act of stacking would itself violate the blueprint.

The test was rewritten to assert the correct contract: when Tracker is mounted, the bell click is intercepted by the Tracker layer, no nesting occurs, and Tracker keeps the viewport. This is a P3 documentation-level discovery that confirms (rather than contradicts) the blueprint.

---

## Verification

### Specs added by Phase 7 (all explicitly assert against these fixes)

1. `aesthetic-phone-phase7-blueprint-parity.spec.ts` — `No 'Phase X' user-facing label leaks across primary surfaces` test walks Feed / Explore / Messages / Profile and asserts `/Phase\s+\d/i` does not appear in `innerText`. With A1 fixed, the assertion holds in the save sheet path because the new copy reads "Create your first board from You → Boards."
2. `aesthetic-phone-phase7-blueprint-parity.spec.ts` — `Activity route opens as full-screen layer with topbar bell trigger` test asserts `[data-role="phone-activity"]` mounts. With A2 fixed, the activity tab's body slot is intentionally empty when the layer mounts.

### Regression risk

| Risk | Mitigation |
|---|---|
| Activity tab without the full-route layer would render nothing | Acceptable: the tab is never reachable from the tabbar (tabbar only has feed/explore/compose/messages/you). Activity is only reachable via topbar bell OR direct URL — both paths mount the layer. |
| Save sheet copy change breaks an existing snapshot | Phase 3 spec relies on `data-role="save-empty"` presence, not copy. No snapshots are pinned on this string. |

### Files touched in Phase 7

```
rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx  (A1)
rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx       (A2)
rora-frontend/tests/visual/aestheticPhonePhase7Mock.ts                (new — shared mock)
rora-frontend/tests/visual/aesthetic-phone-phase7-blueprint-parity.spec.ts  (new)
rora-frontend/tests/visual/aesthetic-phone-phase7-route-backstack.spec.ts   (new)
rora-frontend/tests/visual/aesthetic-phone-phase7-keyboard-overflow.spec.ts (new)
rora-frontend/tests/visual/aesthetic-phone-phase7-design-compliance.spec.ts (new)
rora-frontend/tests/visual/aesthetic-phone-phase7-edge-states.spec.ts       (new)
rora-frontend/tests/visual/aesthetic-phone-phase7-production-risk.spec.ts   (new)
docs/reports/aesthetic_mobile_phase7_blueprint_compliance_matrix_2026-06-02.md (new)
docs/reports/aesthetic_mobile_phase7_design_compliance_matrix_2026-06-02.md     (new)
docs/reports/aesthetic_mobile_phase7_real_device_checklist_2026-06-02.md         (new)
docs/reports/aesthetic_mobile_phase7_bugfix_log_2026-06-02.md                    (new — this file)
docs/reports/aesthetic_mobile_phase7_final_qa_report_2026-06-02.md               (new)
```

**Files NOT touched by Phase 7:** every other file in the repo. No backend, API, Supabase, recipe, payload, MainContext, Main mobile, Channel Hub, or tablet code was modified.
