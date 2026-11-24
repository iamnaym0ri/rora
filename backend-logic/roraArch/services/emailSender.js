/**
 * Email Sender Abstraction — beta-safe email delivery.
 *
 * Modes (controlled by DB-backed `system_settings.email_sender_mode`, with
 * EMAIL_SENDER_MODE only as a fallback):
 *   "log"    — DEV: logs non-sensitive delivery event only (default)
 *   "resend" — PROD: sends real email via Resend API
 *
 * Never returns the code in an API response.
 */

import { logger } from "../../shared/logger.js";

const ENV_EMAIL_SENDER_MODES = new Set(["log", "resend"]);

/**
 * The database-backed mode is loaded only when a database is configured.
 * A static import pulled in shared/db.js, which refuses to load without
 * SUPABASE_URL, so a sender with no database (the private legal-case deadline
 * watch on the operator's server) failed before it could send anything. With
 * no database the result is the same as an unset system setting:
 * EMAIL_SENDER_MODE, else "log".
 */
async function resolveSenderMode() {
  if (String(process.env.SUPABASE_URL || "").trim()) {
    const { resolveEmailSenderMode } = await import("../contracts/systemSettings.js");
    return resolveEmailSenderMode();
  }
  const envMode = String(process.env.EMAIL_SENDER_MODE || "").trim().toLowerCase();
  return ENV_EMAIL_SENDER_MODES.has(envMode) ? envMode : "log";
}

/**
 * Send a verification email with a 6-digit code.
 *
 * @param {{ to: string, code: string, purpose: string }} params
 * @returns {Promise<{ sent: boolean }>}
 */
/**
 * Subject and lead line per purpose. A password-reset mail that says only
 * "Your Rora verification code" gives the reader no way to tell a reset they
 * asked for from one someone else triggered on their account.
 */
const PURPOSE_COPY = {
  email_change: {
    subject: (code) => `Confirm your new Rora email: ${code}`,
    lead: "Use this code to confirm your new email address.",
  },
  password_reset: {
    subject: (code) => `Reset your Rora password: ${code}`,
    lead: "Use this code to reset your password. If you didn't ask to reset it, someone else may know your email — ignore this and your password stays unchanged.",
  },
};

function purposeCopy(purpose, code) {
  const entry = PURPOSE_COPY[String(purpose || "")] || null;
  return {
    subject: entry ? entry.subject(code) : `Your Rora verification code: ${code}`,
    lead: entry ? entry.lead : "Use this code to continue.",
  };
}

