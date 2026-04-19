Implement the Rora Kickstarter username reservation system, public-signup shutdown + waitlist redirect, reservation processing scripts, reservation claim flow inside normal public signup, and the permanent ad-toggle privilege for verified backers.

This is a backend/system/auth/data-flow change with minimal UI changes.
Do not redesign unrelated screens.
Do not redesign badge visuals.
Do not refactor unrelated architecture.
Keep this tightly scoped and integrated into the existing Supabase-based codebase and current service/controller style.

==================================================
HIGH-LEVEL PRODUCT CONTEXT
==================================================

Rora is being temporarily closed to new public signups while the product is refined further, especially around the self-Verse system, the Aesthetics Verse, and general platform quality.

Important product behavior:

- Existing users should still be able to log in normally as if nothing happened.
- Only NEW account creation is being paused for now.
- When someone clicks “Create account” during this paused phase, they should see a central overlay/modal telling them signups are paused for upgrades and that they should join the existing waitlist to be notified when Rora reopens.
- Clicking through should use the existing waitlist flow already present in the repo.
- Do NOT build a new waitlist system.

Kickstarter backers are not getting a separate private app mode.
There is NO separate early-access-only signup mode.

Instead:

- Public signup is closed for now.
- After the campaign and after platform improvements are in place, Rora will reopen to normal public signup for everyone at once.
- Kickstarter backers who bought username reservation rewards will already have reserved usernames before public reopening.
- When public signup reopens, those backers can claim their reserved usernames during the same public signup period as everyone else.
- Their reservation is protected for 30 days after reopening.
- If they do not claim within 30 days, the reserved username is released and becomes fair game for everyone.

That is the real end goal.

==================================================
REWARD / FULFILLMENT CONTEXT
==================================================

There are 3 relevant reward behaviors here:

1. Username reservation rewards
- one lower username tier
- one higher-priority username tier
- after campaign completion, Kickstarter post-campaign data is collected
- username choices are imported into Supabase
- usernames are processed by:
  - tier priority first
  - then ascending Kickstarter backer number within the tier
- successful reservations are stored in the database
- each successful reservation gets a unique one-time claim code
- a confirmation email is sent through Resend

2. Badge reward
- the badge system already exists
- keep it intact
- implement permanent ad-toggle privilege for verified backers
- if helpful, support sending their badge claim codes by script as part of fulfillment, but do not redesign the existing badge-code system

3. Waitlist/public reopening
- public signup is paused now
- later Rora reopens normally to everyone
- one script will email reserved-username users that Rora is open and that they have 30 days to claim
- a separate waitlist script will email waitlist users when Rora reopens
- reminder scripts for 15 days left / 7 days left / 1 day left do NOT need to be implemented in this pass

==================================================
CRITICAL PRODUCT RULES
==================================================

1. Existing users can still log in normally right now.
Only NEW signup is blocked.

2. There is NO dedicated early-access-only signup mode.
When Rora reopens, signup is public again for everyone.

3. Reserved usernames are claimed INSIDE normal public signup.
The reserved backer enters:
`theirusername/CLAIMCODE`
in the username field.

- actual stored username = the part before the slash
- claim code = the part after the slash
- if invalid, treat the username as unavailable / invalid claim
- if valid and within the reservation window, they can claim it

4. If a normal public user tries to sign up using a username that is actively reserved and not yet expired/released:
- reject it as unavailable

5. Reserved usernames are protected for 30 days after public reopening.
After that:
- if still unclaimed, they are released back into the pool

6. Username processing order:
- higher username tier first
- lower username tier second
- within each tier: Kickstarter backer number ASCENDING
- lower backer number = earlier pledge = earlier priority within the tier

7. Username reservations are for ONE final reserved username only.
Backups are fallback inputs.
Backers do NOT get multiple usernames.

8. Permanent ad-toggle privilege should be granted only to verified backers based on the existing badge ownership logic.
Do not create a second backer system.

==================================================
IMPLEMENTATION SHAPE
==================================================

Implement this as:

A) signup gating system for waitlist-only vs public
B) username reservation data model
C) reservation import + processing + confirmation scripts
D) public-signup claim flow using reserved usernames + codes
E) reservation release support
F) permanent ad-toggle privilege for verified backers
G) minimal frontend changes only where needed

==================================================
A. SIGNUP GATING SYSTEM
==================================================

Implement a simple signup-mode flag instead of a hardcoded one-off shutdown.

