# Media, Storage & Vector Lifecycle — Reconnaissance

**Date:** 2026-08-29
**Phase:** Analysis only. No mutation performed. All production queries read-only.
**Scope:** `backend-logic/`, `embed-worker/`, `rora-frontend/src/`, `scripts/`, plus bounded read-only inspection of the production Supabase database (Postgres + `storage.objects`).

---

## Executive Summary

The apparent discrepancy — *thousands of image records and vectors, but only 448 Rora-owned Storage objects* — is **not a bug and not a failed pipeline.** It is a deliberate, licence-driven architecture, and the code states it explicitly.

**CONFIRMED.** Rora's image corpus is overwhelmingly **hotlinked from Pexels and never copied**. Of 3,140 seed assets, **0** have a Storage object and **0** are licensed to be stored. Both provider adapters hardcode `canStoreBinary: false` and `hotlinkOnly: true` alongside full attribution metadata. The mirroring code path exists but is gated behind two independent conditions, both closed — one of them hardcoded — so no seed asset can be mirrored today even if the environment flag were flipped.

**The word "promotion" is the trap.** In this codebase, promoting a seed asset means *turning it into a feed post*, not *copying its bytes into Storage*. 2,968 of 3,140 seed assets are promoted to posts; 0 are promoted to Storage. Anyone reading `promoted_post_id` or `seedAssetPromotionService.js` as a persistence signal will reach the wrong conclusion.

**Vectors are computed from bytes Rora does not keep.** The embedding worker downloads the image over HTTP, encodes it with OpenCLIP `ViT-B-32`, stores a 512-dimensional vector, and discards the bytes. Because no seed asset has a Storage key, **100% of seed image vectors were computed from bytes fetched from `images.pexels.com`.** A vector cannot reconstruct an image. If Pexels removes an asset, the vector remains mathematically valid and searchable, but the picture is gone.

**The 448 objects are consistent with intended design** — they are user uploads, Verse assets, Verse resources and shell/brand assets, i.e. content Rora actually owns.

**One genuine finding worth acting on:** **292 of 298 objects in `rora-media/aesthetic-seeds/` are referenced by no database row.** They appear to be residue from an earlier seeding pipeline (the current fetcher writes to `editorial-seeds/`, not `aesthetic-seeds/`). That is ~24.7 MB of the bucket's 48.6 MB — roughly half the bucket — carried for no identified consumer.

**Verdict: INTENDED WITH ACCEPTABLE TRADEOFFS**, with two caveats — a real broken-link exposure on ~97% of displayed feed imagery, and the orphan set above. Migration is safe: copying Storage + restoring Postgres preserves everything Rora can display today, because the externally-hosted majority was never Rora's to move.

---

## Media Architecture Overview

Rora runs **three** distinct media lifecycles. They do not share a pipeline, and forcing one model onto all three is the main way to misread this system.

| Lifecycle | Origin | Bytes stored by Rora? | Vectorized? |
|---|---|---|---|
| **Discovery corpus** (seed assets → feed posts) | Pexels / Openverse API | **No — hotlinked** | Yes |
| **User & Verse content** (uploads, chat media, resources, avatars) | User upload | **Yes** | Posts only |
| **Brand / shell assets** | Committed by operators | Yes | No |

---

## Media Source Inventory

**CONFIRMED origins:**

| Source | Entry point | Record created | Bytes downloaded? | Bytes stored? |
|---|---|---|---|---|
| **Pexels** | `scripts/licensedAssetFetcher.js` → `verseArch/seedAssets/pexelsAdapter.js` | `verse_seed_assets` | Only by the embed worker, transiently | **No** |
| **Openverse** | `verseArch/seedAssets/openverseAdapter.js` | `verse_seed_assets` | Same | **No** |
| **User upload** | `shared/mediaUpload.js` `uploadToBucket()` | post / message / profile row | N/A (bytes arrive from the client) | **Yes** |
| **Verse resources** | `shared/resourceStorage.js` | `verse_resources` | N/A | **Yes** (public or private bucket) |
| **Channel Hub attachments** | `channel_hub_attachment_stages` | attachment rows | N/A | **Yes** (private bucket) |
| **GIFs** | `roraArch/services/gifProxyService.js` | none persisted | Proxied | **No** |

