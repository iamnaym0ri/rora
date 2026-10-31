/**
 * MAIN-B5 §10.3 (C5-10.3): "Share profile within Rora" recipient search.
 *
 * GET /rora/main/share/profile/recipients?q=<username>&limit=<1..20>
 *
 * The same username matching as main Search (`searchUsersByUsername`: prefix
 * ranked, case-insensitive, `%`/`_` literal) and the same exclusions (blocked
 * either way, dormant accounts, 16-17 accounts kept from adults), plus hidden
 * accounts and the viewer. Each
 * candidate says whether a profile can be sent to them now: `canSend` follows
 * the recipient's own messaging policy, exactly as a new DM does. Sending is
 * `POST /rora/main/feed/share` with `contentType: "profile"` (C5-10.3).
 */
import { logger } from "../../shared/logger.js";
import * as identityModel from "../models/identityModel.js";
import * as blockModel from "../models/blockModel.js";
import * as socialModel from "../models/socialModel.js";
import { normalizeUsernameSearchLimit, normalizeUsernameSearchQuery } from "../contracts/userSearchContract.js";
import { resolveProfilePicture } from "../contracts/profileDefaults.js";
import { cachedMinorModeFor, checkDirectMessagePolicy } from "../contracts/directMessagePolicy.js";
import { isAccountHiddenForShare } from "../../shareArch/shareModel.js";
import { hiddenFromViewer } from "./minorModeRules.js";

const MAX_LIMIT = 20;

export async function searchProfileShareRecipients(req, res) {
  const viewerId = Number(req.session?.user?.id || req.user?.id);
  if (!Number.isSafeInteger(viewerId) || viewerId <= 0) return res.status(401).json({ code: "unauthenticated" });
  const query = normalizeUsernameSearchQuery(req.query?.q);
  const limit = Math.min(normalizeUsernameSearchLimit(req.query?.limit), MAX_LIMIT);
  res.set?.("Cache-Control", "private, no-store");
  if (!query) return res.json({ query: "", users: [] });

  try {
    const candidates = (await identityModel.searchUsersByUsername(query, { limit: limit + 1 }))
      .filter((candidate) => Number(candidate.id) !== viewerId);
    const ids = candidates.map((candidate) => Number(candidate.id));
    const { listActiveDeactivatedUserIds } = await import("../models/accountLifecycleModel.js");
    const [blocked, dormant, friends] = await Promise.all([
      blockModel.getBidirectionalBlockedIds(viewerId),
      listActiveDeactivatedUserIds(ids),
      socialModel.myFriends(viewerId),
    ]);
    const friendIds = new Set((friends || []).map((row) => Number(row.friend_id)));
    // PS-SAFE-API-014 (16-9): no 16-17 account in an adult's list unless it is their friend.
    const hiddenMinors = await hiddenFromViewer(viewerId, ids, { friendIds });
    const excluded = new Set([...(blocked || []), ...(dormant || []), ...hiddenMinors].map(Number));
    const kept = candidates.filter((candidate) => !excluded.has(Number(candidate.id))).slice(0, limit);
    // PS-SAFE-API-014 v2: the follow rule reads the viewer's rules once for the whole list.
    const rulesFor = cachedMinorModeFor();
    const users = (await Promise.all(kept.map(async (candidate) => {
      const userId = Number(candidate.id);
      if (await isAccountHiddenForShare(userId)) return null;
      const policy = await checkDirectMessagePolicy(userId, viewerId, { rulesFor });
      return {
        userId,
        username: candidate.username || null,
        displayName: candidate.name || candidate.username || "Rora user",
        profilePicture: resolveProfilePicture(candidate.pfp),
        isFriend: friendIds.has(userId),
        canSend: policy.allowed === true,
        ...(policy.allowed ? {} : { unavailableReason: policy.policy === "unavailable" ? "unavailable" : "messaging_policy" }),
      };
    }))).filter(Boolean);
    return res.json({ query, users });
  } catch (err) {
    logger.warn({ err, context: "profileShareRecipients" }, "Profile share recipients unavailable");
    res.set?.("Retry-After", "3");
    return res.status(503).json({ code: "share_recipients_unavailable", error: "People could not be searched right now." });
  }
}
