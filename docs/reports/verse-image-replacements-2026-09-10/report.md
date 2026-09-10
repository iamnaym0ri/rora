# Requested Verse image replacements

Date: 2026-09-10

## Outcome

All five owner-supplied Pinterest CDN links returned HTTP 200 and downloaded as valid JPEGs. The files were inspected visually and copied unchanged into this preparation bundle. **The production replacements have not been applied, and these images are not cleared for public delivery through Rora.**

The exact source URLs, byte sizes, SHA-256 hashes, current storage keys, proposed versioned storage keys, and affected metadata fields are in [manifest.json](manifest.json). Keeping the source URLs here prevents repeating the earlier loss of source information; a CDN URL still does not identify the creator or license.

| Requested slot | Preview | Dimensions | Download |
| --- | --- | --- | --- |
| Aesthetic hero | [Prepared image](assets/aesthetics-hero.jpg) | 736 × 414 | HTTP 200, image/jpeg |
| Aesthetic background | [Prepared image](assets/aesthetics-background.jpg) | 736 × 414 | HTTP 200, image/jpeg |
| Tech hero | [Prepared image](assets/tech-hero.jpg) | 736 × 552 | HTTP 200, image/jpeg |
| Tech background | [Prepared image](assets/tech-background.jpg) | 736 × 414 | HTTP 200, image/jpeg |
| Car background | [Prepared image](assets/car-background.jpg) | 1200 × 889 | HTTP 200, image/jpeg |

These are source-download results, not successful Rora delivery or phone/tablet/desktop rendering results. No resizing, image generation, or replacement of the unrequested Car hero or Anime images occurred.

## Upload preflight

A read-only Storage list request used the repository's configured `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, matching the backend's client configuration. Storage returned `StorageApiError`, message `signature verification failed`, with API `statusCode` `403`. The client additionally reported `status` `400`; the raw HTTP status was not separately captured. No upload was attempted after this preflight failure.

Direct PostgreSQL remains reachable. A read-only transaction confirmed the current Aesthetic, Tech and Car object-key mappings in the manifest. Their scalar hero/background URL fields remain null. No metadata was pointed at an object that had not been uploaded, and no source URL was inserted into the application's storage-key fields.

### Correction after checking the VPS configuration

The failed request targeted the current VPS gateway, `rora-data-vps.tail3e8e6b.ts.net:8000`; the PostgreSQL reads targeted the same VPS on port `6543`. Neither operation targeted the retired hosted project. The VPS still runs the self-hosted Supabase Storage/API software; the `SUPABASE_*` variable names do not imply use of the retired hosted database.

However, the configured local service key exactly matches `.env.managed-backup-20260904T002435Z` and differs from the key in the running VPS `supabase-storage` container. These comparisons were made without disclosing credentials. A read-only Storage list using the running VPS container's actual credential returned **HTTP 200**. Thus the initial failure establishes a stale local credential, not a broken production Storage service or a need to repair production credentials. Stopping at that local preflight was premature; a working current-VPS administrative path is available.

The Railway configuration CLI read failed during this follow-up, so no current Railway credential equivalence is claimed. The successful current credential came directly from the running VPS container through the documented Tailscale administration path. No upload, database update, configuration change, credential rotation, or request to the retired hosted project was made in this follow-up.

## Delivery review

The existing independent-media rule still requires an unexpired review with an evidenced owned/licensed/public-domain basis. No such basis was established for these new files. Exact CDN filename/hash searches found no indexed source match. A broader visual-subject search did not establish a verified creator or license either. These checks are not a completed reverse-image identification and do not establish that the images are prohibited from reuse.

The existing restriction is documented in [the release dispositions](../legal-release-execution-2026-09-07/closure-copy-provider-dispositions.md): “Source/use review is required before public or shared-cache delivery.” The review schema in `backend-logic/scripts/sql/2026-09-08_legal_media_integration.sql` requires `rights_basis` and `evidence_reference`. The owner's selection of replacement CDN links supplies the intended artwork, but not evidence supporting one of those rights-basis values. No rights claim, review expiry, public-delivery approval, or shared-cache approval was fabricated.

## Remaining application steps

1. Use the current VPS credential through the verified administrative path for the upload. The stale local key must not be reused; production credentials do not need to be rotated to resolve this local mismatch.
2. Establish source-specific permission for Rora's intended display and record the supported delivery review. This is separate from whether a JPEG URL downloads.
3. Upload the prepared bytes to new versioned keys, preserving source provenance and registering the objects through the existing media system. The proposed keys avoid overwriting the current originals.
4. Verify the uploads, then update only the five intended `verse_metadata.assets` fields with checks against the captured current keys. Preserve other assets and bump affected Verse cache versions through the existing mechanism.
5. Verify fresh Rora media requests, invalidation completion, and the cards/opened Verses on phone, tablet, and desktop before calling the replacement complete.

Only this local preparation bundle was created. No production upload, database write, cache purge, live permission change, push, or deployment was performed.
