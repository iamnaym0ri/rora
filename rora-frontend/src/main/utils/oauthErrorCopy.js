/**
 * One vocabulary for every way an OAuth round trip can end.
 *
 * Sign-in, sign-up and account linking all come back as a `?error=` (or
 * `?connected=`) on a redirect, and before this file each screen mapped a
 * handful of codes on its own and silently ignored the rest. A person who hit
 * an unmapped code — `oauth_email_match_needs_link` was the common one — landed
 * on the login page with the query string stripped and NO message at all.
 *
 * On an auth surface that is the worst possible outcome: the product looks
 * broken and the person has no idea what to do next. So the rule here is that
 * every code the backend can emit has a sentence, and every sentence names the
 * next action.
 *
 * Codes are emitted by:
 *   - backend-logic/roraArch/services/authOnboardingService.js
 *   - backend-logic/roraArch/mainController.js (classifyOAuthFailure)
 *
 * Keep this file and those two in step — `oauthErrorCopy.contract.mjs` fails
 * the build if a backend code has no entry here.
 */

export const OAUTH_PROVIDER_LABELS = {
  google: "Google",
  discord: "Discord",
  apple: "Apple",
  spotify: "Spotify",
};

export function providerLabel(provider) {
  const key = String(provider || "").trim().toLowerCase();
  return OAUTH_PROVIDER_LABELS[key] || "your provider";
}

/**
 * Every code the backend can put in `?error=`.
 *
 * Each entry is a function of the provider label so the copy can name the
 * actual service rather than saying "the provider".
 *
 *   variant  — "is-error" for something that went wrong, "is-warning" for a
 *              refusal that is working as intended, "is-neutral" for a confirmation step.
 *   action   — what the screen should offer. Screens that cannot offer it just
 *              show the message.
 */
