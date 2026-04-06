I need a targeted Phase 8.5 fix pass on Rora’s user-created Verse system.

This is NOT a new feature sprint.
This is a focused blocker-resolution + retest pass.

You must fix the real remaining blockers from the latest Phase 8 report, update the moderation model to match the new product doctrine, rerun the affected tests, and write a new completion report into `agent_docs`.

Read this whole brief before touching anything.

==================================================
0. SOURCE OF TRUTH
==================================================

Use these existing artifacts as source-of-truth context:

1. Phase 8 hardening report
- doc_key: `phase_8_report`

2. Phase 8 handoff brief
- user-provided handoff summary already states the heavy work is complete and that Phase 8 surfaced the remaining launch blockers

3. Current operator/product doctrine:
- user-created verses are meant to feel genuinely owned by the creator
- Rora is the silent orchestrator, not the moral owner of the space
- Rora should NOT moderate user-built verse content by default
- if a verse owner wants Rora moderation assistance inside their verse, that should be an explicit governance option in the owner control panel
- Rora still reserves a minimal non-optional platform floor for platform safety / illegal abuse / system-risk issues
- public-facing verse metadata and public discovery surfaces may still require a platform floor, but internal verse content moderation should be owner-controlled

This change in moderation philosophy must shape your fixes and your retest expectations.

==================================================
1. WHAT THE LAST REPORT SAID
==================================================

The current Phase 8 report says:

- 50 PASS
- 1 PARTIAL
- 3 BLOCKED
- 3 FAIL

Main launch blockers called out explicitly:
- `I1` multi-member invite exhaustion under light load
- `C2` predefined join semantics mismatch
- `D1` and `D2` moderation rejection not provable live because prod config lacked an active blocklist term
- `J4` browser/UI failure recovery not fully verified
- secondary predefined routing exactness concern in `C4`
- additional non-verse warnings exist but are not the main blocker stack

You are fixing and revalidating the blocker stack, not wandering into unrelated cleanup unless necessary for the blocker path.

==================================================
2. TARGET OUTCOMES
==================================================

By the end of this pass I want:

A. Multi-member invite consumption to be trustworthy
B. Predefined verse joins to follow the intended model cleanly
C. Moderation behavior to match the new owner-sovereignty doctrine
D. The previously failing/blocked tests to be rerun honestly
E. A new completion report in `agent_docs`

Do not fake a green report.
If something still fails, say so directly.

==================================================
3. THE MODERATION MODEL YOU MUST IMPLEMENT
==================================================

This is critical.

You must update the moderation model for USER-CREATED VERSES to match the product doctrine.

### 3.1 Non-negotiable distinction
Separate:
1. PLATFORM FLOOR ENFORCEMENT
2. OWNER-CONTROLLED COMMUNITY MODERATION

### 3.2 Platform floor enforcement
Rora may still enforce a minimal floor for:
- illegal content / platform-risk abuse / obvious spam/scam/system abuse
- anything that threatens platform integrity or legal/platform safety
- public-facing metadata surfaces if needed for public discovery / invite previews

This floor is NOT optional.

### 3.3 Owner-controlled moderation
Inside user-created verses, content moderation of ordinary user-generated verse content should NOT be on by default unless the owner has chosen it.

Meaning:
- do NOT assume Rora automatically filters/removes internal verse content in user-created verses by default
- owner should have a governance option that determines whether Rora moderation assistance is enabled for their verse content
- if owner has not enabled moderation assistance, internal verse content should not be auto-blocked by normal community-guidelines moderation paths
- if owner enables moderation assistance, then the existing moderation pipeline can apply according to the configured mode

### 3.4 Public-facing verse identity / invite preview
Be careful here:
- verse name/tagline/description/slug/hero shown on public invite preview or public listing can still be subject to platform-floor checks
- do NOT let this become “anything goes on public surfaces”
- but do not accidentally reintroduce broad mandatory moderation of all internal verse content

### 3.5 Admin/control panel requirement
If not already present, add or complete the minimum owner governance setting necessary to reflect this doctrine.
Keep it narrow.
Do NOT build a giant moderation product.

Minimum acceptable version:
- a boolean or small enum in verse governance/admin config expressing whether Rora moderation assistance is enabled for that user-created verse’s internal community content
- owner-editable from the verse owner control panel or its backing admin config flow
- safe default chosen deliberately and documented in your report

If this is already partially present in governance JSON, wire it properly rather than inventing a parallel system.

==================================================
4. FIX SCOPE — EXACT THINGS TO ADDRESS
==================================================