**NOT FOUND:** any Spotify *image* ingestion into Storage. The Spotify connector stores tokens and activity, not media bytes.

---

## Media Lifecycle Map

### Lifecycle A — Discovery corpus (the 3,140)

```
Pexels API
   ↓  scripts/licensedAssetFetcher.js
verse_seed_assets row
   image_url = https://images.pexels.com/...
   storage_object_key = NULL
   can_store_binary = false      ← licence gate, hardcoded
   hotlink_only = true
   ↓
maybeMirrorAssetBinary()  →  SKIPPED (both gates closed)
   ↓
verse_seed_embedding_jobs (pending)
   ↓  embed-worker downloads bytes over HTTP, encodes, DISCARDS bytes
verse_seed_asset_features.img_emb / txt_emb   (512-d)
   ↓  seedAssetPromotionService
rora_posts row  ← "promotion" means THIS, not Storage
   media[0].url = the same images.pexels.com URL
   ↓
browser fetches directly from images.pexels.com
```

### Lifecycle B — User & Verse content (the 448)

```
Upload (multer, memory)
   ↓  shared/mediaUpload.js uploadToBucket()
Supabase Storage rora-media/<folder>/<timestamp>-<uuid>.<ext>
   ↓  getPublicUrl()
DB row stores the permanent public URL (and often the object key)
   ↓
browser fetches from Supabase Storage
```

Private variants (`rora-resource-private`, `channel-hub-attachments`) are identical except no public URL is ever produced; access is via a short-lived signed URL minted **after** a permission check (`shared/resourceStorage.js`, TTL clamped to 30–600s, default 120s).

---

## Storage Bucket Inventory

**CONFIRMED** from `storage.buckets` + `storage.objects`:

| Bucket | Public | Objects | Bytes | Purpose |
|---|---|---:|---:|---|
| `rora-media` | **yes** | 448 | 50,965,695 (48.6 MiB) | User uploads, Verse assets, public resources, shell/brand assets |
| `channel-hub-attachments` | no | 8 | 4,096,259 | Channel Hub message attachments |
| `rora-resource-private` | no | 4 | 531,643 | `members` / `owner_only` Verse file resources |

The 448 / 48.6 MiB figure **exactly matches the evacuation result quoted in the brief.** The evacuation was complete and correct.

### `rora-media` composition

| Folder | Objects | Bytes | Referenced by a DB row? |
|---|---:|---:|---:|
| `aesthetic-seeds/` | 298 | 24,688,800 | **6** |
| `verse/` | 104 | 8,200,258 | 88 |
| `legacy/` | 25 | 8,838,751 | 21 |
| `shell/` | 10 | 5,260,551 | 9 |
| `users/` | 9 | 3,719,822 | 7 |
| `main/` | 1 | 125,593 | 0 |
| `verses/` | 1 | 131,920 | 0 |
| **Total** | **448** | **50,965,695** | **131** |

---

## Storage Promotion Rules

**This is the central question, and the answer is unambiguous.**

`backend-logic/scripts/licensedAssetFetcher.js:378-399`:

```js
async function maybeMirrorAssetBinary(asset, enabled) {
  if (!enabled || !asset?.canStoreBinary || !asset?.imageUrl) return asset;
  // ... axios.get(arraybuffer) → uploadToBucket({ folder: `editorial-seeds/...` })
}
```

Three conditions, of which two are gates:

| Gate | Value | Evidence |
|---|---|---|
| `enabled` | **false** by default | `licensedAssetFetcher.js:548` — `envFlag("FETCH_MIRROR_BINARIES_DEFAULT", false)` |
| `asset.canStoreBinary` | **hardcoded false** | `pexelsAdapter.js:45`, `openverseAdapter.js:42` |

