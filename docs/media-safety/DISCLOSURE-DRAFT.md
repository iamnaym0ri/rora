# Disclosure correction draft (not approved, not published)

**Status: DRAFT for owner and counsel review.** Served legal text lives in `shared/legal/catalog.json` (current `privacy:2026-09-05:067c5d437baa43d7`, `terms:2026-03-12:0fd2e027afe65b6a`) and is hash-bound through `shared/legal/release.json`. Publishing must use the existing reviewed, versioned legal-release process. This draft changes no served text and no bound file. It is not legal advice.

## What is actually active (the basis for the text)

| Processing | Active at the coordinated release? | Today (before release) |
|---|---|---|
| Google Cloud Vision SafeSearch on images | **Yes**, on every surface in the coverage matrix: posts, Main DMs, Verse chat, and after this release also Verse DMs, Look Into, Channel Hub, profile/Verse profile pictures, boards, visuals and Resource images | Posts, Main DMs and Verse chat images only. Profiles, Verse DMs, Look Into, Channel Hub, boards and Resources are **not** screened |
| Google Cloud Video Intelligence explicit-content detection on videos | **Only once enabled and validated** (owner access pending). Until then, videos are held for human review | Not active; videos held for human review |
| Audio, PDF and text attachments | No automated screening; held for human review | Same in Main DMs; other surfaces vary |
| PhotoDNA, CSAI Match, Content Safety API | **No.** Interfaces exist; not activated; applications pending | No |
| Automatic reports to NCMEC | **No.** Reporting is a human-confirmed workflow | No |

## Proposed Privacy Policy changes (new version, via the legal-release process)

**"How We Use Information": add a bullet**
> Keep Rora safe: when you upload an image or video (including in direct messages and on your profile), we automatically check it for sexual or violent content before other people can see it. Some items are reviewed by our moderation team.

**"How We Share Information": add a bullet**
> Content-safety service providers: Google Cloud processes images (Cloud Vision SafeSearch) and videos (Cloud Video Intelligence) you upload so we can check them for sexual or violent content. Google receives the media bytes for analysis and returns a classification to Rora.

Counsel to confirm against the Google Cloud data processing terms in force for the project. Drop the video clause if Video Intelligence is not enabled at publication.

**"Data Retention": add**
> We keep the results of automated content-safety checks, and records of moderation decisions, for as long as needed to operate the service, handle appeals and meet legal obligations.

The exact periods depend on the owner-approved retention rules. `security_accountability` is 30 days today; `safety_case` has no approved rule.

**Future capabilities: publish only when each one is actually activated, not now**
> We may compare uploads with known child sexual abuse material using industry hash-matching services (Microsoft PhotoDNA, Google CSAI Match) and use Google's Content Safety API to help prioritise human review. Where the law requires it, we report child sexual abuse material to the National Center for Missing & Exploited Children (NCMEC) and preserve the reported material as the law requires.

## Proposed Terms change
Carry the SFW rule from the r5–r8 drafts into the next served Terms version:
> Explicit sexual material is not permitted on Rora at this time, including in direct messages. Labelling content as NSFW does not make it permitted.

## Corrections to the investigation's draft
- The investigation said Vision "screens every image today". That is incorrect: see the table above.
- The investigation's draft named Video Intelligence as active. It is not yet enabled.
- No statement here claims statutory compliance.