const CODES = {
  region_required: () => ({ title: "Choose your state to continue", message: "One more detail is needed to finish signing in. Choose the U.S. state or territory where you are now.", variant: "is-neutral", action: "confirm_region" }),
  country_not_available: () => ({ title: "Account availability", message: "Rora isn't available in your country yet.", variant: "is-warning", action: "password_login" }),
  region_requires_adult: () => ({ title: "Account availability", message: "Rora isn't available to people under 18 in your state yet.", variant: "is-warning", action: "contact" }),
  eligibility_review_required: () => ({ title: "Birthday review needed", message: "We cannot continue this registration. Contact rora-contact@rorasocial.com if the birthday was entered incorrectly.", variant: "is-warning", action: "contact" }),
  eligibility_required: () => ({ title: "Enter your birthday", message: "Return to Create account and enter your birthday before continuing.", variant: "is-warning", action: "signup" }),
  eligibility_changed: () => ({ title: "Birthday review needed", message: "Your birthday does not match this registration. Contact us to correct a mistake.", variant: "is-warning", action: "contact" }),
  eligibility_session_required: () => ({ title: "Return to registration", message: "Use the browser where you began registration, with session cookies enabled.", variant: "is-warning", action: "signup" }),
  eligibility_unavailable: () => ({ title: "Birthday check unavailable", message: "We cannot check your birthday right now. Please try again later.", variant: "is-error", action: "retry" }),
  account_deactivated: () => ({ title: "Account unavailable", message: "Your account is deactivated. Sign in to review its status, or contact us for help.", variant: "is-warning", action: "password_login" }),
  // ── Refusals that are the system working correctly ──────────────────
  oauth_email_match_confirm_link: (p) => ({
    title: `Connect ${p} to your Rora account`,
    message: `That email already belongs to a Rora account. Confirm its password once to connect ${p}. Your profile, content, and password stay the same; you can then sign in either way.`,
    variant: "is-neutral",
    action: "confirm_link",
  }),
  oauth_link_context_unavailable: () => ({
    title: "Connection request unavailable",
    message: "Start with Google or Discord again to connect it, or sign in normally with your password.",
    variant: "is-warning",
    action: "retry",
  }),
  oauth_two_factor_required: () => ({
    title: "One more sign-in check",
    message: "Your provider confirmed your identity. Enter the Rora sign-in code sent to your email to finish.",
    variant: "is-neutral",
    action: "none",
  }),
  oauth_email_match_needs_link: (p) => ({
    title: `That email already has a Rora account`,
    message: `An account already uses the email on your ${p}. For your security we won't link them automatically — sign in with your password, then connect ${p} from Settings.`,
    variant: "is-warning",
    action: "password_login",
  }),
  oauth_not_linked: (p) => ({
    title: `This ${p} account isn't linked yet`,
    message: `No Rora account is connected to this ${p} account. Sign in with your password and connect ${p} in Settings, or create a new account with ${p}.`,
    variant: "is-warning",
    action: "link_or_signup",
  }),
  provider_not_linked: (p) => CODES.oauth_not_linked(p),
  oauth_already_signed_in: (p) => ({
    title: "You're already signed in",
    message: `You're signed in already, so we didn't start a new account. To add ${p} to this account, use Connect below.`,
    variant: "is-warning",
    action: "connect",
  }),
  signup_waitlist_only: () => ({
    title: "New signups are paused",
    message: "Rora isn't open for new accounts right now. Join the waitlist and we'll let you know the moment it reopens.",
    variant: "is-warning",
    action: "waitlist",
  }),

  // ── The person stopped, or the provider stopped them ────────────────
  oauth_cancelled: (p) => ({
    title: "Sign-in cancelled",
    message: `You cancelled before ${p} finished. Nothing was changed — you can try again whenever you're ready.`,
    variant: "is-warning",
    action: "retry",
  }),
  oauth_provider_refused: (p) => ({
    title: `${p} declined the request`,
    message: `${p} refused to complete sign-in. That usually means permission was denied, or the ${p} account has a restriction on it. Try again, or use your email and password.`,
    variant: "is-error",
    action: "retry",
  }),

  // ── Something in the round trip broke ───────────────────────────────
  oauth_state_mismatch: (p) => ({
    title: "That sign-in link expired",
    message: `The security check on your ${p} sign-in didn't match, usually because the link sat too long or was opened in a different browser. Start again from this page.`,
    variant: "is-error",
    action: "retry",
  }),
  oauth_provider_unreachable: (p) => ({
    title: `Couldn't reach ${p}`,
    message: `We couldn't get a response from ${p}. This is on their side or the network, not your account. Try again in a moment.`,
    variant: "is-error",
    action: "retry",
  }),
  oauth_token_exchange_failed: (p) => ({
    title: `${p} sign-in didn't complete`,
    message: `${p} approved you but the final handshake failed. Try again — if it keeps happening, use your email and password and let us know.`,
    variant: "is-error",
    action: "retry",
  }),
  oauth_profile_unavailable: (p) => ({
    title: `Couldn't read your ${p} profile`,
    message: `${p} signed you in but wouldn't share your profile. Check that you allowed email access, then try again.`,
    variant: "is-error",
    action: "retry",
  }),
  // Apple's own shape of failure. Apple does not hand us a profile to read —
  // it hands us a signed token, and this is what "the signature, the audience,
  // the expiry or the one-time nonce did not check out" looks like from the
  // outside. Deliberately says nothing about WHICH check failed: the person
  // cannot act on that and anyone probing the callback should not learn it.
  oauth_identity_unverified: (p) => ({
    title: `Couldn't confirm that ${p} sign-in`,
    message: `${p} sent us a sign-in we couldn't verify, so we stopped rather than guess. Nothing was changed. Try again from this page — if it keeps happening, sign in with your email and password.`,
    variant: "is-error",
    action: "retry",
  }),
  oauth_provider_unavailable: (p) => ({
    title: `${p} sign-in is unavailable`,
    message: `${p} sign-in isn't switched on right now. Use your email and password, or another provider.`,
    variant: "is-error",
    action: "password_login",
  }),
  session_missing: (p) => ({
    title: "Your session didn't stick",
    message: `${p} signed you in but the session didn't survive the redirect. This is usually a browser blocking cookies. Try again, and allow cookies for Rora if you're in private browsing.`,
    variant: "is-error",
    action: "retry",
  }),
  oauth_failed: (p) => ({
    title: `${p} sign-in failed`,
    message: `Something went wrong partway through. Try again — if it keeps happening, sign in with your email and password.`,
    variant: "is-error",
    action: "retry",
  }),
  google_failed: () => CODES.oauth_failed("Google"),
  discord_failed: () => CODES.oauth_failed("Discord"),
  apple_failed: () => CODES.oauth_failed("Apple"),
  not_authenticated: () => ({
    title: "Please sign in first",
    message: "That action needs you to be signed in.",
    variant: "is-warning",
    action: "retry",
  }),

  // ── Account linking ─────────────────────────────────────────────────
  connect_requires_login: () => ({
    title: "Sign in to connect an account",
    message: "You need to be signed in before you can link a provider. Sign in, then try again from Settings.",
    variant: "is-warning",
    action: "retry",
  }),
  connect_session_lost: (p) => ({
    title: "You were signed out mid-way",
    message: `Your session ended while ${p} was confirming, so nothing was linked. Sign in and try connecting again.`,
    variant: "is-error",
    action: "retry",
  }),
  connect_taken_by_other_account: (p) => ({
    title: `That ${p} account is already in use`,
    message: `This ${p} account is linked to a different Rora account. Disconnect it there first, or link a different ${p} account.`,
    variant: "is-error",
    action: "none",
  }),
  connect_other_account_of_same_provider: (p) => ({
    title: `You already have ${p} connected`,
    message: `This account is already linked to a different ${p} account. Disconnect that one before linking a new one.`,
    variant: "is-warning",
    action: "none",
  }),
  connect_failed: (p) => ({
    title: `Couldn't connect ${p}`,
    message: `Something went wrong while linking your ${p} account. Nothing was changed — try again.`,
    variant: "is-error",
    action: "retry",
  }),
  google_link_failed: () => CODES.connect_failed("Google"),
  discord_link_failed: () => CODES.connect_failed("Discord"),
  apple_link_failed: () => CODES.connect_failed("Apple"),

  // ── Connectors (Spotify and anything that follows it) ───────────────
  // A connector round trip fails in the same shapes as sign-in, so it reads
  // from the same vocabulary instead of printing whatever the service said.
  connector_not_configured: (p) => ({
    title: `${p} isn't available yet`,
    message: `Connecting ${p} isn't switched on right now. Nothing was changed — try again later.`,
    variant: "is-warning",
    action: "none",
  }),
  connector_requires_login: (p) => ({
    title: "Sign in first",
    message: `You need to be signed in to Rora before connecting ${p}. Sign in, then start again.`,
    variant: "is-warning",
    action: "retry",
  }),
  connector_cancelled: (p) => ({
    title: "Connection cancelled",
    message: `You cancelled before ${p} finished. Nothing was connected — you can try again whenever you're ready.`,
    variant: "is-warning",
    action: "retry",
  }),
  connector_provider_refused: (p) => ({
    title: `${p} declined the request`,
    message: `${p} wouldn't approve the connection. That usually means permission was denied. Try again, or check the permissions on your ${p} account.`,
    variant: "is-error",
    action: "retry",
  }),
  connector_state_mismatch: (p) => ({
    title: "That link expired",
    message: `The security check on your ${p} connection didn't match, usually because the page sat too long or was opened in another browser. Start again from Rora.`,
    variant: "is-error",
    action: "retry",
  }),
  connector_incomplete_return: (p) => ({
    title: `${p} sent us back early`,
    message: `${p} returned without finishing the connection. Nothing was changed — try again.`,
    variant: "is-error",
    action: "retry",
  }),
  connector_token_exchange_failed: (p) => ({
    title: `${p} connection didn't complete`,
    message: `${p} approved you but the final handshake failed. Nothing was connected — try again in a moment.`,
    variant: "is-error",
    action: "retry",
  }),
  connector_save_failed: (p) => ({
    title: "We couldn't save that connection",
    message: `${p} approved the connection but we couldn't store it. Try again — if it keeps happening, let us know.`,
    variant: "is-error",
    action: "retry",
  }),
  connector_disconnect_failed: (p) => ({
    title: `Couldn't disconnect ${p}`,
    message: `Something went wrong while removing your ${p} connection. It is still connected — try again.`,
    variant: "is-error",
    action: "retry",
  }),
  connector_failed: (p) => ({
    title: `Couldn't connect ${p}`,
    message: `Something went wrong partway through. Nothing was connected — try again.`,
    variant: "is-error",
    action: "retry",
  }),

  // ── The round trip came back carrying nothing at all ────────────────
  // Someone started a provider sign-in and landed back here with no result:
  // a closed provider tab, a back button, a redirect that lost its query.
  // This used to print an internal tripwire sentence naming backend logs.
  pending_unknown: (p) => ({
    title: "Sign-in didn't finish",
    message: `We never heard back from ${p}, so nothing was changed. Try again, or sign in with your email and password.`,
    variant: "is-warning",
    action: "retry",
  }),
};