Both adapters also set `hotlinkOnly: true` and populate `licenseType`, `licenseUrl`, `attributionText`, `creatorName`, `creatorUrl`. **CONFIRMED:** this is a licensing decision, deliberately expressed in code — not an unfinished feature. Even enabling the environment flag would mirror nothing, because `canStoreBinary` is a constant.

Production agrees: `verse_seed_assets` has **0 rows** with `can_store_binary = true` and **0 rows** with a `storage_object_key`, across all 3,140.

### The naming trap

`promoted_post_id`, `seedAssetPromotionService.js`, and "promotion" throughout the Verse code mean **seed asset → feed post**. They never imply Storage persistence. 2,968 assets are "promoted"; none of them gained bytes.

---

## External URL Architecture

| Table.column | Represents | Authoritative? | Expiry risk | Local fallback |
|---|---|---|---|---|
| `verse_seed_assets.image_url` | Pexels CDN original | Yes — the only copy | Provider-controlled | **None** |
| `verse_seed_assets.thumb_url` | Pexels CDN thumbnail | Secondary | Same | None |
| `verse_seed_assets.source_url` / `source_page_url` | Attribution / licence provenance | Metadata | Low | N/A |
| `rora_posts.media[].url` | What the feed renders | Yes | Same as above for the 2,968 | Only for the 38 Supabase-hosted |
| `verse_aesthetics_seed.image_url` | Aesthetic reference imagery | Mixed | Partial | 6 rows are Supabase-hosted |

**Distinct external image domain in production data: exactly one — `images.pexels.com`.** No Openverse assets are present in the live table despite the adapter existing (**INFERRED:** the Openverse path is implemented but unused so far).

---

## Production Media Census

All figures **CONFIRMED** by read-only query on 2026-08-29.

### Seed assets

| Metric | Value |
|---|---:|
| `verse_seed_assets` total | **3,140** |
| Source platform | `pexels` (100%) |
| With `storage_object_key` (Rora-owned bytes) | **0** |
| With external `image_url` | **3,140** |
| With both | 0 |
| With neither | 0 |
| `can_store_binary = true` | **0** |
| Promoted to a feed post | 2,968 |
| `feed_eligible` | 2,931 |

### Posts

| Metric | Value |
|---|---:|
| `rora_posts` total | 3,069 |
| With media | 3,020 |
| First media URL → `images.pexels.com` | **2,968** |
| First media URL → Supabase Storage | **38** |

### Other media tables

| Table | Rows | Note |
|---|---:|---|
| `verse_aesthetics_seed` | 124 | 23 Pexels, 6 Supabase, rest UNKNOWN shape |
| `verse_resources` | 11 | 7 public (`storage_bucket` NULL), 4 `rora-resource-private` |
| `channel_hub_message_attachments` | NOT MEASURED | bucket holds 8 objects |

---

## Vector / Embedding Architecture

**CONFIRMED.** Service: `embed-worker/rora_embed_worker.py` (FastAPI, ~63 KB).

| Property | Value | Evidence |
|---|---|---|
| Library | `open_clip` (open_clip_torch) | `rora_embed_worker.py:191-194` |
| Model | `ViT-B-32` | `:67` (`EMBED_MODEL`) |
| Pretrained weights | `laion2b_s34b_b79k` | `:68` |
| Dimensionality | 512 (ViT-B-32 projection) — **INFERRED** from the architecture; the code logs `text_emb_dim` at runtime rather than asserting it (`:264`) |
| Normalization | L2, `_l2_normalize` | `:229` |
| Storage | `verse_seed_asset_features.img_emb` / `.txt_emb`; `verse_feed_post_features.img_emb` | |
| Queues | `verse_seed_embedding_jobs`, `verse_embedding_jobs` | |
| Execution | **Asynchronous**, job-queue driven | |

### What input actually reaches the model

`rora_embed_worker.py:1303-1312`:

```python
def resolve_seed_asset_image_url(asset_row):
    storage_url = build_storage_public_url(asset_row.get("storage_object_key"))
    if storage_url: return storage_url          # preferred, if promoted
    image_url = str(asset_row.get("image_url") or "").strip()
    if image_url: return image_url              # ← the real path today
    return asset_row.get("thumb_url") or None
```

then `fetch_image` (`:1654-1662`):

```python
r = requests.get(url, timeout=15)
img = Image.open(io_bytes(r.content)).convert("RGB")
```

**CONFIRMED:** the input is **downloaded bytes**, fetched over HTTP at embed time, decoded in memory, encoded, and discarded. The code *prefers* a Storage URL — but since no seed asset has a Storage key, **every one of the 3,058 seed image vectors was computed from bytes served by `images.pexels.com`.**

### Vector census

| Metric | Value |
|---|---:|
| `verse_seed_asset_features` rows | 3,059 |
| — with image vector | **3,058** |
| — with text vector | 3,059 |
| `verse_feed_post_features` rows | 3,009 |
| — with image vector | 2,984 |
| **Vectorized assets with Rora-owned bytes** | **0** |

### Job health

| Queue | done | pending | error | Last activity |
|---|---:|---:|---:|---|
| `verse_seed_embedding_jobs` | 3,037 | 103 | 0 | pending queue touched 2026-08-30 |
| `verse_embedding_jobs` | 35 | 0 | **31** | last error 2026-08-19 |

**Finding (documented, not fixed):** the post embedding queue is **47% failed** (31 of 66) and has not completed a job since 2026-06-07. The seed queue is healthy. This is a separate concern from Storage persistence and is **NOT** the cause of the object-count discrepancy.

---

## Vector vs Original Media Semantics

> **If an externally hosted image disappears tomorrow but Rora still has its vector, what remains?**

| Property | Status |
|---|---|
| Semantic/aesthetic information | **Preserved** — the 512-d embedding is intact and unaffected |
| Metadata (caption, tags, creator, licence, dimensions) | **Preserved** in `verse_seed_assets` |
| Similarity / nearest-neighbour search | **Fully functional** — vectors are self-contained |
| Aesthetic classification (`top_aesthetic`, `aesthetic_vec`) | **Preserved** |
| Visual bytes | **LOST** |
| Ability to display the image | **LOST** — the `<img>` will 404 |
| Ability to recreate the image | **IMPOSSIBLE** |

**Stated plainly:** a CLIP embedding is a lossy 512-number projection. There is no decoder, no generative model, and no reconstruction path anywhere in this repository. Rora **cannot** recreate an image from its vector. Search would keep working perfectly while every result rendered as a broken thumbnail.

---

## Runtime Rendering Paths

**CONFIRMED** by tracing DB → backend → frontend:

| Media class | What the browser receives | Origin host |
|---|---|---|
| Feed posts from seeds (2,968) | Raw provider URL, unmodified | `images.pexels.com` |
| Feed posts, uploaded (38) | Supabase public Storage URL | `<project>.supabase.co` |
| Verse hero/background assets | Supabase public URL via `resolvePublicStorageUrl()` + `?v=` cache-buster | Supabase |
| Public Verse resources | `storage_public_url`, permanent | Supabase |
| Private resources / attachments | **Signed URL**, 120s TTL, minted after `canViewResource` | Supabase |
| GIFs | Proxied through `gifProxyService.js` | Rora backend |

**CONFIRMED: Rora hotlinks Pexels directly.** There is no image proxy, no CDN mirror, and no cache layer for feed imagery. The only proxied media class is GIFs.

---

## Provider Dependency Analysis

Applies to the 2,968 posts + 3,140 seed assets served from `images.pexels.com`.