### FIX A — `I1` multi-member invite exhaustion
The report says shared invites with `max_uses=10` exhausted early under light multi-user load.
This is a hard blocker.

Your task:
- trace invite use accounting end to end
- identify exactly why use_count/max_uses are being consumed too early or incorrectly
- fix the logic
- verify against:
- sequential multi-user joins
- near-simultaneous joins
- existing `max_uses=1` race handling so you do not break `I2`

Do not just patch symptoms.
Explain root cause in the report.

### FIX B — `C2` predefined join semantics
The report says predefined joins created membership rows when the intended model expected predefined behavior not to use user-created verse-instance membership semantics in that way.

Your task:
- trace predefined join path
- make predefined verses and user-created verses obey intentionally different semantics where intended
- ensure the boundary is clean and explicit:
- predefined verses continue using their legacy/expected model
- user-created verses use instance membership model
- recheck related predefined behavior such as `C4`

Do not rely on accidental owner_user_id null behavior alone if `is_predefined` is already the clearer discriminator.

### FIX C — moderation doctrine alignment
Update the moderation path to match Section 3 above.

You must inspect all moderation entry points touched during verse creation, invite preview/public-facing identity, admin update, and internal verse content flows.

Your task:
- identify which moderation checks are platform-floor/public-surface appropriate
- identify which moderation checks are currently overreaching into user-sovereign verse content
- update them so user-created verse internal moderation is owner-governed, not globally forced by default
- preserve platform-floor enforcement where necessary
- document exact behavior boundaries in the report

### FIX D — retestable moderation negative path
The previous report could not validate `D1`/`D2` because the live production config lacked an active blocklist term.
You need a safe, explicit way to validate the negative path honestly.

Your task:
- find the cleanest, least dangerous way to make blocked moderation behavior testable
- this may involve:
- a temporary controlled test term in a non-user-facing moderation config path
- a narrow environment/test-mode branch if and only if it does not pollute production semantics
- or another robust testable mechanism
- do NOT leave moderation rejection “probably wired”
- make it provable
- remove or safely isolate any temporary test-only path if needed after validation

### FIX E — `J4` browser/UI failure recovery signoff
The prior report could not fully validate browser recovery due automation unreliability.

Your task:
- do the best reliable validation possible in the current environment
- if browser automation is still flaky, provide a precise manual QA checklist and execute as much as possible
- specifically validate browser/UI recovery for:
- failed create
- failed join
- failed owner config update
- user must not be stranded in broken UI state
- retries must remain possible
- if full automation is not possible, do not fake PASS; use PARTIAL only with clear evidence

### FIX F — related regression checks if touched
If your fixes touch these areas, rerun and confirm:
- `C4`
- `G1` / `G2`
- `I2`
- any invite preview or owner panel consistency behavior
- any join/leave behavior affected by semantics cleanup

==================================================
5. DO NOT OVERBUILD
==================================================

Do NOT:
- redesign the moderation system from scratch
- build a large owner moderation suite
- add unrelated new features
- change the public product doctrine
- alter the Verse renderer or payload system unless required by the blockers
- clean up random tech debt unless it is on the blocker path

Prefer:
- the smallest correct fix
- explicit branching between predefined and user-created behavior
- minimal governance config necessary for owner-controlled moderation
- strong report quality over broad code churn

==================================================
6. DETAILED WORK PLAN
==================================================

Work in this order:

### STEP 1 — Reproduce and trace blockers
Reproduce:
- `I1`
- `C2`
- `D1` / `D2`
- `J4`
And inspect any affected code paths before editing.

### STEP 2 — Fix predefined vs user-created semantics
This is likely the cleanest place to start because it clarifies system boundaries.

### STEP 3 — Fix invite accounting bug
Trace root cause carefully and fix it without breaking `I2`.

### STEP 4 — Update moderation doctrine implementation
Bring moderation behavior into alignment with the new product rule.
Wire minimal owner governance control if needed.

### STEP 5 — Make moderation rejection testable
Create a safe proof path for negative moderation validation.

### STEP 6 — Rerun targeted tests
At minimum rerun:
- `C2`
- `C4`
- `D1`
- `D2`
- `I1`
- `I2`
- `J4`
And any suite affected by your changes.

### STEP 7 — Rerun selective sanity checks
Rerun enough surrounding tests to ensure you did not regress:
- one full create flow
- one invite preview/accept flow
- one owner config update
- one predefined enter/join/leave sanity pass
- one My Verses sanity pass

==================================================
7. TEST ADDENDUM — TARGETED RETEST MATRIX
==================================================

Use this matrix after fixes.

