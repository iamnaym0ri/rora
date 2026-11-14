import {discordImportRequested,discordLinkRequested,mayReadDiscordConnections} from "../contracts/discordImport.js";
/**
 * Passport Setup — Google + Discord + Apple OAuth strategies.
 *
 * Uses passport.authenticate({ session: false }) to avoid Passport's
 * own session serialization — we use our existing req.session.user model.
 */

import { readFileSync } from "node:fs";
import passport from "passport";
import { OAuthStateStore } from "../contracts/oauthStateStore.js";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as DiscordStrategy } from "passport-discord-auth";
import { AppleStrategy } from "./appleOAuthStrategy.js";
import { createAppleClientSecretProvider } from "../contracts/appleClientSecret.js";
import {
  extractGoogleProfile,
  extractDiscordProfile,
  buildDiscordConnectorSnapshot,
} from "../contracts/oauthContracts.js";
import { logger } from "../../shared/logger.js";
import { googleBirthdayEnabled, GOOGLE_BIRTHDAY_SCOPE } from "../contracts/providerSignup.js";

// Passport serialize/deserialize stubs (we don't use passport sessions)
passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

/** How long we will wait on Discord before giving up on the extra call. */
const DISCORD_CONNECTIONS_TIMEOUT_MS = 4000;

/**
 * Read a person's linked accounts from Discord.
 *
 * Only ever called when the token actually carries the `connections` scope.
 *
 * Returns null on ANY failure rather than throwing. This call is a nice-to-have
 * that decorates a profile card — it must never be the reason a sign-in or an
 * account link fails. A null answer means "we did not learn anything", which
 * the re-sync treats as "leave what is already stored alone".
 */
async function fetchDiscordConnections(accessToken) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DISCORD_CONNECTIONS_TIMEOUT_MS);
  try {
    const res = await fetch("https://discord.com/api/users/@me/connections", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    });
    if (!res.ok) {
      logger.warn({ status: res.status, context: "discord.connections" }, "Could not read Discord connections");
      return null;
    }
    const body = await res.json();
    return Array.isArray(body) ? body : null;
  } catch (err) {
    logger.warn({ err, context: "discord.connections" }, "Discord connections request failed");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ─── Google Strategy ─────────────────────────────────────────────────

/** How long we will wait on Google's People API before profile setup simply asks for the birthday. */
const GOOGLE_BIRTHDAY_TIMEOUT_MS = 4000;

/**
 * Release 2.2.16 (owner brief, provider sign-up): the birthday from Google's People API, used only to skip the
 * birthday selector at profile setup. Never logged. The ACCOUNT birthday (the one Google holds for the account's age)
 * is preferred over a profile birthday; only the date parts are returned, and the caller keeps them only when they
 * are complete (day, month AND year: contracts/providerSignup.completeProviderBirthday). Any failure is "no birthday":
 * a sign-in or sign-up must never fail over it, the person enters the birthday instead.
 */
async function fetchGoogleBirthday(accessToken) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GOOGLE_BIRTHDAY_TIMEOUT_MS);
  try {
    const res = await fetch("https://people.googleapis.com/v1/people/me?personFields=birthdays", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    });
    if (!res.ok) {
      logger.warn({ status: res.status, context: "google.birthday" }, "Could not read the Google birthday");
      return null;
    }
    const body = await res.json();
    const birthdays = Array.isArray(body?.birthdays) ? body.birthdays.filter((b) => b && typeof b.date === "object") : [];
    const chosen = birthdays.find((b) => b.metadata?.source?.type === "ACCOUNT")
      || birthdays.find((b) => b.metadata?.primary === true)
      || birthdays[0];
    if (!chosen) return null;
    const { year, month, day } = chosen.date;
    return { year, month, day };
  } catch (err) {
    logger.warn({ errorClass: err?.name || "Error", context: "google.birthday" }, "Google birthday request failed");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || "/rora/main/auth/google/callback",
        scope: ["profile", "email"],
        // CSRF for the OAuth round trip. This is a CONSTRUCTOR option — passing
        // `state: true` to passport.authenticate() does nothing, because the
        // state store is chosen here (passport-oauth2/lib/strategy.js:106-113).
        // Without it the callback accepts any authorization code handed to it,
        // which is how an attacker gets their own provider account linked to
        // someone else's session.
        state: true,
      },
      // Five arguments, so passport-oauth2 hands us `params` (the token response, with the scope Google ACTUALLY
      // granted). Release 2.2.16: the birthday is read only when the operator switch is on AND the person granted it.
      async (accessToken, refreshToken, params, profile, done) => {
        try {
          const normalized = extractGoogleProfile(profile);
          const granted = String(params?.scope || "").split(/\s+/);
          if (googleBirthdayEnabled() && granted.includes(GOOGLE_BIRTHDAY_SCOPE)) {
            const birthday = await fetchGoogleBirthday(accessToken);
            if (birthday) normalized.birthday = birthday;
          }
          return done(null, normalized);
        } catch (err) {
          return done(err);
        }
      }
    )
  );
  logger.info("Google strategy registered");
} else {
  logger.warn("Google OAuth not configured - missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET");
}

