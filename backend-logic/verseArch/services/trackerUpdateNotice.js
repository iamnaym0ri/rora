/**
 * Release 2.2.17 (owner item 14): an Aesthetic-inbox item when the tracker really changes.
 *
 * Called once per committed tracker snapshot (after its compare-and-swap write), with the snapshot it replaced.
 * Sends at most one item, and only for a real change between the two:
 *   core_formed    the core became ready (2.2.18: for the first time; a core back from a forming dip is not news);
 *   core_changed   a ready core's committed aesthetic changed (2.2.18: only after the engine's hysteresis confirms it,
 *                  or when the core comes back from a forming dip as another aesthetic);
 *   core_evolving  a ready core started evolving toward a drift target (2.2.18: only with one);
 *   lately_shift   with a ready core, a ready lately layer moved to a new aesthetic other than the core's.
 * Nothing on an ordinary refresh, a paused tracker, a first snapshot that is still forming, or a flap: one item per
 * persona, event and aesthetic per UTC day (lately_shift: one per persona per day), checked before writing and keyed
 * so a race rolls up instead of duplicating. The item has no actor (it is the member's own tracker, never shown to
 * anyone else as activity), is unread, and counts in /verses/activity/unread-count like every other item. In-app only:
 * nothing here sends a push or an email. A failure is logged and never fails the tracker.
 *
 * Shape (the client's, docs/reports/2217-profile.md): activity_type "aesthetic_tracker_update", object_type
 * "aesthetic_tracker", object_id = the persona, payload { kind, eventType, headline, subline, aestheticId,
 * aestheticLabel, previousAestheticId?, previousAestheticLabel?, driftTargetLabel?, revision }.
 */
export const TRACKER_UPDATE_ACTIVITY = "aesthetic_tracker_update";
export const TRACKER_UPDATE_OBJECT = "aesthetic_tracker";
const DAY_MS = 86_400_000;