### RETEST R1 — predefined join semantics
Expected:
- predefined join follows the intended legacy/predefined model
- no inappropriate verse-instance membership row is created
- leave path still works
- predefined verse entry still works

### RETEST R2 — predefined chat routing exactness
Expected:
- predefined route/channel behavior is correct and stable
- if the exact channel key expectation from old brief was wrong, state the corrected truth explicitly
- but verify no user-created instance prefixing leaks into predefined chat

### RETEST R3 — multi-member shared invite
Expected:
- a shared invite with `max_uses=10` can admit multiple distinct users up to the intended threshold
- member_count increments correctly
- no premature exhaustion
- no duplicate memberships
- no weird count drift across owner panel / `/verses/mine` / live verse

### RETEST R4 — single-use invite race
Expected:
- still only one success
- second attempt rejected cleanly
- invite accounting remains correct

### RETEST R5 — moderation negative path on public-facing identity
Expected:
- blocked verse identity/update is provable for the chosen test mechanism
- explicit error shape is returned
- no partial write remains

### RETEST R6 — owner-controlled internal moderation behavior
Expected:
- when moderation assistance is OFF, ordinary internal verse content is not auto-blocked by the normal moderation path
- when moderation assistance is ON, the configured moderation assistance path applies as intended
- platform-floor safety behavior remains intact

### RETEST R7 — browser/UI recovery
Expected:
- failed create leaves creator flow recoverable
- failed invite accept leaves preview/join UI recoverable
- failed admin config update leaves owner panel/live verse recoverable
- retries are possible without hard reload

### RETEST R8 — cross-surface consistency after fixes
Expected:
- live verse, owner panel, invite preview, and My Verses remain coherent after your changes

==================================================
8. REPORTING REQUIREMENTS
==================================================

When done, write a new report to `agent_docs`:

```js
await supabase
.from('agent_docs')
.upsert({
doc_type: 'report',
doc_key: 'phase_8_5_report',
content: reportContent,
updated_at: new Date().toISOString()
}, { onConflict: 'doc_key' });


==================================================
10. OWNER-SOVEREIGN MODERATION IMPLEMENTATION
==================================================

This section is NOT optional product flavor text.
This is implementation doctrine and must be treated as a real deliverable after the blocker fixes are handled.

Rora’s user-created verses are meant to feel genuinely owned by the creator.
That means Rora must NOT behave like the moral owner of the internal community by default.

The correct moderation model is:

- PLATFORM FLOOR ENFORCEMENT is always on
- OWNER-CONTROLLED COMMUNITY MODERATION is optional and configurable
- PUBLIC-FACING VERSE IDENTITY can still be subject to platform-floor checks
- INTERNAL VERSE CONTENT should not be broadly auto-moderated by default in user-created verses unless the owner has enabled moderation assistance

This distinction must be reflected in code, config, owner controls, and test behavior.

==================================================
10A. PRODUCT DOCTRINE YOU MUST IMPLEMENT
==================================================

### Platform floor enforcement (non-optional)
Rora may always intervene for:
- illegal content
- platform abuse / scam / spam infrastructure
- content that threatens system/platform integrity
- anything that creates legal/platform-risk exposure
- public-facing verse identity surfaces where the platform itself is presenting that content outward

Examples of public-facing verse identity surfaces:
- verse name
- verse slug
- verse tagline / description shown on invite preview
- hero image if surfaced publicly
- public directory/discover metadata if/when surfaced

This is NOT owner-optional.

### Owner-controlled community moderation (optional)
Inside a USER-CREATED verse, moderation of ordinary internal community content should be controlled by the owner.

Examples:
- posts inside the user-created verse
- chat messages inside the user-created verse
- internal comments/replies inside the user-created verse
- other ordinary member-generated content inside that domain

By default, Rora should NOT auto-moderate this internal verse content for normal community-guideline violations unless the owner has explicitly enabled moderation assistance for their verse.

This is the product truth:
The verse is theirs.
Rora keeps it running and safe, but does not act like the default governor of normal internal discourse.

### Predefined verses
Do NOT apply this sovereignty rule to predefined Rora verses the same way.
Predefined verses are Rora-operated environments and may continue to use the existing moderation model.

This distinction must stay explicit:
- predefined verse => Rora-owned / Rora-governed
- user-created verse => creator-owned / creator-governed, with platform floor always on

==================================================
10B. MINIMUM GOVERNANCE MODEL TO ADD OR WIRE
==================================================

You must inspect the current `governance` / `builder_config` / admin config model and wire the smallest correct owner-facing configuration necessary.

Preferred minimal shape:

```json
{
"moderation": {
"roraAssist": "off" | "on"
}
}