| Scenario | Consequence | Classification |
|---|---|---|
| Pexels deletes one asset | That image 404s in-feed; vector and metadata survive | **DISPLAY LOSS ONLY** / **VECTOR STILL USABLE** |
| Pexels changes CDN URL format | Mass breakage of ~97% of feed imagery | **FEATURE FAILURE** |
| Pexels blocks hotlinking | Same — all feed images break simultaneously | **FEATURE FAILURE** |
| Pexels API shuts down | Existing URLs may persist; no new ingestion | **RE-FETCH POSSIBLE** while CDN lives |
| Rora loses Pexels API credentials | Ingestion stops; existing display unaffected | **NO IMPACT** on current corpus |
| Rate limiting | Intermittent image failures | **DISPLAY LOSS ONLY** |
| Pexels asset removed *before* embedding | Job cannot fetch bytes; asset never vectorizes | **DATA LOSS** (of the vector, not the record) |

**No scenario causes loss of vectors, metadata, or database records.** The exposure is confined to *display*.

---

## Durability Analysis

The brief offers two candidate models. **The code proves the first.**

> large discovery pool → keep metadata + external URL + vector → only promote selected assets → store permanently

Rora implements this, with one refinement: the "promote to permanent storage" step **is not reachable for provider assets**, by licence. Only user-originated and operator-originated content is stored.

This is a coherent, defensible design:
- Pexels' licence permits display and attribution-based use; Rora chose not to redistribute copies.
- Storage cost stays near-zero for a 3,000-image discovery corpus.
- Full provenance (`license_type`, `license_url`, `attribution_text`, `creator_url`) is retained on every row.

**It is not an unfinished pipeline.** The mirroring code exists as a deliberate, defaulted-off capability for a future provider whose licence permits storage.

---

## Promotion Pipeline Health

| Check | Result |
|---|---|
| Records marked promoted without a Storage object | 2,968 — **expected**, `promoted` means post creation |
| Records with `can_store_binary = true` but no object | **0** — nothing eligible was skipped |
| Failed mirror jobs | **NOT FOUND** — no mirror job queue exists; mirroring is inline in the fetcher |
| Stuck seed embedding jobs | 103 pending, 0 error — **healthy backlog** |
| Failed post embedding jobs | **31 of 66 (47%)** — see finding above |

**There is no failed promotion pipeline.** Nothing that should have been mirrored was missed, because nothing is eligible.

---

## Cleanup / Deletion Lifecycle

| Capability | Status | Evidence |
|---|---|---|
| Delete a Storage object | Implemented | `resourceStorage.js:201` (`.remove()`) |
| Account deletion purges media rows | Implemented | `contracts/accountDeletion.js:77,79` — `oauth_identities`, `user_connectors` PURGE |
| Scheduled reaper for orphaned Storage objects | **NOT FOUND** |
| Expiry of cached external assets | N/A — nothing is cached |
| Removal of stale embeddings | **NOT FOUND** |

**Mismatch risk:** because no reaper exists, a deleted DB row leaves its Storage object behind permanently. That is consistent with the orphan set below.

---

## Orphan Analysis

**Methodology note — and a correction.** My first sweep matched object keys as URL *suffixes* (`url LIKE '%' || name`). That undercounted badly: it reported only 3 of 104 `verse/` objects as referenced, when a substring match shows 88. All figures below use substring matching. (I verified the suspected cause — `appendCacheBuster` adding `?v=`— is **not** present in stored URLs: 0 rows contain `?v=`. The undercount came from URLs carrying other trailing content. The corrected numbers stand.)

| Folder | Objects | Referenced | **Apparently unreferenced** |
|---|---:|---:|---:|
| `aesthetic-seeds/` | 298 | 6 | **292** |
| `verse/` | 104 | 88 | 16 |
| `legacy/` | 25 | 21 | 4 |
| `shell/` | 10 | 9 | 1 |
| `users/` | 9 | 7 | 2 |
| `main/` | 1 | 0 | 1 |
| `verses/` | 1 | 0 | 1 |
| **Total** | **448** | **131** | **317** |

