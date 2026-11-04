# Release 2.2.5 — W-06 association delivery and W-07 cold entry identity

PLATFORM-SWEEP r3; server-fix-continue; execution server-mw1hsqu2-rga0m.
Base/input80bbb62441617940252de2aad5a422ecb11ae782, delivered server-work1914
(60dfbde7-cc74-4513-9dec-433130dc7ab6). The source is the commit containing
this report on server/platform-sweep-22-r, pinned by the structured handoff.

## Disposition

- **PS-FUNC-WEB-078 / W-06: open, partially prepared.** The exact association
  payloads, role attestations, website handoff and grant verification are ready.
  Android must apply the website-owned assetlinks file. Both www association
  paths currently redirect and need a hosting correction under the combined
  owner grant. No live fix or installed link verification is claimed.
- **PS-FUNC-API-079 / W-07: fixed-unverified for the backend.** The existing
  cold resolver returns identity.recipeKey under its existing access gates.
  This answers Android1912's exact cdeac623 request; independent review,
  combined release and client/phone observation remain.

No website/client/native files were edited. Batch Part1 §1.5 assigns the whole
rora-frontend tree to Android, consistent with release-2-2-5-contracts.md's
explicit website ownership. The server supplies exact reviewed payloads and
instructions rather than crossing that boundary. This is a normal progress
handoff, not an owner-input stop; the remaining server package continues W-09.

## W-06: observed delivery, payload and integration

Six anonymous HTTPS GETs at2026-11-04T02:27:31Z, redirects disabled, no cookies or
credentials. These are the complete production reads this turn; no SQL was run.
Public certificate fingerprints/app identifiers are retained, never personal
rows, credentials, cookies or unrelated response headers.

| Host | Path | Status | Content type | Location |
| --- | --- | --- | --- | --- |
| rorasocial.com | /.well-known/assetlinks.json |200|application/json; charset=utf-8|none|
| rorasocial.com | /.well-known/apple-app-site-association |200|application/json|none|
| app.rorasocial.com | /.well-known/assetlinks.json |200|application/json; charset=utf-8|none|
| app.rorasocial.com | /.well-known/apple-app-site-association |200|application/json|none|
| www.rorasocial.com | /.well-known/assetlinks.json |307|text/plain|https://rorasocial.com/.well-known/assetlinks.json|
| www.rorasocial.com | /.well-known/apple-app-site-association |307|text/plain|https://rorasocial.com/.well-known/apple-app-site-association|

Full fixed URLs, statuses, public identifiers, lengths and body hashes are in
`evidence/release-2-2-5-links/live-associations.json`. Both200 assetlinks files
match the current source: legacy4B:7C and dev28:83 certificates, no upload8A:CE.
Both200 AASA documents match the source app ID/path list and browser exclusion.
This confirms the www failure, not its hosting cause. The source vercel.json
has no redirects; its JSON headers and SPA exclusions already exist. Vercel CLI
was unavailable on PATH and in the known local Node bin directories. No hosting
settings were read, guessed, changed or bypassed. Their cause remains UNKNOWN.

`contracts/website-association-request.json` is the exact actionable handoff.
Its `payloads` name source/destination and SHA-256 for:

- `contracts/association/assetlinks.json`: retain both existing certificates,
  append the upload certificate from Android1898. Existing4B:7C key provenance
  is carried, not newly attested or relabeled. No key is silently removed.
