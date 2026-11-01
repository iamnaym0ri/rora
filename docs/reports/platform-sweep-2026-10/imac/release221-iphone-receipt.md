# Release 2.2.1 iPhone installation and smoke — 1 November 2026

**Installed and scoped smoke completed.** Execution `imac-mvycm9up-iz6au`
is bound to `e298456f4e6fdee3d46066e6f6bc922e0e666d42`. One ordinary signed
in-place install, one private generated-image post, released/rendered and
removed. R3C-4 Settings copy and applicable policy notices were checked.
The initial cleanup timeout was resolved after the owner explicitly said
“retry cleanup” in this same turn. No repeated install or upload.

## Source and installation — C/I/P2

- Inputs: release-source #1686, owner backend-live #1687, deploy-verified #1689,
  standing phones-available #1395. All eight supplied artifact hashes match.
  Remote commits were fetched; the release identity is not a local branch guess.
- Entire `rora-frontend` tree equals client
  `9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`; native equals
  `35b27392b4df3f7147fbccf2111988492968991c`.
- Reused the ordinary, development-signed parity artifact. No rebuild or
  repackaging. ZIP SHA256:
  `13c01515f2b35364b62dbd3c4d2148f4a00c4d54736152fa99f705c722f40730`.
  All 188 ZIP entries equal the saved App, strict code signing verifies,
  and all 154 installed local web assets match the signed receipt.
- `check_go(ios-build)` and `check_go(ios-install)` both returned go. One
  in-place install at 21:37:03.146762Z host time succeeded. No second install.
  Installed bundle: `83C5C09C-7893-42E4-B2CC-F3439421B2A5/App.app`.
- Debug 1.0.0(1), iPhone family only, Xcode 26.3 / SDK 26.2; normal site origin;
  SIWA and Declared Age Range entitlements. Fifteen privacy types, including
  PhoneNumber. This is not a distribution archive or store upload.
- Prior source review #1684 on this exact release and accepted 2.2 parity
  facets carry. No new source review or backend verification is claimed here.

## Preservation — I, backed by native screen reads

Fresh preinstall read: account 28, `/me` 200, Main Feed, Wi-Fi visible, no prompt.
All six journal rows and push hashes were exact after installation. The
coordinator-authorized 722 draft was restored normally in the composer, with
its caption and Only me visibility; its missing attachment was reselected.
Successful publication consumed **only** `draft:aesthetic:1:1:new`.

Intermediate read at 21:45:37.454Z device time: account 28, `/me` 200; all five other
full journal rows and push hashes exact, no new journal row. Counts: one draft,
three failed actions, one original 717 mutation. Working storage equals durable
storage, hash `a834ed0b15328b3c3d6bbbcdce72b7e2d6ff3daccc842cfcadbf436f54bb0757`.
This was the intermediate stop state. The owner's same-turn cleanup retry
preserved those five rows again, removed the test post, and completed the
remaining reads. See `final-preservation.json` and `preservation-comparison.json`
for the final 21:54:47.000Z Feed/account28/no-dialog checkpoint. A later
read at21:55:15.400Z found no loading or timeout. WDA and both forwards are
stopped. No networking, account, text-size or VoiceOver setting was changed.

## One generated image post — P2/I

Account 28 / persona 1 / existing Aesthetic Verse 1, **Only me**. Reused the
authorized test draft caption `[sweep-test] iPhone R2.1 20261101`; one newly
generated 148×148 teal/orange PNG, 432 bytes, SHA256
`cd6fd4facf24a30c9624170503d5a36e13b31c09d5f779d815528d43752d29b7`.
File selection used Inspector setup through the ordinary NativeFileInput
boundary, so this is **not native picker proof**. Post was a native tap, once.

| Event | Clock / timestamp | Result |
|---|---|---|
| File selection | Device 21:39:28.293Z | One attachment; restored private draft |
| Create request sent | Host 21:40:03.006341Z | One POST, no transport resend |
| Response | Host 21:40:04.703642Z | 200, post 3494; elapsed **1.697301 seconds** |
| In-review notice visible | Device 21:40:05.563Z | Sender sees review state |
| First released read | Device 21:40:49.268Z | Full/visible, admission released, private |
| Image and caption observed | Device 21:42:02.151Z | Image rendered 148×148 in own profile viewer |