Recommended env:
- `RORA_SIGNUP_MODE=waitlist_only|public`

Behavior:
- `waitlist_only`
  - existing user login still works normally
  - public create-account flow is blocked
  - backend rejects new signup attempts with a stable error code like `signup_waitlist_only`
  - frontend create-account click should show a centered overlay/modal explaining:
    - signups are paused while Rora is being upgraded
    - users should join the waitlist to be notified when Rora reopens
  - clicking through should use the existing waitlist implementation already in the repo

- `public`
  - normal public signup works again
  - reserved username claim logic is active inside the normal signup flow
  - plain public signup is allowed for non-reserved usernames

Do NOT create an `early_access` mode.
That is explicitly not the desired product behavior anymore.

==================================================
B. USERNAME RESERVATION DATA MODEL
==================================================

Implement the database/migration layer for Kickstarter username reservations.

Recommended schema: use TWO tables.

----------------------------------
1) `username_reservation_requests`
----------------------------------
Purpose:
- imported Kickstarter fulfillment data
- tracks original requested username choices and processing status

Suggested columns:
- `id bigserial primary key`
- `source text not null default 'kickstarter'`
- `reward_tier text not null`
  - expected values like `username_standard`, `username_priority`
- `kickstarter_backer_number integer not null`
- `kickstarter_backer_name text null`
- `kickstarter_email text not null`
- `preferred_username text not null`
- `backup_usernames jsonb not null default '[]'::jsonb`
- `status text not null default 'pending'`
  - `pending`, `reserved`, `needs_followup`, `claimed`, `released`, `failed`
- `reserved_username text null`
- `reserved_username_normalized text null`
- `reservation_id bigint null`
- `processed_at timestamptz null`
- `notes text null`
- `metadata jsonb not null default '{}'::jsonb`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Recommended indexes:
- `(reward_tier, kickstarter_backer_number)`
- `kickstarter_email`
- `status`

----------------------------------
2) `username_reservations`
----------------------------------
Purpose:
- actual reserved usernames
- stores claim-code-backed reservations that can later be claimed during public signup

Suggested columns:
- `id bigserial primary key`
- `source text not null default 'kickstarter'`
- `reservation_type text not null default 'kickstarter_username'`
- `reward_tier text not null`
- `kickstarter_backer_number integer not null`
- `reserved_for_email text not null`
- `reserved_for_name text null`
- `username text not null`
- `username_normalized text not null unique`
- `claim_code_hash text not null unique`
- `claim_code_prefix text null`
- `claim_code_last4 text null`
- `status text not null default 'reserved'`
  - `reserved`, `claimed`, `released`, `expired`, `cancelled`
- `reserved_at timestamptz not null default now()`
- `confirmation_sent_at timestamptz null`
- `opening_invite_sent_at timestamptz null`
- `claim_window_started_at timestamptz null`
- `claim_deadline_at timestamptz null`
- `claimed_by_user_id bigint null`
- `claimed_at timestamptz null`
- `released_at timestamptz null`
- `release_reason text null`
- `metadata jsonb not null default '{}'::jsonb`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Important constraints:
- `username_normalized` must be globally unique among active reservations
- use the platform’s actual username normalization and validation rules
- raw claim codes must never be stored
- only store hash + minimal debug fields like prefix/last4

If helpful, use a partial unique index or logic that ensures released/expired reservations do not keep blocking reuse forever.
Implement whatever is most durable within the existing stack.

==================================================
C. KICKSTARTER IMPORT + RESERVATION PROCESSING SCRIPTS
==================================================

Use scripts under the backend logic scripts area.
Use existing DB/env patterns.
Email should use Resend since that is already used in the project.

----------------------------------
1) `importUsernameReservationRequests`
----------------------------------
Purpose:
- import a normalized CSV prepared from Kickstarter backer report + survey/pledge-manager output

Expected CSV shape should be clearly documented.
Recommended input columns:
- `backer_number`
- `backer_name`
- `email`
- `reward_tier`
- `preferred_username`
- `backup_1`
- `backup_2`
- `backup_3`
- `backup_4`
- `backup_5`

Behavior:
- normalize values
- upsert request rows by `(source, kickstarter_backer_number, reward_tier)`
- preserve metadata where useful
- do not reserve usernames yet

It is fine if this expects a cleaned/normalized CSV rather than raw Kickstarter exports directly.
Document the expected shape clearly.

----------------------------------
2) `processUsernameReservations`
----------------------------------
Purpose:
- convert pending requests into actual reserved usernames

