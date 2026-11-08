# Round 2.2.7 final additions review

**CHANGES-REQUIRED: two worker findings, PS-SAFE-WORKER-770 and PS-FUNC-WORKER-771.**
The one-line call-island change is accepted on source and the supplied browser
fixture evidence, with the limits below.

Reviewed source `4aeb6b01abd412244bbc6005b896d36ccc77afd2`, freshly fetched from
`server/platform-sweep-227-r`, against release-source
`54b3f2682b84de02ed75f6e173a28b24e105e8c8`.
Task `imac-review-server`, execution `imac-mw883ncy-48i58`, 8 November 2026.
The scope is owner #2265 and the current coordinator note: product commits
`2785748f25a5823d6e6cc6c8d0a0e765dd55c9a6` (mapping .2) and
`4e4d2c906efcc3ad629aaf01ece095a7fb55db23` (island), plus documentation.
Earlier #2260 backend and #2215 native accepted results carry.

## P1 — 770: a certain refusal is lost when another frame errors

Locations: `embed-worker/safety_providers.py:339` (new whole-image
`visionUnanswered` conversion), `:299`–`:304` (touched parser), and
`embed-worker/media_assessment.py:200` (new completed/pass conversion).

For an animated image with two distinct frames, Vision can return
`adult=VERY_LIKELY` or `violence=VERY_LIKELY` for one frame and an error for the
other. `annotate` raises on the error and discards all successful answers; the
new rule then converts the entire image to completed/pass. It never evaluates
the refusing annotation. This violates the explicit rule that either certain
answer still refuses. It does not demonstrate a known-content or child-safety
matcher bypass; those are separate checks.

**I/offline reproduction:** the real adapter, mapping and assessment, with only
decoder and HTTP stubs, release in all **12** tested cases that actually return
a certain refusal: adult/violence, permanent RPC3/transient RPC13, mixed entries
in either order within one response, and an earlier successful batch followed
by an error. RPC3 can publish immediately; RPC13 publishes when attempts are
exhausted. Four certain-plus-clean/missing controls still refuse. Two .1 controls
hold instead of publishing. The supplied test for a refusal on another *object*
does not cover multiple frames of one image.

Required correction: preserve and evaluate returned annotations across mixed
results before applying the unchecked rule. A known refusal must dominate
another frame's failure. Add both response-order permutations, cross-batch
refusals and worker-path regressions. Keep earlier mappings and the specialist
boundaries intact.

## P2 — 771: malformed Vision errors escape the policy as exceptions

Locations: `embed-worker/safety_providers.py:301` and `:302`, reached through
the changed `screen` catch at `:339`.

A HTTP200 per-image entry with `error` as a string or list raises
`AttributeError` when the parser chains `.get`. An error object with
`code=[]` raises `TypeError` during set membership. Neither is a
`_ProviderFailure`, so no marked failed capability reaches the unchecked rule.

**I/offline reproduction:** all **three** malformed shapes throw; the intended
completed/pass with an unchecked marker is never returned. Existing tests
cover invalid JSON and missing responses, but not these shapes. The parser
predates this delta; it is a touched-surface gap in the new malformed-answer
policy, not a claim that this change introduced the parser expression.

Required correction: validate provider error objects/codes and represent malformed
answers as typed Vision failures, preserving bounded retries and any certain
refusal already returned. Do not broaden catches around Rora's own file reads or
known-content checks.

Both findings are in findings.json, linked to existing server item
PS-SAFE-WORKER-125. They require implementation, not an owner decision.

## Accepted parts and evidence

**C/source:** the default is sfw-2026-11-08.2; .1 and the launch mapping stay
resolvable. Missing/UNKNOWN dimensions publish with an unchecked marker unless
another known dimension refuses. The conversion targets only required
suitability.image results bearing the adapter's Vision failure marker. The
ordinary admission and per-URL paths both call it. Specialist capabilities,
video, unconfigured/auth-failed Vision and Rora's own decode/read/digest guards
are unchanged and remain closed. Logs use the existing logger and contain
counts/mapping/attempt, not media, credentials or matcher details.

