/**
 * Bearer auth for the audience API (Track A / A2c, R7).
 *
 * EVERY REQUEST IS JUDGED FRESH. The token row, its expiry, its revocation,
 * its scopes and its Verse fleet are read per request. There is no cache, so
 * revoking a token or transferring a Verse takes effect on the next call
 * rather than whenever something expires.
 *
 * WHAT IS LOGGED. Request id, token id, scope and the authorized Verse ids.
 * Never the bearer value, never a feedback body. The token is hashed before
 * anything is logged about it, and the raw header is not kept.
 */
import { logger } from "../../shared/logger.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import {
  audienceTokenHash, authorizedVerseIds, hasScope, isTokenLive, readBearerToken,
} from "./audienceTokenContract.js";
import { audienceTokenModel } from "./audienceTokenModel.js";

/** Per token and scope, so a metrics sweep cannot exhaust a feedback read. */
export const RATE_WINDOW_SECONDS = 60;
export const RATE_LIMIT_PER_WINDOW = 120;

/** One answer for every refusal a caller must not be able to probe with. */
const UNAUTHORIZED = Object.freeze({ ok: false, code: "unauthorized", error: "Unauthorized." });

export function makeAudienceAuth({
  model = audienceTokenModel,
  limiter = rateLimitKeyed,
  log = logger,
  now = () => Date.now(),
} = {}) {
  /**
   * Express middleware factory. `requireScope` is one of the two read scopes;
   * a token without it is refused exactly as an unknown token is.
   */
  return function requireAudienceScope(requiredScope) {
    return async (req, res, next) => {
      res.set("Cache-Control", "private, no-store");
      const token = readBearerToken(req.get("authorization"));
      if (!token) return res.status(401).json(UNAUTHORIZED);

      let row;
      try {
        row = await model.fetchTokenByHash(audienceTokenHash(token));
      } catch (error) {
        if (model.isAudienceStoreMissing(error)) return res.status(503).json({ ok: false, code: "audience_store_unavailable", error: "Unavailable." });
        log.error({ err: error, where: "audience.auth" }, "Audience token lookup failed");
        return res.status(500).json({ ok: false, code: "audience_auth_failed", error: "Unavailable." });
      }

      // Unknown, expired and revoked are one answer outwards, three in the log.
      if (!row) {
        log.warn({ where: "audience.auth", reason: "unknown_token" }, "Audience request refused");
        return res.status(401).json(UNAUTHORIZED);
      }
      if (!isTokenLive(row, now())) {
        log.warn({ where: "audience.auth", tokenId: row.id, reason: row.revoked_at ? "revoked" : "expired" },
          "Audience request refused");
        return res.status(401).json(UNAUTHORIZED);
      }
      if (!hasScope(row, requiredScope)) {
        log.warn({ where: "audience.auth", tokenId: row.id, reason: "scope_missing", scope: requiredScope },
          "Audience request refused");
        return res.status(403).json({ ok: false, code: "scope_required", error: "This token does not carry that scope." });
      }

      const { allowed } = await limiter({
        key: `audience:${row.id}:${requiredScope}`,
        windowSec: RATE_WINDOW_SECONDS,
        limit: RATE_LIMIT_PER_WINDOW,
      });
      if (!allowed) {
        return res.status(429).json({ ok: false, code: "rate_limited", error: "Too many requests. Try again shortly." });
      }

      // The fleet, recomputed now. A Verse that changed owner since its grant
      // is not in it, whatever the grant row says.
      let fleet = { allowed: [], dropped: [] };
      try {
        const grants = await model.listGrants(row.id);
        const owners = await model.fetchVerseOwners(grants.map((g) => Number(g.verse_id)));
        fleet = authorizedVerseIds({ grants, ownersByVerseId: owners });
      } catch (error) {
        log.error({ err: error, tokenId: row.id, where: "audience.fleet" }, "Audience fleet resolution failed");
        return res.status(500).json({ ok: false, code: "audience_auth_failed", error: "Unavailable." });
      }

      if (fleet.dropped.length) {
        log.info({
          tokenId: row.id,
          where: "audience.fleet",
          dropped: fleet.dropped.map((d) => `${d.verseId}:${d.reason}`),
        }, "Verses dropped from an audience fleet");
      }

      req.audience = {
        tokenId: row.id,
        tokenTail: row.token_tail,
        scopes: row.scopes,
        scope: requiredScope,
        verseIds: fleet.allowed,
        droppedVerseIds: fleet.dropped,
      };

      log.info({
        requestId: req.id || req.get("x-request-id") || null,
        tokenId: row.id,
        scope: requiredScope,
        action: `${req.method} ${req.route?.path || req.path}`,
        verseIds: fleet.allowed,
      }, "Audience API request");

      // Bookkeeping, isolated and non-fatal: it touches the token registry
      // only, never product state, and a failure must not fail a read.
      model.touchLastUsed(row.id).catch((error) => {
        log.warn({ err: error, tokenId: row.id, where: "audience.touch" }, "Could not record token last use");
      });

      return next();
    };
  };
}

export const requireAudienceScope = makeAudienceAuth();
