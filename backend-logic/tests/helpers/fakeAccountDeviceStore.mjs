// Release 2.2.19k S3: an in-memory stand-in for the migration 64 functions, with the same rules the SQL holds
// (one live link per device and account, at most 5 live per device, security-revoked rows listed until removed,
// logout and removal never listed, a device retired when it has nothing left to list). The SQL itself is proved on a
// disposable PostgreSQL in tests/release2219kAccountDevices.pgproof.mjs; this double lets the route and hook suites
// run the real service code without a database. `calls` records every call in order.
const HIDDEN = new Set(["logout", "removed"]);

export function fakeAccountDeviceStore({ cap = 5 } = {}) {
  let counter = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
  const devices = new Map();
  const links = [];
  const calls = [];
  const live = (deviceId) => links.filter((l) => l.device_id === deviceId && !l.revoked_at);
  const listable = (l) => !l.removed_at && (!l.revoked_at || !HIDDEN.has(l.revoked_reason));
  const retire = (deviceId) => {
    const device = devices.get(deviceId);
    if (!device || device.revoked) return false;
    if (links.some((l) => l.device_id === deviceId && listable(l))) return false;
    device.revoked = true;
    return true;
  };
  const now = () => new Date(Date.now() + counter).toISOString();
  return {
    devices, links, calls,
    async issue(hash) { calls.push(["issue"]); const id = uuid(); devices.set(id, { hash, revoked: false }); return id; },
    async resolve(hash) {
      calls.push(["resolve"]);
      for (const [id, d] of devices) if (d.hash === hash && !d.revoked) return id;
      return null;
    },
    async link({ deviceId, userId, via, stamp }) {
      calls.push(["link", { deviceId, userId, via }]);
      const device = devices.get(deviceId);
      if (!device || device.revoked) return { ok: false, code: "DEVICE_UNKNOWN" };
      const existing = live(deviceId).find((l) => l.user_id === Number(userId));
      if (existing) { existing.security_stamp = stamp; existing.last_used_at = now(); return { ok: true, link_id: existing.id, created: false }; }
      if (live(deviceId).length >= cap) return { ok: false, code: "DEVICE_FULL" };
      const row = { id: uuid(), device_id: deviceId, user_id: Number(userId), linked_via: via, security_stamp: stamp, linked_at: now(), last_used_at: now(),
        revoked_at: null, revoked_reason: null, removed_at: null };
      for (const old of links) if (old.device_id === deviceId && old.user_id === Number(userId) && old.revoked_at && !old.removed_at) old.removed_at = now();
      links.push(row);
      return { ok: true, link_id: row.id, created: true };
    },
    async list(deviceId) {
      calls.push(["list", deviceId]);
      const device = devices.get(deviceId);
      if (!device || device.revoked) return [];
      const byUser = new Map();
      for (const l of links.filter((x) => x.device_id === deviceId && listable(x))) {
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
      if (!row.revoked_at) { row.revoked_at = now(); row.revoked_reason = reason; if (reason === "removed") row.removed_at = now(); revoked = true; }
      else if (reason === "removed" && !row.removed_at) { row.removed_at = now(); revoked = true; }
      return { ok: true, user_id: row.user_id, revoked, device_revoked: retire(deviceId) };
    },
    async end({ deviceId, userId, reason }) {
      calls.push(["end", { deviceId, userId, reason }]);
      const rows = live(deviceId).filter((l) => l.user_id === Number(userId));
      for (const row of rows) { row.revoked_at = now(); row.revoked_reason = reason; }
      return { ok: true, revoked: rows.length > 0, device_revoked: retire(deviceId) };
    },
    async revokeAccount({ userId, reason, keepDeviceId = null }) {
      calls.push(["revokeAccount", { userId, reason, keepDeviceId }]);
      const rows = links.filter((l) => l.user_id === Number(userId) && !l.revoked_at && l.device_id !== keepDeviceId);
      for (const row of rows) { row.revoked_at = now(); row.revoked_reason = reason; }
      return rows.length;
    },
    async restamp({ deviceId, userId, stamp }) {
      calls.push(["restamp", { deviceId, userId }]);
      const row = live(deviceId).find((l) => l.user_id === Number(userId));
      if (!row) return false;
      row.security_stamp = stamp;
      return true;
    },
    async use({ deviceId, linkId }) {
      calls.push(["use", { deviceId, linkId }]);
      const row = live(deviceId).find((l) => l.id === linkId);
      if (row) row.last_used_at = now();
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
