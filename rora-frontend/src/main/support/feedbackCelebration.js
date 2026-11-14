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
export function feedbackSendError(error, fallback = "Something went wrong. Please try again.") {
  if (Number(error?.response?.status) === 400) return "Some of that is too long or incomplete. Shorten it and try again.";
  return String(error?.response?.data?.error || "").trim() || fallback;
}