const clip = (text, max) => String(text || "").replace(/\s+/g, " ").trim().slice(0, max);
const pretty = (slug) => String(slug || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
const layer = (snapshot, name) => snapshot?.layers?.[name] || null;
const ready = (l) => l?.status === "ready";
const idOf = (l) => l?.identity?.primaryAestheticId || null;
const labelOf = (l) => l?.identity?.label || pretty(idOf(l)) || null;

/** The notice a change from `previous` to `next` deserves, or null. Pure. */
export function trackerUpdateNotice({ previous = null, next = null, engineWidget = null } = {}) {
  if (!next || next.status === "paused") return null;
  const prevCore = layer(previous, "core"), core = layer(next, "core");
  if (!ready(core) || !idOf(core)) return null;
  const label = labelOf(core);
  const base = { aestheticId: idOf(core), aestheticLabel: label };
  const engine = (eventType) => (engineWidget?.eventType === eventType ? engineWidget : null);

  if (!ready(prevCore)) {
    // 2.2.18 item 2: a core back from a forming dip (layers.core.committedCore) is not newly formed: as itself it is no
    // news, and as another aesthetic it is a change.
    const carried = prevCore?.committedCore?.id ? prevCore.committedCore : null;
    if (carried && carried.id === idOf(core)) return null;
    if (carried) {
      const previousLabel = carried.label || pretty(carried.id) || null;
      return { ...base, eventType: "core_changed", previousAestheticId: carried.id, previousAestheticLabel: previousLabel,
        headline: clip(`Your core aesthetic moved to ${label}`, 140),
        subline: clip(previousLabel ? `It moved on from ${previousLabel}.` : "Your long-term identity shifted after a sustained change.", 180) };
    }
    return { ...base, eventType: "core_formed",
      headline: clip(`Your core aesthetic is now ${label}`, 140),
      subline: clip(engine("core_formed")?.subline || "You now have a stable long-term anchor.", 180) };
  }
  if (idOf(prevCore) && idOf(prevCore) !== idOf(core)) {
    const previousLabel = labelOf(prevCore);
    return { ...base, eventType: "core_changed", previousAestheticId: idOf(prevCore), previousAestheticLabel: previousLabel,
      headline: clip(`Your core aesthetic moved to ${label}`, 140),
      subline: clip(previousLabel ? `It moved on from ${previousLabel}.` : "Your long-term identity shifted after a sustained change.", 180) };
  }
  const was = prevCore?.signals?.evolutionStatus || null, now = core?.signals?.evolutionStatus || null;
  // 2.2.18 item 2: "evolving" is news only when the core is pulled toward another aesthetic (a drift target). The
  // status alone also turns "evolving" whenever the vector moves a little between two recomputes, which sent an
  // item nearly every day to a member whose core was not going anywhere.
  const drift = next?.layers?.relationship?.driftTargetLabel || null;
  const driftId = next?.layers?.relationship?.driftTargetId || null;
  if (now === "evolving" && was !== "evolving" && drift && driftId !== idOf(core)) {
    return { ...base, eventType: "core_evolving", driftTargetLabel: clip(drift, 80),
      headline: clip(`Your core is evolving toward ${drift}`, 140),
      subline: clip("What you've been into lately is shaping your long-term aesthetic.", 180) };
  }
  const prevLately = layer(previous, "lately"), lately = layer(next, "lately");
  if (ready(lately) && ready(prevLately) && idOf(lately) && idOf(prevLately) && idOf(lately) !== idOf(prevLately) && idOf(lately) !== idOf(core)) {
    const latelyLabel = labelOf(lately), previousLabel = labelOf(prevLately);
    return { aestheticId: idOf(lately), aestheticLabel: latelyLabel, eventType: "lately_shift",
      previousAestheticId: idOf(prevLately), previousAestheticLabel: previousLabel,
      headline: clip(`Lately you've been into ${latelyLabel}`, 140),
      subline: clip(previousLabel ? `You moved away from ${previousLabel}.` : "Your recent taste is shifting.", 180) };
  }
  return null;
}

export function trackerUpdateDedupeKey({ verseType, subAccId, notice, now = Date.now() }) {
  const scope = notice.eventType === "lately_shift" ? "any" : notice.aestheticId;
  return `${verseType}:${TRACKER_UPDATE_ACTIVITY}:${Number(subAccId)}:${notice.eventType}:${scope}:${Math.floor(now / DAY_MS)}`;
}

/**
 * Send the notice for this committed revision, if any. `model` is verseModel (upsertActivity,
 * getActivityByDedupeKey). Returns "sent" | "duplicate" | "none" | "failed"; never throws.
 */
export async function sendTrackerUpdateNotice({ model, subAccId, verseType, previous, next, engineWidget = null, revision = null, now = Date.now(), log = () => {} }) {
  let notice;
  try {
    notice = trackerUpdateNotice({ previous, next, engineWidget });
    if (!notice || !Number.isSafeInteger(Number(subAccId)) || Number(subAccId) <= 0 || !verseType) return "none";
    const dedupeKey = trackerUpdateDedupeKey({ verseType, subAccId, notice, now });
    const existing = await model.getActivityByDedupeKey({ verseType, recipientSubAccId: Number(subAccId), dedupeKey });
    if (existing) { log("tracker_notice_duplicate", { eventType: notice.eventType }); return "duplicate"; }
    await model.upsertActivity({
      verseType,
      recipientSubAccId: Number(subAccId),
      actorSubAccId: null,
      activityType: TRACKER_UPDATE_ACTIVITY,
      objectType: TRACKER_UPDATE_OBJECT,
      objectId: String(Number(subAccId)),
      payload: { kind: TRACKER_UPDATE_OBJECT, ...notice, revision: revision == null ? null : Number(revision) },
      dedupeKey,
    });
    log("tracker_notice_sent", { eventType: notice.eventType, revision });
    return "sent";
  } catch (err) {
    log("tracker_notice_failed", { eventType: notice?.eventType || null, code: err?.code || null, message: String(err?.message || err).slice(0, 160) });
    return "failed";
  }
}
