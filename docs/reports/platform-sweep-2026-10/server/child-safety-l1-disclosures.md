# CHILD-SAFETY-L1: disclosure drafts for D8 (privacy policy, Google Play Data safety, Apple App Privacy)

CHILD-SAFETY-L1 brief §8, drafted by the server role for the owner, who is the legal sign-off. The rule throughout is the brief's: **promise only what the code does.** Each claim is followed by the code it rests on. Bracketed text is a decision or fact the owner supplies.

These are **drafts, not published text.** None of them may go live before the L1 release is live: today's production does not run the check (PS-SAFE-API-001 is fixed-unverified on the branch).

**Review round 1** (iMac #1080; android #1076's corrections). This round:
- reconciles the facts with PS-SAFE-API-709 to 713: the check runs on the original file, recording is durable, alerts are retried and the hold is enforced in the database;
- separates optional collection from mandatory scanning;
- stops treating "IP address" as a Play data type, and the user agent as a device identifier.

## 1. What the code does (the facts the text may claim)

| Fact | Code |
|---|---|
| Every image and video uploaded anywhere in Rora is checked against known child sexual abuse material **before it is stored**, on the file **exactly as uploaded, before Rora processes it** (no re-encoding first). That covers posts, comments, profile pictures, banners and backgrounds, direct messages including Look Into, group avatars, Verse posts, covers, visuals, Resources, recipe media, and Channel Hub attachments | `shared/stagedMediaUpload.js` `stageUpload`, `verseArch/channelHub/attachments/attachmentService.js`, `shared/operatorMediaUpload.js` (inspect → check → decode); inventory in `child-safety-l1.md` §1, §12.1 |
| The check is Project Arachnid's **Arachnid Shield** (Canadian Centre for Child Protection). The file is sent to Arachnid Shield over HTTPS and a classification comes back. Rora does **not** use Shield's "submit for classification" endpoint | `mediaArch/knownContent/matchers/arachnidShield.js` (`POST /v1/media/` only) |
| Audio, PDF and text files are not sent | `mediaArch/knownContent/contract.js` `SCANNED_CLASSES` |
| If the check can't be completed, the upload is **not posted**; the uploader is asked to try again | `admissionStage.js` (hold = `media_upload_transient`) |
| On a match: the upload is refused; the original file is kept **encrypted**, with the uploader's account details, the IP address and the user-agent string of the upload, for **at least one year**, even if the account is deleted; the account is suspended; the case is reported to NCMEC by a person. If the evidence store or the database is briefly unavailable, the match is kept durably (encrypted, in a restricted database table when Storage is down) and finished later; the upload stays refused | `matchHandling.js` (durable record, recovery), migration 04 (the database fallback holds sealed ciphertext only, under the hold), migration 01 (`preserve_until` ≥ +1 year, no FK to the account; the purge and a database trigger refuse deleting a held account), `reporters/manualCyberTipline.js`; `child-safety-l1.md` §12.2, §12.6 |
| Images and videos attached to posts, comments and messages are separately scanned for nudity by **Google Cloud Vision SafeSearch** (a reduced copy is sent) | `moderationArch/moderationHooks.js` → `asyncMediaReview.js` → `embed-worker/safety_providers.py`. [Exact per-surface coverage is to be confirmed in D8: PS-SAFE-API-010/011] |
| Microsoft **PhotoDNA**: **not used.** It is a registered slot with no endpoint code | `matchers/photoDna.js` |

**Owner-supplied facts:**
- Arachnid's terms on retention of scanned media: UNKNOWN (owner supplies, from the Arachnid Shield agreement).
- Google Cloud Vision data use: covered by the existing Vision provider terms already in the privacy policy, if they are there [owner checks].

## 2. Privacy policy (draft section)

> **Safety checks on images and videos**
>
> To keep Rora free of child sexual abuse material, every image and video you upload, including those you send in direct messages, is checked before it is stored. The check compares the file with a database of known child sexual abuse material maintained by the Canadian Centre for Child Protection's Project Arachnid ("Arachnid Shield"). To do this we send the file to Arachnid Shield, which returns a result. [Arachnid's handling of the file: owner inserts from the Shield agreement.]
>
> Images and videos you post or send are also scanned for nudity by Google Cloud Vision, which receives a reduced copy. Rora does not allow nudity or sexual content.
>
> If a file matches known child sexual abuse material, it is not posted. We keep the file in encrypted form, together with information about the account and the upload (including the IP address and the app's user-agent string), for at least one year, as US law requires. We keep it even if the account is deleted. The account is suspended, and we report the matter to the National Center for Missing & Exploited Children (NCMEC) as US law (18 U.S.C. § 2258A) requires.
>
> The check is not optional: every image and video upload is checked. Whether you upload anything at all is your choice.
>
> If a check cannot be completed, the upload is not posted and you can try again.

[If PhotoDNA is approved later: add "and Microsoft PhotoDNA" only in the release that enables it.]

## 3. Google Play Data safety (field mapping draft)

| Form field | Answer for these flows | Basis |
|---|---|---|
| Data type: **Photos and videos** | Collected | Uploads |
| Shared? | [Owner decides with Play's definitions.] Arachnid Shield and Google Cloud Vision process the files on Rora's behalf as service providers; Play doesn't count transfers to service providers as "sharing". The NCMEC report is a legal disclosure, which Play also excludes from "sharing" | Play Data safety definitions (28 Oct 2026) |
| Purposes | App functionality; Fraud prevention, security and compliance | The check exists for compliance and safety |
| Optional? (Play: can the user choose whether this data is collected) | **Collection is optional:** a user chooses whether to upload. **Scanning is mandatory:** every upload is checked, with no opt-out. These are two different facts; don't merge them. [Owner aligns this with the existing Photos and videos row] | `stageUpload` (no bypass) |
| The IP address and user agent sealed on a match | **Neither is itself a Play data type.** The IP address is not a listed type. [Owner decides with Play's definitions whether the stored coarse /24 or /48 address is declared, for example as Approximate location, or covered elsewhere.] The user agent is **not automatically** a device identifier: "Device or other IDs" means identifiers such as Android ID or the advertising ID, and the upload stores none of them. [Owner decides whether any type applies.] Either way: collected only on a match, sealed, retained for at least one year | `evidenceSeal.js` sealed facts; `minimizeStoredAddress` |
| Encrypted in transit | Yes (HTTPS to Shield and Vision) | `arachnidShield.js` https only |
| Deletion request | Users can request deletion, **except** data under a legal hold (one year after a match) | `account_child_safety_hold_v1`, cleanup gate |

## 4. Apple App Privacy (nutrition label draft)

| Data type | Collected | Linked to user | Tracking | Purposes |
|---|---|---|---|---|
| Photos or Videos | Yes | Yes | No | App Functionality (Apple's definition includes "prevent fraud, implement security measures") |
| Other Data: IP address, user agent on a match | Yes (match only) | Yes | No | App Functionality (security, legal compliance). [Owner confirms the category. A user agent is not Apple's "Device ID" (an identifier such as the IDFA or IDFV), and the upload stores none] |

[Owner confirms against the existing label: Photos or Videos is likely already declared for posting. The new fact is the purpose and the third-party processing, which Apple's label covers under "collected".]

## 5. Coordination

- These drafts go to the D8 legal-consistency list (Part 2 §6 D8) and to the store-form mapping (android's Data safety row and imac's App Privacy row).
- The text must not be published before the L1 release is verified live. A policy that claims a check production doesn't run would break the brief's first rule.
