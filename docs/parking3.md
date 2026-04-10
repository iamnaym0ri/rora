Implement a new permanent “Backer Badge” feature in Rora.

High-level product context:
This feature is meant to recognize a special class of users: early Kickstarter supporters who helped fund Rora while it was still growing. This is not a generic verification badge and not an identity/authenticity badge. It is a commemorative supporter badge for early backers who materially supported the platform’s development.

The point of the feature is:
- to visibly honor early supporters
- to let them carry that recognition across the platform
- to make the recognition account-level, not verse-specific
- to let them optionally hide it on specific subaccounts if they don’t want it shown somewhere

Conceptually:
A user earns the badge once on their main Rora account.
After that, the badge can appear appended after the username on all of their subaccount profiles across all verses by default.
They should be able to turn off its display for a specific subaccount/profile, but they should never lose the entitlement itself unless manually changed by the platform owner/admin.

Important semantic rule:
This is a “special early supporter / backer” badge, not a trust-and-safety verified identity badge.
Please preserve that meaning in implementation and naming.
It should feel premium, commemorative, and native to Rora.

Implementation constraints:
- Use the current Supabase-based backend/data flow
- Match the project’s existing service/controller style
- Keep the work tightly scoped to this feature
- Do not refactor unrelated systems
- Do not rebuild profile systems that already exist if the badge can be integrated into current profile rendering cleanly
- Build the badge display as a reusable shared UI component, not duplicated markup everywhere

==================================================
1) DATA MODEL / OWNERSHIP MODEL
==================================================

This feature must be split into two layers:

A. Permanent account-level entitlement
The main Rora account should permanently store whether the user has earned the backer badge.

B. Per-subaccount display toggle
Each subaccount/profile should control whether that already-earned badge is displayed there.

This separation is important:
- Earning the badge is account-level and permanent
- Showing the badge is subaccount-level and configurable

Required database changes:

Main `rora` users table:
- `is_backer boolean not null default false`
- `backer_badge_tier text null`
- `backer_badge_granted_at timestamptz null`
- `backer_badge_source text null`

`verse_sub_accounts` table:
- `show_backer_badge boolean not null default true`

Notes:
- `is_backer` means the user permanently owns the entitlement
- `show_backer_badge` means whether a specific subaccount/profile displays it
- Do not store the raw backer key anywhere in the database

==================================================
2) BACKER KEY REGISTRATION FLOW
==================================================

Add support for an optional backer key during account creation/signup.

Backend env var:
- `KICKSTARTER_BACKER_KEY`

Signup behavior:
- If `backerKey` is missing or blank: normal signup continues
- If `backerKey` is provided and matches the backend env var: user gets the badge permanently
- If `backerKey` is provided but does not match: return a clear validation error and do not finalize signup until fixed or cleared

When valid, write:
- `is_backer = true`
- `backer_badge_tier = 'kickstarter_gradient'`
- `backer_badge_granted_at = now()`
- `backer_badge_source = 'kickstarter_key_v1'`

Do not store the raw submitted key.

This feature is intended for special Kickstarter supporters who received the key as part of their backer reward.

==================================================
3) FRONTEND SIGNUP CHANGES
==================================================

Add an optional field to signup before account finalization.

Label:
- `Backer?`

Behavior:
- optional input
- if left blank, no issue
- if filled and invalid, show clear inline error
- if valid, it should grant the permanent badge at account creation

The helper text should make the purpose clear, something like:
- “If you’re an early backer, enter your backer key to claim your supporter badge.”

Do not present it as identity verification.
Present it as a special supporter/backer claim.

==================================================
4) PROFILE / SUBACCOUNT DISPLAY LOGIC
==================================================

Badge display rules:
The badge should appear appended after the username on a user’s subaccount profile only when:
- the main account has `is_backer = true`
- that subaccount has `show_backer_badge = true`

This should apply across verses and subaccounts by default.

Important:
The badge belongs to the main account, but its visibility is controlled per subaccount/profile.

