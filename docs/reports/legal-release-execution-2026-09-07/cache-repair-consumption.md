# Public-media cache contract — current correction

This replaces the preceding review-only caching direction. [Current execution report](report.md) and [handoff](deployment-handoff.md) state deployment limits.

| Authority | Delivery |
| --- | --- |
| Anonymous current access, including public user uploads and public Resource fallback | Public shared cache; 3,600 seconds versioned / 300 unversioned maximum at the edge; browser revalidation. |
| Access requiring a particular viewer | Private/no-store, including a logged-in fallback after anonymous denial. |
| Independent historical asset | Requires an unexpired actual public-display source/use review. No current unresolved cohort was approved. |
| Missing, revoked or failed authority | No bytes; private/no-store error. |

Authority is checked again before the origin response. A warm CDN hit does not execute origin authorization: durable purge, a 60-second refill drain, a second purge and live effective-rule verification are therefore necessary. Storage deletion uses committed fences shared with supported reference writers. Remaining current references preserve bytes without widening access. Failed/stale work cannot mark removal complete.

Production preparation is applied; writer cutover and matching code remain pending. Both shared image authority repairs passed real-parent checks. The 307 unresolved historical assets remain denied with local presentation fallbacks. The main runtime purge credential exists. Rule, request/response transform and Worker-route reads remain 403 with both available credentials. No live cache hit, timing, byte-reduction or warmed-variant revocation is claimed.

Cloudflare inspection/configuration is repository-agent work when scoped access becomes available; it is not assigned to another agent. Raw current/retired origins must close during the compatible route switch, before affected traffic reopens. Complete the live acceptance matrix in deployment-handoff.md.
