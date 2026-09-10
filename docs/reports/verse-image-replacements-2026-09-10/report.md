# Requested Verse image replacements

Date: 2026-09-10

## Outcome

**All five images are now uploaded to the current VPS's private file storage, linked from production Verse metadata, and publicly deliverable through Rora.** Following the owner's explicit unblock request, a scoped operator-directed exception was applied for these five object identities. Their source rights remain **unverified**; no public-domain, ownership, or license finding has been made.

The exact source URLs, byte sizes, SHA-256 hashes, previous and current storage keys, and affected metadata fields are in [manifest.json](manifest.json). The initial upload/update receipt is [application-receipt.json](application-receipt.json); it retains the earlier 404 observations as historical evidence. The subsequent authority change, scope checks, successful production downloads, and browser image checks are in [operator-exception-receipt.json](operator-exception-receipt.json). Keeping the source URLs here and in Storage object metadata prevents repeating the earlier loss of source information; a CDN URL still does not identify the creator or license.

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
- Registered five `independent` inventory objects with source provenance. At this initial upload stage no public-delivery approval was added; the subsequent operator decision is recorded below. No ownership/licensing assertion was made at either stage.
- Locked the three affected `verse_metadata` rows and checked that all five original field values still matched the prepared update. Registered the objects and updated the five fields in one transaction, preserving other assets and incrementing each affected Verse's cache version. Read back all mappings after commit.
- Kept the original stored files, Anime metadata, and Car hero reference intact. There is no frontend hardcoded replacement and no frontend deployment is required to consume these database references.

The metadata registry has a five-minute in-process cache. Already running clients may need a reload after the registry refreshes. Fresh versioned object keys avoid reusing previously cached image bytes; no broad cache purge was performed.

**Initial public-delivery verification:** before the operator exception, all five inventory checks returned zero anonymous-authorized rows, and fresh HEAD requests returned 404 with `Cache-Control: no-store`. The later operator exception below resolves this delivery block; uploading alone did not.

## Operator-directed unblock

The owner subsequently asked: “these links are public domain are they not? can u unblock them”. Public accessibility was not treated as proof of public-domain status. Pinterest's [copyright guidance](https://help.pinterest.com/en/article/copyright) distinguishes possession of a copy from copyright ownership and explains that permission may need to come from the rightsholder. The [U.S. Copyright Office's explanation](https://www.copyright.gov/what-is-copyright/) also distinguishes public-domain status from ordinary copyright protection.

The unblock request was implemented as a product-level operator exception, with the unverified rights status disclosed before execution. This changes the earlier mandatory source-review disposition for **these five files only**; it does not complete the missing source-rights assessment or establish permission from their creators.

- Changed `media_delivery_reviews_rights_basis_check` to permit the additional value `operator_directed_unverified` only for the five exact registered object UUIDs in the receipt. The existing owned/licensed/public-domain alternatives remain unchanged for other objects. No authorization function, browser policy, or public bucket setting was changed.
- Inserted five delivery decisions using that explicit unverified value, the owner's unblock instruction, preserved source provenance, and a reference to the receipt. `reviewed_by` identifies the Rora operator request, not an external copyright review. No training or embedding permission follows from this change.
- The existing mechanism requires an expiry. A one-year implementation window was disclosed before execution: all five exceptions expire **2027-09-10 at 17:11:43.305 UTC**, unless revoked earlier. This is an operator-decision expiry, not a creator's license term. Expiry will cause delivery to stop unless the decision is revisited.
- Confirmed that exactly five additional independent objects became anonymously readable. A rollback-only attempt to use the new basis for an unrelated object failed the database constraint. Rollback-only expiry and deletion tests still denied delivery.
- Fresh anonymous GETs through production returned **200 / image/jpeg for all five**, with the exact expected SHA-256 and byte length. Their cache headers follow the existing public-media behavior (`max-age=0`, CDN `s-maxage=300`, mandatory revalidation).
- Chromium decoded all five production image URLs in fresh browser contexts at phone (390×844), tablet (834×1194), and desktop (1440×900) sizes. These were isolated image-loading checks, not authenticated end-to-end testing of every Verse screen.

The existing invalidation trigger recorded generation 25. A subsequent read confirmed `processed_generation=25` and no error, so the existing processing path caught up. This observation is retained in the operator receipt; no completion record was manually written.

Rollback: remove only these five `operator_directed_unverified` delivery decisions, allow the existing invalidation process to revoke cached delivery, and restore the previous constraint recorded in the receipt after checking for subsequent schema changes. The uploaded bytes and current metadata mappings can remain stored while delivery is denied. Original object keys are retained in the initial application receipt for a separately requested artwork rollback.

## Earlier upload preflight and diagnosis

A read-only Storage list request used the repository's configured `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, matching the backend's client configuration. Storage returned `StorageApiError`, message `signature verification failed`, with API `statusCode` `403`. The client additionally reported `status` `400`; the raw HTTP status was not separately captured. No upload was attempted after this preflight failure.

Direct PostgreSQL remains reachable. A read-only transaction confirmed the current Aesthetic, Tech and Car object-key mappings in the manifest. Their scalar hero/background URL fields remain null. No metadata was pointed at an object that had not been uploaded, and no source URL was inserted into the application's storage-key fields.

### Correction after checking the VPS configuration

The failed request targeted the current VPS gateway, `rora-data-vps.tail3e8e6b.ts.net:8000`; the PostgreSQL reads targeted the same VPS on port `6543`. Neither operation targeted the retired hosted project. The VPS still runs the self-hosted Supabase Storage/API software; the `SUPABASE_*` variable names do not imply use of the retired hosted database.

However, the configured local service key exactly matches `.env.managed-backup-20260904T002435Z` and differs from the key in the running VPS `supabase-storage` container. These comparisons were made without disclosing credentials. A read-only Storage list using the running VPS container's actual credential returned **HTTP 200**. Thus the initial failure establishes a stale local credential, not a broken production Storage service or a need to repair production credentials. Stopping at that local preflight was premature; a working current-VPS administrative path is available.

The Railway configuration CLI read failed during this follow-up, so no current Railway credential equivalence is claimed. The successful current credential came directly from the running VPS container through the documented Tailscale administration path. No upload, database update, configuration change, credential rotation, or request to the retired hosted project was made in this follow-up.

## Outstanding source-rights review

The original independent-media rule required an unexpired review with an evidenced owned/licensed/public-domain basis. No such basis was established for these new files. Exact CDN filename/hash searches found no indexed source match. A broader visual-subject search did not establish a verified creator or license either. These checks are not a completed reverse-image identification and do not establish that the images are prohibited from reuse.

The earlier restriction is documented in [the release dispositions](../legal-release-execution-2026-09-07/closure-copy-provider-dispositions.md): “Source/use review is required before public or shared-cache delivery.” The original schema in `backend-logic/scripts/sql/2026-09-08_legal_media_integration.sql` remains an immutable historical migration. The scoped live constraint amendment is explicitly recorded above; it must not be reported as completion of that earlier source-review requirement. The operator exception establishes Rora's display decision, not third-party rights clearance.

## Remaining review

Establish source-specific permission for Rora's intended display and record a supported rights basis if found. Revisit the operator exception before its 2027-09-10 expiry; correct or revoke it if new information warrants that. The actual source-rights assessment remains unresolved even though delivery now works.

The final application performed five production uploads, five media-inventory registrations, updates to three Verse metadata rows, and the five scoped operator delivery decisions on the current VPS. It did not rotate credentials, modify the retired hosted project, push code, or deploy services.
