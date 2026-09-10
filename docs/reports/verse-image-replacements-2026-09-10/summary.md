# Verse image incident — short report

Date: September 10, 2026

**Result:** Five replacement images are stored on the production VPS, linked in the database, and publicly loading through Rora.

The original images were blocked by **Rora's own media-review rule**, introduced during the legal release. Their records lacked the required delivery approval. This was not Pinterest rejecting requests, and the investigation did not establish that the images were prohibited from reuse. Describing the problem simply as a licensing issue was too definite. Previously cached laptop copies were a possible explanation for the device difference, but that was not verified.

The owner supplied five working Pinterest image URLs. The first upload preflight failed because the local configuration contained a stale key matching the retired hosted project's backup. **The request itself went to the current VPS.** Its self-hosted Storage software still uses Supabase API/key names. The current VPS credential worked; no replacement was uploaded to the retired system. Stopping at the stale-key error was premature.

The following replacements were uploaded, downloaded again to verify their exact bytes, and linked through one database transaction:

- Aesthetic: hero and background.
- Tech: hero and background.
- Car: background only.

Original files were preserved. Anime and the Car hero were not replaced or unblocked. Source URLs and file hashes were retained; the UI was not hardcoded.

Uploading alone did not remove the delivery restriction. After the owner's explicit unblock request, the database constraint was extended to allow `operator_directed_unverified` **only for these five object identities**, and five delivery decisions were recorded. This was a change to Rora's approval rule, not a finding of public-domain status or creator permission. The implementation set an expiry of **September 10, 2027, at 17:11:43 UTC**.

**Verified:** All five production downloads returned HTTP 200 with matching hashes. Browser image decoding passed at phone, tablet, and desktop sizes. Unrelated-object, expiry, and deletion checks passed, and cache invalidation caught up. These were image-loading checks, not full authenticated Verse-screen tests.

**Remaining:** Source/licence status is still unverified; revisit the exception before expiry. The stale local service key was not changed—future operations must use the current VPS credential. No frontend deployment was required for this data update.

[Detailed report](report.md) · [Upload/database receipt](application-receipt.json) · [Exception and verification receipt](operator-exception-receipt.json)
