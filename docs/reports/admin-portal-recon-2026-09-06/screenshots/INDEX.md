# Screenshot index

Every capture below is **FIXTURE**, not live: the portal ran against `harness/mock.mjs` on a local vite dev server, signed in as a synthetic operator. No production identity, data or endpoint was used. Nothing here needs redaction — every name, id, email and address is invented in `harness/fixtures.mjs`.

Viewport is 1440x900 unless the row says otherwise. `-full.png` variants of the section captures were taken but are not shipped; regenerate with `harness/capture.mjs`.

| File | Route | Role | State | What it is evidence for |
|---|---|---|---|---|
| `admin-1440x900--emergency-denied.png` | `/emergency` | admin | permission-limited | F-14 — AccessGate refusal for an admin |
| `mod-1440x900--control-plane-denied.png` | `/control-plane` | mod | permission-limited | F-14 — AccessGate refusal; the screen never says which tier would be required |
| `mod-1440x900--dashboard-nav.png` | `/dashboard` | mod | authenticated, fixtures | F-14 — the sidebar shows 9 of 26 destinations for a mod; nav filter and AccessGate agree |
| `probe--batch-bar-confirm-covers-78pct.png` | `/queue` | root | 5 selected, batch Remove armed | F-04 — the fixed batch bar grows to 701px (78% of a 900px viewport), overflow-y: visible, max-height: none |
| `probe--bug-report-detail-blank-crash.png` | `/bug-reports/:reportId` | root | report assigned to a known admin | F-01 — blank page: getAccountLabel receives an id→object map and returns an object to React |
| `probe--economics-categorical-data-as-line-chart.png` | `/control-plane/intelligence/economics` | root | 24h window | F-31 — the portal's only chart draws a line between unordered model names |
| `probe--emergency-overlay-no-escape-no-trap.png` | `/emergency` | root | overlay open | F-12 — Escape does not close it and focus can leave the dialog into the sidebar |
| `probe--gate-460px-submit-unreachable.png` | `/ (gate)` | unauthenticated | 1280x460 | F-07 — the Enter button sits at y=476 and #root is overflow:hidden, so it cannot be reached |
| `probe--gate-520px-baseline.png` | `/ (gate)` | unauthenticated | 1280x520 | F-07 — the paired baseline: at 520px the same form is fully usable |
| `probe--intel-arm-button-renders-as-bare-text.png` | `/control-plane/intelligence/routing` | root | default | F-34 — Preview & arm carries no variant class: measured border 0px none, background transparent |
| `probe--keyboard-focus-ring.png` | `/queue` | root | third Tab stop | F-13 — keyboard focus rests on a sidebar link; no custom focus treatment anywhere |
| `probe--queue-1024x768.png` | `/queue` | root | 1024x768 | F-16 — table demands 928px in a 711px scrollport |
| `probe--queue-1920x1080.png` | `/queue` | root | 1920x1080 | F-16 — at 1920px the table stops growing and the row actions still wrap |
| `probe--queue-row-confirm-inflation.png` | `/queue` | root | row confirm open | F-05 — one row grows 202px → 940px and injects 13 reason-code checkboxes into a table cell |
| `probe--queue-scrolled-column-headers-lost.png` | `/queue` | root | scrolled 2500px | F-03 — .table-scroll is never a vertical scroller, so the sticky <th> never engages; 3 rows on screen with no headers |
| `probe--tablet-1024-batch-bar-offset.png` | `/queue` | root | 1024x768 coarse pointer, drawer mode | F-06 — .batch-bar keeps left: 220px while the sidebar is an off-canvas drawer |
| `probe--transparency-distribution-as-cardinality.png` | `/transparency` | root | report generated | F-30 — by_reason_code is fetched with 7 named counts and rendered as the integer 7 |
| `probe--user-detail-action-bar-scrolled-away.png` | `/users/:userId` | root | scrolled 2000px | F-08 — sticky is on the 4318px history rail; the 311px action column scrolls away entirely |
| `root-1440x900--accounts.png` | `/accounts` | root | default, fixtures | Section coverage for S-16 |
| `root-1440x900--appeal-detail.png` | `/appeals/:appealId` | root | default, fixtures | Section coverage for S-06 |
| `root-1440x900--appeals.png` | `/appeals` | root | default, fixtures | Section coverage for S-05 |
| `root-1440x900--audit.png` | `/audit` | root | default, fixtures | Section coverage for S-15 |
| `root-1440x900--automation.png` | `/automation` | root | default, fixtures | Section coverage for S-28 |
| `root-1440x900--backer-codes.png` | `/backer-codes` | root | default, fixtures | Section coverage for S-21 |
| `root-1440x900--bug-reports.png` | `/bug-reports` | root | default, fixtures | Section coverage for S-09 |
| `root-1440x900--content-detail.png` | `/queue/item/:subjectType/:subjectId` | root | default, fixtures | Section coverage for S-03 |
| `root-1440x900--control-plane.png` | `/control-plane` | root | default, fixtures | Section coverage for S-24 |
| `root-1440x900--dashboard.png` | `/dashboard` | root | default, fixtures | Section coverage for S-01 |
| `root-1440x900--emergency.png` | `/emergency` | root | default, fixtures | Section coverage for S-18 |
| `root-1440x900--feedback.png` | `/feedback` | root | default, fixtures | Section coverage for S-11 |
| `root-1440x900--incidents.png` | `/incidents` | root | default, fixtures | Section coverage for S-27 |
| `root-1440x900--intel-accounting.png` | `/control-plane/intelligence/accounting` | root | default, fixtures | Section coverage for S-33 |
| `root-1440x900--intel-economics.png` | `/control-plane/intelligence/economics` | root | default, fixtures | Section coverage for S-29 |
| `root-1440x900--intel-health.png` | `/control-plane/intelligence/health` | root | default, fixtures | Section coverage for S-32 |
| `root-1440x900--intel-reliability.png` | `/control-plane/intelligence/reliability` | root | default, fixtures | Section coverage for S-30 |
| `root-1440x900--intel-routing.png` | `/control-plane/intelligence/routing` | root | default, fixtures | Section coverage for S-31 |
| `root-1440x900--obs-analyses.png` | `/control-plane/analyses` | root | default, fixtures | Section coverage for S-41 |
| `root-1440x900--obs-anomalies.png` | `/control-plane/anomalies` | root | default, fixtures | Section coverage for S-39 |
| `root-1440x900--obs-health.png` | `/control-plane/health` | root | default, fixtures | Section coverage for S-34 |
| `root-1440x900--obs-observations.png` | `/control-plane/observations` | root | default, fixtures | Section coverage for S-38 |
| `root-1440x900--obs-observer.png` | `/control-plane/observer` | root | default, fixtures | Section coverage for S-37 |
| `root-1440x900--obs-recommendations.png` | `/control-plane/recommendations` | root | default, fixtures | Section coverage for S-43 |
| `root-1440x900--obs-reports.png` | `/control-plane/reports` | root | default, fixtures | Section coverage for S-42 |
| `root-1440x900--operations.png` | `/operations` | root | default, fixtures | Section coverage for S-25 |
| `root-1440x900--performance.png` | `/performance` | root | default, fixtures | Section coverage for S-13 |
| `root-1440x900--policy.png` | `/policy` | root | default, fixtures | Section coverage for S-17 |
| `root-1440x900--queue-flagged.png` | `/queue?tab=flagged` | root | flagged tab | Section coverage — the flagged queue is the same table with a different server filter |
| `root-1440x900--queue-pending.png` | `/queue` | root | default, fixtures | Section coverage for S-02 |
| `root-1440x900--readiness.png` | `/readiness` | root | default, fixtures | Section coverage for S-22 |
| `root-1440x900--reports.png` | `/reports` | root | default, fixtures | Section coverage for S-04 |
| `root-1440x900--reservations.png` | `/reservations` | root | default, fixtures | Section coverage for S-20 |
| `root-1440x900--settings.png` | `/settings` | root | default, fixtures | Section coverage for S-44 |
| `root-1440x900--support-services.png` | `/support-services` | root | default, fixtures | Section coverage for S-23 |
| `root-1440x900--system.png` | `/system` | root | default, fixtures | Section coverage for S-19 |
| `root-1440x900--transparency.png` | `/transparency` | root | default, fixtures | Section coverage for S-14 |
| `root-1440x900--user-detail.png` | `/users/:userId` | root | default, fixtures | Section coverage for S-08 |
| `root-1440x900--users.png` | `/users` | root | default, fixtures | Section coverage for S-07 |
| `root-1440x900--verses.png` | `/verses` | root | default, fixtures | Section coverage for S-26 |
| `state--empty-queue.png` | `/queue` | root | empty collections | F-19 — empty state is handled; the toolbar still offers filters over nothing |
| `state--error-readiness.png` | `/readiness` | root | every read returns HTTP 500 | F-19 — the raw upstream message (SQLSTATE 08006) is passed through verbatim |
| `state--loading-readiness.png` | `/readiness` | root | 4s delayed read | F-19 — text-only loading; no skeleton, content jumps in |

Total: 61 captures.
