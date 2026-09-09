# Login, signup, and birthday completion — 2026-09-05

Follow-up: [input feedback and homepage overflow fixes](auth-feedback-overflow-2026-09-05.md) supersede the login-link color, field validation presentation, and viewport sizing described here.

## Result

Implemented the login refinements and a complete signup redesign, including the subsequent requests for phone/tablet equivalents, shorter forms without normal page scrolling, solid black cards, white signup typography, removal of signup gradients, copyright inside the shared footer rail, and the final requests for a scroll-free homepage, a larger signup logo/card, and vertically stacked branded signup buttons. This report supersedes the layout and signup descriptions in the earlier login report.

## Visual evidence

- Login: [desktop](assets/signup-redesign-2026-09-05/login-desktop.png), [tablet](assets/signup-redesign-2026-09-05/login-tablet.png), [phone](assets/signup-redesign-2026-09-05/login-phone.png).
- Signup: [desktop](assets/signup-redesign-2026-09-05/signup-desktop.png), [tablet](assets/signup-redesign-2026-09-05/signup-tablet.png), [small phone](assets/signup-redesign-2026-09-05/signup-phone.png).
- Small-phone steps: [email verification](assets/signup-redesign-2026-09-05/verify-phone.png), [profile](assets/signup-redesign-2026-09-05/profile-phone.png), [birthday and consent](assets/signup-redesign-2026-09-05/birthday-phone.png), [returning-user birthday prompt](assets/signup-redesign-2026-09-05/birthday-returning-phone.png).

Screenshots are captured from the running application using demo API fixtures, with reduced motion enabled for reproducibility. Actual form controls and the footer are fully visible; these are not generated mockups.

- Homepage preview views: [phone](assets/signup-redesign-2026-09-05/login-phone-explore.png), [tablet](assets/signup-redesign-2026-09-05/login-tablet-explore.png).

## Fixed and implemented

### Login and shared footer

- Increased the carousel's maximum width from 760px to 960px and reduced side padding. At 1920px, its displayed width is approximately 894px. Removed the old height-driven width cap that compressed the Overview preview.
- Reduced the login form's maximum width from 480px to 440px. Desktop card height and control spacing are roomier on tall screens and tighten on short laptops to keep the entire page within the viewport. The logo/form group remains centered in the left half of wide screens.
- Wide screens and landscape tablets at 900px or wider display the form and product showcase side by side. Narrower screens use a “Log in / Explore Rora” view switch so the full form and full preview each fit without page scrolling. Switching preserves typed login details, and a short Rora description remains visible in the login view. Carousel controls support touch, keyboard, pause, and resume.
- Shared `AuthFooter.jsx` renders Terms of Service, Privacy Policy, Contact us, and `© 2026 rorasocial` inside the same black pill. Copyright follows the current year automatically. On phones, it occupies a second row within the pill. Footer text is white, with hover and focus feedback.
- Removed development OAuth diagnostic paragraphs from the visible login form.

### Account creation

- `SignupLayout.jsx` shares the login Galaxy background throughout email signup, provider signup completion, expired setup states, and returning-user birthday completion.
- Cards and input surfaces are solid black. Signup headings, step labels, descriptions, field text, helper copy, links, and errors use white text. Progress and primary actions use solid neutral colors. As subsequently requested, provider buttons are stacked vertically: “Sign up with Google” uses a white surface with dark text, and “Sign up with Discord” uses Discord blue with white text. The Rora logo and Galaxy retain the requested brand colors.
- Four short screens collect account credentials, verify the email code, collect username/display name and an optional backer key, then collect birthday and legal consent. Birthday moved to its own screen after the no-scrolling request; this avoids squeezing the whole profile form into a phone screen.
- Google/Discord signup retains the existing provider integration and begins at profile completion after the provider returns. Email verification, resend, username claims, backer keys, signup availability, expired sessions, and legal consent retain their existing backend actions.
- The final screen creates the account and automatically enters Rora only after the server returns an authenticated user. Intended destination paths survive signup.
- Birthday selections remain in component memory and are excluded from signup draft storage. Back navigation keeps the current entries; a full reload requires entering the birthday again.
- The signup logo and form were enlarged after the compact redesign. Height-aware spacing and paired password fields on short screens keep the larger normal forms and footer inside the viewport. No fixed-height clipping or hidden required fields is used to manufacture a passing layout.
- Backer-key errors return to the profile step with the optional field open so the user can correct the value.

### Birthday storage and returning accounts

- Added `public.rora.birth_date` as a nullable PostgreSQL `date`. Existing accounts remain null until the owner supplies a birthday.
- New password and provider signup payloads require `birthDate`. Calendar validation rejects incomplete dates, invalid leap dates, future dates, and ages below the existing Rora minimum of 16. Client and server share equivalent UTC calendar rules.
- The regular `save_user` path, direct-insert fallback, and backer creation path persist the birthday when creating the account.
- Session payloads contain only `birthdayRequired`, never the actual birthday. Session validation refreshes that flag from the database, including sessions created before this change. Existing login, provider, and two-factor paths use the common session-user builder.
- `Auth.jsx` displays the birthday-completion screen before normal app content when that flag is true. Public legal documents remain accessible. Successful completion restores the intended route; failed saves keep the prompt visible.
- Added authenticated, validated, rate-limited `POST /rora/main/auth/complete-birthday`. It derives the account from the session, rejects injected target fields, and updates only a missing birthday. Repeated submissions are idempotent and cannot overwrite an existing date through this endpoint.
- Database failure logs in the new completion endpoint and affected signup creation paths retain error codes without row details that could expose birthdays.
- The privacy policy now discloses birth-date collection and private eligibility use. Its acceptance version is 2026-09-05; the terms version is unchanged.

