You are making a targeted correction pass to Rora’s frontend share flow and auth flow.

This is NOT a broad redesign of the share system.
The backend share architecture already exists and works.
The previous frontend pass solved some things, but it made one important wrong choice:
it built a separate “profile-like” public share page instead of using the actual profile page.

Your job is to correct that and fix two related issues:
- external share actions should increment the share count for content shares
- login flow must be checked and fixed because it currently sometimes requires multiple clicks/attempts before the user actually enters

==================================================
0. SOURCE OF TRUTH
==================================================

Read and follow these first:

1. `agent_docs.doc_key = 'rora_share_backend_report'`
2. `agent_docs.doc_key = 'Share System Flow Correction — 2026-04-08'` / the latest share flow correction report
3. Existing Rora profile page implementation
4. Existing login/auth flow implementation
5. Existing share sheet / share entry implementation

Important current truths from the reports:
- content shares were changed to auth-gate first and then deep-link to the real destination
- profile shares were implemented as a separate “profile-like” public surface
- external share attribution currently increments on share-open for posts/verse-posts, not necessarily on outbound share action from the share sheet
- the real profile page already exists and is tuned, and the founder wants to use THAT instead of a rebuilt imitation

Do not fight these constraints.
Fix the wrong parts.

==================================================
1. PRIMARY PRODUCT DECISION
==================================================

For shared profile links:

DO NOT render a separate custom public profile share page anymore.

Instead:
- resolve the shared profile
- route into the actual real profile page
- use that real page in a guest/share mode
- allow scroll/view
- block all interaction behind auth gating
- show Sign Up / Log In affordances in the top-right island
- preserve Rora styling exactly

This is the key correction.

==================================================
2. IMAGE REFERENCE ORDER
==================================================

Use the founder’s images in this exact meaning:

Image 1:
- the BAD result from the previous pass
- fake rebuilt “profile-like” public share page
- do NOT preserve this architecture

Image 2:
- the real actual Rora profile page
- this is what the shared profile experience should use

The goal is:
- stop imitating image 2
- actually use image 2’s page/system/layout itself, with share-mode restrictions layered on top

==================================================
3. PART A — SHARED PROFILE LINKS MUST USE THE REAL PROFILE PAGE
==================================================

Current wrong behavior:
- shared profile links go to a separate custom public share page
- that page tries to imitate the real profile page
- visually and structurally it diverges
- this is not acceptable

Required new behavior:
- shared profile links must resolve into the real `/profile/:username` page
- not a separate microsite
- not a custom public profile-share layout
- the same real profile page component/layout/system

Implementation direction:
- remove or bypass the fake profile-share rendering path inside `ShareLandingPage` for `profile`
- use the `/s/profile/...` route only as a resolver/entry point if needed
- then transition into the real `/profile/:username` route with a guest/share mode marker

Acceptable mode marker patterns:
- query param such as `?share=1`
- route state
- another existing frontend-safe mode signal

Choose the smallest clean option that fits the current router/app structure.

==================================================
4. PART B — REAL PROFILE PAGE MUST SUPPORT GUEST/SHARE MODE
==================================================

The actual real profile page must support a guest/share mode.

In that mode:

### Allowed
- view the profile
- scroll the page
- view public content on the page

### Not allowed
- follow
- message
- click content into deeper interactive experience
- interact with feed actions
- switch into protected interactions
- use Saved
- anything else interactive

Any attempted interaction must:
- open the auth prompt/modal
- preserve the user’s destination
- allow continuation after login/signup

Also in guest/share mode:
- top-right island must show Sign Up and Log In affordances in Rora style
- page must otherwise remain the actual profile page, not a custom variation

Important:
- do NOT duplicate the profile page
- do NOT create a second profile layout
- do NOT fork the profile feature into public vs private page implementations
- adapt the existing page with a mode flag and interaction gate

==================================================
5. PART C — SHARED CONTENT LINKS KEEP AUTH-FIRST BEHAVIOR
==================================================

Do NOT undo the content-share correction.

For shared:
- Main posts
- Verse posts

the current intended behavior remains:

- unauthenticated visitor → login/signup first
- authenticated visitor → deep-link to actual content destination
- after auth → continue directly into actual content

However, double-check the destination targets and auth handoff while you are in the flow.

Specifically verify:
- main post target
- verse post target
- OAuth continuation target
- register-complete continuation target
- that no content share still routes back to `/s/...` incorrectly

