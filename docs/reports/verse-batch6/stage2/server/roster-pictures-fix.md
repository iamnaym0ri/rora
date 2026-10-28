# Member pictures missing in older Verses: diagnosis and fix

28 Oct 2026, laptop coordinator. The owner asked why profile pictures don't show in the Command Panel's People in some Verses (Another Lay and others), and asked to check every Verse.

**Status:**
- **Fixed in source, not deployed:** commit `87ede232` on `server/verse-b6-s2-pfp`, on top of R2 `f02d252d` plus R2's docs commits (`46926ccf`).
- **Deploy:** waits for the owner's grant to the server session (`C:\Users\Joshua\rora-coordinator\b6s2\server-grant-roster-pictures.md`).
- **No client change and no data change.** The phones need no new build for this fix.

## Cause

It is stored data the members route never corrected.

- **The stored values.** Verse profiles created before Storage went private store their picture as a direct Storage URL (`…supabase.co/storage/v1/object/public/rora-media/…`). That URL no longer loads. Newer profiles store the Media Gateway URL (`api.rorasocial.com/media/v1/o/…`), which loads.
- **The other routes.** Every other route that sends a profile picture to a browser projects it on the way out:
  - Verse entry's own profile: `projectMediaDeep(subAcc)`;
  - Main pictures: `resolveProfilePicture`.

  This projection turns a Storage URL into the Gateway URL for the same object.
- **The roster.** `listVerseMembershipsForRail` (`backend-logic/verseArch/verseModel.js`) feeds two places:
  - `GET /verses/:id/members`, behind People and Members in the Command Panel;
  - the Channel Hub member rail in the entry payload (`verse.members`).

  It returned `profiledata.pfp` exactly as stored. The client then fell back to the default picture when the image failed (round 1).
- **Why the client can't fix it.** A Gateway URL carries a server signature (`<key>.<signature>.<ext>`), so it cannot be built on the client.

Your own row looked right, because it uses the entry route's projected profile.

## Every Verse on the A16 (account 30, 18 Verses, read-only)

What `GET /verses/:id/members` returned, and whether each picture loaded in the app's WebView (`new Image()`, the way the panel draws it). Query strings were never read out.

| Verse | Broken (direct Storage URL) | Old Pinterest default | No picture | Loads |
|---|---|---|---|---|
| Another Lay #211 | missMakim4 (owner), hack3r | | | |
| anShow #215 | missMakim4, hack3r | | | |
| arch #190 | missMakim4, hack3r | | | |
| caser #195 | missMakim4, hack3r | | | |
| chatC #151 | missMakim4, hack3r | | createTester | |
| MyArchive #183 | missMakim4, hack3r | | | |
| shower #214 | missMakim4, hack3r | | | |
| Food Medicine #216 | lucy (owner), missMakim4 | Cole | | hack3r |
| Quiet Machines #228 | missMakim4 | | H. Nakagawa (owner) | hack3r |
| SecV #153 | missMakim4 (owner) | | | hack3r |
| Aesthetics Verse #1 | iamnaym0ri, mr.jj, rora.Aesthetic, Lucia8081 | 17 members | 8 members | |
| Rora verse #140 | | | missMakim4, mr.jj | |
| BroadR, Artwork, HANGOUT, just chilling, MY HANGOUT SPOT, MY LIBLARY | | | | all |

That is 22 broken pictures in 11 Verses.

**The old Pinterest default.** 17 members (16 in Aesthetics Verse, plus Cole in Food Medicine) still store the retired default from `i.pinimg.com`. It loads, but it is not Rora's default picture, and every view of it is a request to Pinterest. Main already maps it to the local default (`resolveProfilePicture`); the roster didn't.

**Gateway check, by object key.**
- **missMakim4 and hack3r: 17 of the 22.** Their broken Storage URLs name exactly the objects the Gateway already serves for them in HANGOUT and Artwork:
  - `legacy/users/1/pfp/1769403669880-…`;
  - `legacy/users/3/pfp/1769403666935-…`.

  These rows will load after the fix.
- **Five rows name objects the Gateway hasn't served on this account yet:**
  - lucy and Lucia8081: `users/67/pfp/…`;
  - iamnaym0ri and mr.jj: `legacy/verse_sub_accounts/{1,12}/pfp/…`;
  - rora.Aesthetic: `verse/aesthetics/profile/22/pfp/…`.

  If an object is gone, the Gateway refuses it and the client draws the default, as now.

## Fix (`87ede232`)

**`listVerseMembershipsForRail`** now returns each picture as a browser value, through a new `rosterMediaUrl`:
- a Resource descriptor becomes the authenticated rendition gate (`projectStoredProfileMediaForCompatibility`, as the entry rail already did);
- a URL goes through `resolveProfilePicture`, so a Storage URL becomes the Gateway URL;
- the retired Pinterest default becomes `null`, so the client draws Rora's default;
- an absent or unsafe value stays `null`, as before;
- banners take the same path without a default.

**Unchanged:**
- no stored row is rewritten;
- no migration, environment variable or route shape changes;
- the field names and types are as before.

**Legal binding.** `shared/legal/release.json` now carries `verseModel.js`'s new sha256 `c7faee38…`. It was checked against the committed blob, not the Windows working copy. `checkLegalRelease` reports 349 bindings, `activationAllowed=false` and only the 4 inherited issues.

## Checks

- **New test.** `tests/verseMemberRosterMedia.test.mjs` passes 1/1, covering:
  - a Storage URL becomes a Gateway URL, for both the avatar and the banner;
  - a Gateway URL is kept;
  - the retired default becomes `null`;
  - absent stays `null`;
  - a descriptor becomes the rendition gate;
  - `javascript:` becomes `null`.
- **Existing suites, all passing:**
  - `mainBatch5R2MemberRail.test.mjs`: 4/4, the same as on R2. It needs a dummy `SUPABASE_URL`, as `package.json` already provides for similar suites;
  - `verseB6S2Governance.test.mjs`;
  - `verseB6Q10ProfileMediaRefusal.test.mjs`: 3/3;
  - `channelHubProfileProjection.mjs`: 52/52;
  - `channelHubProfileContractParity.mjs`: 20/20;
  - `channelHubProfileAdversarial.mjs`: 41/41, the same output as R2.
- **Not run:**
  - `commandPanelPhase4.contract.mjs` and `channelHubProfileModelContract.mjs` need the live Supabase environment;
  - its roster case only checks statuses, which this change does not touch.

## After the deploy

The laptop re-runs the same read-only probe on the A16 over all 18 Verses, then opens People in Another Lay. Expected:
- missMakim4's and hack3r's 17 rows load;
- the 17 Pinterest defaults show Rora's default;
- the other five rows are reported as they come back.

The iPhone port of Command Panel UX rounds 1 and 2 follows, as the owner ordered. It is a client-only change and is not affected by this fix.
