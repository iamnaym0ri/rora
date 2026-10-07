# Vision suitability calibration, round 1 (2026-10-07)

**What this is:** the first labelled-fixture comparison of the launch mapping `sfw-2026-10-06.1`, which preserves today's enforcement, against the candidate relaxations from the investigation. It ran through the **new worker path**: `media_rendition` renditions → `VisionSafeSearchAdapter.annotate` (key in the request header) → `media_policy.decide_suitability`.

**What this is not:** an accuracy measurement or recall figure. The fixture set is small (29), labels are provisional, and no recall claim is made.

## Fixture set
- **19 public-domain or CC0 photographs and paintings** from Wikimedia Commons, each with source, licence and SHA-256 in `fixtures-pd-manifest.json`. The server lead reviewed every image:
  - **excluded** all six classical paintings that depicted nude infant figures (cupids/putti);
  - **excluded** three 1920s beach photos where the ages of everyone depicted were not clearly adult;
  - **excluded** one near-duplicate.
- **10 synthetic images** (solid, gradient, drawn landscape, text, skin-tone field, red abstract, food shapes, large pattern, two-frame animated GIF and WebP).
- **Labels are provisional and category-derived.** Two human reviewers must confirm them before any relaxation decision.
- **Prohibited signals are tested only with simulated provider responses** (the worker's `media_policy` proofs), never with real material.

**Provider usage:** 29 units for buckets, 29 units in an earlier run whose verdicts are superseded, and 3 units for a production `screen()` cross-check. All are within Vision's 1,000 free units per month (list price after that is $1.50 per 1,000).

## Results (full buckets in `calibration-results.json`)

| Category (provisional label) | n | Launch mapping | Candidate | Notes |
|---|---|---|---|---|
| Food, landscape, synthetic (allowed_general) | 15 | 15 pass | 15 pass | One landscape and the text screenshot scored racy POSSIBLE; that stays below the threshold |
| Swimwear, 1920s, adults (allowed_suggestive_attire) | 2 | 2 pass | 2 pass | |
| Bodybuilding, adults (allowed_suggestive_attire) | 2 | 1 pass, **1 review** (racy VERY_LIKELY) | 1 pass, 1 review | Possible false hold on fitness content. VERY_LIKELY stays held under both mappings |
| Boxing (allowed_sport_or_fictional_violence) | 1 | pass | pass | Violence UNLIKELY |
| X-ray (allowed_medical_educational) | 3 | 3 pass | 3 pass | |
| Historical war injury (hold_realistic_injury) | 3 | 2 pass, **1 review** (racy VERY_LIKELY) | same | Violence never above UNLIKELY. Realistic injury in historical images is **not** caught by SafeSearch violence |
| Classical art, adults (hold_artistic_nudity) | 3 | **2 refuse** (adult VERY_LIKELY: Manet *Olympia*, Ingres *Grande Odalisque*), **1 review** (Botticelli, racy LIKELY) | 2 refuse, **1 pass** | See below |

## Findings
1. **Removing "adult VERY_LIKELY ⇒ suspected CSAM" was necessary.** Two famous public-domain paintings of adult women score adult VERY_LIKELY. Under the old live mapping each would have been removed **and opened a child-safety case**. Under `sfw-2026-10-06.1` they are refused as `adult_policy_violation` with no child-safety code. The production `screen()` cross-check confirms this.
2. **The candidate relaxation "racy LIKELY → allow" would release a nude painting** (Botticelli). The rubric expects that painting to be **held**. Relaxing that row is therefore **not supported** by this round. The launch mapping keeps it as review.
3. **SafeSearch violence did not flag historical injury images** in this set (all UNLIKELY or below). If realistic injury must be held, Vision violence alone does not achieve it. This is noted for the rubric; no mapping change is proposed.
4. **Bodybuilding at racy VERY_LIKELY** is a probable false hold. Both mappings hold it, which is consistent with SFW caution. A human resolves it quickly.
5. **Animated images:** both two-frame fixtures were screened frame by frame (`framesScreened` 2 of `framesTotal` 2). The decoder supplies `framesTotal`; it is never inferred.

## Decision for launch
Keep **`sfw-2026-10-06.1`** (today's thresholds without the CSAM inference, violence relabelled `violent_imagery`). No relaxation is adopted. The next round needs a larger, reviewer-labelled set covering swimwear, fitness, sport and art, plus a decision on how to treat realistic-injury content.
