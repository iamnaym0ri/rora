/**
 * Email Sender Abstraction — beta-safe email delivery.
 *
 * Modes (controlled by EMAIL_SENDER_MODE env var):
 *   "log"    — DEV: logs verification code to server console (default)
 *   "resend" — PROD: sends real email via Resend API
 *
 * Never returns the code in an API response.
 */

const MODE = process.env.EMAIL_SENDER_MODE || "log";

/**
 * Send a verification email with a 6-digit code.
 *
 * @param {{ to: string, code: string, purpose: string }} params
 * @returns {Promise<{ sent: boolean }>}
 */
export async function sendVerificationEmail({ to, code, purpose }) {
  if (MODE === "log") {
    console.log(`[EMAIL-DEV] Verification code for ${to} (${purpose}): ${code}`);
    return { sent: true };
  }

  if (MODE === "resend") {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw Object.assign(
        new Error("Email sender not configured — missing RESEND_API_KEY"),
        { code: "email_sender_not_configured" }
      );
    }

    // Dynamic import to avoid requiring resend in dev
    const { default: axios } = await import("axios");
    const fromAddress = process.env.EMAIL_FROM_ADDRESS || "noreply@rora.app";

    const response = await axios.post(
      "https://api.resend.com/emails",
      {
        from: fromAddress,
        to: [to],
        subject: `Your Rora verification code: ${code}`,
        text: `Your verification code is: ${code}\n\nThis code expires in 10 minutes. If you didn't request this, ignore this email.`,
        html: `<p>Your verification code is: <strong>${code}</strong></p><p>This code expires in 10 minutes. If you didn't request this, ignore this email.</p>`,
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

    throw new Error(`Email send failed with status ${response.status}`);
  }

  throw Object.assign(
    new Error(`Unknown EMAIL_SENDER_MODE: ${MODE}`),
    { code: "email_sender_not_configured" }
  );
}