Please ensure new subaccounts default to showing the badge if the user has one.

==================================================
5) SETTINGS / TOGGLE
==================================================

Add a per-subaccount/profile setting:
- `Show Backer Badge`

Behavior:
- Only relevant/visible for users whose main account has backer entitlement
- Toggling it off on one subaccount should only hide it there
- It should not remove the permanent badge from the main account
- Toggling it back on should restore display on that subaccount

Use the existing settings/update flow where possible instead of inventing a brand new settings architecture.

==================================================
6) UI COMPONENT REQUIREMENT
==================================================

Create a reusable shared UI component for badge rendering.

Suggested component names:
- `BackerBadge`
- `UsernameWithBadge`

Do not hardcode separate badge markup in multiple screens.
Use a shared component so the visual stays consistent everywhere the username+badge pairing is rendered.

==================================================
7) BADGE DESIGN DIRECTION
==================================================

Visual reference:
The attached image shows the intended shape/style reference:
- a compact verification-style badge
- rounded scalloped/circular blob-like outer silhouette
- white checkmark in the middle

Use that as the shape model.

However, instead of the standard flat blue color from the reference image, the badge must use Rora’s brand gradient.

Rora color direction:
Use the Rora gradient colors from the other attached reference image. The badge should visually feel like a Rora-native version of that verification badge, not an Instagram copy pasted into the app.

Design requirements:
- Outer badge shape should resemble the attached verification-style icon
- Center checkmark should stay white or very light for contrast
- The outer badge fill should use the Rora brand gradient
- The gradient should feel premium and readable at small size
- The badge must remain legible beside usernames
- It must work on dark and light surfaces
- It should feel like a subtle premium supporter marker, not a loud sticker

Suggested color direction based on the provided branding reference:
- hot pink / magenta / purple Rora gradient
- examples similar to: `#e11364`, `#9e309f`, and nearby tones from the provided Rora gradient art

Implementation note:
Prefer SVG or a small clean component-based icon approach so the gradient renders sharply and consistently. Avoid blurry raster handling if possible.

==================================================
8) DATA EXPOSURE TO FRONTEND
==================================================

Ensure relevant payloads expose enough information for rendering and settings logic.

Main account/auth payload should expose:
- `isBacker`
- `backerBadgeTier`

Subaccount/profile payload should expose either:
- `showBackerBadge`
and/or a derived render-safe boolean like:
- `shouldShowBackerBadge = user.is_backer && verse_sub_accounts.show_backer_badge`

Keep the frontend logic simple and explicit.

==================================================
9) MANUAL GRANT SUPPORT FOR EXISTING USERS
==================================================

Some supporters may already have accounts before this feature ships.

Add a minimal way to grant the badge to existing users after launch.
This does not need a full admin dashboard.
One of these is sufficient:
- SQL snippet
- small internal script
- minimal internal/admin-only grant route

The important thing is that already-existing supporters can still be marked as backers permanently.

==================================================
10) EDGE CASES / EXPECTED BEHAVIOR
==================================================

Please verify all of the following:

- normal signup without a key still works
- signup with valid backer key grants badge entitlement
- signup with invalid key fails clearly
- raw key is never stored in DB
- badge entitlement persists permanently on the main account
- badge appears by default on all subaccount profiles when applicable
- hiding it on one subaccount does not affect other subaccounts
- new subaccounts default to showing it
- users without the entitlement never show the badge
- users without the entitlement should not meaningfully interact with the display toggle
- existing profile pages should be extended cleanly rather than duplicated/rebuilt

==================================================
11) DELIVERABLES
==================================================

Please implement:
- migration SQL
- backend registration updates
- backend payload updates
- settings toggle support
- reusable badge UI component
- profile username rendering update
- minimal manual-grant support for existing users
- brief summary of what files were changed and why

Keep the implementation clean, minimal, and integrated into the existing architecture.
This feature should feel like a native permanent supporter recognition system for Rora’s earliest backers.