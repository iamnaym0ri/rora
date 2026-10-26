# SR-FREEZE04-MIX-01: one CP03-FREEZE-04 path is mixed (iMac #890, P3, annotation only)

`classification.json` (turn 20, as reviewed) classes every path by its whole value. One path, `destination-behaviour.json` → `sheets.commandPanel.http.direct`, was classed `scanner`. **Its value is mixed:** most of its routes are scanner corrections, two are the client change.

Measured on 26 Oct 2026 (turn 22), with the turn-22 scanner (portable paths; no rule change) reading `sheets.commandPanel.http.direct`:

| Tree | Routes |
|---|---|
| frozen at `174f0b6a` (before CP03-FREEZE-04) | 1 |
| client `be8ec9bf` + the new scanner (the client before android's CP-04 round) | 14: the 1 + 13 the old scanner missed |
| client `aa9a7b8a` + the new scanner = the frozen value at `7f8e1121` | 16 |

**The 13 scanner-only routes** are the in-panel pages' existing requests. The old scanner didn't follow those imported pages:
- `DELETE` and `GET /verses/:x/channels/:x/grants/:x`;
- `GET /verses/:x/channels/:x/analytics`;
- `GET /verses/:x/channels/restricted`;
- `GET` and `POST /verses/:x/design/visuals`;
- `GET /verses/:x/moderation/reports`, and `GET`/`PATCH …/reports/:x`;
- `PATCH /verses/:x/accessRequests/:x`;
- `POST /rora/main/verses/leave`;
- `POST /verses/:x/archive`;
- `POST /verses/:x/operational-telemetry/command-results`.

**The 2 client routes:** `GET /verses/:x/invites` and `GET /verses/:x/rooms`. They come from android's `ModerationReportsPage` (new in `aa9a7b8a`) calling the existing `createControlRecovery`, whose recovery reads were already frozen under `embedded.recipe` (CP03-FREEZE-03).

**Precise count:** 93 intended + 70 scanner-only + **1 mixed**, 0 unclassified.
- The frozen values are unchanged.
- No authority, declaration or client change follows.
- The turn-20 "71 scanner" was exact by path, not by value.
