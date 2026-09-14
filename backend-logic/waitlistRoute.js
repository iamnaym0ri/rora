/**
 * Waitlist Signup — Public Endpoint
 *
 * POST /waitlist — no auth, no CSRF, rate-limited to 3/IP/hour.
 * Write-only from the public side (RLS enforced in Supabase).
 */

import { emailIndex, protectedFieldsMode, sealEmail } from "./roraArch/contracts/protectedFields.js";
import { Router } from "express";
import { supabase } from "./shared/db.js";
import { validate } from "./middlewares/validate.js";
import { logger } from "./shared/logger.js";
import { waitlistSchema } from "./roraArch/schemas/waitlistSchema.js";

const router = Router();

// ─── Rate Limiter (in-memory, per IP) ───────────────────────────────

const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_MAX = 3;
const ipHits = new Map();

function rateLimit(req, res, next) {
  const ip = req.ip || req.connection?.remoteAddress || "unknown";
  const now = Date.now();

  let entry = ipHits.get(ip);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    entry = { windowStart: now, count: 0 };
    ipHits.set(ip, entry);
  }

  entry.count++;
  if (entry.count > RATE_MAX) {
    return res.status(429).json({ error: "Too many requests. Please try again later." });
  }

  next();
}

// Periodically clean stale entries (every 10 minutes)
setInterval(() => {
  const cutoff = Date.now() - RATE_WINDOW_MS;
  for (const [ip, entry] of ipHits) {
    if (entry.windowStart < cutoff) ipHits.delete(ip);
  }
}, 10 * 60 * 1000).unref();

// ─── Email Validation ───────────────────────────────────────────────

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "throwaway.email",
  "sharklasers.com",
  "10minutemail.com",
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(email) {
  if (!email || typeof email !== "string") return { valid: false, error: "Invalid email address" };

  const trimmed = email.trim().toLowerCase();

  // Basic format
  if (!EMAIL_REGEX.test(trimmed)) return { valid: false, error: "Invalid email address" };

  // Exactly one @
  if ((trimmed.match(/@/g) || []).length !== 1) return { valid: false, error: "Invalid email address" };

  // No spaces
  if (/\s/.test(trimmed)) return { valid: false, error: "Invalid email address" };

  // No consecutive dots
  if (/\.\./.test(trimmed)) return { valid: false, error: "Invalid email address" };

  const [, domain] = trimmed.split("@");

  // Domain must have at least one dot
  if (!domain || !domain.includes(".")) return { valid: false, error: "Invalid email address" };

  // TLD must be at least 2 characters
  const tld = domain.split(".").pop();
  if (!tld || tld.length < 2) return { valid: false, error: "Invalid email address" };

  // Disposable domain check
  if (DISPOSABLE_DOMAINS.has(domain)) return { valid: false, error: "Please use a permanent email address" };

  return { valid: true, email: trimmed };
}

// ─── Endpoint ───────────────────────────────────────────────────────

router.post("/", rateLimit, validate(waitlistSchema), async (req, res) => {
  try {
    const { email, name, instagram_handle, reason } = req.body;

    // Validate email
    const emailResult = validateEmail(email);
    if (!emailResult.valid) {
      return res.status(400).json({ error: emailResult.error });
    }

    // Sanitize inputs
    const cleanName = name ? String(name).trim() || null : null;
    let cleanHandle = instagram_handle ? String(instagram_handle).trim() || null : null;
    if (cleanHandle && cleanHandle.startsWith("@")) {
      cleanHandle = cleanHandle.slice(1);
    }
    const cleanReason = reason ? String(reason).trim() || null : null;

    // Insert
    const protectedMode = protectedFieldsMode();
    const { error } = await supabase
      .from("waitlist_signups")
      .insert({
        // Sealed mode: the index keeps duplicates out (waitlist_signups_email_bidx_uniq)
        // and nothing reads the address back except an operator export.
        email: protectedMode === "sealed" ? null : emailResult.email,
        ...(protectedMode === "off" ? {} : {
          email_enc: sealEmail({ table: "waitlist_signups", id: "signup", email: emailResult.email }),
          email_bidx: emailIndex(emailResult.email),
        }),
        name: cleanName,
        instagram_handle: cleanHandle,
        reason: cleanReason,
      });

    if (error) {
      // Duplicate email — return 200, don't leak existence
      if (error.code === "23505") {
        return res.status(200).json({ already_registered: true });
      }
      throw error;
    }

    return res.status(201).json({ success: true });
  } catch (err) {
    logger.error({ err, context: 'waitlist.signup' }, 'Waitlist signup failed');
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

export default router;
