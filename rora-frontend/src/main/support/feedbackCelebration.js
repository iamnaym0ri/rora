import { burstFrom } from "../tutorial/tutorialConfetti.js";
import { prefersReducedMotion } from "../../platform/motionPreference.js";

// Release 2.2.19 (owner item 20): a confirmed feedback send closes the form and bursts confetti from where it was sent
// (its Send button), instead of a confirmation. Reduce Motion keeps today's confirmation, so this returns whether it
// celebrated: false tells the caller to confirm as before. Only ever called after the server accepted the feedback.
export function celebrateFeedbackSent(origin, { reduced = prefersReducedMotion(), burst = burstFrom, view = globalThis.window } = {}) {
  if (reduced) return false;
  const rect = origin?.getBoundingClientRect?.();
  const point = rect && rect.width > 0
    ? { x: rect.left + rect.width / 2, y: rect.top }
    : { x: (view?.innerWidth || 0) / 2, y: (view?.innerHeight || 0) * 0.7 };
  burst(point);
  return true;
}

// Sends, then celebrates. A send that fails throws before any confetti.
export async function sendFeedback(send, origin, options) {
  await send();
  return celebrateFeedbackSent(origin, options);
}

// What a refused send says. A field over the server's limit used to come back as "Invalid request body", verbatim.
// Since the 2.2.19 API (owner item 20) a refused feedback or bug report names its field in the server's own words
// ("Keep the subject to 200 characters or fewer."), shown as it is; an older API's generic body keeps the hint.
const GENERIC_400 = "Some of that is too long or incomplete. Shorten it and try again.";
export function feedbackSendError(error, fallback = "Something went wrong. Please try again.") {
  const { status, data } = error?.response || {};
  if (Number(status) === 400) {
    const said = String(data?.message || "").trim();
    return data?.code === "validation_error" && said && said !== "Invalid request body" ? said : GENERIC_400;
  }
  return String(data?.error || "").trim() || fallback;
}
