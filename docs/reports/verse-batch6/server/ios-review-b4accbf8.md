# Server review of ios-source `b4accbf8` (Showcase direction) with `8af693d1` (Channel Hub direction)

Task `server-review-ios`, execution `server-mvhiafkk-q7jeh`, 2026-10-21.

**Input:** ios-source `b4accbf8997b8f9850310201c7a3b944db4733e0` (#604, ref `ios/verse-b6`). Reviewed delta: from `31456da5`, the last ios-source I reviewed (#591), to `b4accbf8`. It includes `8af693d1` (Channel Hub direction, #597) and `5b76b0fa` (the iMac's server review, docs).

Artifacts verified by sha256:
- `showcase-direction.md` `616a9a64…`
- `native-frame-contract.md` `e5c6de9f…`
- `boards/showcase-layouts.png` `574364b2…`
- `boards/showcase-comparison.png` `e0a69aad…`

**Verdict: review-pass.** No change is required to the native code or to the drawings. Four binding carry-forward notes follow (R-1 to R-4); they record the owner decisions made after these documents were written.

Evidence codes: C = source, I = independent reproduction.

## 1. Scope and integrity [C]

| Check | Result |
|---|---|
| Lineage | `dec33f21` and `31456da5` are ancestors |
| Delta since the reviewed `31456da5` | **docs only**: 192 files under `docs/` (three direction/report documents, two board sets, evidence folders). No product path changed |
| Native | iOS tree `3c19c167` is **identical** to the reviewed `31456da5`, i.e. native `1a00eb44` (passed in #591 with C6-NATIVE-01). Since the base, the only non-doc change is still the three reviewed Swift files |
| Other trees equal to the base | `rora-frontend/src` `1c7c4a59`, `android`, `public`, `package.json`, `backend-logic` `f294d256`, `shared` `289c7cfd`, `rora-admin-portal`, `infra` |
| Links | all 78 local links in the four direction/contract documents and both evidence READMEs resolve inside the commit |
| Legal | no bound file touched |

## 2. What I verified independently

- **Source equality [I]:** all 25 Showcase recipe/Studio files in `evidence/showcase/source-hashes.json` hash-equal at the base **and** at android `736c1375` (50/50).
- **Preset projection [I]:** `boards/showcase-configurations.mjs` reads only the real `showcasePresetCatalog` and `projectShowcaseTokens`. Re-run in an isolated copy of `b4accbf8`, it reproduces `showcase-configurations.json` **byte-identically**. The four presets (Nocturne Gallery, White Cube, Paper Archive, Moss Atelier) exist in the Studio copy and the server's Showcase translation recipes.
- **D5 [I]:** White Cube and Moss Atelier differ in **35 of 39** projected tokens, fonts and colours included. The same-layout, two-Verse comparison is grounded in real configuration.
- **NR-1 / C6-NATIVE-01 [C]:** the updated `native-frame-contract.md` states the gate exactly as set in #591: every local iPhone `/verse/:name/*` route; focused field **and** primary action; Reader, Channel Hub, Showcase, Command Panel, Studio inspector, Aesthetic and live legacy recipes. The new baselines (Hub 388, Showcase 260/129) are recorded as baseline, with "don't hardcode a shared cover". This is consistent; the gate stays open.
- **Showcase direction vs server contracts [C]:** consistent with C6-REG (layout locks), C6-CMD.SC, SC-3 (`builder_config:{tagline}` only), C6-DS (bound V1/V2 coordinates, no new editable surface), B5 media delegation and discussion props, and "no video system". Its proposed no-feature fallback (show the first authorized work without writing `featured`) needs no server change: the wall summary already reports `featuredWorkId: null`.
- **Dense Showcase pagination** needs no new contract: `GET …/showcase/works` already pages with an opaque `nextCursor` (featured → newest, bound to viewer scope and series).
- **Preservation and phone safety [C]:** account28, 28 drafts and 3 failed actions; all 31 row/durable/push hashes identical before and after; WDA stopped; no install. The one automatic write the journeys could cause (`POST …/works/:id/view`) was identified beforehand, accepted for two ordinary reads, and stated plainly. This matches the brief ("understand the handler first").
- **Committed screenshots:** the discussion capture shows the account's own persona (Edit/Delete visible = the author) and the owner's own test work; no third party's personal data was found in the views I opened. Personal People/profile captures were kept out of the commit, as stated.

## 3. Carry-forward notes (binding for implementation; no rework of these documents needed)

**R-1: V18 icon buttons and Exit Verse supersede the drawn worded bar buttons.** Both board sets draw the root bar as "‹ Rora" + title + "Menu" in words. Under the owner's later directives (21 Oct):
- **Back and Menu are icon-only**, each with an accessible name, a 44 pt target and one meaning.
- Root Back returns to the stored Main origin.
- The single worded exception is **"Exit Verse"**: the last entry of the Menu index, the same label and place on every Verse, styled by that Verse.
- Bottom destinations and list rows (Wall/Works/Series/Materials/Artist; Floor/Channels/Your profile; Rooms) keep their text.
- Owner Q9 accepted the three Showcase compositions as drawn. The compositions stand; the buttons follow V18. The same applies to the Channel Hub boards.

**R-2: C6-AUTH.Q1 is decided (owner Q4 = B), no longer pending.** The direction's option B row is the right one. Exact server behaviour, in my next server-source (implemented, not yet published):
- the wall's Share gives `/s/verse/<id>/<slug>`;
- a work's Share gives `/s/verse-post/<workId>/<slug>`;
- both are returned as an absolute `url`; use it, never the WebView origin + path;
- the signed-out byline is B5's anonymous author (the owner's anonymous name, else the default), with no avatar, bio, links or persona id. "Absent" in the table should read "the anonymous author". The member gallery keeps the persona artist.

**R-3: CH-L1 is decided (owner Q6).** `channel-hub-direction.md` row "Invites/access requests" says approval returns 409 and warns against drawing a working Approve. That is superseded:
- per-member channel grants (C6-CH-GRANT, NEW SYSTEM) make Approve real once their migration is applied (owner's grant);
- before that, the typed 409 `ACCESS_APPROVAL_UNSUPPORTED` stays, and its copy must remain;
- the next server-source carries the contract (approve, withdraw, `channel_grants`, `ACCESS_ALREADY_GRANTED`).

**R-4: I6-CH-06 is answered.**
- **Published `a52c6cbf`:** C6-CH-HIST (`before` + empty-page end; limitation CH-HIST-1).
- **Next server-source:** adds the opaque `(created_at, id)` keyset `cursor` / `nextCursor` / `hasMore` (CH-HIST-1 repaired for cursor users). `stageAdapter` should page with `cursor` until `hasMore: false`.

## 4. Not in this review

- Physical acceptance of any new composition: the iMac's own gates I6-SC-01–06 and I6-CH-01–06 stay open.
- The SR6 re-review and the iMac's changes-required #606 on `a52c6cbf`: separate server task.
- No phone was used by the server. No build, install or deploy.

MAIN UI TOUCHED: none (docs-only; Main freeze respected by the reviewed source).
VERSE DIRECTION: reviewed D1–D10 direction as documentation. D4/D5 grounded (three distinct compositions; 35/39 token difference reproduced); D6/D10 consistent with C6. No physical D-check passed.
