# Android VERSE-B6S2 context (Codex android, the shared-client writer)

Every fresh session reads this file first. Update it at the end of every turn, with the commit named in your handoff.

## 1 RESUME HERE

**HANDOVER (25 Oct 2026, from the laptop Claude coordinator's Track A).**
- The owner assigned Codex android the role of **single writer of the shared client** (`rora-frontend/src`, shared CSS) and of Android native, for the Command Panel phase (VERSE-B6S2 revision 2). The coordinator no longer edits the client.
- Your branch is **`android/verse-b6-s2`**. Take it at the commit named in your start note.
- Your managed worktree `C:/rw/main-b4` is still on Stage 1's `android/verse-b6`. Fetch, then `git checkout android/verse-b6-s2`.
- Keep the 9 untracked Stage 1 groups listed in §4 as they are: never add, reset or clean them.

**What the branch holds** (R `9a2ca7cc` + ten realtime rounds the owner accepted on the A16, plus docs). Each round's ask, change, checks, APK and verdict: `docs/reports/verse-batch6/stage2/android-realtime-log.md`.

| Rounds | Commit | What changed |
|---|---|---|
| R1–R2 | `8a6b143d` | headers and the circular `>_` |
| R3 | `19e034a9` | Back stops at the Verse home; edge swipe; Reader work view |
| R4 | `d635aaf7` | the phone Command Panel page (the outer shell) |
| R5 | `72445255` | Broadsheet |
| R6–R7 | `8ea412ff` | Channel Hub floor and channel row; image previews; multi-image held at 1 |
| R8 | `343beb33`, `e919f059` | Channel Hub messages; Showcase bars and work view |
| R9–R10 | `23ca4254` | Showcase reels, zoom, Promenade sections sheet; a `<` in every Verse header |

The A16 runs `s2-r10b.apk` sha256 `30cc6af7af22c073f6db416e8e2fcdb482f8953f50dabe971781cbf4aa497ceb` = the source of `23ca4254`. Everything after it is docs.

**Your first job (CP-00):**
1. Take over the branch and confirm the release build reproduces. Build only; no reinstall is needed while the source equals `23ca4254`.
2. Take a fresh preservation baseline on the **currently signed-in account**. The owner switched the A16 to their own account 28 on 25 Oct. Preserve it; never switch.
3. Wait for the iPhone catch-up (the iMac adapts the R1–R10 `client-round`). Reconcile any shared-client findings the iMac returns, and publish one successor if needed.
4. Meanwhile, prepare CP-02's task-and-disclosure map. **No bulk Command Panel implementation before the coordinator records the phone-parity gate** (a directive will say so).

## 2 READ FIRST

1. **The batch brief** (revision 2) and the directives: they are the plan.
2. **The Command Panel investigation** — both files have a context section:
   - `docs/reports/verse-batch6/stage2/command-panel-investigation-ui-ux.md` (file 1: every page's UI/UX, the page system to adopt, references);
   - `docs/reports/verse-batch6/stage2/command-panel-investigation-logic.md` (file 2: the 87-record ledger, the five mechanisms, S1–S27, O1–O18, W-1–W-6, phases).
3. **The canonical register** — one row per finding with package and state: `docs/reports/verse-batch6/stage2/command-panel-register.md`.
4. **The external plan** the brief adapts: `docs/reports/verse-batch6/stage2/cp-plan-external-2026-10-25.md`.
5. **Drafts** with full records, file:line paths, renders and measurements: `docs/reports/verse-batch6/stage2/command-panel-investigation/drafts/` (`ux-a.md`, `ux-b.md`, `logic-a.md`, `logic-b.md`).
   - Fixture screenshots are local on this laptop under `.../command-panel-investigation/evidence/` (not committed).
   - A16 captures: `C:/Users/Joshua/rora-coordinator/b6s2/track-a/evidence/cpinv/`.
6. **Tools:** `docs/batch6/stage2-android-tools/README.md` (build, install, preservation, phone and panel helpers).
7. **Design kit**, read as text only; never run its launcher, installer or hooks. Verified 123/123 on 25 Oct:
   - `C:/Users/Joshua/rora-verse-reader/kit-2026-10-18-extract/rora-verse-claude-design-kit/`;
   - Impeccable 4.6.0 `08d5b470` (`vendor/pbakaus--impeccable/.claude/skills/impeccable/`): `SKILL.md`, `reference/operate.md`, `distill.md`, `clarify.md`, `layout.md`, `typeset.md`, `harden.md`, `adapt.native.md`, `android.md`, and `craft-floor.md` right before UI edits;
   - Vercel rules `vendor/vercel-labs--web-interface-guidelines/command.md`.
   - Keep a short skills-used note in each handoff (pin, section, decision it changed, artifact, validation).
8. `AGENTS.md`, `direction-v16.md` (V13–V18, D1–D12). Main is frozen (V14); approved Main exceptions: Q5, Q10, Q12.

## 3 KNOW-HOW (from R1–R10; also in the tools README)

- **Phone tool:** `C:/Users/Joshua/rora-device-tools/android/phone.mjs` (status, lock, shot, ui, tap/tapnode/swipe/key/text/launch, `web eval|locate|tap`). It needs your own lock holder name. Read its README each fresh session.
- **Build:** `pwsh -File docs/batch6/stage2-android-tools/build.ps1 -Worktree C:/rw/main-b4 -Tag <tag>`, about 4 minutes cold. A freeze-gate failure → `changes-required` satisfies `contract-request` to the server, bound to the **latest server-source**; never regenerate the freeze.
- **Install:** `install.sh <apk> <tag>`, in place, with a pre/post preservation comparison. Never uninstall, clear data, log out, switch accounts, change the network or take social actions.
- **Tests used every round:**
  - platform `node --test --test-reporter=tap src/platform/*.test.mjs` → 248/249 (known failure "typed server answers…");
  - contracts `node --test src/main/contracts/*.test.mjs` → 349/364, failures identical to the R baseline;
  - Showcase `node --test tests/verse-b6-showcase-*.test.mjs` → 16/16;
  - Channel Hub: `npx vite build`, then the channel-hub `*.contract.mjs` files → 44/44.
- **Playwright probes:** port 4173 is held by VS Code, so use your own config on another port with `reuseExistingServer: false`. Remove probe files before committing.
- **Track A conventions** the owner accepted (keep them):
  - "Command Panel" centred in the panel header, with the lit `>_` toggle;
  - Back and the edge swipe stop at the Verse home; Exit Verse is the only way out and is last on the index;
  - bare `<` chevrons;
  - 44px circles for icon actions;
  - discussion and sections sheets use Main's `MobileBottomSheet` in the Verse's colours (MobileBottomSheet's `returnFocus` must be a function);
  - toasts only for the outcomes of user actions; errors in place.
- **The coordinator's Command Panel phone captures** use `cp.sh` (`ownedVerse`, `cpall`). Reuse them for before/after evidence.

## 4 UNRELATED UNTRACKED (C:/rw/main-b4, from Stage 1; keep as they are)

`docs/reports/self-verse-variant-layer/`, `output/`, `rora-frontend/.playwright-cli/`, `rora-frontend/tests/fixtures/.b6-device-generator.mjs`, `verse-b6-device-data.json`, `verse-b6-de-data.json`, `rora-frontend/tests/visual/.b6-de-{generator,channel-generator,showcase-generator}.mjs`.

## 5 TURN LOG

- 22 Oct: Stage 1 R installed (android-installed, `dc6337f8`).
- 22–25 Oct: Stage 2 realtime R1–R10 by the laptop Track A (`8a6b143d` … `23ca4254`); the Command Panel investigation (25 Oct).
- 25 Oct: handover to Codex android (this file).
