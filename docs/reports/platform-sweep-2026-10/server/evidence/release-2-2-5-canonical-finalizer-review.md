# R2.2.5 canonical finalizer — pre-fix audit and owner stop

Owner direction: 6 November 2026, prepare a narrow migration 42 only after explaining the three canonical Verses and checking their data. Preserve every canonical guard. Stop if personal data is present. No production application, pin move, deployment or manual deletion retry is authorized.

**STOPPED before product edits or migration authoring.** The layout documents are non-personal test content, but the canonical records/history contain the departing person's account reference. There is also a second, independently established guard conflict after the observed VL018. A finalizer-only change cannot truthfully pass the required complete-purge regression while the current erasure manifest and all canonical guards remain unchanged.

## What the three Verses are

“Canonical” is a configuration-storage authority, not an official/system Verse designation. The current configuration is in `verse_configs.config`, with versioned history and guarded writers. Its old `verses.builder_config` is frozen; VL018 enforces that freeze. These are non-predefined, discarded outreach drafts:

| Test Verse name | Recipe | Created (23 September 2026 UTC) | Current state |
| --- | --- | --- | --- |
| A2a check Reader dyx8 | editorial_journal.reader | 21:19:57 | discarded |
| A2a check Showcase dyx8 | gallery_showcase.showcase_wall | 21:20:12 | discarded |
| A2a check Channel Hub dyx8 | chat_community.channel_hub | 21:20:25 | discarded |

All three live outreach records say `operator_discarded`; each creator is also the current Verse owner. Their exact name pattern and recipe trio match `backend-logic/scripts/lib/outreachVerification.mjs:25–67`. That harness builds one draft per recipe through the authenticated operator's normal API and then discards it. `backend-logic/scripts/verifyOutreachDraft.mjs:24` documents that lifecycle. This explains why the test account owns them: outreach drafts are ordinary invite-only Verses owned by their creator, and discard closes them rather than removing ownership or configuration. This inference is supported by the matching fixtures and live draft relationships; the historical private run file was not accessed.

**Production ownership count:** **5 accounts** own at least one canonical Verse across all statuses; **4 accounts** own at least one active canonical Verse. There are **69 canonical Verses** total. This includes the departing test owner and its three discarded drafts. No account identifiers or handles were output.

## Data check and second blocker

The audit opened the subject's sealed address in memory through the existing protected-field codec, compared it alongside the handle, name, typed account/persona references and owned-media references, and emitted no identity or address. The three frozen builders, canonical JSON documents, compiled payloads and governance fields have **0 detected subject identity matches**, **0 URL leaves**, and **0 owned-media references**. Their descriptions are generic outreach-fixture scenarios (writing circle, coastal photography group, hobby chat rooms), their names are the test labels above, and the media fields are empty or named gradients. This is a scoped content inspection, not a claim that all canonical configurations in production are non-personal.

The relational identity fields are a separate finding:

| Location | Subject-linked rows | Existing erasure behavior |
| --- | ---: | --- |
| `verse_configs.updated_by` | 3 | No account FK; not classified in the current deletion manifest |
| `verse_config_revisions.actor_id` | 6 | Manifest says PURGE; append-only guard rejects DELETE |
| `verse_events.actor_id` | 6 | Manifest says PURGE; append-only guard rejects DELETE |
| `verse_outreach_drafts.created_by_user_id` | 3 | No account FK; not classified in the current deletion manifest |

These are account references identifying who created/changed the configuration; their values were not printed. The absence of personal text in the configuration JSON does not remove these references.

The current observed failure is **VL018** in `finalize_deleted_owner_verses`. If the finalizer merely preserves the frozen builder and detaches ownership, the purge proceeds to its manifest loop. `backend-logic/roraArch/contracts/accountDeletion.js:44–45` directs deletion of the six revision and six event rows. Both live append-only triggers are enabled and call `variant_config_reject_mutation()`. Its live body exactly matches the unconditional July definition at `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql:298`; it raises **VL099** for UPDATE or DELETE. Therefore **VL099 is the predicted next failure**, established from live row counts, the manifest and the actual guard definition. It has not been induced or observed in a production retry by this session.

Guard body SHA-256: `5f61bfd504504074a28107f45487eccc5395131f178b81f2b2d15adb80fdfaa6`. The finalizer's live September body remains `991a18df48e08e4b79e04a20e7abee16db8db1b2c2a3cea6493826a5fe4fa522`.

A complete repair needs an explicit disposition for these identifying configuration/history references. Silently retaining them would contradict the manifest; deleting or anonymising the history is forbidden by the unchanged canonical guards. No exception, bypass, claim/review edit or retention permission is inferred. This is the owner's conditional stop point, not a ready migration 42.

## Implementation and verification status

- No migration 42 or rollback authored; no hashes or candidate head exist.
- No product, workflow, public legal text or legal binding changed.
- No disposable migration proof or new CI run started, since implementation stopped at the required data check. No successful complete-purge proof is claimed.
- Branch remains `server/platform-sweep-225-del-r` at `9f9cb21075d0e6c768a476b542d782cb301e5328`. No commit or push in this pass. Existing uncommitted release receipts are preserved.
- Production access was SELECT-only in REPEATABLE READ / READ ONLY transactions, rolled back. No migration, deploy, variable change, pin move, deletion retry or social action. Existing production services remain untouched.

Evidence: [content audit](release-2-2-5-application/diagnosis/canonical-erasure-audit.json), [metadata/guard audit](release-2-2-5-application/diagnosis/canonical-metadata-audit.json), and [earlier finalizer count proof](release-2-2-5-application/diagnosis/canonical-purge-counts.json). The content-audit helper is `release-2-2-5-application/tools/audit-canonical-erasure.mjs`; initial local import-path/output-volume corrections made no production writes.

## Proposed release alignment after a reviewed correction

This is a proposal only; it does not supersede the owner's exact-head deployment grant.

If the eventual correction is **SQL-only**, the least redeploying is to treat the new approved head H as the release/schema receipt while retaining byte-identical runtime deployments at `9f9cb210`: API `e6efdd99-d657-484a-927c-5e439236bea9`, worker `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb`, and web `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU`. After explicit approval, migration application and all remaining release checks, prod-pin could fast-forward from `77f4db66` to H. The receipt would state the truth: release/schema H, API `deployedSha=9f9cb210`, worker source `9f9cb210`, web `gitSource.sha=9f9cb210`, with exact runtime tree equivalence proven. That split requires the owner's explicit acceptance; no metadata would be relabelled or variable changed to pretend the deployed builds came from H.

If one exact SHA must appear in both API `deployedSha` and web `gitSource.sha`, an API and web redeploy from H are required despite runtime equivalence. The worker can remain at 9f9cb210 only if the owner accepts that exception too. Recheck the guarded deploy and branch-trigger rules on the reviewed head before proposing actual operations. No source-alignment choice is executed in this pass.
