
## Follow-up (#2494): which live images missed the immutable policy; legacy names widened

Commit `2d6dbf1cd` (on `main` `77c0ed54b`). Ships in the next release; nothing deployed.

**Measured** in the live API container through the 2.2.19r code, read-only (`SET SESSION CHARACTERISTICS AS
TRANSACTION READ ONLY`; a temporary Railway SSH key, removed in the same command each time; counts and name shapes
only). Every media reference in live rows was resolved with the deployed code (`classifyMediaValue`,
`resolveOwnMediaUrl`, `/media/owned/<id>`, Verse resources). An object counts as immutable when 2.2.19r serves it
that way: write-once by name, or a stored cache-buster `v` that the gateway signs.

| Kind (distinct objects) | Objects | Immutable before | Immutable after | External URLs (not Rora's) |
|---|---|---|---|---|
| pfp (Main) | 8 | 2 | 8 | 9 |
| banner (Main) | 7 | 2 | 7 | 0 |
| profile background | 4 | 2 | 4 | 0 |
| pfp (Verse persona) | 9 | 2 | 9 | 20 |
| banner (Verse persona) | 8 | 2 | 8 | 0 |
| Verse hero/cover (user Verses) | 73 | 73 | 73 | 0 |
| Verse hero/cover (predefined; signed `v`) | 8 | 8 | 8 | 0 |
| post images | 108 | 0 | 108 | 4,728 |
| DM attachments (Main) | 39 | 38 | 39 | 12 |
| Look Into attachments | 1 | 0 | 1 | 1 |

"After" is the same live measurement with the widened rule applied to the real object keys (not inferred).

**The names that missed it** (all `rora-media`):
- `<ms time>-<uuid>.<ext>`: 93 post images, 3+2+2 profile slots, 3+2 persona images, 1 DM, 1 Look Into item;
  under `users/<n>/{pfp,banner,background}`, `verse/<type>/posts/<n>`, `shell/posts/<n>`, `verse/<type>/profile/<n>`,
  `main/messages/<n>/<n>`, `verse/<type>/dm/<uuid>`.
- `<ms time>-<uuid>-<ms time>-<n>.<ext>`: 15 post images and the other profile and persona images, under an extra
  top-level folder (`<seg>/users/<n>/...`, `<seg>/shell/posts/<n>`).

**Write-once proof, per pattern** (upload code and its git history):
- `<ms time>-<uuid>.<ext>`: `shared/mediaUpload.js` `uploadToBucket` (from `0c8f0d769`, Jan 2026) and the Resource
  uploads (`692571adf`, Jun 2026). Both computed `${Date.now()}-${crypto.randomUUID()}${ext}` once per call and uploaded
  with `upsert: false`. Both were replaced by staged uploads in `6beda3486` (Sep 2026).
- `<ms time>-<uuid>-<legacy name>`: `scripts/migrate_uploads_to_supabase.js` (`0c8f0d769`) wrote
  `${folder}/${Date.now()}-${crypto.randomUUID()}-${filename}` with `upsert: false`. The tail is the old disk name
  (multer's `<time>-<random>.<ext>`). A rerun mints a new time and uuid and never reuses a name.
- **Nothing ever wrote such a name twice:**
  - in the whole history the only `upsert: true` writes are the hash-named seed images (`scripts/primeSeedEmb.js`,
    `c2969cf10`) and two infrastructure probes (`e78e17426`);
  - the only Storage `copy` (the old DM forward, `87aaf188e`, removed in `b9e66fca7`) wrote a fresh `<uuid>-<name>` key;
  - no code ever called Storage `update` or `move`;
  - the embed worker, the admin portal, `aestheticBuilder` and `infra` never wrote Storage objects.

**Widened:** `isWriteOnceObjectKey` (`mediaArch/mediaContract.js`) now accepts exactly `<uuid>[.ext]`,
`<13-digit ms time>-<uuid>[.ext]` and `<13-digit ms time>-<uuid>-<[A-Za-z0-9._-]{1,200}>`.

**Left out**, and why:
- the old forward copies' `<uuid>-<name>`: write-once too, but no live reference was outside the policy, so not added;
- hash-named seed images (written with `upsert: true`);
- stable operator names: these keep using the signed `v`;
- any other shape.

**Signed `v` instead:** after the widening, 0 referenced objects need one. The 8 predefined Verse pictures already carry
it. It is minted in `shared/storageUrl.js` `resolveVerseVisuals`, and stored cache-busters go through
`mediaArch/mediaProjection.js` `projectMediaUrl`; both sign in `mediaArch/mediaReference.js` `mediaUrlForObject`.
No rows migrated.

**External URLs** (4,728 in post media, mostly provider-hosted pictures; GIPHY and others in DMs and personas): those hosts
own their caching; Rora's headers don't apply.

Tests: `npx vitest run tests/list02WriteOnceNames.test.mjs tests/list02MediaCaching.test.mjs tests/mediaGatewayCachePolicy.test.mjs tests/mediaCacheInvalidation.test.mjs tests/list02PfpVersionedUrl.test.mjs`
23/23; legal integrity PASS (`mediaContract.js` re-recorded).
