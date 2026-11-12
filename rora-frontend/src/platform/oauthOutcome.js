import { withNextQuery } from '../main/utils/authNext.js';

/**
 * Where an app sign-in's outcome is shown (release 2.2.15, owner brief 7).
 *
 * The web explains every provider outcome on the page the redirect lands on, with the sentences in
 * main/utils/oauthErrorCopy.js. The app now reaches the SAME pages with the SAME query the web uses, so one
 * implementation says everything, in place (owner UX rule: errors in place, no generic toast):
 *
 *   two_factor          /login?error=oauth_two_factor_required            (unchanged)
 *   link_confirmation   /login?error=oauth_email_match_confirm_link&provider=…   (the web's password confirm step)
 *   not_linked          /register   (only from a 2.2.15 API: Create account, whose provider buttons now go
 *                       straight to profile setup; release 2.2.16 removed the provider landing)
 *   failed (sign-in)    the screen the person started on (Login or Register), ?error=<code>&provider=…
 *   failed (link)       Settings → Connected accounts, through the same event a finished link uses
 *
 * Pure: returns what to do; the bridge does it.
 */
const SIGN_IN_SCREENS = ['/login', '/register'];
const enc = encodeURIComponent;

export function signInOutcomeAction(result, { signedIn = false } = {}) {
  if (!result) return null;
  const provider = String(result.provider || '');
  const withProvider = provider ? `&provider=${enc(provider)}` : '';
  if (result.outcome === 'two_factor') return { navigate: withNextQuery('/login?error=oauth_two_factor_required', result.next) };
  if (result.outcome === 'link_confirmation') return { navigate: withNextQuery(`/login?error=oauth_email_match_confirm_link${withProvider}`, result.next) };
  if (result.outcome === 'not_linked') return { navigate: withNextQuery('/register', result.next) };
  if (result.outcome !== 'failed') return null;
  const code = String(result.code || 'oauth_failed');
  if (result.intent === 'link') return { linked: { result: code, provider, failed: true } };
  // A sign-in return with nothing in progress, for someone already signed in, has nothing to say.
  if (signedIn && !result.from) return null;
  const screen = SIGN_IN_SCREENS.includes(result.from) ? result.from : (result.intent === 'signup' ? '/register' : '/login');
  return { navigate: withNextQuery(`${screen}?error=${enc(code)}${withProvider}`, result.next) };
}
