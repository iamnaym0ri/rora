// The session half of W4: give every live session of one account its account's current address in the session user,
// re-sealed with the store's own codec (decodeSessionRow/encodeSessionRow), compare-and-swap on the stored text so a
// write that a concurrent request made in between is never overwritten (that row is re-read and retried).
export async function patchSessionEmails({ pool, userId, address, decode, encode, normalize, write, attempts = 5 }) {
  const { rows } = await pool.query(`SELECT sid, sess::text AS raw FROM session WHERE sess->'user'->>'id' = $1 AND expire > now()`, [String(userId)]);
  const out = { live: rows.length, updated: 0, alreadyCurrent: 0, retriedAfterRace: 0, gaveUp: 0 };
  for (const r of rows) {
    let done = false;
    for (let attempt = 0; attempt < attempts && !done; attempt += 1) {
      const raw = attempt === 0 ? r.raw : (await pool.query(`SELECT sess::text AS raw FROM session WHERE sid = $1`, [r.sid])).rows[0]?.raw;
      if (!raw) { done = true; break; }
      const { sess } = decode(raw, r.sid);
      if (!sess?.user || Number(sess.user.id) !== Number(userId)) { done = true; break; }
      if (normalize(sess.user.email) === address) { out.alreadyCurrent += 1; done = true; break; }
      if (!write) { done = true; break; }
      const next = { ...sess, user: { ...sess.user, email: address } };
      const res = await pool.query(`UPDATE session SET sess = $2::json WHERE sid = $1 AND sess::text = $3`, [r.sid, JSON.stringify(encode(next, r.sid)), raw]);
      if (res.rowCount === 1) { out.updated += 1; done = true; } else out.retriedAfterRace += 1;
    }
    if (!done) out.gaveUp += 1;
  }
  return out;
}
