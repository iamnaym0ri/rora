/**
 * Settings → Connected accounts owns the outcome of Disconnect (release 2.2.15, owner brief 9).
 *
 * The dialog shows the server's own sentence next to the password field ("That password is incorrect…",
 * "Couldn't disconnect that account. Try again."). A 5xx from this one request used to ALSO raise the global outage
 * notice ("Rora is temporarily unavailable"), which is the wording the owner saw on 12 Nov: the request had reached
 * the server and been answered, so it was not an outage. The opt-out is this exact route, by explicit flag, POST only;
 * every other request keeps its notice.
 */
export const DISCONNECT_PATH = /^\/rora\/main\/auth\/connect\/(?:google|discord|apple)\/disconnect$/;
export function ownsConnectedAccountOutcome(config, path) {
  return config?.roraConnectedAccountOutcome === true && String(config.method).toLowerCase() === 'post' && DISCONNECT_PATH.test(String(path || ''));
}