Behavior:
- process `username_priority` tier first
- then `username_standard`
- within each tier sort by `kickstarter_backer_number ASC`
- for each request:
  - validate preferred username using actual platform rules
  - reject if already used by a real account
  - reject if already actively reserved
  - if preferred is valid and available, reserve it
  - otherwise test backup usernames in order
  - reserve the first valid available one
  - generate a unique one-time claim code
  - hash/store the code
  - create a row in `username_reservations`
  - update the request row status + linked reservation id
- if no submitted username is valid/available:
  - mark request `needs_followup`
  - do not silently fail
  - preserve notes so support/followup can happen later

Important:
- reservation availability checks must consider both real usernames and active reservations
- use the same normalization logic as real signup

----------------------------------
3) `sendUsernameReservationConfirmations`
----------------------------------
Purpose:
- send confirmation emails after successful reservation

Behavior:
- for each reservation with `confirmation_sent_at is null`
- send email through Resend telling the user:
  - which username has been successfully reserved
  - that Rora is not open yet
  - that they will receive another email when Rora reopens
  - that they will then have 30 days to claim it
- mark `confirmation_sent_at` on success

Keep this clean and operator-friendly.

----------------------------------
4) `sendUsernameReopenInvites`
----------------------------------
Purpose:
- later, when Rora reopens publicly, email reserved users

Behavior:
- for each reservation with status `reserved`
- set:
  - `opening_invite_sent_at = now()`
  - `claim_window_started_at = now()`
  - `claim_deadline_at = now() + 30 days`
- send email through Resend telling the user:
  - Rora is now open
  - their reserved username
  - they must claim within 30 days
  - how to claim using `username/CLAIMCODE`
- mark timestamps only after successful send

Do NOT implement later reminder scripts in this pass.
Only the first reopen invitation script is needed right now.

----------------------------------
5) `releaseExpiredUsernameReservations`
----------------------------------
Purpose:
- release unclaimed usernames after the 30-day claim window

Behavior:
- find reservations with:
  - status `reserved`
  - `claim_deadline_at < now()`
- set them to `released` or `expired`
- record `released_at` + `release_reason`
- update linked request row status if useful
- once released, those usernames can be used by the public again

==================================================
D. PUBLIC SIGNUP CLAIM FLOW
==================================================

Implement reserved-username claiming INSIDE the normal public signup flow.

Important:
This is NOT a special signup mode.
This is just a claim path inside normal public signup after reopening.

Desired product behavior:
The user enters:
`theirusername/CLAIMCODE`
in the username field.

Implement this exactly.

Behavior:
- parse the raw username input before normal validation strips the slash
- split on the last slash
- left side = desired actual username
- right side = claim code
- if signup mode is `public`:
  - if input contains slash + code:
    - treat as reservation claim attempt
    - validate reservation:
      - reservation exists
      - status is `reserved`
      - not expired/released
      - username matches normalized reserved username
      - code hash matches
    - if valid:
      - create account with the username portion only
      - mark reservation `claimed`
      - set `claimed_by_user_id`
      - set `claimed_at`
    - if invalid:
      - reject with stable error code such as:
        - `invalid_username_claim`
        - `username_unavailable`
  - if input does NOT contain slash:
    - normal public signup should proceed
    - BUT if the chosen username is currently actively reserved:
      - reject as unavailable
    - if username is not reserved and otherwise valid:
      - proceed normally

- if signup mode is `waitlist_only`:
  - all new signup attempts are still blocked regardless of claim format

Important:
- do not store `username/code` as the username
- actual stored username must only be the username portion
- keep real username uniqueness rules intact
- reserved usernames should remain blocked from the public until claimed or released

==================================================
E. PERMANENT AD TOGGLE FOR VERIFIED BACKERS
==================================================

Implement the permanent ad-toggle privilege for verified backers.

Context:
- backer badge ownership logic already exists
- use the existing canonical backer entitlement
- do not build a second backer system

Required behavior:
- only verified backers should be able to access the ad toggle
- store the preference persistently on the main account/settings side
- expose the setting in the right payload(s)
- add minimal settings UI only
- if ads themselves are not fully implemented yet, do NOT invent a fake ad engine
- just implement:
  - permission check
  - persistent preference storage
  - backend/frontend plumbing
  - helper(s) future ad surfaces can use to decide whether ads should render for that user

Important:
- base this on actual verified backer entitlement
- do NOT gate it off badge visibility/display booleans