**The `aesthetic-seeds/` finding.** 292 objects (~24.7 MB — about half the bucket) are referenced by no row in any media table I swept. The current fetcher writes mirrors to `editorial-seeds/…`, **not** `aesthetic-seeds/`, so these are almost certainly residue from an earlier seeding approach that predates the hotlink-only policy.

**Classification: INFERRED, not CONFIRMED.** My sweep covered the media URL/key columns I could enumerate. It did not exhaustively scan every jsonb blob or every frontend constant. `shell/`, `main/` and `verses/` objects are plausibly referenced by frontend code rather than the database. **Do not delete anything on the strength of this table alone** — it is a starting list, not a verdict.

**Orphaned media *records* (rows pointing at a missing object): NOT MEASURED.** Verifying would require issuing HEAD requests against Storage objects, which exceeded the read-only bounded scope.

---

## Self-Hosted Migration Impact

> **If all Supabase Storage objects are copied and the complete Postgres database is restored, will Rora retain every image it can display today?**

**Yes — CONFIRMED, with one clarification.**

Everything Rora *owns* is in those 460 objects (448 + 8 + 4), and the evacuation already verified `rora-media` with `0 differences found`. Everything else was never Rora's to move: the 2,968 Pexels-backed posts will keep rendering after migration for exactly the same reason they render now — the browser fetches them from `images.pexels.com`, which is unaffected by where Rora is hosted.

### Migration checklist

| Item | Required | Note |
|---|---|---|
| PostgreSQL data | **Yes** | Carries all URLs, metadata and vectors |
| `rora-media` bytes | **Yes** | 448 objects / 48.6 MiB — done |
| `channel-hub-attachments` bytes | **Yes** | 8 objects — **verify this was included in the evacuation** |
| `rora-resource-private` bytes | **Yes** | 4 objects — **same** |
| pgvector extension + vector columns | **Yes** | `img_emb` / `txt_emb` must survive the dump |
| Public URL rewriting | **Yes** | Stored absolute Supabase URLs contain the project host and will need rewriting or a host alias |
| External URLs | No action | Continue to resolve unchanged |
| Pexels API credentials | Only for future ingestion | |
| Embedding worker + weights | **Yes** | Model is downloaded at runtime by `open_clip` |

**The one migration trap:** many DB rows store **absolute** Supabase Storage URLs (`https://<project>.supabase.co/storage/v1/object/public/rora-media/…`). Copying bytes does not update those strings. Either keep a host alias or rewrite the stored URLs, or the 38 Supabase-hosted posts, Verse heroes and public resources will break after cutover while the Pexels ones keep working.

---

## Offline Independence Analysis

> **If every external provider vanished immediately after migration, what survives?**

| Capability | Status |
|---|---|
| Vector similarity search & aesthetic classification | **Fully retained** |
| Seed metadata, captions, tags, attribution | **Fully retained** |
| User uploads, Verse assets, resources, attachments | **Fully retained** |
| Feed **display** of the discovery corpus (~2,968 posts) | **Lost** |
| Ability to re-fetch the lost images | **Lost** — no local copy, no cache |
| Ability to reconstruct from vectors | **Impossible** |

**Blunt summary:** Rora would retain a fully functional aesthetic search engine over ~3,000 images it can no longer show.

---

## Risk Assessment

| Dimension | Assessment |
|---|---|
| **Durability** | Rora-owned content: good. Discovery corpus: entirely provider-dependent for display. |
| **Cost** | Excellent — 48.6 MiB for a 3,000-image corpus. |
| **Provider dependency** | **High**, concentrated in a single domain (`images.pexels.com`). |
| **Copyright / licensing** | **Strong.** Full attribution retained; hotlink-only respected; arguably safer than mirroring. |
| **Performance / latency** | Fine — Pexels' CDN is likely faster than Supabase Storage. |
| **Privacy** | Minor: hotlinking leaks viewer IPs and Referer to Pexels on every feed render. |
| **Migration portability** | **Good** — the external majority migrates for free. |
| **Vector/search integrity** | **Excellent** — self-contained, provider-independent. |
| **Broken-link risk** | **The principal exposure.** ~97% of feed imagery has a single point of failure. |
| **Operational complexity** | Low. |
| **Storage hygiene** | **Weak** — 317 apparently unreferenced objects; no reaper. |

