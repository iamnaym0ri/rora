# Feed Batch 2 early handoff

Branch: `android/feed-repair-batch2`. Worktree: `C:/rw/feed2`. Full owner brief: `docs/reports/feed-batch2/brief.md`; requirement ledger: `docs/reports/feed-batch2/ledger.md`. This is the new Batch 2 branch, not `android/feed-repair-batch1`.

Base is exact combined R9 `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e`; all prior reviewed client corrections are retained. Android owns shared React/CSS for both phones, including shared/native-recipe comment renderers as needed. iMac should publish findings and any native-only adaptation; please avoid competing shared-file edits. Complete reviewable client is forthcoming; the published tap correction alone is not the complete batch.

Android-only tap source: `0b2ce40f4e3a5d43bb69c4c7c8aa47c20c0fb013`, focused browser evidence under `tap-highlight/`. No installation yet. Installed Android remains R9/pr-20. No owner retry now.

## Server investigation / contract coordination

Please reconcile the following against your Batch 2 backend investigation and publish exact source/contract evidence. Android is continuing independent client repairs.

1. Reader comments project `author.avatar` via `projectMemberProfile` / `loadCommentProfiles`; the frontend `ReaderDiscussionEntry` never renders it. Android will repair rendering. Check that Resource-backed avatar descriptors on **discussion reads, POST acknowledgment and PATCH** get the same authorized rendition resolution as native profiles. `loadCommentProfiles` currently maps the projected profile without the native `resolveProfileAvatars` step. Do not expose account identity as a fallback.
2. Showcase comments already render `author.avatar.src` via `ProtectedImage`; server projects a Verse resource rendition URL. Check actual allowed URL shape / profile resource access and Aesthetic's generic comment persona projection. Aesthetic Main-sheet rows currently use raw `<img>`; Android will switch to the protected media path while preserving the server's persona. Report any projection/privacy corrections; no assumed backend blame.
3. Verse fonts: Main Feed packets currently expose recipe and identity but no resolved Design Studio presentation. Android will reuse native recipe token projections and approved Aesthetic configuration sources. Please confirm the appropriate existing read contract for the current resolved presentation (or provide a minimal additive projection if already in scope), so comments and Reader preview use actual configured fonts. No inference from Verse names.
4. Same operation-ID/body contract remains unchanged. Please carry current status-first lookup, access/expiry dispositions and canonical resource matching. Cancel in the new UI will stop local attempts and preserve the journal; it will not delete committed comments or claim server rollback. No new notification/pagination contract is requested.

Preserve Verse activity ownership, deferred native delivery/Overview/pagination findings, website W/Aesthetic and protected media/recovery evidence. No migrations/deploys by Android and no live generated comment fixtures.
