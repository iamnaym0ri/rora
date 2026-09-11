// SELF-VERSE SIGNALS — Phase 4A Routes
//
// Mounted under /verses alongside the resource sub-routers. Both endpoints are
// verse-scoped by :id and authenticated; the controller owns the trust chain
// (server-resolved recipe key, Mode-2 membership identity, fail-closed target
// access) and the service owns validation/weights/persistence.
//
// This is DELIBERATELY a new endpoint (Phase 4A brief, Option B) instead of a
// branch inside the legacy POST /verses/feed/event: that path is coupled to
// the Aesthetic Verse taste pipeline (verse_feed_events +
// verse_feed_user_profiles keyed by verse_type) and its schema strips the
// session/duration fields generic signals need. The legacy route is preserved
// byte-for-byte for predefined verses.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { validate } from "../../middlewares/validate.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { selfVerseSignalSchema } from "../schemas/selfVerseSignalSchema.js";
import * as ctrl from "./selfVerseSignalController.js";

// Same per-user rate-limit helper shape as verseController's local one.
function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const uid = req.session?.user?.id || req.user?.id;
    if (!uid) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${uid}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

const router = express.Router();

// Record one behavioral signal (viewer-scoped, instance-native).
router.post(
  "/:id/self-verse/signals",
  requireAuth,
  rateLimit("svsig", 60, 180),
  validate(selfVerseSignalSchema),
  ctrl.recordSignal
);

// The viewer's OWN durable suppression list (hide / not-interested) for this
// verse + recipe. Never anyone else's.
router.get(
  "/:id/self-verse/signals/suppressions",
  requireAuth,
  rateLimit("svsigsup", 60, 60),
  ctrl.listMySuppressions
);

export default router;
