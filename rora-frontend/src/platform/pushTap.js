/**
 * What happens when someone taps a notification.
 *
 * Extracted from the Bridge so the rules can be exercised without a WebView:
 * the Bridge stays the single owner of `pushNotificationActionPerformed` and
 * calls straight into here.
 *
 * ─── FOUR THINGS ARE KEPT APART ────────────────────────────────────────────
 *
 * Presentation, the tap, navigation and the read acknowledgement are distinct
 * events. Receiving a push is not displaying it, displaying it is not tapping
 * it, and none of them mark anything read — `/inbox/read` does that when a
 * person actually opens the notification. Conflating them is how a badge ends
 * up clearing for things nobody looked at.
 *
 * ─── THE PAYLOAD IS NOT A DESTINATION AND NOT A GRANT ──────────────────────
 *
 * It carries a version, an opaque event reference and an attachment tag. The
 * destination is asked for from Rora AFTER the session is confirmed, and Rora
 * answers only when that account owns the event. So a tap cannot route
 * anywhere by holding an identifier, and a forged or replayed payload gets a
 * 404 and lands on `/app`.
 *
 * ─── A PENDING TAP SURVIVES THE AUTH GATES, BUT NEVER CHANGES ACCOUNT ──────
 *
 * If nobody is signed in, the tap is held and replayed once the session
 * resolves — through the existing `authNext` mechanism, which already carries
 * a validated destination through login, signup and 2FA. If the tap belongs
 * to a DIFFERENT account than the one signed in, it is dropped: it is never
 * applied to the wrong inbox, and it never forces a silent account switch.
 *
 * A failed attempt does not consume the tap. A network error while resolving
 * leaves it pending so the next foreground can try again — otherwise one
 * dropped request would permanently swallow a legitimate notification.
 */
/**
 * Mirrors PUSH_PAYLOAD_VERSION in backend-logic/pushArch/pushContract.js.
 * Declared HERE rather than in the controller so this module has no imports at
 * all: the payload rules are the part that most needs testing, and they should
 * not require a Capacitor runtime to exercise.
 */
export const PUSH_PAYLOAD_VERSION = '1';

/**
 * Notifications already acted on, so a duplicate does not navigate twice.
 *
 * Both platforms can deliver the same tap more than once across a cold start
 * and a warm resume, and `linkDelivery`'s three-second in-memory window is for
 * OS link delivery, not for this — a cold start happens well outside three
 * seconds. Keyed by event reference, bounded, and in memory only: a persisted
 * record would be a durable read-receipt store, which this is not and must
 * not become.
 */
const MAX_REMEMBERED = 50;
const handled = new Set();

export function rememberTap(eventRef) {
  if (handled.size >= MAX_REMEMBERED) handled.delete(handled.values().next().value);
  handled.add(String(eventRef));
}

export function alreadyHandled(eventRef) { return handled.has(String(eventRef)); }
export function __resetTapMemory() { handled.clear(); }

/**
 * Read a payload without trusting any of it.
 *
 * @returns {{ ok: true, eventRef: string, tag: string } | { ok: false, reason: string }}
 */
export function readTapPayload(data) {
  if (!data || typeof data !== 'object') return { ok: false, reason: 'malformed' };
  // An unknown version is a payload from a newer server than this build. Drop
  // it rather than guess at a shape.
  if (String(data.v) !== PUSH_PAYLOAD_VERSION) return { ok: false, reason: 'unsupported_version' };
  if (!/^\d{1,19}$/.test(String(data.e || ''))) return { ok: false, reason: 'malformed' };
  if (!/^[a-f0-9]{16,64}$/.test(String(data.a || ''))) return { ok: false, reason: 'malformed' };
  return { ok: true, eventRef: String(data.e), tag: String(data.a) };
}

/**
 * Resolve and dispatch one tap.
 *
 * @param {object} notification  the plugin's notification object
 * @param {object} deps
 *   - `attachmentTag()`   the tag this device holds for the signed-in account
 *   - `refreshUser()`     re-verifies the session; returns the user or null
 *   - `resolveTap(ref)`   asks Rora where to go; `{ destination }` or throws
 *   - `navigate(path)`    the Bridge's validated product dispatcher
 *   - `holdPending(ref)`  keeps the tap for after an auth gate
 *   - `notify(message)`   a truthful state for the person
 * @returns one of: navigated | pending | ignored_other_account | duplicate |
 *          malformed | unavailable | retry
 */
export async function handlePushTap(notification, deps) {
  const parsed = readTapPayload(notification?.data);
  if (!parsed.ok) return parsed.reason;

  if (alreadyHandled(parsed.eventRef)) return 'duplicate';

  const tag = deps.attachmentTag();
  // No tag yet: the app is cold and has not re-registered. The tap is real,
  // so hold it rather than discard it — the controller registers moments
  // later and the Bridge replays it.
  if (!tag) { deps.holdPending(parsed.eventRef); return 'pending'; }

  // A notification queued for the account that used to hold this device. It
  // is not ours to act on, and switching accounts to make it fit would be
  // worse than doing nothing.
  if (tag !== parsed.tag) return 'ignored_other_account';

  const user = await deps.refreshUser();
  if (!user) { deps.holdPending(parsed.eventRef); return 'pending'; }

  let destination;
  try {
    const result = await deps.resolveTap(parsed.eventRef);
    destination = result?.destination;
  } catch (error) {
    // 404: gone, expired, moderated away, or never this account's. One
    // truthful state, disclosing nothing about which.
    if (error?.response?.status === 404) {
      rememberTap(parsed.eventRef);
      deps.notify?.('That notification is no longer available.');
      await deps.navigate('/app');
      return 'unavailable';
    }
    // Anything else might work next time, so the tap is NOT consumed.
    deps.holdPending(parsed.eventRef);
    return 'retry';
  }

  // Consumed only once something actually happened with it.
  rememberTap(parsed.eventRef);
  await deps.navigate(destination || '/app');
  return 'navigated';
}
