# Public-media caching — narrow Privacy revision

Terms and T19 are unchanged. The new Privacy draft adds one paragraph in each of P8, P9 and P10; other r5 paragraphs are preserved. No publication or effective date is set. The r5 wording approval remains evidence for r5, not approval of this revision.

Previous: `privacy:2026-09-08.r5:846bdf702679b580`
Candidate: `privacy:2026-09-09.r6:6c07fc4c65bec7d8`

## AI and other service providers

We use a content delivery network (CDN) to keep temporary copies of publicly accessible media closer to viewers. This can include public user uploads, helping pages load faster and reducing repeated transfers from storage. Media that requires a particular account, membership or other restricted audience uses access checks and is not offered for shared CDN caching.

## Cookies, browser storage and device choices

The public-media CDN copies described in section 8 are separate from cookies and storage on your device. Clearing browser data does not remove a copy held by the CDN; changing access or removing content starts the controlled-copy process described in section 10.

## Retention, deletion and remaining copies

An audience change updates Rora’s access checks and starts removal of affected CDN copies. A removal request can be saved before controlled-copy cleanup finishes. Failed cache or storage removal stays queued for retry and is not confirmation of completion. Before deleting a stored file, we check for other current uses; remaining access must still follow those uses’ permissions. The recovery period and restricted retention exceptions below continue to apply, separately from copies independently kept by recipients.

No new source/use permission, retention exception, model-training purpose or age rule is created. The implementation and live acceptance boundaries are documented in report.md.
