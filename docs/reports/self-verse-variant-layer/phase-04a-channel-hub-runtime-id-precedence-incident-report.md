# Phase 4A Channel Hub — Runtime Verse-ID Precedence Incident Report

Date: 2026-07-24  
Scope: local source correction and focused verification  
Disposition: **FIXED**

## Incident

Opening an existing recipe-backed Channel Hub produced a blank page and this
fatal browser exception:

```text
Uncaught Error: verseId must be a positive safe integer
```

The console also contained an HTTP 401 without a request URL. The pasted
evidence is preserved in the user-owned `docs/parking.md`, which was not
modified.

## Root cause

`SwitchboardRuntime` initialized its semantic floor with:

```js
positiveId(payload?.id ?? runtime.verseId)
```

Compiled route payloads can carry the Verse slug in `payload.id`, including
stored projections used by existing Verses. Because that slug was non-null, it
shadowed the numeric `runtime.verseId`. `positiveId()` returned `null`, and the
strict semantic-state contract correctly rejected the invalid ID during the
component's initial `useState` render. React therefore had no opportunity to
mount Switchboard or an honest unavailable state.

The canonical provider already publishes the resolved database Verse ID in
`useVerseRuntime()`. The error was an input-precedence defect in the
presentation runtime, not a semantic-state validation defect and not a React
Router 8 regression.

## Fix

`SwitchboardRuntime` now prefers validated canonical runtime identity:

```js
const verseId = positiveId(runtime.verseId) ?? positiveId(payload?.id);
```

The payload remains a validated fallback for isolated harness/compatibility
contexts, but a slug or malformed payload value can no longer shadow valid
runtime truth. No validator, authority check, service signature, API contract,
backend function, database object, or archive artifact changed.

## Regression coverage

The R3B integration harness can now reproduce the production-shaped mismatch:

- route `payload.id`: `fixture-workshop`;
- canonical `verseRuntime.verseId`: `41`.

The new browser assertion proves that:

- Switchboard mounts once;
- no render exception blanks the page;
- the wall request uses `/verses/41/channel-hub/wall-summary`.

## Verification

| Check | Result |
| --- | --- |
| Targeted ESLint over runtime and harness | pass, 0 errors |
| Channel Hub semantic-state contract | 15/15 |
| Switchboard runtime-controller contract | 21/21 |
| Switchboard context-mount contract | 23/23 |
| Focused production-shaped Playwright regression | 1/1 |
| Production build | pass, 2,220 modules |
| Post-build runtime/bundle isolation | pass, 32 runtime modules and 4 dist assets |
| `git diff --check` | pass |

The build retained its two existing CSS-minifier warnings and existing
large-chunk warning; neither is related to this incident.

## Findings and disposition

### Fixed

- A slug-valued route payload can no longer override canonical numeric runtime
  Verse identity.
- Existing Channel Hub projections can mount Switchboard without the
  `invalid_verse_id` render crash.
- The production-shaped gap is now covered by browser regression.

### Audit mismatch

- The accepted integration harness previously supplied a numeric `payload.id`,
  so it did not reproduce production route payloads whose `id` is a slug.

### Partially fixed

- None for the fatal blank-screen path.

### Deferred

- The separate HTTP 401 cannot be attributed from the pasted console line
  because its request URL and response body are absent. If it remains after
  this fix is deployed, capture the failing Network request URL/status body for
  a separate authentication/authorization diagnosis.

## Operational posture

No migration, SQL, environment change, authenticated production access,
production mutation, commit, push, or deployment was performed.