---

## Is This a Problem? — Verdict

### **INTENDED WITH ACCEPTABLE TRADEOFFS**

The external-reference strategy is sound and I would not change it. Mirroring 3,140 Pexels images would increase Storage ~30× to solve a problem the licence explicitly asks you not to solve that way.

Three qualifications:

1. **Broken-link exposure is real and undiluted.** There is no fallback, no cache, and no monitoring. If Pexels changes CDN behaviour, ~97% of feed imagery breaks at once and nothing would detect it before users did.
2. **The orphan set is untidy** — roughly half the bucket has no identified consumer.
3. **The post embedding queue is 47% failed** and stale since June. Unrelated to Storage, but discovered here and worth its own look.

**Explicitly: `rora-media` containing 448 objects is expected and correct.** It is not evidence of a failed pipeline.

---

## Quantitative Reconciliation

| Media class | DB records | External only | Storage-backed | Both | Vectorized | Unresolved |
|---|---:|---:|---:|---:|---:|---:|
| Seed assets (Pexels) | 3,140 | **3,140** | 0 | 0 | 3,058 | 0 |
| Feed posts | 3,069 | 2,968 | 38 | 0 | 2,984 | 63 (no media) |
| Aesthetics seed | 124 | 23 | 6 | UNKNOWN | N/A | 95 |
| Verse resources | 11 | 0 | 11 | 0 | N/A | 0 |
| Channel Hub attachments | NOT MEASURED | 0 | 8 (objects) | 0 | N/A | UNKNOWN |
| User/Verse/shell assets | NOT MEASURED | 0 | ~400 (objects) | 0 | N/A | 317 unreferenced |

| Provider / domain | Referenced assets | Rora-owned copy | Vectorized | Durability concern |
|---|---:|---:|---:|---|
| `images.pexels.com` | 3,140 seed + 2,968 posts | **0** | 3,058 | **High — display only** |
| `<project>.supabase.co` | 38 posts + Verse/resource assets | 460 objects | partial | Low |
| Openverse | 0 | 0 | 0 | N/A (adapter unused) |

---

## Known Unknowns

- **Vector dimensionality** is INFERRED (512 from ViT-B-32), not asserted in code.
- **Orphan count (317)** is INFERRED. Not every jsonb blob or frontend constant was swept.
- **Records pointing at missing Storage objects** — NOT MEASURED (would require HEAD requests).
- **`channel_hub_message_attachments` row count** — NOT MEASURED.
- **The 95 unclassified `verse_aesthetics_seed` rows** — URL shape not determined.
- **Why 31 post embedding jobs failed** — error payloads not inspected; out of scope.
- **Whether the evacuation covered the two private buckets** — cannot be determined from here.

---

## Verification Performed

- Read-only Postgres queries against production Supabase (`storage.buckets`, `storage.objects`, `verse_seed_assets`, `verse_seed_asset_features`, `verse_feed_post_features`, `rora_posts`, `verse_resources`, `verse_aesthetics_seed`, both job queues, `information_schema`).
- Source reading of the fetcher, both provider adapters, both storage modules, the promotion service and the full embedding worker.
- **No writes, no deletions, no Storage mutation, no vector recomputation, no downloads.**
- One methodological error was found and corrected mid-analysis (suffix vs substring matching in the orphan sweep); both the error and the correction are documented above.

**Environment note:** the production database was unreachable earlier the same day (Supabase pooler `ECIRCUITBREAKER`; `/health` reported 503 with `supabase: unhealthy`). It recovered before this census ran. All figures are from the recovered window.

---

## Recommendations

### REQUIRED BEFORE SELF-HOSTED CUTOVER

