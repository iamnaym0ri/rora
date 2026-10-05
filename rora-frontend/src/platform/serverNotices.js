import toast from "react-hot-toast";
import { isNativeTrial } from "./native.js";

/**
 * Server-side notices in the app (owner, 8B): "prevent them from ever showing
 * in the app because to a user they won't understand what's going on and it's
 * server side, give them an in code on and off switch for debugging purposes
 * ... error messages meant to the users are only shown".
 *
 * The switch: set SHOW_SERVER_NOTICES to true while debugging, back to false
 * before a build goes out. With it off, in the app:
 *  - the service-status toasts (Rora unreachable, degraded, "responding again")
 *    and the media-delivery warning never show (axios.jsx);
 *  - neither does the warm-session "Rora can't be reached" banner with its
 *    Retry (protect.jsx); the session state recovers by itself;
 *  - a server-side failure (5xx, 408, 429, a timeout or no connection) carries
 *    no server or transport text into the screen that asked, so that screen's
 *    own message for people shows ("Failed to send message.");
 *  - any toast that still carries raw transport text is dropped.
 * Messages written for people still show, including the server's answer to a
 * request it refused (a 4xx such as "That username is taken"). The website is
 * unchanged either way.
 */
export const SHOW_SERVER_NOTICES = false;

export const serverNoticesHidden = () => !SHOW_SERVER_NOTICES && isNativeTrial();

const TRANSPORT_TEXT = /request failed with status code|network error|timeout of \d+ ?ms|econn|etimedout|\berr_[a-z_]+\b|internal server error|bad gateway|service unavailable|gateway time-?out|too many requests|<\/?html|<!doctype|request id/i;

export const isServerTransportText = (text) => typeof text === "string" && TRANSPORT_TEXT.test(text);

/** A failure on the server's or the network's side, not an answer to the request itself. */
export function isServerSideFailure(error) {
  if (!error || error.__CANCEL__ || error.code === "ERR_CANCELED" || error.name === "CanceledError") return false;
  if (!error.response) return true;
  const status = Number(error.response.status || 0);
  return status >= 500 || status === 408 || status === 429;
}

const PLAIN_FAILURE = "Something went wrong. Please try again.";

/**
 * In the app with notices off, strips a server-side failure's server and
 * transport text, so whoever shows it falls back to its own words. Codes and
 * statuses stay, for code that branches on them.
 */
export function quietServerFailure(error) {
  if (!serverNoticesHidden() || !isServerSideFailure(error)) return error;
  const data = error.response?.data;
  if (data && typeof data === "object") {
    error.response.data = { ...data, message: undefined, error: undefined };
  } else if (error.response && typeof data === "string") {
    error.response.data = {};
  }
  error.message = PLAIN_FAILURE;
  return error;
}

// The safety net, installed once when this module first loads (axios.jsx
// imports it, so before any screen can toast).
if (serverNoticesHidden() && !toast.error.__roraServerNoticeGuard) {
  const showError = toast.error;
  const guarded = (message, options) => (isServerTransportText(message) ? undefined : showError(message, options));
  guarded.__roraServerNoticeGuard = true;
  toast.error = guarded;
}
