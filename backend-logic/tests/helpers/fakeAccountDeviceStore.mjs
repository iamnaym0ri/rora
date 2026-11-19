// Release 2.2.19k S3: an in-memory stand-in for the migration 64 functions, with the same rules the SQL holds
// (one live link per device and account, at most 5 live per device; a logout or a removal DELETES that account's rows
// on the device, a security revocation marks the live row and it is listed until removed or relinked; a relink deletes
// the earlier revoked rows; a device with no row left is deleted; a device not seen for 400 days is never resolved
// and is pruned). The SQL itself is proved on a disposable PostgreSQL in tests/release2219kAccountDevices.pgproof.mjs;
// this double lets the route and hook suites run the real service code without a database. `calls` records every
// call in order; `now` may be moved by a test.
const DAY = 24 * 60 * 60 * 1000;

export function fakeAccountDeviceStore({ cap = 5 } = {}) {
  let counter = 0;
  const clock = { now: Date.now() };
  const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
  const devices = new Map();
  let links = [];
  const calls = [];
  const live = (deviceId) => links.filter((l) => l.device_id === deviceId && !l.revoked_at);
  const stamp = () => new Date(clock.now + counter).toISOString();
  const gc = (deviceId) => {
    if (links.some((l) => l.device_id === deviceId)) return !devices.has(deviceId);
    devices.delete(deviceId);
    return true;
  };
  const prune = () => {
    for (const [id, d] of devices) {
      if (clock.now - d.lastSeen > 400 * DAY) { devices.delete(id); links = links.filter((l) => l.device_id !== id); }
    }
  };
  const remove = (deviceId, userId) => {
    const before = links.length;
    links = links.filter((l) => !(l.device_id === deviceId && l.user_id === Number(userId)));
    return before - links.length;
  };
  return {
    devices, calls, clock,
    get links() { return links; },
    async issue(hash) { calls.push(["issue"]); prune(); const id = uuid(); devices.set(id, { hash, lastSeen: clock.now }); return id; },
    async resolve(hash) {
      calls.push(["resolve"]);
      prune();
      for (const [id, d] of devices) if (d.hash === hash && clock.now - d.lastSeen <= 400 * DAY) { d.lastSeen = clock.now; return id; }
      return null;
    },
    async link({ deviceId, userId, via, stamp: securityStamp }) {
      calls.push(["link", { deviceId, userId, via }]);
      if (!devices.has(deviceId)) return { ok: false, code: "DEVICE_UNKNOWN" };
      const existing = live(deviceId).find((l) => l.user_id === Number(userId));
      if (existing) { existing.security_stamp = securityStamp; existing.last_used_at = stamp(); return { ok: true, link_id: existing.id, created: false }; }
      if (live(deviceId).length >= cap) return { ok: false, code: "DEVICE_FULL" };
      links = links.filter((old) => !(old.device_id === deviceId && old.user_id === Number(userId) && old.revoked_at));
      const row = { id: uuid(), device_id: deviceId, user_id: Number(userId), linked_via: via, security_stamp: securityStamp, linked_at: stamp(), last_used_at: stamp(),
        revoked_at: null, revoked_reason: null };
      links.push(row);
      devices.get(deviceId).lastSeen = clock.now;
      return { ok: true, link_id: row.id, created: true };
    },
    async list(deviceId) {
      calls.push(["list", deviceId]);
      if (!devices.has(deviceId)) return [];
      const byUser = new Map();
      for (const l of links.filter((x) => x.device_id === deviceId)) {
        const held = byUser.get(l.user_id);
        if (!held || (!l.revoked_at && held.revoked_at) || (Boolean(l.revoked_at) === Boolean(held.revoked_at) && l.linked_at > held.linked_at)) byUser.set(l.user_id, l);
      }
      return [...byUser.values()].map((l) => ({ link_id: l.id, user_id: l.user_id, linked_at: l.linked_at, last_used_at: l.last_used_at,
        security_stamp: l.security_stamp, revoked_at: l.revoked_at, revoked_reason: l.revoked_reason }));
    },
    async revokeLink({ deviceId, linkId, reason }) {
      calls.push(["revokeLink", { deviceId, linkId, reason }]);
      const row = links.find((l) => l.id === linkId && l.device_id === deviceId);
      if (!row) return { ok: false, code: "NOT_ON_DEVICE" };
      let revoked = false;
      if (reason === "removed") revoked = remove(deviceId, row.user_id) > 0;
      else if (!row.revoked_at) { row.revoked_at = stamp(); row.revoked_reason = reason; revoked = true; }
      return { ok: true, user_id: row.user_id, revoked, device_revoked: gc(deviceId) };
    },
    async end({ deviceId, userId, reason }) {
      calls.push(["end", { deviceId, userId, reason }]);
      let n = 0;
      if (reason === "logout") n = remove(deviceId, userId);
      else for (const row of live(deviceId).filter((l) => l.user_id === Number(userId))) { row.revoked_at = stamp(); row.revoked_reason = reason; n += 1; }
      return { ok: true, revoked: n > 0, device_revoked: gc(deviceId) };
    },
    async revokeAccount({ userId, reason, keepDeviceId = null }) {
      calls.push(["revokeAccount", { userId, reason, keepDeviceId }]);
      const rows = links.filter((l) => l.user_id === Number(userId) && !l.revoked_at && l.device_id !== keepDeviceId);
      for (const row of rows) { row.revoked_at = stamp(); row.revoked_reason = reason; }
      return rows.length;
    },
    async prune() {
      calls.push(["prune"]);
      const before = devices.size;
      prune();
      return before - devices.size;
    },
    async use({ deviceId, linkId }) {
      calls.push(["use", { deviceId, linkId }]);
      const row = live(deviceId).find((l) => l.id === linkId);
      if (row) row.last_used_at = stamp();
      if (devices.has(deviceId)) devices.get(deviceId).lastSeen = clock.now;
      return Boolean(row);
    },
    async syncPush({ installationId, deviceId, userId }) {
      calls.push(["syncPush", { installationId, deviceId, userId }]);
      return { ok: true, attached: deviceId ? live(deviceId).filter((l) => l.user_id !== Number(userId)).length : 0, detached: 0 };
    },
  };
}

/** A request/response pair the services can run on: cookies, a session that regenerates, a response that records. */
export function fakeExchange({ userId = 11, username = `user${userId}`, cookies = {}, body = {}, params = {}, sessionID = "session-1" } = {}) {
  const res = {
    statusCode: 200, body: undefined, headers: {}, cookies: [], cleared: [], headersSent: false, location: null,
    redirect(url) { this.location = url; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    set(key, value) { this.headers[key] = value; return this; },
    cookie(name, value, options) { this.cookies.push({ name, value, options }); return this; },
    clearCookie(name, options) { this.cleared.push({ name, options }); return this; },
  };
  const req = { cookies: { ...cookies }, body, params, headers: {}, sessionID, res, ip: "203.0.113.9" };
  let rotations = 0;
  const makeSession = (user) => {
    const s = { cookie: { secure: true, sameSite: "none", originalMaxAge: 30 * 24 * 3600 * 1000 } };
    if (user) s.user = user;
    s.regenerate = (callback) => { rotations += 1; req.sessionID = `${sessionID}-rotated-${rotations}`; req.session = makeSession(null); callback(null); };
    s.save = (callback) => callback?.(null);
    return s;
  };
  req.session = makeSession(userId ? { id: userId, username } : null);
  return { req, res };
}
