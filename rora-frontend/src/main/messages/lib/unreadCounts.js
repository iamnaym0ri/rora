export const unreadNumber = value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
export const EMPTY_UNREAD = Object.freeze({ direct: null, lookInto: null, total: null, totalFresh: false, messageCount: null });

// Release 2.2.19n (owner, 20 Nov: N6): `messageCount` is unread MESSAGES (not conversations) across DMs and Look Into,
// closed and muted conversations left out (server brief S5). A summary without it (an older API) gives null, so the
// Messages button falls back to the conversation total; one measured with a rail down keeps the last good count.
function mergeMessageCount(previous, data, measured) {
  if (!Object.hasOwn(data || {}, 'messageCount')) return null;
  const allRails = !data.available || (data.available.direct === true && data.available.lookInto === true);
  const count = measured && allRails ? unreadNumber(data.messageCount) : null;
  return count ?? previous.messageCount ?? null;
}

// Failed rails contain a compatibility zero. It is not a new measurement.
export function mergeUnread(previous, data) {
  const measured = !Object.hasOwn(data || {}, 'measuredAt') || Number.isFinite(Date.parse(data.measuredAt));
  const rail = key => measured && (!data?.available || data.available[key] === true) ? unreadNumber(data?.[key]) : null;
  const direct = rail('direct'), lookInto = rail('lookInto');
  const sum = direct != null && lookInto != null ? unreadNumber(direct + lookInto) : null;
  const totalFresh = sum != null && (!Object.hasOwn(data || {}, 'total') || data.total === sum);
  return { direct: direct ?? previous.direct, lookInto: lookInto ?? previous.lookInto,
    total: totalFresh ? sum : previous.total, totalFresh, messageCount: mergeMessageCount(previous, data, measured) };
}

export function lookIntoUnread(row) {
  if (row?.surfaceKind === 'work_discussion' || row?.unreadAvailable === false || row?.unreadIncludedInTotal === false) return null;
  return unreadNumber(row?.unreadCount);
}

export function sumLookIntoUnread(rows) {
  const counts = rows.filter(row => row?.surfaceKind !== 'work_discussion' && row?.unreadIncludedInTotal !== false).map(lookIntoUnread);
  return counts.length && counts.every(count => count != null) ? unreadNumber(counts.reduce((sum, count) => sum + count, 0)) : null;
}

export class MessageUnreadStore {
  constructor(get, current = () => true, visible = () => true) {
    this.get = get; this.current = current; this.visible = visible; this.state = EMPTY_UNREAD; this.listeners = new Set(); this.closed = false; this.epoch = 0;
  }
  snapshot = () => this.state;
  subscribe = listener => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  publish(state) { this.state = state; this.listeners.forEach(listener => listener()); }
  async refresh() {
    if (this.closed || !this.current() || !this.visible()) return;
    if (this.flight) { this.again = true; return this.flight; }
    const controller = new AbortController(), epoch = this.epoch; this.controller = controller;
    this.flight = (async () => {
      try {
        const response = await Promise.resolve().then(() => this.get('/rora/main/messages/unread-summary', { signal: controller.signal, timeout: 15000 }));
        if (!this.closed && epoch === this.epoch && this.current() && this.visible() && !this.again) this.publish(mergeUnread(this.state, response?.data));
      } catch (error) {
        if (!this.closed && epoch === this.epoch && this.current() && this.visible()) {
          this.publish([401, 403].includes(error?.response?.status) ? EMPTY_UNREAD : { ...this.state, totalFresh: false });
        }
      } finally {
        this.flight = null;
        if (this.again) { this.again = false; void this.refresh(); }
      }
    })();
    return this.flight;
  }
  invalidate() { this.epoch++; this.again = false; this.controller?.abort(); }
  dispose() { this.closed = true; this.invalidate(); this.listeners.clear(); this.state = EMPTY_UNREAD; }
}
