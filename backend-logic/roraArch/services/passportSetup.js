import {discordImportRequested,mayReadDiscordConnections} from "../contracts/discordImport.js";
/**
 * Passport Setup — Google + Discord OAuth strategies.
 *
 * Uses passport.authenticate({ session: false }) to avoid Passport's
 * own session serialization — we use our existing req.session.user model.
 */

import passport from "passport";
import { OAuthStateStore } from "../contracts/oauthStateStore.js";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as DiscordStrategy } from "passport-discord-auth";
import {
  extractGoogleProfile,
  extractDiscordProfile,
  buildDiscordConnectorSnapshot,
} from "../contracts/oauthContracts.js";
import { logger } from "../../shared/logger.js";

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
      (accessToken, refreshToken, profile, done) => {
        try {
          const normalized = extractGoogleProfile(profile);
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
          const snapshot = discordImportRequested(req) ? buildDiscordConnectorSnapshot({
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

export default passport;
