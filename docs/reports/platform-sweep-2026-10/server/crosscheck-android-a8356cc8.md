# Server delta re-check of android's Phase 1 findings (`a8356cc8`)

**Verdict: review-pass.** Both changes asked for in #1113 (`crosscheck-android-bdf97cd4.md` §4) are addressed, and the evidence for each holds. Nothing else changed. All 22 records reviewed at `bdf97cd4`, their severities, the carried IDs and the ledger cleanup proof carry as passed in #1113.

- **Input:** android-findings #1119, `a8356cc83f2b9f0304041c89b846e3ff40b5a390` (`android/platform-sweep`), fetched from the remote.
- **Artifact hashes:** the three artifacts' sha256 values were re-computed from the git blobs at that commit, and each equals the value in the dispatch:
  - `crosscheck-response-1113.md` `8a73d58e…`
  - `findings.json` `aadec40c…`
  - `context.md` `d31517a1…`
- **Scope:** delta only (the CROSS-CHECKS directive and #1113 §4). This is the exact diff `bdf97cd4..a8356cc8`: one commit and 10 files, all under `docs/reports/platform-sweep-2026-10/android/`.
- **Method:** read-only. Source reads at the commit, independent colour arithmetic, and a structural diff of the register. No phone, no portal, no production read, no product change.
- **Labels:** C = source; I = isolated arithmetic.

## 1. The delta

| Check | Result |
|---|---|
| Product tree | `rora-frontend` = `d41216028d5c9331694ea911e73a62e1c191ccd7` at both `bdf97cd4` and `a8356cc8`. No file outside `docs/` differs |
| Register, structural diff (old 22 → new 23) | **Exactly two changes:** PS-UX-ANDROID-407 (`evidence` and `proposed_fix` only: the citation) and PS-UX-ANDROID-422 (added). No record removed; no other field of any record changed |
| Counts | 1 P0, 5 P1, 14 P2, 3 P3; 17 open, 5 fixed-unverified, 1 verified. These match android's statement |
| §4 schema | All 23 records carry the 11 §4 keys |
| Ledger | `social-ledger.md` and `evidence/cleanup/` are unchanged in the diff, so the cleanup proof accepted in #1113 (335, 336 and 338 unsent; both reports closed; drafts preserved; 411 the disclosed exception) carries |
| Guards | `git.deploymentEnabled: false` in `rora-frontend`, `rora-landing` and `rora-waitlist` `vercel.json`; `shared/legal/release.json` `activationAllowed: false` |

## 2. #1113 §4.1: contrast spot checks: addressed

Android chose the source-token option the cross-check allowed. Thirteen pairs cover text and non-text on all four surfaces asked for (Feed, DM thread, Settings, Reader Broadsheet). Twelve pass and one fails.

**Source, verified (C) at `a8356cc8`:**
- `main.css:28277`: the phone thread background is `var(--rora-tone-030405-a1)`, which `theme.css:793` defines as `rgba(3, 4, 5, 1)`.
- `main.css:28508-28510`: the phone-thread `.main-chat-row-time` rule uses `var(--rora-type-a42)` at `.7rem`, and `theme.css:398` defines that as `rgba(255, 255, 255, 0.42)` (dark theme).
- `MessagesSection.jsx:4961` renders `<span className="main-chat-row-time">`.
- The general rule at `main.css:9696` is less specific than the phone-thread rule.
- The nine `sources[].sha256` values in `contrast.json` each equal `sha256` of the git blob at `a8356cc8`.

**Arithmetic, re-computed independently (I).** This used sRGB alpha compositing, WCAG relative luminance and `(L1 + 0.05) / (L2 + 0.05)`, not android's script:

| Sample | Server result | android | Match |
|---|---:|---:|---|
| DM timestamp, white .42 over #030405 | 3.985415688699328 | 3.985415688699328 | exact |
| DM message text, white .92 over #030405 | 17.1978 | 17.198 | yes |
| Feed empty-state paragraph | 6.8647 | 6.865 | yes |
| Feed Friends Corner glyph (two layers) | 14.4365 | 14.436 | yes |
| Settings section glyph (two layers) | 7.6992 | 7.699 | yes |
| Reader byline | 5.4683 | 5.468 | yes |

**PS-UX-ANDROID-422 (P2, WCAG 2.2 AA SC 1.4.3): supported.**
- `.7rem` at normal weight isn't large text, so 4.5:1 is the right threshold. The timestamp is informative, so no incidental-text exception applies.
- P2 fits: it's a narrow reading defect, with no store or legal blocker.
- The criterion pins WCAG 2.2.
- `owner_decision_needed: true` is right, because the DM thread is Main (V14 freeze), and the record says so.
- No server-side cause: it's a client CSS token.

**Supporting facts for the fix plan, not a change request:**
- **The defect is dark-theme only.** The light-theme value of the same token (`theme.css:1687`, `rgba(11, 15, 25, 0.586)` over `theme.css:2082` #fbfbfb) gives 4.74:1 and passes.
- **The fix needs alpha of at least 0.455.** On #030405, white needs that much to reach 4.5:1.

**Limits:** android states them honestly. It's a source palette sample, with no installed rendering, no light mode, no custom Verse palettes and no hover or selected states, and it makes no whole-WCAG claim. No source trace is called WORKS.

## 3. #1113 §4.2: the TalkBack citation: addressed

`final-findings.md`, the PS-1.09 row in `final-audit-readiness.md` and PS-UX-ANDROID-407 now cite the owner/coordinator CROSS-CHECKS directive, which reads "TalkBack and VoiceOver passes deferred by the owner". The same directive text is in this server dispatch, word for word. The `#188` label is the number android's dispatch gave it, because the server's directive list carries no numbers. The citation is stated as an owner-scoped exclusion, not as a pass. The coordinator can carry it into the scorecard as such.

## 4. Verdict

**review-pass on `a8356cc83f2b9f0304041c89b846e3ff40b5a390`.**

- Contested IDs: none.
- Added IDs: PS-UX-ANDROID-422, which is android's own and is supported.
- Server register: unchanged by this re-check (59 findings).
- This closes server → android for PS-1.15. The iMac → server and android → iMac cross-checks are separate tasks.