**I/local fixtures:** `python3 -I .../proofs/run_worker_proofs.py --ci` passes
**8/8**, including media_policy **29/29** and unchecked_image **15/15**.
The independent reviewer probe records the 12 erroneous releases, six passing
controls and three exceptions above. All responses are mocks and all decoder
input is benign non-image stand-in bytes. No provider, real image, production
database, device or network interaction was used. Pillow-dependent suites were
not run on this host; Pillow is unavailable. No migration changed.

**C/legal:** only the rora_embed_worker.py source binding changes; its SHA-256
matches the actual source. The other **356** bindings and all non-binding fields
are unchanged. Actual artifact integrity passes **357/357** on the exact export;
activationAllowed=false; the four existing pre-activation issues remain.

## One-line call island (126)

The JSX now wraps the caller, phrase and three animated dots in a measured,
non-wrapping line. `fitCallLine` resets the font/scale, leaves fitting text
unchanged, then shrinks oversized text and dots together. The callback ref cleans
up its ResizeObserver, refits on box resize/font readiness, and remounts when
caller words or video state change. The poll, authorization, ring lifecycle,
swipe, explicit Answer and navigation behavior are unchanged. Neither island
file is bound; no binding update is missing.

**C/source + peer browser fixture:** the exact new fixture imports the real JSX
and CSS, stubs data/native seams and aborts external requests. Its committed
receipt reports **18** voice/video cases at **360/384/414px**, including two
30-character usernames, plus one resize refit, with **0 external requests**.
Every fit/no-wrap/no-ellipsis/no-clipping/no-static-dots assertion is true.
Short text retains the styled size and 4px dots. Long text becomes small as the
owner's instruction allows; this is not a new type-floor decision.

The old-source red receipt is a timeout looking for the new line element, not a
measured old-layout overflow assertion. The old two-line CSS is independently
clear from the source diff. Android should retire its superseded two-line fixture
as already requested.

A local fixture run would invoke esbuild. `check_go(client-build-check)` returned
**go=false**, because this review task permits only ios-build/ios-install.
That build and browser rerun were not attempted; no alternative action name was
used to bypass the gate. The source/peer fixture review is accepted, without a
new local browser or physical phone claim. Owner phone observations remain after
the approved release.

## Hosted CI

All **10/10 required hosted jobs pass** on exact4aeb6b01, with no exception.
Baseline run42514958741, Secret Scan42514958554 and Backend42514958556 are green;
the actual source evaluator returns **evaluateCi=true**. Backend job128835842925
passes **4825/4825** tests in310 files. Security job128835843324 runs all33 PG17
proof files and ciGate11/11. The Frontend job128835843596 includes freeze9813/9813,
a successful Vite build, bundle assertion and lint with0 errors (137 warnings).
Legal Artifact Integrity and Embed Worker Proofs are green. Public Schema
Exposure is the nonrequired skipped job. Evidence is captured in hosted-ci.json,
ci-gate.json and the filtered job logs.

CI cannot substitute for the two missing boundary cases above. The corrective
source and later release must each have all ten required jobs green; no prior
server-only exception applies here.

## Next action and preserved state

Server: correct 770 and 771 together and publish one new source with regression
evidence. Carry the accepted island and unchanged historical proofs. Android
incorporation/retirement of the old island fixture and coordinator re-assembly
follow the corrected review. No deployment, variable, policy-row update, migration
application or user email is authorized by this review.

Migration46/47 application and runtime verification remain owner-granted release
work. The release proposal must name mapping .2 and distinguish the active policy
pin read from any owner-approved policy update or hold release. Vision setup
failures and video remain held under the submitted scope; no expansion is inferred.
495 later-outcome extension and PS-FEAT-CALL-PUSH stay backlog. No physical
installation or owner acceptance is claimed; account28 and historical phone state
were untouched. Five inherited untracked paths are preserved.

MAIN UI TOUCHED: the reviewed incoming call island, approved by the owner's
8 November decision; no additional Main surface. Skills used: none. Reviewer
writes are reports/register/evidence only.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-4aeb6b01.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-4aeb6b01/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/findings.json