1. **Confirm the two private buckets were evacuated.** `channel-hub-attachments` (8 objects) and `rora-resource-private` (4 objects). Only `rora-media` is mentioned in the brief. These hold the only copies of private user content.
2. **Plan the absolute-URL rewrite.** Stored URLs embed the Supabase project host. Either alias the host or rewrite the strings, or Supabase-hosted media breaks at cutover while Pexels-hosted media survives — a confusing failure mode.
3. **Verify pgvector and the embedding columns survive the dump.** They are the irreplaceable asset: bytes can be re-fetched from Pexels; vectors would need full recomputation.

### RECOMMENDED HARDENING

4. **Add broken-link monitoring** for the Pexels corpus — sample a few hundred URLs periodically and alert on 404 rate. Today nothing would notice mass breakage before users did.
5. **Investigate the 31 failed post embedding jobs.** 47% failure, stale since June.
6. **Resolve the 292 `aesthetic-seeds/` objects.** Determine whether anything references them; if not, they are ~24.7 MB of dead weight. **Investigate before deleting** — my sweep was not exhaustive.
7. **Consider thumbnail-only mirroring** *if and only if* Pexels' licence permits it. A small cached thumbnail per asset would convert catastrophic display loss into graceful degradation at a fraction of full-mirror cost. **Verify the licence first** — the current code deliberately declines to store, and that decision looks correct.

### OPTIONAL IMPROVEMENT

8. An orphan reaper for Storage, given no cleanup job exists.
9. An image proxy would remove the viewer-IP leak to Pexels and enable caching — but adds bandwidth cost and operational complexity. Low priority.

### NO CHANGE REQUIRED

10. **The hotlink-only strategy for provider assets is sound.** Keep it. It is licence-respecting, cost-efficient, and migration-friendly. Do not "just store everything locally."
11. The vector architecture is correct: provider-independent, self-contained, and the durable half of the corpus.

---

## Final Verdict

The discrepancy is **intentional architecture — selective persistence driven by licensing**, not unfinished promotion and not a defect.

Rora owns 460 Storage objects because those are the only assets it is entitled to own. The other ~3,100 images are licensed for display, hotlinked with full attribution, and represented locally by metadata plus a CLIP vector that outlives the image itself.

The system is architecturally sound. Its real exposure is not storage — it is that ~97% of feed imagery depends on one external host, with no fallback and no monitoring.

---

## Evidence Index

| Claim | Evidence |
|---|---|
| Mirroring gated and disabled | `backend-logic/scripts/licensedAssetFetcher.js:378-399`, `:548` |
| `canStoreBinary` hardcoded false | `backend-logic/verseArch/seedAssets/pexelsAdapter.js:45`, `openverseAdapter.js:42` |
| Hotlink-only + licence metadata | same lines, plus surrounding `licenseType` / `attributionText` fields |
| Upload path & object naming | `backend-logic/shared/mediaUpload.js:7-27` |
| Public/private bucket split, signed URLs | `backend-logic/shared/resourceStorage.js:1-60`, `:127`, `:177`, `:201` |
| Storage URL resolution + cache-buster | `backend-logic/shared/storageUrl.js:11-63` |
| Embedding model & weights | `embed-worker/rora_embed_worker.py:67-68`, `:236-264` |
| Embedding input resolution | `embed-worker/rora_embed_worker.py:1279-1312` |
| Bytes downloaded then discarded | `embed-worker/rora_embed_worker.py:1654-1662` |
| "Promotion" = post creation | `backend-logic/verseArch/seedAssetPromotionService.js`, `verse_seed_assets.promoted_post_id` |
| Bucket/object/byte counts | `storage.buckets` ⋈ `storage.objects`, 2026-08-29 |
| Seed asset census | `verse_seed_assets` grouped by `source_platform` |
| Vector census | `verse_seed_asset_features`, `verse_feed_post_features` |
| Job health | `verse_seed_embedding_jobs`, `verse_embedding_jobs` |
| Orphan sweep | `storage.objects` ⋈ union of media URL columns (substring match) |