export async function sendVerificationEmail({ to, code, purpose }) {
  const mode = await resolveSenderMode();

  if (mode === "log") {
    const domain = String(to || "").split("@")[1] || "unknown-domain";
    logger.info({ purpose, domain }, "Verification email prepared in log mode");
    throw Object.assign(new Error("Email delivery is not enabled"), { code: "email_sender_not_configured" });
  }

  if (mode === "resend") {
    const copy = purposeCopy(purpose, code);
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw Object.assign(
        new Error("Email sender not configured — missing RESEND_API_KEY"),
        { code: "email_sender_not_configured" }
      );
    }

    // Dynamic import to avoid requiring resend in dev
    const { default: axios } = await import("axios");
    const fromAddress = String(process.env.EMAIL_FROM_ADDRESS || "").trim();
    if (!fromAddress) {
      throw Object.assign(
        new Error("Email sender not configured — missing EMAIL_FROM_ADDRESS"),
        { code: "email_sender_not_configured" }
      );
    }

    try {
      const response = await axios.post(
        "https://api.resend.com/emails",
        {
          from: fromAddress,
          to: [to],
          subject: copy.subject,
          text: `${copy.lead}\n\nYour code is: ${code}\n\nThis code expires in 10 minutes.`,
          html: `<p>${copy.lead}</p><p>Your code is: <strong>${code}</strong></p><p>This code expires in 10 minutes.</p>`,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (response.status >= 200 && response.status < 300) {
        return { sent: true };
      }

      throw Object.assign(
        new Error(`Email provider rejected request (${response.status}).`),
        { code: "email_sender_failed", status: response.status }
      );
    } catch (err) {
      const status = Number(err?.response?.status || err?.status || 0);
      const data = err?.response?.data;
      const providerMessage = typeof data === "string"
        ? data
        : String(data?.message || data?.error || err?.message || "Email provider request failed.");

      if (status === 401 || status === 403) {
        throw Object.assign(
          new Error(`Email provider forbidden (${status}): ${providerMessage}`),
          { code: "email_sender_forbidden", status, providerMessage }
        );
      }

      if (status === 429) {
        throw Object.assign(
          new Error(`Email provider rate-limited (${status}): ${providerMessage}`),
          { code: "email_sender_rate_limited", status, providerMessage }
        );
      }

      if (status > 0) {
        throw Object.assign(
          new Error(`Email provider error (${status}): ${providerMessage}`),
          { code: "email_sender_failed", status, providerMessage }
        );
      }

      throw Object.assign(
        new Error(`Email send request failed: ${providerMessage}`),
        { code: "email_sender_failed", providerMessage }
      );
    }
  }

  throw Object.assign(
    new Error(`Unknown EMAIL_SENDER_MODE: ${mode}`),
    { code: "email_sender_not_configured" }
  );
}

/**
 * Send a transactional email with explicit subject + text/html bodies.
 * Used by fulfillment scripts (reservations, reopen invites, etc.).
 *
 * Follows the same MODE rules as sendVerificationEmail: "log" is a dev no-op.
 *
 * @param {{ to: string, subject: string, text: string, html?: string, purpose: string }} params
 * @returns {Promise<{ sent: boolean }>}
 */
export async function sendTransactionalEmail({ to, subject, text, html, purpose }) {
  if (!to || !subject || !text) {
    throw Object.assign(
      new Error("sendTransactionalEmail requires to/subject/text"),
      { code: "email_sender_invalid_args" }
    );
  }

  const mode = await resolveSenderMode();

  if (mode === "log") {
    const domain = String(to || "").split("@")[1] || "unknown-domain";
    logger.info({ purpose: purpose || "transactional", domain }, "Transactional email prepared in log mode");
    throw Object.assign(new Error("Email delivery is not enabled"), { code: "email_sender_not_configured" });
  }

  if (mode === "resend") {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw Object.assign(
        new Error("Email sender not configured — missing RESEND_API_KEY"),
        { code: "email_sender_not_configured" }
      );
    }

    const { default: axios } = await import("axios");
    const fromAddress = String(process.env.EMAIL_FROM_ADDRESS || "").trim();
    if (!fromAddress) {
      throw Object.assign(
        new Error("Email sender not configured — missing EMAIL_FROM_ADDRESS"),
        { code: "email_sender_not_configured" }
      );
    }

    try {
      const response = await axios.post(
        "https://api.resend.com/emails",
        {
          from: fromAddress,
          to: [to],
          subject,
          text,
          ...(html ? { html } : {}),
        },
        {
          timeout: 10000,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (response.status >= 200 && response.status < 300) {
        return { sent: true };
      }

      throw Object.assign(
        new Error(`Email provider rejected request (${response.status}).`),
        { code: "email_sender_failed", status: response.status }
      );
    } catch (err) {
      const status = Number(err?.response?.status || err?.status || 0);
      const data = err?.response?.data;
      const providerMessage = typeof data === "string"
        ? data
        : String(data?.message || data?.error || err?.message || "Email provider request failed.");

      if (status === 401 || status === 403) {
        throw Object.assign(
          new Error(`Email provider forbidden (${status}): ${providerMessage}`),
          { code: "email_sender_forbidden", status, providerMessage }
        );
      }

      if (status === 429) {
        throw Object.assign(
          new Error(`Email provider rate-limited (${status}): ${providerMessage}`),
          { code: "email_sender_rate_limited", status, providerMessage }
        );
      }

      if (status > 0) {
        throw Object.assign(
          new Error(`Email provider error (${status}): ${providerMessage}`),
          { code: "email_sender_failed", status, providerMessage }
        );
      }

      throw Object.assign(
        new Error(`Email send request failed: ${providerMessage}`),
        { code: "email_sender_failed", providerMessage }
      );
    }
  }

  throw Object.assign(
    new Error(`Unknown EMAIL_SENDER_MODE: ${mode}`),
    { code: "email_sender_not_configured" }
  );
}