If any lingering mismatch exists, fix it.

==================================================
6. PART D — EXTERNAL SHARE ACTIONS MUST INCREMENT SHARE COUNT
==================================================

Current problem:
- external share counts are not behaving the way the founder wants
- a user performing an external share action should increment the share count
- especially Copy Link
- same for the other external share buttons

Required product behavior:
For content shares with an existing share counter:
- Copy Link increments share count
- Reddit share action increments share count
- X share action increments share count
- Email share action increments share count
- Discord-friendly external share action increments share count

Important distinction:
- do NOT increment on merely opening the share sheet
- increment when the user actually performs an outbound share action

Scope:
- apply this to content objects that already support share counts:
  - Main posts
  - Verse posts

Do NOT invent new counters for:
- profiles
- boards
unless an existing backend-safe path already supports it

Implementation rule:
- reuse existing share-count infrastructure if possible
- if current frontend is only triggering URL generation and no count mutation,
  add the smallest truthful call path needed
- if a tiny backend hook is required, keep it minimal and document it
- do NOT build a new analytics system
- do NOT fake the UI count locally without persistence

Also:
- do not remove the existing share-open attribution path unless it is clearly wrong
- this pass is about adding count increment on outbound share action itself

==================================================
7. PART E — DOUBLE-CHECK / FIX LOGIN FLOW
==================================================

There is a bad auth/login issue:
- sometimes logging in does not actually complete entry
- the founder has to press the button multiple times before getting in

You must investigate and fix the root cause.

Do NOT band-aid it with random extra redirects.
Do NOT just add retries.
Find the real issue.

Check at minimum:
- login form submit handler
- auth session hydration timing
- redirect timing after 200 response
- `next` handling interaction with share flow
- any duplicate state guards or stale state preventing navigation
- OAuth vs password-login consistency
- whether auth success is racing with page state or route guards

Success condition:
- one successful login attempt should actually log the user in and move them forward
- not require 2-3 presses
- share-driven login flow must still preserve `next`

==================================================
8. IMPLEMENTATION ORDER
==================================================

Do this in order:

### Step 1
Inspect current share/profile/auth implementation and identify:
- where `profile` share is still rendering a custom share page
- where the real profile page can be put into guest/share mode
- where outbound share actions currently do or do not increment counts
- where login flow is dropping or delaying success

### Step 2
Remove/bypass the fake profile-share presentation path.

### Step 3
Implement guest/share mode on the real profile page.

### Step 4
Wire shared profile entry so it lands on the real profile page in guest/share mode.

### Step 5
Add/share-count increment on real outbound external share actions for content shares.

### Step 6
Fix the login flow bug and verify it still works with `next`.

### Step 7
Run a regression pass on:
- content share auth-first behavior
- profile share guest mode
- share count increment behavior
- login/signup continuation

==================================================
9. THINGS NOT TO DO
==================================================

Do NOT:
- rebuild a second profile page
- keep the fake profile-share page if the real page can be used
- weaken auth/privacy boundaries
- change Rora’s theme/style
- count opening the share sheet as a share
- invent new counters for profiles/boards unless already supported
- hack around the login bug without finding the cause

==================================================
10. VERIFICATION
==================================================

Verify at minimum:

### Profile share
1. Clicking a shared profile link lands on the actual `/profile/:username` page
2. The page is the real profile page, not a separate lookalike
3. Guest/share mode allows view + scroll
4. Any interaction triggers auth prompt
5. Sign Up / Log In appears in the top-right island
6. After login/signup, the user can continue correctly

### Content share
7. Shared content still auth-gates first
8. After auth, deep-link lands on real content destination
9. No share route still incorrectly loops back to `/s/...`

### Share count
10. Copy Link increments share count for content shares
11. Other external share actions increment share count for content shares
12. Opening the share sheet alone does not increment count

### Auth flow
13. Login no longer requires multiple presses
14. `next` still works for share-driven auth flow

### General
15. Build passes
16. No major regressions in profile page, share flow, or login flow

==================================================
11. REPORTING
==================================================

Write a report to `agent_docs`:

```js
await supabase
  .from('agent_docs')
  .upsert({
    doc_type: 'report',
    doc_key: 'rora_share_profile_gating_and_auth_fix_report',
    content: reportContent,
    updated_at: new Date().toISOString()
  }, { onConflict: 'doc_key' });