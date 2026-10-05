# Main closure S2.A — reviewed post decisions

Scope: the October 5 Main brief in the owner's `rora/docs/parking.md`. This worktree's older September parking file was not used as the assignment. Worktree `/home/iamnaym0ri/projects/rora-p8b-main-moderation`, starting commit `dd9b2c04`. Parent integrates and owns production application/deployment and portal build outputs. This helper made no production mutation, deployment or push.

The Clear/Restore race was real. Queue detail fetched source and moderation independently; Clear and Restore later wrote visibility without identifying the content reviewed. Classification locked the source but did not compare it with the displayed version. Appeal overturn delegated to the unversioned restore. Batch Clear also bypassed a reviewed detail. Seed asset approval could release the independently moderated promoted post.

## Implemented contract

Post queue detail and post appeal detail add `reviewVersion`, a SHA-256 opaque identifier from one database statement snapshot containing the displayed source and moderation state. The source includes text, caption, media, all metadata (including recipe prose and enforced classification), visibility, author/Verse identity, timestamps and display tags. The moderation state includes decision, actor, assignment, reasons and timestamps. Counters are not themselves included. A counter writer that also changes the source timestamp can conservatively cause a reload conflict.

`POST /actions/clear`, `/actions/restore`, `/actions/classify`, and post appeal overturn require `expectedReviewVersion`. Batch post Clear requires that field on each item. Missing/invalid versions return HTTP **428** `review_precondition_required`; a changed snapshot returns **409** `review_conflict`, with instructions to reload and review. Batch responses preserve their existing per-item result shape and add `code`/`status` for failures. Ordinary app/mobile request contracts and other moderation subject contracts are unchanged.

`decide_reviewed_post_v1` locks source post then moderation state, matching the edit gate and worker lock order, and compares the actual locked state. It checks the active moderator/session and enforces Restore's existing hierarchy from the locked decision author. Clear and batch Clear apply the same hierarchy when they would release a human removal/quarantine/hide: an action alias cannot bypass Restore authority. Clearing an automatic pending-review hold keeps the existing moderator permission. Appeal overturn also locks and validates the appeal and resolves it in the same transaction. Existing appeal authority has no separate assignment-based rule: mods may overturn only their own decision; admins/Root have the broader appeal permission, subject to Restore hierarchy. A changed decision author or queue assignment invalidates the snapshot.

The decision, moderation event and privilege audit commit together. Audits record the reviewed and resulting version, actual actor/session, action and minimized note; they contain no source text or media copy. Clear records the actor as well as the existing human-clear marker, so older automated baselines cannot overwrite it. The edit gate removes the old approval when content needs a new hold. Classification preserves its existing authority and media-fence behavior.

A lost-response retry succeeds without a second decision only for the same actor, action, reviewed version and minimized request, while the complete resulting snapshot is unchanged. Any later edit, removal, classification or assignment makes the retry conflict. Appeal retries additionally require the same completed appeal decision. Classification retries re-run its existing media-fence completion work.

The generic repository can no longer release a post through an unversioned visible update or Restore. Seed approvals retain their seed behavior, but do not release an existing held promoted post: that post requires its own current detail review. Fresh promotion inserts retain their automatic clean baseline; duplicate/raced automatic insertion cannot overwrite a held state. Restrictive seed actions still propagate.

The portal sends the version already displayed; it never fetches a fresh token silently before applying an old click. It provides an explicit **Reload content** action, shows the complete metadata snapshot in both content and appeal detail, directs queue post approval to full detail, and refuses bulk post approval without individual review. Other subject bulk actions remain available.

## Verification

All database fixtures are synthetic in a clone of the October 5 configuration-only current-schema restore. New migration applied twice, exact legacy writer definition restored by rollback, then migration reapplied. Actual privileged routes run behind their real session/CSRF middleware over real PostgREST using the backend runtime service role.

| Evidence | Result |
|---|---|
| `reviewedPostDecisions.pgproof.mjs` | 19/19: missing version; stale text/media/metadata/classification; current approval, exact retry, changed retry; Clear/batch/Restore hierarchy; atomic appeal; real denied public access and function grants; audit failure rollback |
| Deterministic lock interleavings in that proof | Edit before approval; approval before edit; removal before approval; approval before removal; decision-author/assignment change before appeal approval all preserve the newer restriction |
| Actual worker assessment in that proof | Provider verdict deliberately delayed until reviewed Clear commits; worker detects changed snapshot and discards the verdict |
| `publicationGateEdits.pgproof.mjs --current-schema` | 31/31 existing handler/model/gate/worker/read/byte-authority cases, now using the actual reviewed RPC for human approval fixtures |
| Node classification/private-media/authority/hold/enqueue/report-automation tests | 33/33 |
| Vitest `publicationGateEdits.test.mjs` | 16/16 on this worktree; metadata helper separately extends this suite |
| Portal build/browser interaction | Parent-owned integration check, not claimed here |
| Live moderator route | Parent-owned controlled fixture check, not claimed here |

The `--current-schema` regression option reads the restored current definitions rather than overwriting them with the October 3 pre-fix baseline. Historical apply/rollback mode remains available for its original template. Synthetic worker/transport warnings are expected in that proof because it deliberately substitutes providers, upload storage and the remote worker wake boundary; all 31 scenario assertions executed.

One initial unit invocation accidentally included a Vitest file under Node's test runner; it failed during setup and was rerun under Vitest. One expanded seed fixture initially used `active` instead of the actual eligible seed status `processed`; the corrected behavioral case passes. Neither setup failure is counted as evidence.

## Migration and rollout

Migration: `backend-logic/scripts/sql/TRACK_B_2026-10-05_reviewed_post_decisions.sql`; matching `.rollback.sql`. Adds three functions, replaces the legacy classification function with a fail-closed precondition error, adds no table/column, changes no existing rows and changes no table grants/RLS. The new read/decision RPCs are executable only by `service_role`; the hash helper is private. The former writer's signature is retained for rollback compatibility.

Parent must apply the rehearsed migration and deploy the matching scoped backend/portal in its authorized server rollout, outside a phone window. During the brief migration-before-code interval legacy classification calls refuse rather than apply an unreviewed decision. The existing Clear/Restore code requires the new backend to gain the protection; migration alone does not claim to fix those routes. An older cached portal receives 428 until refreshed. No mobile adaptation is required. Roll back backend/portal together with the matching SQL only if needed; rollback deliberately restores the old unversioned writer and its prior risk. Existing content/classifications/audits remain intact.

Evidence directory: `docs/reports/phase8b-main-closure-moderation-2026-10-05-evidence/`. Production receipt, integrated build, deployed source and live checks belong in the parent's single server Main-closure report.

## Integrated source recheck

After the parent merged privacy, metadata and moderation, both requested suites passed against application source `38944cbefe12254100f31132e0b3bfb1d63fc75f` in `/home/iamnaym0ri/projects/rora-p8b-main`: **19/19** reviewed decisions and **31/31** publication/edit regressions. The reviewed proof imported the integrated backend and invoked its integrated Python worker. The publication proof ran directly from that integrated checkout, including the new recipe-prose source-revision implementation. No parent application file was edited by this check.

The clones were `modreview_integrated_38944` and `gate_integrated_38944`, created from the existing current-schema state; each applied the reviewed-decision migration. These tests exercise no new Showcase RPC behavior; the parent separately owns the rehearsal applying both the recipe and review migrations. `main_closure_deploy` was untouched. New receipts are `integrated-reviewed-post-proof.json` and `integrated-edit-gate-regression.json` beside the earlier evidence. The latter's complete synthetic run output is `integrated-edit-gate-run.txt`.
