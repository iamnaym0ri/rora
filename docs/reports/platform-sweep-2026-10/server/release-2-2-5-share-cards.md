# Release 2.2.5 — W-05 public crawler cards

PLATFORM-SWEEP r3; `server-fix-continue`; execution `server-mw1h8qcu-bcwuk`.
Base/input `499aa21f18d4b916d74835b251f91a79a5eca7c7`, delivered server-work
#1910 (`4de233c1-4efb-44ea-b13b-85a24d1be7ee`). Source is the commit containing
this report on `server/platform-sweep-22-r`; the structured handoff pins its SHA.

## Result and evidence boundary

**PS-SEC-API-077 / W-05: fixed-unverified for server scope.** Anonymous crawler
HTML and generated images use public, released, live authority. A refusal or
unavailable authority returns the generic Rora card. Public image posts retain
their image, text posts their snippet, and public Verses their hero and name.
Existing app/web redirects and JSON share routes remain. Independent review,
combined release, external crawler and installed observations remain outstanding.
This is source and isolated-fixture proof, not a live functionality claim.

Confirmed source gaps at the base:

- The former G1 fallback resolved an unreadable post's parent Verse and exposed
  its catalog name/hero. Private Verse catalog cards also entered crawler HTML.
  These were older contract behavior, superseded by the owner's W-05 decision.
- Generated JPEGs overrode no-store with `public, max-age=900`; the process cache
  retained rendered item bytes without rechecking the underlying media object.
  Object revocation could therefore leave a previously generated image readable.
- Authority failures produced different error pages. When the public image
  origin was absent, HTML could fall back to the raw payload media URL.
- Main post resolution checked a fresh authorized row but built the response
  from the earlier raw snapshot, unlike the already-fixed Verse post branch.
- Crawler GETs incremented persisted share attribution, even for refused cards.
  They are reads, not user shares; the increment is now absent. Historical totals
  are not rewritten. W-04's count shape and persisted-total meaning are unchanged.

## Implementation

`resolveShare` accepts an internal `publicPreview` option used by crawler HTML
and image routes. HTTP JSON resolution does not set it. For posts, the existing
anonymous post authority still enforces audience, moderation, account lifecycle,
classification and native Verse rules. Main payloads now use the approved reread
for JSON as well as previews; field names and error envelopes are unchanged.
Crawler post visibility must explicitly be public, and archived native Reader
works are refused. No author-held exception is introduced for anonymous reads.

Crawler Verse checks reuse `loadVerseCard` for canonical identity, generation,
public visibility and active status. They additionally read current containment
with `useCache:false`, refuse `unknown`, and check Verse moderation and the
owner's `account_content_hidden_v1` result. Only an explicit false lifecycle
answer permits the owner; a missing function, null or failed query cannot prove
public authority. Profiles use that strict lifecycle behavior only for crawler
reads. Legacy name-keyed Verse posts use the existing shared-post canonical
resolver, never hostname, template or persona-ID guesses.

All resolution refusals/failures become the same generic model. The old parent
Verse fallback is gone. Generic HTML drops the cosmetic slug, which may contain
an old private title. Only the caller-supplied type/id remains for navigation;
there is no database-derived identity or existence confirmation. Unknown image
route syntax still returns its existing 404; a valid image path for an unknown
item returns the same generic JPEG as any denied item. Renderer infrastructure
failure retains a content-free 503, not an item-specific error.

Every generated-image request re-resolves authority. Item renders are neither
cached nor shared between concurrent requests; their source images are fetched
again anonymously through the existing HTTPS origin allowlist and media gate.
The content-free brand JPEG alone remains cached. The existing two-render limit,
fetch timeout and byte cap remain. Both HTML and JPEG responses are no-store.
The `v` parameter is a model hint, never authority to recover an old image.
If the public image origin is absent, metadata uses the brand image rather than
a raw or signed media URL. CSP, HTML escaping and the external redirect script
remain enforced; no inline script or meta-refresh was added.

Legacy `board` and `tracker` JSON projections do not establish a released
crawler model, including board preview images selected from raw post rows.
Their crawler HTML/images therefore use the generic card; their existing JSON,
canonical-link and human navigation contracts remain unchanged. This is the
fail-closed disposition for unproven previews, not a new board/tracker feature.
Their broader signed-in projection audit is still in the scheduled C-PRIV/P3
work. The review should explicitly check this conservative crawler disposition.