// ─── Discord Strategy ────────────────────────────────────────────────

if (process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET) {
  passport.use(
    new DiscordStrategy(
      {
        clientId: process.env.DISCORD_CLIENT_ID,
        clientSecret: process.env.DISCORD_CLIENT_SECRET,
        callbackUrl: process.env.DISCORD_CALLBACK_URL || "/rora/main/auth/discord/callback",
        // The widest scope this strategy may ever request. The actual request
        // is narrowed per flow at the route (login asks for identify+email;
        // only linking asks for connections).
        scope: ["identify", "email"],
        passReqToCallback: true,
        // CRITICAL: do the connections fetch ourselves.
        //
        // passport-discord-auth's own fetchScope gates on the CONSTRUCTOR
        // scope, not on what the token was actually granted
        // (`if (!this.scope.includes(e)) return done(null, null)`). With
        // `connections` listed above, it would call /users/@me/connections on
        // every LOGIN too — where the token only carries identify+email —
        // get a 401, and fail the entire profile fetch. That breaks sign-in.
        fetchScope: false,
        // Same as Google. passport-discord-auth spreads its options into the
        // passport-oauth2 constructor, so `state` reaches the same code path.
        state: true,
        store: new OAuthStateStore("discord"),
      },
      // Six arguments with request forwarding, so passport hands us `params` — the token response,
      // which carries the scope Discord ACTUALLY granted. That is the only
      // trustworthy signal for whether /users/@me/connections is callable.
      async (req, accessToken, refreshToken, params, profile, done) => {
        try {
          const grantedScopes = String(params?.scope || "")
            .split(/[\s,+]+/)
            .filter(Boolean);
          const mayReadConnections = mayReadDiscordConnections(req, grantedScopes.join(" "));

          const connections = mayReadConnections
            ? await fetchDiscordConnections(accessToken)
            : null;

          // The normalized profile is the shared auth shape both providers
          // produce. The connector snapshot rides alongside it and is read only
          // by the account-linking and re-sync paths.
          const normalized = extractDiscordProfile(profile);
          // 2.2.18 item 7: a link round trip keeps the profile (identity only unless the import was asked for), so
          // the owner's own connector can show a plain link; a sign-in builds none, as before.
          const snapshot = discordImportRequested(req) || discordLinkRequested(req) ? buildDiscordConnectorSnapshot({
            ...profile,
            connections: connections || [],
          }) : null;

          return done(null, {
            ...normalized,
            connectorSnapshot: snapshot
              ? {
                ...snapshot,
                // Lets the re-sync tell "no connections" apart from "we did not
                // look". Overwriting a good list with an empty one because the
                // login flow never asked for the scope would silently destroy
                // data the person deliberately linked.
                connectionsFetched: mayReadConnections && Array.isArray(connections),
              }
              : null,
          });
        } catch (err) {
          return done(err);
        }
      }
    )
  );
  logger.info("Discord strategy registered");
} else {
  logger.warn("Discord OAuth not configured - missing DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET");
}

// ─── Apple Strategy ──────────────────────────────────────────────────
//
// Sign in with Apple exists because Apple's App Review guideline 4.8 requires
// an equivalent privacy-focused login wherever an app offers third-party
// sign-in, and Rora offers Google and Discord. Without it the iOS build is
// rejected.
//
// Four things are genuinely different from the two strategies above, and each
// one is handled where it belongs:
//
//   1. THE CLIENT SECRET IS NOT A STRING. Apple issues a `.p8` ES256 private
//      key; the secret is a JWT minted from it that expires. The provider below
//      mints on demand and re-mints before expiry, so nothing has to remember
//      to rotate it. It is never logged.
//   2. THE CALLBACK IS A POST, because asking for the `name`/`email` scopes
//      forces `response_mode=form_post`. The route in mainController.js mounts
//      its own urlencoded parser for exactly this reason, and the callback
//      answers 303 so the browser converts the POST into a GET on the way to
//      the SPA.
//   3. THE IDENTITY IS AN id_token. There is no profile endpoint to call; the
//      signed JWT is the whole answer, and appleIdentity.js verifies it.
//   4. CSRF STATE IS NOT A CONSTRUCTOR FLAG HERE. Google and Discord pass
//      `state: true` because they sit on passport-oauth2, which picks a state
//      store in its constructor. This strategy is ours, so it takes the
//      OAuthStateStore directly and ALWAYS uses it — there is no way to
//      configure it off. It adds a per-attempt `nonce` on top, echoed inside
//      the signed token, which is protection Google and Discord do not have.
//
// Disabled by default: with no Apple registration in place, none of these
// variables are set and the strategy simply is not registered — the start
// route then lands on `oauth_provider_unavailable`, exactly like an
// unconfigured Google would.

