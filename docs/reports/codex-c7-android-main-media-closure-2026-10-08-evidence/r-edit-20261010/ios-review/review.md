# iOS update014 — exact-source scrolling review

**BLOCKED — IOS-REVIEW-LATEST-REENTRY.** The explicit-Jump late-layout repair passes its supplied WebKit cases, but automatic latest scrolling still loses late row growth after a reader manually returns to bottom. Both motion modes remain180px above latest beyond the two-second bound. Relay to Android through the coordinator; no competing shared repair was implemented.

## Exact source, scope and preservation

- Reviewed source: `8d7dac39fa3d1f184936b67b1d6423c270127b42`.
- Exact frontend tree: `0189f23b7545fe5ba32315900edc5c7eac4e9595`.
- Evidence publication: `979b99b16377640bb4a935dcef8480352f695415`, Android branch `android/c7-reconnect-fix`.
- Compared against accepted C `caf423b2f4fd4d6ab202467500c793b26f311a9c`, frontend `c43f4b6af183179ccd8f2703d412b3c85bf73e14`.
- Verified whole frontend difference is exactly two files: runtime `src/main/messages/hooks/useMessageScroll.js` and fixture `tests/visual/messages-profile-return-history.spec.ts`. Runtime SHA-256 is `4c01feaf8b3e213b01665ddd9c76c7dabbf500c722cab2d05b087133bbe806f5`, matching Android's receipt. No MessagesSection, recovery, journal, backend or native delta was imported.
- Isolated review at `/Users/josh/Projects/rora-ios-c7-scroll-review`: based on exact installed R2 checkout, restored C's contract-test blob (removing R2's test-only integration difference), then applied the published source patch. Staged frontend tree matches exactly. HEAD remains R2; this is a verified frontend reconstruction, not a claim of a complete checkout at the proposed commit. Initial Git index stat refresh was needed before application; tests ran only after tree verification.
- Untracked test-only reproducer/config overlays use local fixtures and separate localhost ports4187/4188. No source edits, phone inspection, installation, test send, recipient-thread read or production action occurred. Installed R2/account28/signing/data and accepted install evidence remain unchanged.

## Results and assertion assessment

| Evidence | Result / limit |
| --- | --- |
| All16 supplied cases on desktop WebKit | PASS16/16; includes Back/profile/Verse restoration, normal/reduced early Jump, delayed row growth, older reader/user wheel takeover, pagination/failure retry, edit Jump exclusion |
| olderHistory + c6MessagesPolish contracts | PASS13/13 |
| Changed runtime hook ESLint | PASS |
| Independent manual-return/arrival/late-growth cases | FAIL2/2, normal and reduced motion;180px gap beyond2s |
| Separate keyboard takeover probe | INCONCLUSIVE: PageUp did not establish a measurable away-from-bottom precondition. Its failed assertion is not a confirmed keyboard/R-EDIT defect |

The supplied cases retain the initial2-second/2-pixel bound and frequently sample it. Explicit Jump is checked again after2100ms and another row expansion, and real wheel takeover prevents a later growth from restoring latest. Back restoration checks anchor identity/offset, not merely total scroll height; pagination asserts loaded counts/requests and reader position. Edit-mode exclusion asserts no Jump control after the edit form opens and viewport is shortened; this is a DOM/viewport proof, not physical keyboard certification.

Their automatic-scroll cases start with initial-open latest ownership still active, then test an older reader. They do **not** scroll away, manually return to bottom, and exercise another arrival/late layout. That missing transition lets all16 pass while the independent reproducer fails. Row expansion is a synthetic controlled DOM dimension change, not real image decode/network/phone proof. Supplied later checks are finite samples, not an indefinite stability guarantee.

Android's16 unique Chromium passes and13 contracts are carried Android evidence, not relabeled WebKit or iPhone proof. The reported installed pr-12/R2 reduced-motion override failure (337.6px) remains a historical physical failure, not repaired on that installed build by these source results. Distinguish an instrumented WebView motion override from actual OS preference plumbing.

## Concrete blocker and mechanism

Reproducer, both `no-preference` and `reduce`:

