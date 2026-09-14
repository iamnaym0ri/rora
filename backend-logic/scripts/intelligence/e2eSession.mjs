// Mints a production session for a named account and returns a signed cookie.
//
// WHY THIS EXISTS: the end-to-end proof has to travel the REAL production HTTP
// path — `requireAuth`, the rate limiter, multer, the route's own gates — and
// that path only accepts an express-session cookie. There is no service token
// for `/verses/generate` (translationRoutes.js:7-9 says so explicitly), so a
// harness either mints a session or does not test the real path at all.
//
// It mints a NEW row rather than borrowing a live one, so no real person's
// session is touched, and `dropSession` deletes exactly the row it created.
import crypto from "node:crypto";
import pg from "pg";
import { protectedDataReady, FAMILIES } from "../../shared/protectedData.js";
import { encodeSessionRow, sessionRowKey } from "../../roraArch/services/protectedSessionStore.js";
import { resolveEmail } from "../../roraArch/contracts/protectedFields.js";

const COOKIE_NAME = "connect.sid";

/** express-session's `cookie-signature` sign(), inlined so this has no new dependency. */
function signSid(sid, secret) {
  const mac = crypto.createHmac("sha256", secret).update(sid).digest("base64").replace(/=+$/, "");
  return `s:${sid}.${mac}`;
}

export async function mintSession({ userId, connectionString, secret, ttlMs = 60 * 60 * 1000 }) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const account = await client.query(
      `select id, username, email, email_enc, role from public.rora where id = $1`,
      [userId],
    );
    if (!account.rows[0]) throw new Error(`no account with id ${userId}`);
    // The address may be sealed; the session carries it resolved, as login does.
    const { email_enc: _sealed, ...row } = account.rows[0];
    const user = { ...row, email: resolveEmail({ row: account.rows[0] }) };

    const sid = crypto.randomBytes(24).toString("hex");
    const expires = new Date(Date.now() + ttlMs);
    const sess = {
      cookie: {
        originalMaxAge: ttlMs,
        expires: expires.toISOString(),
        secure: true,
        httpOnly: true,
        path: "/",
        sameSite: "none",
      },
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role || "user",
      },
      lastActivity: Date.now(),
    };
    // `session.expire` is `timestamp WITHOUT time zone` holding a naive UTC
    // instant — that is what connect-pg-simple writes. Handing pg a JS Date
    // makes the driver serialise it in the PROCESS's local zone, so on a
    // UTC-7 machine the row is born seven hours in the past and the store
    // treats the session as already expired. The request then fails with a
    // plain 401 and nothing anywhere says "expired". Send the naive UTC text.
    const naiveUtc = expires.toISOString().replace("T", " ").replace("Z", "");
    // The store now writes SEALED rows under a hashed key. When the data key
    // is available this mints the same shape production writes; without it
    // (and only while legacy reads are still on) a plain legacy row is minted.
    const sealed = protectedDataReady([FAMILIES.DATA]);
    const rowKey = sealed ? sessionRowKey(sid) : sid;
    const payload = sealed ? encodeSessionRow(sess, rowKey) : sess;
    await client.query(
      `insert into public.session (sid, sess, expire) values ($1, $2, $3::timestamp)`,
      [rowKey, JSON.stringify(payload), naiveUtc],
    );
    return {
      sid,
      user,
      cookie: `${COOKIE_NAME}=${encodeURIComponent(signSid(sid, secret))}`,
    };
  } finally {
    await client.end();
  }
}

export async function dropSession({ sid, connectionString }) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(`delete from public.session where sid = $1 or sid = $2`, [sid, sessionRowKey(sid)]);
  } finally {
    await client.end();
  }
}
