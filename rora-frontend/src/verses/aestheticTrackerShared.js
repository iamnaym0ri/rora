import { getTrackerSnapshot, setTrackerSnapshot } from "./trackerStore.js";

// Release 2.2.17 (owner item 14): the profile banner tag and the tracker screen
// read ONE source. The tag used the snapshot cached on the persona row
// (`acc_settings.aesthetic_tracker`), which only moved when the tracker screen
// happened to refresh it, while the screen fetched /verses/aesthetic/tracker.
// Now every tracker response goes into the shared store (trackerStore.js), the
// tag asks for a light read through here, and concurrent readers share one
// request. The store keeps the newest revision, so an older response can never
// replace a newer one.

const flights = new Map();
const loadedAt = new Map();
const keyOf = (subaccountId, verseType) => `${subaccountId ?? "self"}::${verseType || "aesthetics"}`;

// The tag re-reads at most this often per persona; a pull to refresh forces it.
export const SHARED_TRACKER_MAX_AGE_MS = 60_000;

const isSnapshot = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0;

export function sharedTrackerSnapshot({ subaccountId, verseType }) {
  if (subaccountId == null) return null;
  const projected = getTrackerSnapshot({ subaccountId, verseType });
  return projected.present ? projected.raw : null;
}

export function publishSharedTracker({ subaccountId, verseType, snapshot, now = Date.now() }) {
  if (subaccountId == null || !isSnapshot(snapshot)) return { applied: false, reason: "no_snapshot" };
  const result = setTrackerSnapshot({ subaccountId, verseType, snapshot });
  loadedAt.set(keyOf(subaccountId, verseType), now);
  return result;
}

/**
 * Read the persona's tracker into the shared store. `http` is the app's axios
 * instance (passed in so this stays testable). Resolves to the newest snapshot
 * the store holds; rejects only when the request itself fails.
 */
export function loadSharedTracker(http, {
  subaccountId,
  verseType = "aesthetics",
  verseId = null,
  timezone = "UTC",
  force = false,
  maxAgeMs = SHARED_TRACKER_MAX_AGE_MS,
  now = () => Date.now(),
} = {}) {
  if (subaccountId == null) return Promise.resolve(null);
  const key = keyOf(subaccountId, verseType);
  if (flights.has(key)) return flights.get(key);
  const last = loadedAt.get(key);
  if (!force && Number.isFinite(last) && now() - last < maxAgeMs) {
    return Promise.resolve(sharedTrackerSnapshot({ subaccountId, verseType }));
  }
  const flight = Promise.resolve()
    .then(() => http.get("/verses/aesthetic/tracker", {
      params: { verseType, verseId, timezone, detail: 0, forceRefresh: 0 },
    }))
    .then((response) => {
      publishSharedTracker({ subaccountId, verseType, snapshot: response?.data?.tracker?.snapshot, now: now() });
      return sharedTrackerSnapshot({ subaccountId, verseType });
    })
    .finally(() => { flights.delete(key); });
  flights.set(key, flight);
  return flight;
}

/** Test/teardown helper. */
export function __resetSharedTracker() {
  flights.clear();
  loadedAt.clear();
}
