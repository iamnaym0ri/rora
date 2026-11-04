# Release 2.2.5 — GIF prerequisites and Overview projection

Task `server-fix-continue`, execution `server-mw1ae4eu-3zrp4`, input #1867.
Exact base: `3d0a69c030c86122562a070e5a701f20eb2cbb75` on
`server/platform-sweep-22-r`. This is a **server-work checkpoint**, not a
release or a declaration that W-10 is complete.

## Result and finding states

| Finding | Source result | Proposed state |
| --- | --- | --- |
| PS-FUNC-API-073 / W-10 | Null-dimension validation fixed; configured-provider ID verification implemented in existing imports. L1-only delivery and new Hub/comment routes remain open. | open, partially implemented |
| PS-FUNC-API-074 / W-15 | Predefined GIF and hero fallback now reach the Overview membership descriptor. Self-Verse isolation and background exclusion remain. | fixed-unverified, server only |

PS-3.01, PS-3.11 and PS-3.26 remain in_progress. Source/fixture evidence is
new; installed/live R2.2.4 evidence carries. There is no new physical proof.

## W-10: evidence and implemented prerequisites

**Reproduced validation failure:** `normalizeGifPayload` in the shared client's
`MessagesSection.jsx:181` emits null dimensions when dimensions are unavailable.
`sendLookIntoMessageSchema.js:39` rejected them in the JSON lane; the multipart
lane accepted the same descriptor as a JSON string. A baseline probe returned
`invalid_union` at `gif`. The staged Look Into schema inherits that discrepancy.
Both dimensions now accept null; wrong types, fractions and nonpositive numbers
remain refused. No body, text limit or operation identity field was removed.

This confirms a server bug in mixed staged JSON sends. It does **not** establish
the cause of the owner's exact walkthrough failure, for which this task has no
request ID or live route/timing evidence. Real Main and legacy Look Into service
fixtures accept text plus a valid GIF and retain both. Android should correlate
its failing surface/transport; do not call an inferred cause live-verified.

**Reproduced hold path:** both handlers feed provider GIF objects into ordinary
`buildMediaAdmission`. `mediaClasses.js` requires `suitability.image` for image
and animated_image, and the handlers insert held media. This is the source cause
of provider GIFs waiting for the ordinary suitability decision. The exact
classification of the owner's blocked GIF is not claimed. An L1 match must
remain blocked regardless of the new provider policy.

**Provider identity is now verified before importing bytes.**

- `gifProxyService.resolveConfiguredGif` resolves the ID through the existing
  configured GIPHY API. It uses the existing bounded cache, fixed API origin,
  timeout, a 512 KiB response limit and no API redirects. Missing configuration,
  auth failures, timeouts and throttling are transient; a missing/mismatched ID
  is a definite refusal. Axios errors are not propagated or logged because
  they carry the API key in their configuration.
- `externalMediaImport.fetchVerifiedProviderGif` validates the requested CDN
  host and exact original resource path against that response, then fetches
  **the server-resolved URL**. It never fetches caller query parameters.
  Allowlisted CDN aliases may identify the same resource; no hostname rewrite
  constructs a media URL. A redirect to a different path or provider is refused.
  Existing public-DNS pinning, 12 MiB cap, timeout and byte signature checks stay.
- Main send, external legacy forward, legacy Look Into and staged Look Into
  pass the provider ID to this seam. Stored authorized forwards retain their
  existing path. A legacy external GIF without a verifiable ID cannot be
  imported. Tenor is not configured and gets no exemption.
- Receipt lookup still precedes provider work. A committed retry does not
  resolve or fetch the GIF again. Provider failure cannot commit text alone.

The official [GIPHY by-ID endpoint](https://developers.giphy.com/docs/api/endpoint#gif-by-id)
documents retrieving the selected item's GIF object. The adapter reuses that
endpoint already present in the repository. No provider content was downloaded
for this task; all responses and image signatures in tests are synthetic.

**Still to implement next:** a durable, server-only provider clearance bound
to the staged bytes and owner, consumed by the database's admission/release
paths; mandatory L1 with its existing match/error handling; no L2/L3 or hold
for cleared provider bytes; mixed-upload isolation; the published Hub stage
and comment routes. Do not simply omit the admission envelope: the database
also enforces media holds. Do not seed a fabricated Vision verdict. The
current source still uses ordinary admission after the new identity check.
Public/interim/noticed policy wording must describe the exception when it ships.

The early contract remains `walkthrough-2026-11-03.1`; its dimension annotation
now explicitly includes null, matching the existing picker. All new route and
L1-only examples remain desired contracts, not implementation proof.

## W-15: exact projection correction

`verseMetadataRegistry` already maps `verse_definitions.assets` through
`resolveVerseVisuals`; the configured `searchGifPath` becomes the projected
`visuals.searchGifUrl`. `browseAnimationUrlOf` omitted that field. It now uses
it only for a predefined Verse, after instance/compiled overrides. A self-Verse
must not borrow another Verse's template GIF.

The carousel also discarded the resolved predefined hero by calling the
resolver a second time without metadata. It now uses that resolved hero for
predefined Verses and the instance's own hero for self-Verses. Its priority is
banner/GIF, hero, black. The full-page background is never a candidate.
Canonical owner-surface precedence is unchanged.

Both consumers must use `identity.carouselBackground` for the same Verse ID.
Android owns the expanded panel and the behavior when a configured GIF cannot
render; this server checkpoint does not prove those client cases. No payload
schema/version or permission change is required for the projection correction.

## Verification and preservation

- Focused Vitest: **144 passed, 8 files**. Tests cover source projection,
  configured-provider resolution, wrong IDs/URLs, redirects, outages, JSON
  dimensions, real-service text+GIF retention, receipt-first replay, staged
  Look Into, held-text safeguards and byte validation.
- Node media-safety suite: **23 passed**. Legacy import validation, upload
  staging and fail-closed admission remain covered.
- Membership contract: **54/54 passed**. Its first run exposed two obsolete
  test assumptions: the old inline renderer helper and literal-hex colors.
  They now check the current protected renderer's actual media selection and
  opaque theme-token values. No client product bytes were edited.
- Four existing legal source bindings refreshed mechanically: messagingService,
  lookIntoService, stagedLookIntoMessage and verseMembershipPayloadService.
  Artifact integrity verifies all 357 bindings; `activationAllowed=false`.
  Legal activation readiness remains intentionally false pending its owner
  prerequisites and date; artifact integrity is the applicable check here.
- Tests run with a sanitized child environment, disabled dotenv loading and
  Vite `envDir:false`. The test preload refuses environment-file reads. Owner
  credentials, provider APIs and production data are not test inputs.
- Input #1867: five exact remote-commit artifact hashes match. Changed-file
  secret scan:26 files, zero findings/suppressions. `git diff --check` passes.
- No build, install, migration, production read/write, deployment, environment
  change or user email. No SWEEP-SOCIAL actions; ledger delta: none. Installed
  artifacts, accounts 28/30 and all recovery evidence are preserved.

MAIN UI TOUCHED: approved W-15 Overview payload and W-10 messaging validation /
provider-import behavior. Shared client/native files: none. Skills used: none.

Evidence: `evidence/release-2-2-5-media/` (isolated runner and raw test results).
The remaining 2.2.5 work order is in `context.md`; this chunk does not advance
the release/assembly gate.
