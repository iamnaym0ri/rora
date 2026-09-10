# Requested Verse image replacements

Date: 2026-09-10

## Outcome

**All five images are now uploaded to the current VPS's private file storage, registered in the media inventory, and linked from production Verse metadata. Public display remains blocked by the existing independent-media review requirement.** This is a completed storage/database update and an incomplete public-display restoration.

The exact source URLs, byte sizes, SHA-256 hashes, previous and current storage keys, and affected metadata fields are in [manifest.json](manifest.json). The upload and transaction results, before/after records, and public-delivery probes are in [application-receipt.json](application-receipt.json). Keeping the source URLs here and in Storage object metadata prevents repeating the earlier loss of source information; a CDN URL still does not identify the creator or license.

| Requested slot | Preview | Dimensions | Download |
| --- | --- | --- | --- |
| Aesthetic hero | [Prepared image](assets/aesthetics-hero.jpg) | 736 × 414 | HTTP 200, image/jpeg |
| Aesthetic background | [Prepared image](assets/aesthetics-background.jpg) | 736 × 414 | HTTP 200, image/jpeg |
| Tech hero | [Prepared image](assets/tech-hero.jpg) | 736 × 552 | HTTP 200, image/jpeg |
| Tech background | [Prepared image](assets/tech-background.jpg) | 736 × 414 | HTTP 200, image/jpeg |
| Car background | [Prepared image](assets/car-background.jpg) | 1200 × 889 | HTTP 200, image/jpeg |

These are source-download results, not successful Rora delivery or phone/tablet/desktop rendering results. No resizing, image generation, or replacement of the unrequested Car hero or Anime images occurred.

## Applied to the current VPS

- Verified `rora-media` is private before uploading. Used the current running VPS Storage credential through the documented Tailscale administration path, held only in process memory.
- Uploaded five files to new, versioned object keys with overwriting disabled. Downloaded each through authenticated Storage and verified its complete SHA-256 and byte length against the prepared file.
- Preserved the original CDN URL, SHA-256, selected slot, and unverified-review status in each Storage object's metadata. Verified those records after the database update.
- Registered five `independent` inventory objects with source provenance. No ownership/licensing assertion or public-delivery approval was added.
- Locked the three affected `verse_metadata` rows and checked that all five original field values still matched the prepared update. Registered the objects and updated the five fields in one transaction, preserving other assets and incrementing each affected Verse's cache version. Read back all mappings after commit.
- Kept the original stored files, Anime metadata, and Car hero reference intact. There is no frontend hardcoded replacement and no frontend deployment is required to consume these database references.

The metadata registry has a five-minute in-process cache. Already running clients may need a reload after the registry refreshes. Fresh versioned object keys avoid reusing previously cached image bytes; no broad cache purge was performed.

**Public-delivery verification:** all five inventory checks return zero anonymous-authorized rows. Fresh HEAD requests through the production `/media/owned/:id` gateway return **404 with `Cache-Control: no-store`** for each. The images therefore will not display publicly merely because their storage/database update has completed. Source-specific review remains required; no successful phone/tablet/desktop display is claimed.

## Earlier upload preflight and diagnosis

A read-only Storage list request used the repository's configured `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, matching the backend's client configuration. Storage returned `StorageApiError`, message `signature verification failed`, with API `statusCode` `403`. The client additionally reported `status` `400`; the raw HTTP status was not separately captured. No upload was attempted after this preflight failure.

Direct PostgreSQL remains reachable. A read-only transaction confirmed the current Aesthetic, Tech and Car object-key mappings in the manifest. Their scalar hero/background URL fields remain null. No metadata was pointed at an object that had not been uploaded, and no source URL was inserted into the application's storage-key fields.

### Correction after checking the VPS configuration

The failed request targeted the current VPS gateway, `rora-data-vps.tail3e8e6b.ts.net:8000`; the PostgreSQL reads targeted the same VPS on port `6543`. Neither operation targeted the retired hosted project. The VPS still runs the self-hosted Supabase Storage/API software; the `SUPABASE_*` variable names do not imply use of the retired hosted database.

However, the configured local service key exactly matches `.env.managed-backup-20260904T002435Z` and differs from the key in the running VPS `supabase-storage` container. These comparisons were made without disclosing credentials. A read-only Storage list using the running VPS container's actual credential returned **HTTP 200**. Thus the initial failure establishes a stale local credential, not a broken production Storage service or a need to repair production credentials. Stopping at that local preflight was premature; a working current-VPS administrative path is available.

The Railway configuration CLI read failed during this follow-up, so no current Railway credential equivalence is claimed. The successful current credential came directly from the running VPS container through the documented Tailscale administration path. No upload, database update, configuration change, credential rotation, or request to the retired hosted project was made in this follow-up.

## Delivery review

The existing independent-media rule still requires an unexpired review with an evidenced owned/licensed/public-domain basis. No such basis was established for these new files. Exact CDN filename/hash searches found no indexed source match. A broader visual-subject search did not establish a verified creator or license either. These checks are not a completed reverse-image identification and do not establish that the images are prohibited from reuse.

The existing restriction is documented in [the release dispositions](../legal-release-execution-2026-09-07/closure-copy-provider-dispositions.md): “Source/use review is required before public or shared-cache delivery.” The review schema in `backend-logic/scripts/sql/2026-09-08_legal_media_integration.sql` requires `rights_basis` and `evidence_reference`. The owner's selection of replacement CDN links supplies the intended artwork, but not evidence supporting one of those rights-basis values. No rights claim, review expiry, public-delivery approval, or shared-cache approval was fabricated.

## Remaining public-display work

1. Establish source-specific permission for Rora's intended display and record the supported delivery review. This is separate from whether a JPEG URL downloads or an authenticated Storage read succeeds.
2. Verify fresh Rora media requests, any resulting invalidation completion, and the cards/opened Verses on phone, tablet, and desktop before calling public-display restoration complete.

The final application performed five production uploads, five media-inventory registrations, and updates to three Verse metadata rows on the current VPS. It did not change delivery-review permissions, rotate credentials, modify the retired hosted project, purge caches, push code, or deploy services.