## Production database work already applied

Following `AGENTS.md`, the additive schema change was applied directly with the configured backend database connection. No migration file was created. The exact applied SQL is recorded below.

The database contained 40 accounts before and after the work. No existing birthday was filled in and no real account data was modified. The original four-argument `save_user` function remains available for existing callers. The new five-argument overload requires a birthday and can be executed only by `service_role`; anonymous and authenticated client roles cannot invoke it.

Rollback-only database verification confirmed atomic birthday/profile creation through the new overload, rejection of an underage date by the database constraint, compatibility of the old overload, and a conditional completion update that cannot replace an already supplied date. RLS remained enabled. Anonymous clients and authenticated requests without a matching identity could not read birthday rows. The transaction containing synthetic verification accounts was rolled back. Supabase's API schema cache was reloaded and the new column was confirmed using a zero-row query.

## Verification

- Frontend targeted ESLint: passed.
- Production build: passed, including prebuild command-panel checks and the postbuild private-data-plane assertion.
- Birthday backend tests: **32 passed** across validation, schema, authenticated completion, session refresh, provider/password creation, direct-insert fallback, and private error logging.
- Signup browser suite: **22 passed**. Complete email signup, provider completion, and returning-user birthday flows were exercised at 320×568, 375×667, 390×844, 834×1194, 1024×768, and 1440×1000.
- Geometry checks verify all visible form controls and the footer fit vertically and horizontally, the document does not exceed the viewport height, the card background is black, and copyright is inside the footer rail. Tests also cover retries, invalid birthdays, policy navigation, automatic login, and exclusion of birthday data from browser storage.
- Axe scans of desktop login, narrow-phone signup, and both narrow homepage views reported no WCAG A/AA violations.
- Homepage browser suite: **15 passed**, bringing the responsive browser total to **37 passed**. Homepage checks cover 1920×1080, 1366×768, 1280×720, 1024×768, 834×1194, 390×844, 375×667, and 320×568. Both narrow-screen views fit without page scrolling, and typed credentials survive view switching.
- Auth screenshot/availability suite: **22 passed** in three final batches (9 + 6 + 7). All 21 Linux baselines for login, signup, and expired provider setup were refreshed with `--update-snapshots all`, covering desktop widths from 1366px through 3840px. Larger software-rendered captures use a 30-second screenshot assertion timeout. A larger capture process stopped before completing; the final smaller batches all completed successfully.
- `git diff --check` and affected backend JavaScript syntax checks: passed.

Browser signup requests used intercepted demo responses; no real verification email, provider signup, or production user was created.

## Audit mismatch and remaining rollout

- The existing OAuth contract suite has an unchanged failure: 68 of 69 checks pass; the frontend lacks the existing `account_deactivated` error-copy mapping. The same failure was recorded before these edits and after them. It was not introduced or modified by this task.
- Frontend and backend application code are local workspace changes and have **not been deployed**. The database schema described above **is already applied**. Deploy the backend and frontend together to activate birthday collection and returning-user prompts in production.
- Real Google/Discord redirects, real email delivery, and post-deployment behavior were not exercised. Their existing integrations remain in use.
- Normal phone/tablet/desktop viewport layouts are verified. Browser zoom, a visible software keyboard, and unusually short windows may need native browser panning to preserve access to fields; the implementation does not globally lock browser scrolling.
- Linux screenshot baselines are generated locally. Existing Windows baselines require regeneration on a Windows runner.
- The pre-existing Vite large-chunk warning remains; required build checks pass.
- The user's existing edits in `docs/parking.md`, `docs/parking2.md`, and product-context reports were preserved.

## Applied SQL

```sql
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS birth_date date;
COMMENT ON COLUMN public.rora.birth_date IS 'Private date of birth for age eligibility. Null until supplied by the account owner; never projected into public profiles or session payloads.';
DO $body$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.rora'::regclass AND conname = 'rora_birth_date_eligible') THEN
    ALTER TABLE public.rora ADD CONSTRAINT rora_birth_date_eligible
      CHECK (birth_date IS NULL OR (birth_date >= DATE '1900-01-01' AND birth_date <= (CURRENT_DATE - INTERVAL '16 years')::date));
  END IF;
END;
$body$;
CREATE OR REPLACE FUNCTION public.save_user(
  p_username text, p_password text, p_name text, p_email text, p_birth_date date
) RETURNS TABLE(id integer, username text, name text, email text, birth_date date)
LANGUAGE plpgsql SET search_path = public
AS $function$
DECLARE
  v_user public.rora%rowtype;
BEGIN
  IF p_birth_date IS NULL THEN
    RAISE EXCEPTION 'Birthday is required' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.rora (username, name, email, password, birth_date)
    VALUES (p_username, COALESCE(NULLIF(p_name, ''), p_username), p_email, p_password, p_birth_date)
    RETURNING * INTO v_user;
  INSERT INTO public.user_profiles (user_id) VALUES (v_user.id);
  RETURN QUERY SELECT v_user.id, v_user.username::text, v_user.name::text, v_user.email::text, v_user.birth_date;
END;
$function$;
REVOKE ALL ON FUNCTION public.save_user(text, text, text, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_user(text, text, text, text, date) TO service_role;
NOTIFY pgrst, 'reload schema';
```
