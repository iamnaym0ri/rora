# Consolidated owner-only actions — September 9 (revised)

Settled and preserved, needing no further confirmation: Joshua Nyamori,
individual Texas operator publicly naym0ri; `rora-contact@rorasocial.com`;
worldwide intent; free beta; minimum age 16 self-declared with distinct
known-under-13 handling; the approved recovery, Verse-continuity and retention
choices; Terms r5 and its T19; receipt of the original harmless email; and — now
recorded — the exact Privacy r6 wording.

## Closed since the previous revision

1. **Privacy r6 wording.** Owner-approved. Verified rather than assumed: r6 is
   r5 plus exactly three paragraphs, one each in P8, P9 and P10, matching the
   approved text verbatim, with nothing removed and nothing else added. See
   `owner-approval-2026-09-09-privacy-r6.json` and
   `harness/verify-privacy-r6-approval.mjs`.
2. **Cloudflare access.** The maintenance token works (it is in `.env` as
   `RORA_RELEASE_TOKEN`). Cache rules, transform phases, Worker routes and zone
   settings all read. **No further grant is needed**: the zone has zero Worker
   routes, so the account-level Workers Scripts read that was requested has
   nothing to read. `public-cache-cloudflare-effective-state.json` holds the
   capture; `RORA_MEDIA_PURGE_EXTRA_PREFIXES` stays empty because no alternate
   delivery namespace exists.
3. **Vercel access and settings.** The token reads the project. Every prepared
   setting is already correct — notably `sourceFilesOutsideRootDirectory` is
   true, which is what lets the build reach root `shared/`. **No change is
   required.** Captured in `public-cache-infrastructure-final.json`.
4. **The notice/deployment order.** Resolved in source rather than by choosing
   between the owner's two instructions. The app runs on the documents it
   shows; the updated pair is published as readable and not-in-effect; the
   email goes after deployment; the 30-day interval is preserved and starts
   from real recorded events.

## Still owner-only

1. **Code rollout.** One push:
   `git push origin release/public-media-cache-2026-09-08:main` — a
   fast-forward from `de7cf71f` to `dfc7c72d`. Then apply Railway patch
   `fb3a0cbe-bb6b-48e6-900f-507b5d4527fa` to the main service, and pick the
   writer/traffic window. Railway writes apply live here, so the settings cannot
   be staged in advance; the agent applies the three cron packaging changes
   immediately after the push. Everything else — migrations, origin closure,
   live acceptance, the notice — is agent-owned. See `deployment-handoff.md`.

2. **Retired hosted project `tsghhaohnxlbdsrawsbc`.** Still the one genuinely
   missing credential. Its own Storage administration or a scoped service-role
   key is required to close its public delivery path. The self-managed key must
   never be sent to it. Without this, that origin stays open and the
   `origin_and_cdn` requirement cannot be completed. Its S3 endpoint is still
   configured in the backend environment.

3. **Mailbox coverage.** Reply to the message already received and confirm the
   reply is visible in the contact inbox, then confirm the checking/absence
   arrangement in `closure-operations.md` or an equally workable one. The media
   attention route uses the same sender to the same inbox; it is staged, unsent
   and unobserved, and cannot by itself guarantee coverage during an absence.

4. **Remaining geographic, provider and copy facts.** Actual EU/UK
   participation, targeting and monitoring; the narrow size and affiliate facts;
   confirmation of applicable teen safeguards; the hosting plan, regions and
   retention facts; and the copy-specific recovery, hold, review and expiry
   decisions. Retain the focused analysis in `publication-facts.md` and
   `closure-copy-provider-dispositions.md`. The 307 unsupported independent
   assets may stay unavailable behind their fallbacks.

5. **`audience daily` schedule.** The cron has been crashing since
   2026-09-08T23:57Z: it holds no database credentials, so it fails at import.
   Its release gate and purpose gate would refuse it in any case, because new
   audience processing is paused in this release. It was deliberately not given
   credentials. Pause the schedule until activation, or accept the nightly
   failure as expected.

No company formation, insurance, legal retainer, blanket DMCA registration,
business phone or staffed operation is added as a condition. No 13+ rollout,
country block, new provider or broadened data use is inferred. Effective edge
behaviour, origin-byte saving, real revocation and deployed maintenance remain
measurements to perform after deployment, not facts to assert.