IDs are distinct: post **3494**; media entry
`bb26136f-5c68-42b3-b777-e7f471dbf8c9`; media object
`aa345c0a-8046-4640-bbaf-25c8a207de91`. A separate upload ID is not exposed by
the create/detail response. Stored media digest is
`ba8e180c50e72e0f549add7e90b223d4e4c3969d67c36c9f4fe6b8d6797a5f10`.

Only the request interval above uses one clock and measures the request itself.
The observations include human navigation gaps; no exact scan duration or
recipient-screen latency is claimed. `admission.since` equals original
`heldAt`, not a release-decision timestamp. Historical `moderationGate.hold`
remains in metadata; the current projection explicitly says released/full.

## Cleanup and owner-authorized retry

The profile viewer has no removal controls (previously recorded). At device
21:44:32.890Z, Inspector set the existing same-origin Post Focus route for this
exact owned post: `/verse/aesthetics/feed/item?postId=3494`. This entry is
**I/setup**, not native navigation proof. The underlying screen subsequently
showed Media unavailable / Could not load this post and the timeout dialog.
Action-sheet and Remove target lookups sent **zero native cleanup inputs**;
there was no DELETE and no reversal. A fresh screenshot established the prompt.
No Try again, Close or other control was pressed after discovering it.

The cleanup error’s exact request duration and server cause are unknown. Passive
network capture was scoped to each Inspector helper lifetime and does not
contain that failing request. A mistaken diagnostic GET to the nonexistent
`/verses/aesthetic/posts/3494` returned 404 earlier; the correct canonical
`/verses/aesthetic/posts/get?...` returned the released post. That diagnostic
404 is **not** deletion evidence. No server outage or lost publication is inferred.

The owner then explicitly instructed **“retry cleanup”** in this turn, before
any relay handoff. A fresh read at device21:48:59.847 confirmed account28/me200,
no dialog and the same five journal rows. The exact owned PostFocus3494 loaded
successfully on that retry. Native **Post actions → Remove post → Remove**
confirmed deletion once. DELETE `/verses/aesthetic/posts/3494` returned200;
`network.jsonl` records the host timestamps. At device21:50:01.266, canonical
post detail returned404 and own persona1 post list returned200,33rows with
zero3494 IDs and zero exact-caption matches. **Reversal complete.**

The earlier nonexistent-route404 remains unrelated to this final canonical
absence proof. No second create or deletion was attempted. Initial transient
read timeout cause remains unknown; it did not recur on the authorized retry.

## Settings, notices and limits — P2/I

Native Settings → Privacy shows the R3C-4 paragraph, including “Verse one-to-one
direct messages check this setting on every send.” It fits the414-point viewport
with outer scroll0. No selector or setting was changed. The previously recorded
`verses.favouriteVerses` lowercase-key rejection banner persists, outside this
changed-copy facet; no fix or new cause is claimed.

Native Settings → Legal → Open Privacy shows safety-checks-interim,
release-2-interim and backups-interim. The Upcoming privacy r9 reader shows its
applicable backups-interim section and “Not in effect.” Current-only interim
sections are not injected into that future document. Native navigation and
screenshots plus Inspector text/geometry are recorded separately. No consent,
Apple ID login, account switch or call was performed.

722's successful-create/restored-draft facet and reversal are observed.
Durable uncertain-outcome recovery and safe Retry remain separate open source
concerns; this successful send is not their proof. 726 is unchanged,
fixed-unverified; no Hub mutation was part of this task. PS-3.01, PS-3.11 and
PS-3.26 remain in progress, with this release's iPhone install/upload facet
complete. No whole-batch closure or owner acceptance is claimed.

## Evidence and boundaries

Evidence is in `evidence/release221/`: input/source identity, signed artifact,
install receipt, 154 asset hashes, preservation checkpoints and comparison,
generated fixture, upload/publish markers, publication projection, prompt image,
sanitized network records and `receipt.json`. Raw unrelated screen captures and
raw native target logs stay private under `.b6-builds/platform-sweep-release221/`;
the committed native-input receipt records their hashes and action counts.

No product edits, Main UI changes, production administrative write, deployment,
environment change, migration, account switch, call or user email. Ordinary
authorized test-post creation and automatic feed/read activity are recorded in
the social ledger. MAIN UI TOUCHED: none authored.
Skill used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release221-iphone-receipt.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release221/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