const APPLE_PRIVATE_KEY = (() => {
  const inline = String(process.env.APPLE_PRIVATE_KEY || "").trim();
  if (inline) return inline;
  const path = String(process.env.APPLE_PRIVATE_KEY_PATH || "").trim();
  if (!path) return "";
  try {
    // Read once, at boot. A .p8 on disk is how a VPS deploy usually holds it;
    // a failure here must not be silent, because the symptom otherwise is
    // "Apple sign-in is unavailable" with no reason anywhere.
    return readFileSync(path, "utf8");
  } catch (err) {
    logger.error({ err, context: "oauth.apple" }, "APPLE_PRIVATE_KEY_PATH could not be read");
    return "";
  }
})();

const APPLE_CONFIGURED = Boolean(
  process.env.APPLE_CLIENT_ID
  && process.env.APPLE_TEAM_ID
  && process.env.APPLE_KEY_ID
  && APPLE_PRIVATE_KEY
  && process.env.APPLE_CALLBACK_URL,
);

if (APPLE_CONFIGURED) {
  try {
    const clientSecretProvider = createAppleClientSecretProvider({
      teamId: process.env.APPLE_TEAM_ID,
      clientId: process.env.APPLE_CLIENT_ID,
      keyId: process.env.APPLE_KEY_ID,
      privateKey: APPLE_PRIVATE_KEY,
      ttlSec: Number(process.env.APPLE_CLIENT_SECRET_TTL_SECONDS) || undefined,
    });

    passport.use(
      new AppleStrategy(
        {
          clientId: process.env.APPLE_CLIENT_ID,
          // A FUNCTION, not a value. Called per exchange so the secret is
          // always current; the strategy never holds an expiring string.
          clientSecret: () => clientSecretProvider.get(),
          // Apple validates this against the Return URL registered on the
          // Services ID, byte for byte. It must be absolute and https, and a
          // relative default (which Google and Discord tolerate) would be
          // rejected outright — so there is no fallback here on purpose.
          callbackUrl: process.env.APPLE_CALLBACK_URL,
          // `name` is the only chance we ever get at a display name: Apple
          // sends it on the first authorization and never again.
          scope: ["name", "email"],
          stateStore: new OAuthStateStore("apple"),
          // A native iOS build signs in against the app's bundle id, so its
          // id_token carries a different `aud`. Listing it here lets the same
          // verification path serve both without weakening the check — an
          // empty list still means "only the Services ID".
          additionalAudiences: String(process.env.APPLE_NATIVE_CLIENT_IDS || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
        (req, tokens, identity, profile, done) => {
          try {
            // `tokens` carries Apple's refresh token, and its one use is the
            // revocation call at account purge. It rides the profile so the
            // branch that knows the account id can seal it; it is never logged
            // and never leaves the server.
            const refreshToken = String(tokens?.refresh_token || "").trim();
            return done(null, refreshToken ? { ...profile, providerRefreshToken: refreshToken } : profile);
          } catch (err) {
            return done(err);
          }
        },
      ),
    );
    logger.info("Apple strategy registered");
  } catch (err) {
    // A bad key must not take the process down — Google and Discord sign-in
    // have to keep working. It must be loud, though: this is the difference
    // between "Apple is off" and "Apple is broken".
    logger.error(
      { err: { name: err?.name, reason: err?.reason, message: err?.message }, context: "oauth.apple" },
      "Apple OAuth is configured but the strategy could not be built",
    );
  }
} else {
  logger.warn(
    "Apple OAuth not configured - missing APPLE_CLIENT_ID / APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY (or APPLE_PRIVATE_KEY_PATH) / APPLE_CALLBACK_URL",
  );
}

export default passport;