==================================================
F. FRONTEND CHANGES
==================================================

Keep frontend changes minimal and focused.

----------------------------------
1) Waitlist-only create-account overlay
----------------------------------
When `RORA_SIGNUP_MODE=waitlist_only`:
- existing login flow should still work normally
- clicking “Create account” should show a centered modal/overlay
- message should explain:
  - signups are paused while Rora is being upgraded
  - users should join the waitlist to be notified when Rora reopens
- when the user proceeds, route them into the existing waitlist flow in the repo
- do not redesign the auth UI broadly

----------------------------------
2) Public signup reserved-username support
----------------------------------
When `RORA_SIGNUP_MODE=public`:
- signup should accept raw username input that may contain `/CLAIMCODE`
- if useful, add a very small helper note for reserved users
- keep it clean and not overexplained

----------------------------------
3) Backer ad-toggle settings
----------------------------------
Add a minimal settings toggle visible only to verified backers.
Do not redesign settings broadly.

==================================================
G. OPTIONAL BADGE-CODE EMAIL SUPPORT
==================================================

The badge code system already exists.
Do not redesign it.

If straightforward, you may add a small operator script that emails existing backer badge claim codes to eligible badge-tier backers via Resend.
This is optional in this pass if it is low-risk and clean.
Do not destabilize the existing badge logic.

==================================================
H. VERIFICATION / TESTING
==================================================

Verify carefully.

At minimum verify:

1. Signup modes
- `waitlist_only` blocks new account creation
- login still works
- create-account click shows the waitlist modal
- backend also rejects direct signup attempts in waitlist-only mode
- `public` restores normal signup

2. Reservation import + processing
- import script reads normalized CSV correctly
- processing script respects:
  - tier priority
  - backer number ascending within tier
- preferred username checked first
- backups checked in order
- conflicts with real usernames blocked
- conflicts with active reservations blocked
- successful reservations create hashed claim codes
- unresolved requests become `needs_followup`

3. Confirmation + reopen-invite flow
- confirmation email script marks sent timestamps correctly
- reopen invite script sets 30-day claim windows correctly

4. Claim flow inside normal public signup
- `username/CLAIMCODE` works when valid
- stored username excludes slash/code
- invalid code rejected
- wrong username + valid code rejected
- expired/released reservation rejected
- plain public signup cannot take an actively reserved username
- normal public signup still works for non-reserved usernames

5. Release flow
- expired reservations are released correctly
- released usernames become usable again

6. Backer ad-toggle
- only verified backers can access it
- preference persists correctly
- payload exposure is clean

7. Builds / checks
- run syntax checks
- run relevant backend tests
- run frontend build
- note unrelated existing repo/test noise separately

==================================================
I. IMPLEMENTATION CONSTRAINTS
==================================================

- use the existing Supabase-based architecture
- match current service/controller style
- do not refactor unrelated auth/profile systems
- do not redesign badge visuals
- do not build a giant admin dashboard
- use Resend for reservation/fulfillment emails if email sending is implemented in this pass
- keep scripts practical and operator-friendly
- preserve existing backer badge ownership semantics
- reuse the waitlist already present in the repo
- make durable implementation choices that fit the codebase, even if the exact internal structure differs from these suggestions

==================================================
DELIVERABLES
==================================================

Please implement and provide:

1. Migration SQL / migration files
2. Username reservation tables and helper logic
3. Signup gating for `waitlist_only|public`
4. Reservation import script
5. Reservation processing script
6. Reservation confirmation email script
7. Reopen invitation email script
8. Expired reservation release script
9. Public-signup claim flow using `username/CLAIMCODE`
10. Permanent ad-toggle privilege for verified backers
11. Minimal frontend changes for:
   - waitlist modal on create-account
   - reserved-username signup support
   - backer ad-toggle
12. Optional badge-code email support only if straightforward
13. Final summary of:
   - files changed
   - why they changed
   - exact CSV shape expected by import scripts
   - env vars added
   - commands run
   - any unrelated pre-existing failures

==================================================
IMPLEMENTATION QUALITY BAR
==================================================

This is not a hacky one-off.

The goal is a clean and durable system where:
- public signup can be paused cleanly
- login remains unaffected
- Kickstarter usernames can be reserved and later claimed during normal public signup
- reservations expire correctly if unused
- verified backers gain a permanent ad-toggle privilege
- the waitlist becomes the bridge between the closed-signup phase and the public reopening

Make the best implementation choices for this codebase as long as they clearly achieve that end goal.