Contract `walkthrough-2026-11-04.4` already specifies the W-05 public-only and
opaque-refusal semantics; no API shape or contract version change was needed.
The website's existing bot rewrites in `rora-frontend/vercel.json` already route
`/s/:path*` to the API with `card=1` and exclude `rora_web`; read-only source trace
only. No Android-owned files were changed. W-06 association files/www handling
remain the next chunk, using Android #1898's cert report and iMac #1869's identity.

## Verification

Fresh I evidence: **122/122 Vitest across eight files, 30 new cases**; the new
parameterized cases also loop over nine post refusal states per Main/native
surface. Sanitized test runner blocks env-file loading; database and network IO
use isolated tables, RPC fixtures and a generated benign solid-color PNG.
The routes, resolver, anonymous post read policy, moderation read filter,
projection, markup and JPEG renderer execute their actual implementations.
These are not disposable-Postgres, provider, production, or physical tests.

- Public text/OG/Twitter, image, Verse hero/name and legacy canonical posts;
  missing/private/Only-me/followers/held/quarantined/removed/archived/lifecycle
  refusals; full generic HTML and JPEG equality for the same requested target.
- Private/unlisted/invite-only, archived, first-generation, contained and held
  Verses; hidden/unknown owners; required-query failures and recovery controls.
- A public post still exists after its media endpoint changes to 403: the same
  preview URL refetches bytes and no longer returns the original rendered image.
- Main raw-versus-approved snapshot, access revoked between reads, native recipe
  privacy/anonymous-author regressions, and JSON errors/catalog cards retained.
- No crawler attribution writes, no private-title slug echo, no raw image fallback,
  escaped markup, CSP and loop-free human redirect regressions; source allowlist,
  oversized streaming response cancellation and non-image denial retained.

Commands (from repository root):

```
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/mainBatch5R2LinkPreviews.test.mjs backend-logic/tests/mainBatch5LinkPages.test.mjs backend-logic/tests/recipePublicationShare.test.mjs backend-logic/tests/mainBatch5R2SharePayloadPrivacy.test.mjs backend-logic/tests/shareMainPostSnapshot.test.mjs backend-logic/tests/shareCardRedirectScript.test.mjs backend-logic/tests/feedBatch3ShareProjection.test.mjs backend-logic/tests/mainBatch5ShareAccess.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-contracts/check.mjs
```

Contract probes **12/12, 47 examples**. Ten input artifact hashes match the fetched
remote base. JavaScript syntax and whitespace checks pass. No changed source is
in the legal source binding map; all 357 existing bindings remain valid, no
Android intermediate binding fold. `activationAllowed=false`; all three Vercel
deployment guards remain false. Legal readiness is still NOT READY for the
carried prerequisites, selections and release evidence, with no binding mismatch.
Final secret/path checks are recorded in `evidence/release-2-2-5-share-cards/checks.txt`.

## Release, rollback and remaining limits

No SQL, migration, production read/write, build, install, deployment, variable,
user email or social action occurred. No dependency change. This API delta goes
into the reviewed combined 2.2.5 release, never a separate relay deploy. Its
release smoke checks must request bot/card HTML and image bytes, verify no-store,
and confirm public controls plus owner-controlled private/held/unknown negatives.
Use benign existing authorized content only. Confirm website forwarding and
human app/web navigation. Do not turn an anonymous GET into a counter mutation.
Existing migrations31–36 remain grant-only prerequisites from earlier reports.

Rollback is the reviewed prior API release under the owner's direct grant;
there is no schema/data rollback for this chunk. That rollback restores the old
crawler weaknesses, so a rollback must explicitly account for the privacy risk.
No production deployment ID was read or changed. Remote crawler caches already
holding old responses cannot be revoked by this source change. Rendering load
and live proxy-cache behavior remain unmeasured; no performance or cache-purge
claim is made. Independent review and the combined release verify the final tree.

Next: W-06, then W-09/22/24/26, C-PRIV/P3s; calls/E2EE groundwork OFF last.
W-10 mixed Hub remains deferred P3; comment GIF routes remain withdrawn.
MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0; no actions to reverse.
Skills used: none. Phones, owner accounts and protected recovery evidence unchanged.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md at this source commit.
