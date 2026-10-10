# C7 server — R3 retained, installation hold, reviewed R4 successor pending

**R3 assembly is accepted and remains the latest published candidate. Device installations are now held at coordinator-issued safe boundaries.** New acceptance blocker: **ANDROID-INBOX-LARGE-TEXT**. Android reports that actual system `fontScale 1.5` makes inbox filters unreachable, and that the affected CSS is unchanged in accepted client `eeaf3a88`.

This finding is recorded from the owner/coordinator relay. The server has not independently reproduced it; the injection supplies no raw evidence receipt or repaired source. It is an additional acceptance blocker, not a claim that R3 assembly failed or that its previously accepted source reviews are invalid.

| Preserved identity | Pin |
| --- | --- |
| Current candidate / revision | `1c07b7f12717f69f819e28ba425090dc850ded8e` / **3** |
| Accepted client C | `eeaf3a881d2396bfa2bdd883013bbe9853a83f58` |
| Combined frontend | `e4e12200ff5ff5e749cfc0c8106e9944877933b8` |
| Combined root | `4b00bf0ef4ef032a66a74d42327afdd25c18cb46` |
| R3 receipt publication | `b20ed8e23143e324b07477f5d392404bf259756c` |
| Main/live production retained | `b4642c052118e47f296f9373b494e0deb673d1ae` |

R3 is **not superseded**. No R4 source, frontend/root tree or ready receipt exists yet. No new installation is inferred from assembly acceptance; device leads retain responsibility for their actual safe boundaries and installation state.

The R3 `server-candidate.json`, source, report, evidence and historical R2 receipts remain unchanged. The former R3 coordinator handoff is archived byte-for-byte at `docs/mobile/product-readiness/c7-2026-10-08/history/coordinator-device-handoff-revision-3-publication.json`. This preserves its original publication state while allowing current control to reflect the later hold.

**Current installation authority is the later coordinator hold**, recorded in `docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json` and the updated `coordinator-device-handoff.json`. The original ready receipt records successful assembly; its earlier installation permission must not override this later instruction. The control record pins the preserved receipt hash and inventories the unchanged R3 evidence.

Android owns the isolated large-text repair. iMac will review its exact source. The server's next input is that exact repaired client and matching iMac PASS, relayed through the owner. Once supplied, the existing authorization is sufficient to assemble, validate and publish revision4 directly; there is no further readiness-only approval step.

R4 must preserve the combined backend/safety lineage, F-MW2 and exhausted-retry correction, applicable `savedSubmissionsLive.test.mjs` correction, legal bindings, native configuration and deployment guards. Fable remains excluded. Validation follows the actual changed scope; unchanged evidence carries by source equivalence. Publish exact R/C/revision4/root/combined frontend, source/runtime comparison, review reference and explicit R3 supersession. A documentation tip must not become the build source.

Fresh platform installation/preflight receipts and affected physical acceptance will still be required. The large-text correction needs actual affected-device acceptance; a source PASS alone will not close the physical finding. Determine the complete affected rerun scope from the repaired delta and review, without repeating unrelated valid cases. Preserve Photo312, video323/event1928 and other unaffected evidence without replay.

**Vercel access diagnosis and rollback verification are closed for this preparation stage**, accepted by the coordinator. Existing timestamped evidence remains valid within its scope. No authentication work, provider readback or rollback recheck was repeated for this update. A later authorized release's currency checks are separate from this closed preparation task.

Main and production remain held. Automatic deployments remain disabled. No collector, test send, deployment, migration, account/moderation action, independent phone action or repeated runtime validation was performed. This update only records and publishes coordination state. The unrelated audience-daily exception remains a separate operational item.

The server will wait for the reviewed successor; it will not poll for work, start speculative repairs or repeat validation to occupy the wait.
