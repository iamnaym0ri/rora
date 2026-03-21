/**
 * Passport Setup — Google + Discord OAuth strategies.
 *
 * Uses passport.authenticate({ session: false }) to avoid Passport's
 * own session serialization — we use our existing req.session.user model.
 */

import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as DiscordStrategy } from "passport-discord-auth";
import { extractGoogleProfile, extractDiscordProfile } from "../contracts/oauthContracts.js";
import { logger } from "../../shared/logger.js";

// Passport serialize/deserialize stubs (we don't use passport sessions)
passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

// ─── Google Strategy ─────────────────────────────────────────────────

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || "/rora/main/auth/google/callback",
        scope: ["profile", "email"],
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
        scope: ["identify", "email"],
      },
      (accessToken, refreshToken, profile, done) => {
        try {
          const normalized = extractDiscordProfile(profile);
          return done(null, normalized);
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