- `contracts/association/apple-app-site-association`: unchanged bytes, expected
  deployment artifact. Team9W8CN9V8NR/bundlecom.rorasocial.app; /app, /s/*,
  /verse/*, /join/*, /profile/*, /main/*, /showcase/* and /p/*. The earlier /s/*
  rora_web=1 exclusion remains ahead of its inclusion.

Attestations were read at exact fetched commits:
Android1bfa75ae61974b3263f84d2ef45cc170e07b8e3f, release225-links.md;
iMacd2c298e715dafa0a30bcee6260f50e8eefd36601, release225-universal-links.md.
Fingerprints, public app identities and file hashes are in the request/checks.
Play App Signing remains UNKNOWN pending the later owner console step; the
upload certificate is not a Play-signing claim. No Apple portal action is
needed for the existing iOS profile according to the carried iMac attestation.

Android should copy only the changed assetlinks payload, preserve the AASA,
headers/SPA exclusions/deploy guards, and verify the final artifact. Do not
regenerate the AASA with the current associationResources helper: it lacks the
already-served rora_web exclusion. That generator was read, not run or edited.
The supplied AASA pins the required existing behavior without changing it.
If an application redirect rule is needed for www canonicalization after its
hosting redirect is removed, Android prepares/tests it with both association
paths exempt. No shared-client implementation is claimed by this server source.

## W-07: exact additive contract and implementation

`contracts/entry-loading-response.json` answers request
W07-ENTRY-RECIPE-METADATA at Androidcdeac623628dac19c08515efee48a43e37d6860d.
`GET /verses/resolve/:slug` now adds `identity.recipeKey` for created Verses:
reader, channel_hub, showcase_wall, or null. It uses the active canonical
verse_recipe_instances row for the resolved verse_id, through the existing
getActiveRecipeInstanceForVerse service. It never infers identity from the
slug, template, title, builder config or stale compiled manifest. No instance,
archived-only instance, unrecognized key, missing table or optional query
failure produces a guessed recipe: the field is null. Optional read failure
uses the existing logger and preserves the authorized name/font response.

The existing first-generation, membership/preview and platform containment
checks run first, unchanged. Their errors/refusals do not fall through into
optional metadata. No member, content, persona, mode, config, or instance ID
is projected. Predefined Verses still omit identity entirely. All existing
verseId/name/nativeFontFamily/traceId fields and refusal envelopes remain;
private/no-store headers remain. Existing unlisted preview eligibility is
preserved. Clients treat absent/null as neutral, including on older production.
No new route, migration, runtime capability or authorization rule was added.

walkthrough-2026-11-04.5 adds coldEntry and association attestation/payload
references/all three hosts. Other package contracts are byte-equivalent as
JSON values. Existing47 desired fixtures only advance their version pointer;
the three new example responses live in the coldEntry contract. Existing W-04
count and W-05 share shapes remain unchanged. No intermediate Android binding
request was folded; one changed server binding was mechanically refreshed.

## Verification

Fresh **I**: actual resolver with isolated table IO, actual preview and
containment policy,19/19 tests (15 new). Canonical keys across three recipes;
stale/wrong-verse/archived controls; missing/unknown/query-error neutral fallback;
anonymous public/unlisted, owner/member and denied private/invite-only; archived
and absent Verse, first-generation seat, quarantine and predefined omission.
Tests assert narrow response keys and no optional recipe read before denied
entry. They do not prove production latency or database availability.

Fresh **I**:20/20 existing preview/first-generation regressions (two files),
4/4 existing website security/header tests. **C/I**:5/5 offline association
checks against exact role attestations, existing Android payload generator,
byte-identical AASA and ordered browser exclusion. These are payload/source
checks, not proof of the hosting configuration or installed OS association.
Existing12/12 package contract probes,47 examples pass.

Commands, from repository root:

```
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/verseB6ColdEntryIdentity.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/versePreviewAccess.test.mjs backend-logic/tests/mainBatch4FirstGeneration.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs --node rora-frontend/scripts/securityHeaders.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-links/check-associations.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-contracts/check.mjs
```

All backend tests use the sanitized runner, no env-file reads and isolated IO.
Seven input hashes match the fetched remote. One own legal binding updated;
357 valid, non-binding legal fields unchanged and activationAllowed=false.
Full legal readiness remains NOT READY for carried prerequisites, selections
and evidence, with no binding mismatch. Three Vercel deploy guards stayfalse.
Exact changed-path secret and whitespace checks are in checks.txt.

## Combined owner-grant steps and rollback

1. Assemble the reviewed server, Android website/native and iOS changes. Confirm
   Android has applied the payload, with `check-associations.mjs --website`
   (or --website=/absolute/path/to/combined/rora-frontend). This check deliberately
   fails on the current server-only website because it lacks the upload cert.
   Build only under the appropriate check_go or direct grant. No build was run
   in this turn. Keep the final cumulative legal binding fold for the candidate.
2. In the combined owner-granted direct session, inspect the www host/domain
   and any CDN canonical redirect. Correct it so both exact well-known URLs
   serve the reviewed site directly, preserving canonical web behavior elsewhere.
   The provider setting and rollback target must be recorded from that session;
   they are UNKNOWN here. This is an explicit release setting step, not relay
   permission to change it. No production environment variable is required.
3. Deploy the reviewed website/API through the combined release procedure.
   Repeat the six fixed GETs without following redirects: all must be200 JSON,
   with the reviewed two payload hashes. Verify existing share paths, browser
   escape and security headers. A followed redirect is not a passing result.
4. Observe cold/warm supported links in the one final combined phone parity;
   OS association caching means HTTP/source proof alone does not certify phones.
   Observe authorized cold Verse identity and private negative controls using
   fixtures or already-authorized test surfaces; no social writes for this chunk.

No SQL or new migration. Existing migrations31–36 stay grant-only. W-07 API
rollback restores the old identity response; clients must tolerate the absent
field. Website rollback restores the previous reviewed association artifact,
which lacks the upload certificate. Hosting rollback restores the exact captured
prior setting; record that it restores the www307 defect. No live deployment
or rollback ID was inspected or changed in this turn.

Next server work: W-09/22/24/26, C-PRIV/P3, calls/E2EE groundwork OFF last. W-06
website/hosting/phone work remains visible in078; W-07 review/live proof in079.
Mixed Hub remains deferred P3; comment GIF routes stay withdrawn. No production
write, variable, deployment, user email, install or social action. MAIN UI
TOUCHED:none. SWEEP-SOCIAL ledger delta0; no reversal. Skills:none. Phones,
accounts, Photo312/event1917, Video323/event1928 and recovery proof preserved.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md at this source.
