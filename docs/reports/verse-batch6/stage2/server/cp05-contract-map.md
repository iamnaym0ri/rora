# CP-05 contract map: resources, media, appearance, lifecycle (server, 26 Oct 2026; published in turn 25, updated in turns 26 to 28)

For android's client increment 3 (brief §3 CP-05). It covers every CP-05 register row that depends on the server: its contract, routes, fixtures, proof and state.
- Contracts are in `docs/reports/verse-batch6/contracts.md`.
- Fixtures are in `shared/contracts/verseCommandPanel/v1/fixtures/`. Each is a real handler's wire answer, and its `resultState` is checked against C6-S2-RS for every file (`verseB6S2Cp05Readiness`).
- Proof kinds: **I** (route or service over an in-memory double), **I-PG** (real handlers and models on a disposable postgres:17), **C** (code read).
- **Published:** the turn-26 server-source `e0854ff5` (contracts at `961b472f`, S2-20 to S2-22); android builds CP-05 on it.
- **Turn 27** (iMac #916) adds S2-23 at code commit **`7a50a15b`**. **Turn 28 publishes it** in the server-source answering CP03-FREEZE-06, together with the freeze reconciled with android `890ddcbc` (`daf34a5d`). Build the rest of the CP-05 round on that source.
- **Desk check of `890ddcbc` against S2-23:** findings CP05-RESOPS-CLIENT-01..04 (`cp-r2-turn28.md` §3).
- **What android should expect:** `resources.operation.committed` gains `links`, `changedScopes` and `outcome`, and there are 6 new fixtures.

## Server dependencies by register row

| Register ID | What the client needs | Contract | Routes | Fixtures | Server proof | State |
|---|---|---|---|---|---|---|
| **LG-ALL-design-01** (hero / background; O12, S16) · UX-ALL-design-01 | upload, the pending and refused states, the live image on the approved media path | C6-S2-POS (+ URL form S2-13), **C6-S2-DESIGN-VISUALS** | `GET`/`POST /verses/:id/design/visuals` (multipart `image`, `slot`) | `design.visuals.upload.pending`, `.read.checking`, `.read.live`, `.read.refused`, `.refused.permission`, `.refused.paused` | I-PG `verseB6S2DesignVisualUploadPgProof` 31/31 (upload → admission → worker → drainer → live; the search slot, and hero/background through the same handler) | **done**; fixtures new this turn |
| LG-ALL-design-02 (search image) | the same | the same | the same | the same | the same | done (turn 14) |
| **LG-ALL-design-03** (move a live image, L13) | position-only save | C6-S2-POS | `PATCH /verses/:id/design/visuals/position {slot, imagePosition, expectedUrl?}` | none (the contract table lists every answer) | I `verseB6S2CommandPanelSettings` 17/17; I-PG U9 (position plan with the projected URL; `409 VISUAL_SLOT_CHANGED`) | done |
| LG-ALL-design-04/05/06 (Studio, legacy customize, reset) | unchanged routes | (existing) | Design Studio; `PATCH /admin/config` `designProfile` | none | I-PG designStudio 10/10 and 8/8; admin-config route proof (design-05/06) | done |
| **LG-ALL-res-04** (upload, "Awaiting review"; O11) · UX-ALL-resources-03 | your own held uploads, typed review state | C6-S2-RES-PENDING | `POST /verses/:id/resources` (multipart); `GET …/resources` → `pendingMine`, `pendingMineState` | `resources.create.image.pending-review`, `.pdf.pending-review`, `resources.list.pending-mine`, `.pending-unavailable` | I; I-PG resource integrity | done |
| **LG-ALL-res-13** (managed images) · UX-ALL-resources-07 | never listed; generic edits refused | C6-S2-RES-MANAGED | list; `PATCH`/`archive`/`DELETE`/`links` → `409 RESOURCE_MANAGED_ELSEWHERE` | `resources.list.owner`, `resources.refused.managed`, `resources.not-found.work-gated` | I-PG resource integrity | done (CP-03) |
| LG-ALL-res-05 (visibility) | public → members refused truthfully | C6-S2-RES-NARROW | `PATCH …/resources/:id {visibility}` | `resources.refused.narrowing` | I-PG | done |
| **LG-ALL-res-01** (list, search, past 50) · UX-ALL-resources-01 | paging and search | C6-S2-RES-PAGING | `GET …/resources?limit&cursor&q&resource_type&visibility&status&includeArchived` | `resources.list.search-page` | I | done |
| **LG-ALL-res-08** (attach / detach, shelf refresh) | which shelves to refresh | C6-S2-RES-SCOPES | `POST …/links`, `DELETE …/links/:linkId`, create with a placement, pack import → `changedScopes` | `resources.create.partial` (create) | I | done |
| **LG-ALL-res-06 / -07** (archive vs remove) · UX-ALL-resources-04 | archive is reversible; remove deletes the bytes | **C6-S2-RES-LIFE** (new) | `POST …/archive`; restore = `PATCH …/resources/:id {status:"active"}`; `GET …?includeArchived=true`; `DELETE …` | `resources.archive.confirmed`, `resources.restore.confirmed`, `resources.list.archived` (new), `resources.delete.confirmed` | I-PG resource integrity P8 + **P8b (restore, new)** 55/55 | **prepared this turn** (restore existed; now contracted and proven) |
| **LG-ALL-res-10** (starter packs; O10) · UX-ALL-resources-05 | compatible packs only; the Verse Starter Kit is Channel Hub's (S2-21) | **C6-S2-PACKS** | `GET …/resource-packs`; `…/:slug/preview`; `POST …/:slug/import` | none (service-level contract) | `resourcePacksContract` 59/59 (incl. "every recipe keeps a compatible pack") | **source-fixed** (server) |
| LG-ALL-res-09 (report a resource) | the shared report intake | C6-S2-GOV-REPORTS | `POST …/moderation/reports {target_type:"resource"}` | `reports.create.member` | I-PG P9 | done |
| LG-ALL-res-02 / -03, LG-R-res-11 | detail, open, create link/text | (existing) | resource routes | `resources.create.text.confirmed` | I-PG P3/P7 | done |
| LG-S-res-12 (Showcase "Add a material") | client navigation only; the Materials shelf is `verse`/null | C6-S2-RES-SCOPES | as res-03 | none | none | client |
| **LG-ALL-SVC-01** (add-ons; O1) · UX-ALL-SVC-01 | offered only where the panel hosts them | **C6-S2-SVC-OFFER** (new) | `GET /verses/:id/services`; `POST …/:serviceKey/attach` (+ `pause`, `resume`, `detach` unchanged) | `services.list.showcase`, `services.attach.not-offered` (new) | I `verseB6S2Cp05Readiness`; I-PG `serviceBindingOutletPgProof` 17/17 | **prepared this turn** (server change: section-aware offer and attach gate) |
| **LG-ALL-LIFE-01** (archive / restore Verse; O6) · LG-ALL-AUD-04 (leave) · UX-ALL-LIFE-01/02 | the Danger zone with Restore; Leave with its window | **C6-S2-LIFE** | `POST /verses/:id/archive`, `POST /verses/:id/restore`, `GET /verses/archived`, `POST /rora/main/verses/leave` | `lifecycle.archive.confirmed`, `.archive.refused-permission`, `.archived.list`, `.restore.confirmed`, `.restore.unchanged`, `.leave.confirmed`, `.leave.refused-owner`, `.leave.already-left` (`code:"VERSE_ALREADY_LEFT"`, S2-21), all from postgres:17 | I-PG panel-writes L1–L7, A1–A9, LF 83/83 | **contracted, with fixtures** (routes unchanged; the Leave-again code is new) |
| **CP05-RECOVERY-01** (a lost answer on create, upload, remove, visual upload, Restore or Leave) | the read that settles each one; a key only where no read can | **C6-S2-RES-OPS** (S2-22) | `POST …/resources` + `Idempotency-Key`; `GET …/resources/operations/:operationId`; the other writes settle with their existing reads (table in the contract) | `resources.create.replayed`, `.create.idempotency-conflict`, `.create.legacy-key`, `resources.operation.committed`, `.operation.not-found`, `resources.delete.replayed` | I-PG resource integrity **P11 + P12** (74/74); fixtures 29/29; `verseB6S2ResourceOpsRecovery` 17/17 | **server source-fixed**: S2-22, and S2-23 for the iMac #916 boundaries. Migration #5 is written, amended and proven, not applied. Client: CP05-RECOVERY-CLIENT-01 |
| LG-ALL-LIFE-02 (Exit + unsaved guard) | none | none | none | none | none | client |
| C6-S2-RFAV / C6-S2-RNOTES (S2-R-FAV, S2-R-NOTES; adopted once) | curator favourites saveable; screened notes | C6-S2-RFAV, C6-S2-RNOTES | `PUT …/reader/curator/favourites`, `PATCH …/reader/curator/me`; `PUT …/reader/notes` (`422 content_refused`) | none | I-PG Reader curator 6/6; I | done |

## What android does in the CP-05 round (server-facing)

1. **Packs (C6-S2-PACKS):**
   - show the list as answered (compatible only);
   - remove the "Switch to Library only to import anyway" hint (finding **CP05-PACKS-COPY-01**);
   - don't say "no packs" when `withheldIncompatible > 0` and the list is empty;
   - after an import, refresh `changedScopes`.
2. **Add-ons (C6-S2-SVC-OFFER):**
   - host each add-on in its `panelSection`;
   - Showcase offers the moderation add-on in its Moderation section;
   - on `409 SERVICE_NOT_OFFERED`, say it isn't available in this Verse.
3. **Library items (C6-S2-RES-LIFE):**
   - add an archived view (`includeArchived=true`) with Restore;
   - "Remove from library" copy says the file is deleted and can't be restored.
4. **Danger zone (C6-S2-LIFE, O6):**
   - Archive and **Restore** in the panel;
   - Leave states the window from `canRejoinBefore`;
   - an owner never sees Leave.
5. **Appearance (O12):**
   - pending and refused states come from `GET …/design/visuals` `pending.<slot>`;
   - position goes through `PATCH …/position` with `expectedUrl`.
6. **Reader:** adopt C6-S2-RFAV and C6-S2-RNOTES once (a `422 content_refused` on a note is that note's refusal).
7. **Recovery (C6-S2-RES-OPS; finding CP05-RECOVERY-CLIENT-01, P2 for completion):**
   - **create and upload** (`verseResourcesCore`): set `Idempotency-Key` explicitly (a UUID journaled with the draft before the first send). The axios interceptor's automatic multipart key is per `FormData` object, so a rebuilt form is a new operation. On `uncertain`, read `GET …/resources/operations/:key` first, then:
     - `committed` → settled;
     - `not_found` → resend the same key and payload (a file only while its bytes are held);
     - `committed_removed` → settled as removed.
     - Never send a new key for the same draft;
   - **remove and archive:** settle with the detail read; a resend is a replay;
   - **Restore** (the lifecycle page's `check()` settles only archive): settle with `GET /verses/archived` or resend; a repeat is `changed:false`;
   - **Leave's uncertain branch** must not block: resend the same body. `VERSE_ALREADY_LEFT` means it was left.
   - **S2-23 (iMac #916):**
     - settle from the replay's or the read's `outcome`: `partially_applied` with `notApplied:["requested_placement_attached"]` means saved but not placed (offer Place again), and `unknown[]` with `links:null` means check again;
     - a `403 FORBIDDEN` from the read means stop;
     - `503 MEDIA_ADMISSION_UNAVAILABLE` with `details.held` means stored and held: resend the same upload later, or remove it;
     - `admission:{state:"not_queued"}` on the read means the same;
     - `503 MEDIA_ADMISSION_STATE_UNAVAILABLE` means read again later;
     - `outcome.recovered:["media_check_queued"]` with `pending:true` means it is awaiting its check.

## Desk check of the CP-05 adapters (turn 26, client `6992502c`, product `727e5d6c`)

Against this map. **Pass, except CP05-RECOVERY-CLIENT-01 above:**
- packs: `withheldIncompatible` is used; only the "Library only" mode label remains, and the import hint is gone;
- add-ons: hosted per `panelSection`, and `SERVICE_NOT_OFFERED` is handled;
- `pendingMineState`;
- `changedScopes` refresh;
- `includeArchived` with Restore;
- `expectedUrl` / `VISUAL_SLOT_CHANGED`;
- `content_refused`;
- `favouriteWorkIds`;
- `VERSE_ALREADY_LEFT`.

The freeze is reconciled with this client (CP03-FREEZE-05, 9813/9813). Phase 6 reads the owner-gated Danger zone (CP05-PHASE6-01). Report: `stage2/server/cp-r2-turn26.md`.

## CP-04 rows given their D links in this source (android's proof table, `3c2f9194`)

| Rows | New disposable-database proof (I-PG route, postgres:17) |
|---|---|
| LG-C-members-12 approve / decline / withdraw; CP04-GRANTS-UNAVAILABLE-01 exact read | panel-writes **X0–X11**: request; duplicate pending (409); moderator refused at each step with no write; owner approval through `approve_channel_access_request_v1` (request approved, grant active, one audit row); a replayed approval; exact read active then revoked; withdrawal (kept as history) and its repeat (404, row unchanged); re-request declined; the decline replayed; approving a declined request 404 |
| LG-ALL-mod-01, LG-R-mod-06, LG-S-mod-07 (Verse-target report from a Reader and a Showcase Verse) | panel-writes **V1–V3** for each recipe: 201, the row reads back `target_type:"verse"`; the duplicate; a non-member refused with no write |

The database half of approve and revoke was already proven at function level by Stage 1's `verseB6ChannelGrants.pgproof.mjs` (G3, G4).

## Open server items (not blocking CP-05's start)

| ID | What | Proposed |
|---|---|---|
| ~~SR-PACK-GENERIC-01~~ | **fixed (S2-21):** the kit is Channel Hub's | none |
| SR-ORPHAN-VIS-01 | A replaced creation visual's earlier row stays stored and, being managed, can't be removed from the library | a Design-side cleanup (later; not in the CP-05 gate) |
| ~~SR-LIFE-CODE-01~~ | **fixed (S2-21):** `code:"VERSE_ALREADY_LEFT"` | none |
| SR-ROLES-CAS-01 | the roles revision (S2-19) | CP-04 round (shipped in `8952c651`) |

Fixtures not captured, with the contracts complete:
- C6-S2-POS answers;
- C6-S2-RFAV / -RNOTES;
- C6-S2-PACKS;
- the links half of C6-S2-RES-SCOPES.

They can be captured on request.