1. Open the mocked conversation at latest, assert<=2px from bottom and let the initial settle window end.
2. Use a real wheel gesture up450px (confirm>300px gap), then wheel back to bottom (assert<=2px within2s).
3. Append one mocked incoming row. Confirm its arrival and automatic scrolling reaches<=2px within2s.
4. Wait2100ms, then append180px of layout inside the newest row, representing media dimensions applied after load/settling.
5. Poll for2s: distance remains180px instead of<=2px. Both modes fail at this post-growth assertion; all earlier preconditions pass.

`takeOver` clears `followLatestRef` (line313). Manual return updates `atBottomRef` (line297), but does not restore the latest destination. The new-arrival effect (lines278–279) issues a one-shot smooth scroll without reestablishing that destination. The persistent row observer (around245) therefore cannot follow subsequent growth. This is an incomplete automatic-latest path, while initial-open and explicit-Jump paths are improved.

Requested repair outcome: preserve actual older-reader/user takeover, but reestablish latest tracking when the application legitimately resumes automatic latest scrolling. Keep the original threshold/deadline and verify subsequent stability. Do not globally force older readers to bottom. Android owns the implementation; iOS supplies this reproducer and will review only the corrected delta when relayed.

Reproducer overlay: `c7-ios-scroll-extra.local.spec.ts.txt`; copy to frontend/tests/visual without `.txt`. Config: `playwright.scroll-extra.local.config.ts.txt`, copied to frontend root without `.txt`. Run `npx playwright test --config playwright.scroll-extra.local.config.ts --browser webkit --workers 1 tests/visual/c7-ios-scroll-extra.local.spec.ts --grep 'returned-to-latest'`. Leave `RORA_SCROLL_NEGATIVE_CONTROL` unset to test the proposed source. The trace manifest records exact original failure traces retained in the owner evidence directory.

## Source behavior reviewed beyond the blocker

Persistent row observation is disconnected on effect cleanup and reestablished when the conversation/message count changes. Explicit Jump clears prior anchor and pagination ownership, sets latest destination, and retains the existing smooth completion fallback. Normal and reduced explicit Jump cases pass post-load growth after the restore interval. Older restore starts with latest tracking disabled, preserves its bounded anchor hold, and wheel/touch/pointer/navigation-key handlers clear the held state. Supplied real-wheel takeover and older-reader/pagination cases pass.

During smooth Jump, separate completion listeners stop on touch/wheel; generic pointer/key takeover does not itself clear `jumpRef`. That is a source observation, not a separately proven new defect: the keyboard probe lacked a valid takeover precondition. No additional R-EDIT claim is made. Android's separate clarification remains coordinator-owned; physical pointer/touch/keyboard behavior is not certified here.

## Handoff and affected physical checks

Do not assemble/accept this proposal as fully closing automatic latest behavior without resolving IOS-REVIEW-LATEST-REENTRY. No replacement source was supplied during this review. Preserve the exact failed SHA and evidence; when a correction arrives, state which SHA it supersedes and review its delta plus affected regressions. A source correction does not authorize installation/deployment.

On a separately agreed revised phone candidate/window: latest-on-open through real media growth; manually leave and return to latest then receive media; incoming arrival while genuinely older remains anchored; Back/Verse restoration and late layout; immediate Jump in both motion modes within2s/2px and stable later; touch/pointer/keyboard takeover; older paging and edit-mode Jump exclusion. Real sends require named participants and owner/server readiness. R-EDIT remains unconfirmed pending Android clarification.

Carry unrelated valid accepted C2/R2 source, migration, normal-hydration, installation and historical evidence forward unchanged. Do not replay Photo312, A1, closed iPhone A7 or Android operations0947aa67/20dcb1ce. No phone acceptance or beta-ready claim is made.

## Prior-source control

The same normal-motion manual-return reproducer also fails accepted caf423b2 runtime at180px. This establishes a pre-existing late-growth gap not closed by the proposal, rather than a newly introduced regression. Only the old hook was substituted through a local test route; its React import was adapted to the same Vite prebundle. The first control attempt failed app mounting because raw bare React imports bypassed Vite; that harness failure is retained separately and not counted as product evidence. The corrected control reached and failed the actual post-growth assertion.
