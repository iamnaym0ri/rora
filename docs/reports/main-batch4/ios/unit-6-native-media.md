# MAIN-B4 iPhone unit 6 — Look Into work media

2026-10-16 · `imac-continue-after-source` · execution `imac-mvaszyf1-ch3rq`

**Reproduced on installed R12:** Caser's Makimaa discussion has a generic icon and text, with no actual work image. The exact target is **account 28 / Verse 195 / Showcase / work 1943 / `work:1943` / instance `v:195`**. Its authorized work response has an image descriptor, but that historical URL also fails to decode on the native Showcase work page. Adding the Look Into image renderer alone would still leave this fixture broken.

This is evidence and source analysis, not an implementation, candidate clearance, owner acceptance, or `ios-complete` declaration. Android owns the shared renderer and server owns the media projection/authority. No runtime file, native setting, backend, schema, build, installation or deployment changed.

## Binding and method

- Exact input fetched from origin: [`0f5dcf68bdade33fd6af723b69c52f285e0a6342`](https://github.com/iamnaym0ri/rora/commit/0f5dcf68bdade33fd6af723b69c52f285e0a6342), relay #96. All four supplied artifact hashes match; pins are in the verifier and evidence.
- Worktree started clean at `9d73fa0e610b6e0efd49c3588695ca2d3db74887`, branch `ios/main-batch4`. Its runtime trees remain equal to R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`. The intervening commit contains the independent Share-avatar backend review and is preserved.
- iPhone 11, iOS 27.0 (24A437), UDID `00008030-000C4D5C346B402E`, USB; WebDriverAgent 16.15.0 XCTest native input under exclusive `iphone hold --owner imac-managed`.
- Device was unlocked, Rora foreground, no owner interaction observed. Account `/me` returned 28/200 before and after. Installed entry remains `index-CJbl8o7d.js`; full installed-byte binding is carried from the R12 receipt, not freshly rehashed here.
- Native taps/swipe and screenshots are device evidence. The DOM/React snapshots, explicit GETs and `img.decode()` checks use **read-only Web Inspector**, not simulated touch. No JavaScript input, focus or navigation was used.
- Forty recorded commands, eight sanitized surface states, one raw accessibility tree kept private, eleven private PNGs. All commands returned exit 0. The capture names containing “preview” were initial labels: the observed destinations below correct them.

Evidence: [sanitized observations](unit-6-native-media/evidence.json), [command receipts](unit-6-native-media/actions.jsonl), [verification receipt](unit-6-native-media/verification.json), [offline verifier](unit-6-native-media/verify-evidence.py). Raw results, accessibility tree and PNGs remain in the ignored `private/`/result paths because they contain existing conversations and identity details. Published hashes establish the recorded bindings; they do not let another reviewer independently reproduce those private pixels or response bodies.

## Native observations and exact read chain

1. Main Feed initially showed its existing service-read error. Native Messages tap, then Look Into tap, loaded the available groups. The mounted group `v:195` contained one native work target, `work:1943`, title Makimaa. Its capability `canMarkRead=false` means opening this native discussion skips the Main read-marker write. No Aesthetic DM or Channel Hub target was opened.
2. Native list swipe brought Caser into view. Native row tap opened its dropdown; tapping the Makimaa child opened the discussion. Target and returned conversation both retained Verse195/work1943. Four loaded comment/reply rows were present. The header measured 394×92.5625 points and contained one SVG, **zero image/video elements**. The native screenshot shows “digital · 2006”, Makimaa and its statement, with the generic Showcase icon.
3. Bounded credentialed `GET /verses/195/showcase/works/1943` from the existing phone session returned **200** and work ID1943. The response includes `image.kind=legacy_public`, `showcase.coverResourceId=null`, and one `resourceIds` entry. That entry is not evidence of a cover image; the native work shows a text Studio Material. Do not substitute an arbitrary linked Resource as the preview.
4. The returned image source is on historical host `tsghhaohnxlbdsrawsbc.supabase.co`, bucket `rora-media`, original object path `verse/self_verse/posts/28/1783030431990-dc9ac71b-0e97-4c18-ad77-13c79b7f0c27.png`. This is a response descriptor, not a newly manufactured URL. The sanitized evidence records its source hash and path.
5. A separate bounded `GET /verses/195/showcase/works/1943/image` returned **404**, an 80-byte JSON response. This is the **Resource-cover route**, which requires a valid coverResourceId. For this null-cover legacy work, that 404 is consistent with its source contract; it does not prove that the original image bytes are absent or that content access should be relaxed. No full image byte/decode success is claimed for this endpoint.
6. The native information icon opened **Conversation details**, not Verse preview. It was closed. “Enter Verse” opened `/verse/caser/feed?work=1943`, the native work detail. That page visibly shows a broken picture. Its actual `img` retained the same historical descriptor, `complete=true`, natural dimensions 0×0, and `img.decode()` rejected. `data-media-state=ready` merely reflected the direct URL path, not successful image decoding.
7. The work's existing persona avatar is a separate, functioning path: discussion author subaccount270 appears on all four loaded rows, each mounted avatar has natural dimensions736×736. The native work's avatar blob images also decode successfully. This is owner-persona coverage for this Showcase fixture, **not** proof of the remaining Reader authors, Main friends, or Verse-preview author requirements.
8. Command Panel → Exit Verse returned to the same Makimaa conversation. Native Back returned to the list, then Feed. Feed loaded existing content by the final settled capture; no error retry was manually invoked. Final visual height896/offset0/root scroll0, no keyboard/editable focus, no dialogs, no inert residue, no settled inspector diagnostic keys. Device lock released.

The probes do not establish why the old storage host fails, whether the original object still exists in current storage, or whether a correctly minted gateway URL will decode. That requires server-side original-object resolution and an authorized byte check. No hostname replacement, private storage access, minted reference, membership manufacture or production correction was attempted.

### Navigation side effects and preservation limits

The exploratory “Enter Verse” tap reached the work detail rather than the preview/info surface originally intended. This distinction matters: `MessagesSection` calls existing entry telemetry, and `useShowcaseRuntime` automatically calls the work `/view` endpoint when a detail opens. No direct write probe was made, and no Send/Post/Save/Like/Report/Share control was activated, but **this sequence must not be described as proving zero server writes**. A later performance-entry list was empty and is not a complete network log. Authorized work GETs before/after returned `viewCount=1`; whether the automatic view request was deduplicated or failed was not established. No rollback or replay was attempted. Future avatar-preview work should enter the actual Main Verse preview through its own control.

Fresh journal checks at10:17:00 and10:24:31 UTC found all **24 existing draft/reply values unchanged**, including the nonempty ordinary Aesthetic draft. The entire recovery journal and push/installation/binding hashes match; durable IndexedDB matches working storage at both boundaries; zero pending actions/mutations/unknown row types at both boundaries. These are local preservation observations, not a database-write audit. No text was entered; Command Panel briefly focused its empty search on opening and Exit dismissed it. Session/signing/app installation remained untouched.

## Source diagnosis for the shared owners

The following source bindings are to R12; actual response/DOM observations above stand separately. Hashes for each inspected runtime file are included in evidence.

| Stage | Existing behavior | Required follow-up |
| --- | --- | --- |
| `backend-logic/roraArch/services/lookIntoCommunicationService.js:253` | Canonical native discussion read proves work authority, then target projection includes statement/medium/year/series or Reader excerpt/topic/sourceLabel. No work image descriptor is included, despite candidate rows selecting media. | Server and Android agree a safe, bounded preview contract or use an existing canonical detail read. Keep exact Verse/work scope and moderation/access handling. |
| `rora-frontend/src/main/messages/lib/lookIntoCommunication.js:138` | Loads the native `/discussion` route, not the work detail. Returns comments, self identity, capabilities and root pagination. | A renderer cannot infer the actual image from this result. Avoid repeated heavy work fetches/decodes during discussion polling. |
| `rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx:16` | `NativeSurfaceHeader` renders icon/text only. Protected image imports elsewhere serve message attachments, not this header. | Add the compact actual preview above discussion, retain basic info and a usable body. Support authorized unavailable/non-image treatment. |
| `backend-logic/verseArch/recipes/showcaseRuntimeService.js:521` | `projectWorkImage` emits raw `legacyMediaUrl(row)` for a public legacy work; Resource covers get a work-authorized gate path. | Trace the historical descriptor through the existing media resolver with original object identity and visibility preserved. A null cover is not permission to use any linked resource or make private media public. |
| `showcaseRuntimeService.js:947`, `showcaseRoutes.js:225` | Work image byte route re-proves work authority and requires a cover Resource. | Do not make the client try this route indiscriminately for every descriptor kind. Its expected legacy404 is distinct from “work not found”. |
| `rora-frontend/src/blocks/features/showcase/showcaseImage.js:30`, `showcaseMedia.js:7` | Legacy absolute source passes through. | Reuse a server-authorized resolved descriptor; no blind hostname substitution. |
| `rora-frontend/src/platform/useProtectedMedia.js:26`, `ProtectedImage.jsx:35` | Non-API sources take the direct ready path. An underlying `<img>` decode failure alone does not change the hook into error state. | Ensure the new preview gives truthful unavailable treatment for actual decode errors as well as fetch/authorization failures. |

No speculative WKWebView change is indicated by this unit: the header has no media element, and the work's descriptor is demonstrably unresolved. Existing Section1 native containment decisions remain separate.

## Verification and ledger contribution

The local verifier checks all raw command hashes and the sanitized evidence, canonical IDs, header absence, actual image failure, preservation hashes, cleanup, input artifact pins and unchanged runtime trees. Published mode repeats source/pin/summary consistency checks without the private artifacts. It resolves runtime files from the pinned Git objects, so it does not require another role's current backend worktree to equal R12.

Commands run with the relay Node22.23.3 binary:

- `node backend-logic/tests/showcaseDiscussionContract.mjs`: **14/14 PASS**, [output](unit-6-native-media/showcase-contract.txt). Source contract checks, not a live mutation test.
- `node backend-logic/tests/lookIntoCommunicationContract.mjs`: **PASS**, [output](unit-6-native-media/look-into-contract.txt). Existing pure identity/contract assertions; no database or phone send.
- `python3 docs/reports/main-batch4/ios/unit-6-native-media/verify-evidence.py`: **PASS**, 40 receipts/eight states/11 private PNG hashes/24 draft values/four input artifacts.
- Same verifier with `--published`: **PASS** for published evidence consistency only.

| Ledger ID | Contribution | Status left open |
| --- | --- | --- |
| B4-09.3 | Exact owner fixture reproduced through native Look Into navigation; header icon/text only. | Shared preview implementation, independent review and installed candidate observation. |
| B4-09.4 | Exact canonical identity maintained; work GET200; legacy descriptor supplied; Resource-only media GET404; actual native work image decode fails. | Original-object availability, authorized resolved bytes, unavailable/non-image behavior, corrected compact rendering. |
| B4-05.4/.6 | Caser native persona270 avatar displays/decodes independently of broken work media. | Other Reader personas, Share protected-friend decode, Verse preview author, isolated denial/error cases. This is not closure of those requirements. |

Android owns the live ledger; this report is the iMac contribution. Server should review this exact evidence publication and carry the work-media issue into its Batch4 preview/media unit. Android should consume the exact fixture and keep safe read/preview failures distinct from discussion failures. No arbitrary cover backfill or alteration of the owner's work is needed for this investigation.

Remaining iMac work includes the actual Verse preview → book/info avatar path, other Reader avatar observations, assigned evidence-review corrections, native adaptation assessment, exact candidate reviews, corrected-build device observations and eventual combined-R delivery. Context-only server review notices #75/#88/#98 remain unresolved in their assigned correction tasks; no independent PASS on those older evidence units is asserted here.
