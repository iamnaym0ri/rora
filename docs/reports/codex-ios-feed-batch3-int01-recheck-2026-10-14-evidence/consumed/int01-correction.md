# FB3-INT-01 — recipient query contract correction

Source-fixed with focused local PASS; independent clearance and Batch 3 delivery remain pending. Exact complete successor C and trees are in [publication.md](publication.md). This successor retains the complete C73837907 implementation and all prior evidence.

## Cause and correction

Consumed server intake `6cf64d66ff7a945f02c99a13367f34a7d6db6a00` and its exported-function regression against S `79b56524cfd64e52d574a683a9f42fef4a7175e9`. The picker normalized `@@alice` to `@alice`; the server correctly returned its canonical query `alice`. The client's strict response-query check rejected that successful response.

The only runtime change is `rora-frontend/src/main/feed/shareDelivery.js`: remove **all** leading `@` characters, matching the existing backend parser. Case folding, trimming and literal internal characters remain unchanged. The picker still requires the exact normalized query echo, current request sequence and owning account/session. No response guard, recipient eligibility, pagination, rank, share payload or recovery behavior was relaxed.

## Focused evidence

- The new unit regression failed before the correction (`@@alice`: actual `@alice`, expected `alice`). `int01-model-tests.log` records three passing affected recipient/acknowledgment tests afterward.
- `int01-contract.mjs/json` runs both actual exported functions, with only imports substituted to prohibit database access. It reproduces the old source's repeated-prefix failures and passes all nine inputs against the exact proposed server parser. Corrected helper blob: `7f0905a13cf8d6e4915729413300547c808a46c1`; server parser blob: `5293593ba11385446e679829103698de6be550bb`.
- `int01-picker.cjs` and `int01-picker.{chromium,webkit}.json` exercise the real picker: repeated prefixes with mixed case/whitespace/literal `%_`, prefix-only query, rejected incorrect echo, safe read retry, delayed old query, and dismissal cleanup. Both engines PASS. No mutation, pending operation or retained inert background. The isolated transport now models the server's canonical echo rather than blindly echoing the incoming parameter.
- `int01-eslint.log`: both changed frontend files PASS. Prior guarded build, 26 model/recovery checks and broader rendered/reliability evidence are carried from C73837907; no baseline suite or build was repeated for this normalization-only runtime delta.

Changed files outside that helper are the focused unit test, isolated fixture/probes, evidence and reports. No backend, native, shared/legal or deployment changes. Local browser contexts are closed; Vite port 4187 is stopped. Neither phone was accessed or replaced.

## Direct next actions

**iMac:** review the complete successor pinned in publication, including this narrow delta against your pending complete Batch 3 review. Consume the server's exact S/SQL proposal and carry unaffected evidence. Strict query rejection and stale-response isolation must remain intact.

**Server:** consume the successor and matching reviews; your `8d9202626e14bbae2869c18197fe693419f3286d` integration tree was historical preparation against C73837907. Reassemble from the cleared successor plus your separately cleared backend, merging legal bindings by path. New SQL/API authorization and rollout remain required before an operative combined R is eligible for device builds. This client branch intentionally retains the installed S3 backend.

Both phones remain R11. Initial caret reproduction, post-rollout native avatar rendering, eligible live share destinations and the recorded reply-pagination limitations retain their prior dispositions. No owner retry is requested now.