/** Every code this module knows. Used by the contract test. */
export const KNOWN_OAUTH_ERROR_CODES = Object.keys(CODES);

/**
 * Resolve a code into displayable copy.
 *
 * An unknown code still gets a real sentence rather than silence — if the
 * backend ever adds one we haven't mapped, the person still learns that
 * something failed and what to do, and the code is shown so it can be reported.
 */
/**
 * Release 2.2.16 (owner brief 1): with no known provider the label is "your provider", and a sentence written as
 * "your ${p}" read "your your provider" (the A16's expired sign-in). Every sentence is tidied for that case only: the
 * doubled possessive goes, "the/this your provider" reads "the/this provider", and a sentence that now starts with it
 * starts with a capital. A known provider's sentences are never touched.
 */
function tidyUnknownProvider(text) {
  if (typeof text !== "string" || !text) return text;
  return text
    .replace(/\b([Yy])our your provider\b/g, "$1our provider")
    .replace(/\b([Tt]he|[Tt]his|[Tt]hat) your provider\b/g, "$1 provider")
    .replace(/(^|[.!?]\s+)your provider\b/g, "$1Your provider");
}
function forProvider(copy, provider) {
  if (OAUTH_PROVIDER_LABELS[String(provider || "").trim().toLowerCase()]) return copy;
  return { ...copy, title: tidyUnknownProvider(copy.title), message: tidyUnknownProvider(copy.message) };
}

export function describeOAuthError(code, provider) {
  const key = String(code || "").trim().toLowerCase();
  if (!key) return null;

  const label = providerLabel(provider);
  const build = CODES[key];
  if (build) {
    return forProvider({ code: key, provider: String(provider || "").trim().toLowerCase(), ...build(label) }, provider);
  }

  return {
    code: key,
    provider: String(provider || "").trim().toLowerCase(),
    title: "Sign-in didn't complete",
    message: `Something went wrong and we couldn't finish. Try again, or sign in with your email and password. (Reference: ${key})`,
    variant: "is-error",
    action: "retry",
  };
}


/**
 * Copy for a successful link, including the "you already had this" case —
 * pressing Connect twice is not an error and shouldn't read like one.
 */
export function describeConnectSuccess(provider, alreadyConnected = false) {
  const label = providerLabel(provider);
  return alreadyConnected
    ? { title: `${label} was already connected`, message: `This account is already linked to that ${label} account. Nothing changed.`, variant: "is-neutral" }
    : { title: `${label} connected`, message: `You can now sign in to Rora with ${label}.`, variant: "is-success" };
}
