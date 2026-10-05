# Main inbox v2 contract validation — 5 October 2026

Bounded helper result: **passed at isolated API/schema tier**. Contract r2 is
usable for client integration. No runtime defect was reproduced, and no server
implementation, schema, frontend, push configuration or production state changed.
This does not establish physical-phone inbox acceptance or Main readiness.

The isolated worktree started at
`08d817cad81743ee3930e14dfecb474a9af4319c` on
`server/main-inbox-contract-20261005`. Existing worktrees were preserved.
The updated proof ran that runtime source with the two tracked edits (contract
and affected test) recorded in its provenance. Deployed S-next remains the source
reported by the lead; this helper did not independently operate production.

## Contract corrections

- Added the exact `GET /rora/main/inbox/v2/unread-count` flat response, full action
  URLs, sender identity shape, stable action IDs and legacy actionable-request
  endpoint usage. Corrected an impossible illustrative final page: one DM row
  with no other events now has activity count zero, and one authorized sender
  now appears in the sender array.
- Clarified that list counts and action snapshots cover the full authorized
  snapshot, independently of the visible filter/page. Action tokens bind the
  account; pagination cursors additionally bind filter/bucket. Read-all is global
  across that snapshot, including unloaded rows and other sections.
- Documented exact validation/error codes and the 15-minute expiry boundary.
  An expired action must not be retried silently using a refreshed token: the
  same conversation ID can cover newer messages. Refresh is read-only; preserve
  the selected intent for a renewed explicit user action. A still-valid original
  token retains its bounded retry semantics.
- Explained acknowledgment versus read credit, protected avatars, unavailable
  identity fallback, canonical unread versus dismissed inbox rows, and account
  switch disposal of rows/counts/tokens/pending selection. Legacy routes retain
  their established meanings; push r5 is unchanged.

## Verification

Command (from `backend-logic`, using the lead's isolated configuration-only
schema state):

```text
RORA_PROOF_STATE=<private isolated proof state> RORA_PROOF_EVIDENCE=<evidence path> node --experimental-test-module-mocks --test tests/inboxConversations.pgproof.mjs
```

**13/13 passed, zero failures/skips**, 29.1 seconds in the final run. The initial
13/13 run passed in 35.9 seconds; the final run strengthened the cross-filter
read-all assertion to verify a still-unread non-DM row directly. Real Express routes,
PostgREST and current-schema functions/triggers ran against synthetic principals;
only session authentication was doubled. Provider egress was refused. No live
account, message or device was used. The clone alone applied/reverted/reapplied
the existing migration; no new migration was written. Its migration baseline
was empty, and service-role-only execution grants passed.

New assertions verify the authenticated count route, flat fields and no-store
response, anonymous rejection, counts independent of a social-only one-row page,
global read-all scope, exact 400 validation codes, expiry returning 409 with zero
writes, original-token retry preserving newer unread messages, and refresh itself
giving no read credit. The fresh-token action test demonstrates why renewal
requires explicit intent: it includes the newer message.

Retained affected coverage passed: 3,108 events aggregate before pagination;
canonical rail counts match; 1/2/10 messages produce 1/2/9+ labels and one row;
all six sections work; two-sender groups disclose only authorized identities;
blocked/private avatars remain unavailable; legacy read-all does not read DMs;
read-all preserves actionable requests; dismiss retains canonical unread state;
foreign/forged tokens are rejected; membership loss is rechecked; equal-time and
late-commit successors stay outside the old action boundary; deleted-actor copy
is redacted; system attribution remains. Source review confirmed identities are
batched for each response and resolved once per distinct person, with no client
per-row identity request required. No peer read positions or DM bodies appear.

`node --check backend-logic/tests/inboxConversations.pgproof.mjs` and
`git diff --check` passed. Existing Node experimental-module and package-type
warnings are retained in the evidence log. The proof removed its own clone and
PostgREST container; the lead owns the shared disposable template lifecycle.

## Integration and remaining evidence

Files are scoped to the existing contract, its focused proof, this report and
sanitized evidence. No legal implementation fingerprint changes are necessary
because bound runtime code is unchanged. No deployment is required for this
clarification. The lead remains the sole publisher/integrator and supplies the
final committed status receipt.

Physical-client grouping, swipe behavior, account-switch handling, expired-action
UX and notification sensory outcomes remain device-track evidence; the passing
server proof is not substituted for those. No new runtime blocker was found.

The helper attempted `git fetch --no-tags origin`; direct SSH returned
`Permission denied (publickey)`. Locally cached peer refs predate the replacement
brief and have no product-readiness status files, so they were not treated as
current dependencies. The lead handles current remote receipts through the
available connector publication path.

Evidence: `phase8b-product-readiness-inbox-contract-2026-10-05-evidence/`
contains the complete test log and sanitized structured results.
