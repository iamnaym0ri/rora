/**
 * Why an app's provider round trip stopped short of something redeemable (release 2.2.15).
 *
 * The browser leg of the app handoff ends on the ordinary provider callback, which on the web redirects to a page
 * that explains the outcome (`/login?error=…`, `/register?…&reason=…`). The app cannot see that page: until 2.2.15
 * it received only `error=mobile_browser_step_required` and showed one generic toast for every outcome.
 *
 * The capture wrapper now adds `reason`, read from the redirect the ordinary callback was about to issue (the same
 * authority pendingSignupToken() reads), and only from this FIXED list. Each entry is a code the web already emits
 * and already has a sentence for (rora-frontend/src/main/utils/oauthErrorCopy.js), so the app shows exactly the
 * web's sentence. Anything else (a code that needs browser-session state the app does not have, such as the region
 * step, or a value that is not a code) is dropped and the app shows the generic failure sentence.
 *
 * Nothing in a reason identifies a person or an account: these are fixed words.
 *
 * The frontend mirror is `HANDOFF_STEP_REASONS` in rora-frontend/src/platform/urlPolicy.js (a contract test keeps
 * the two equal).
 */
export const HANDOFF_STEP_REASONS = Object.freeze([
  // The account decisions (authOnboardingService.handleOAuthCallback).
  'oauth_not_linked',
  'oauth_email_match_needs_link',
  'account_deactivated',
  'region_requires_adult',
  'signup_waitlist_only',
  'country_not_available',
  'eligibility_review_required',
  'oauth_profile_unavailable',
  'oauth_failed',
  // The provider leg (mainController.classifyOAuthFailure).
  'oauth_cancelled',
  'oauth_provider_refused',
  'oauth_identity_unverified',
  'oauth_state_mismatch',
  'oauth_provider_unreachable',
  'oauth_token_exchange_failed',
  'google_failed',
  'discord_failed',
  'apple_failed',
]);

const REASON_PARAMS = ['reason', 'error', 'oauth_error'];

/** The allowlisted reason carried by the redirect the ordinary callback was about to issue, or ''. */
export function stepReason(target, base) {
  try {
    const url = new URL(String(target || ''), base);
    for (const key of REASON_PARAMS) {
      const value = String(url.searchParams.get(key) || '').trim().toLowerCase();
      if (value) return HANDOFF_STEP_REASONS.includes(value) ? value : '';
    }
  } catch { /* not a URL: no reason */ }
  return '';
}
