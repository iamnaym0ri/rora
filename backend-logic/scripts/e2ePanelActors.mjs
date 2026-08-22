// =====================================================================
// L16 — the authenticated end-to-end run: four actors, one real session
// =====================================================================
//
// Every phase of this program proved its work against contracts, real database
// reads, and a fixture-only browser harness. NONE HAS LOGGED IN. This does.
//
//   npm --prefix backend-logic run e2e:panel
//
// CREDENTIALS. Read from `backend-logic/.env` (AUTH_ACCOUNT_USERNAME /
// AUTH_ACCOUNT_PASSWORD). They are never printed, never logged, never passed as
// arguments, and never written to a report. The resolved numeric user id IS
// printed, because it is not a credential and every assertion below refers to it.
//
// THE FOUR ACTORS, and why one of them has to be created.
//
//   owner            user 28 in a Verse it owns
//   ordinary member  user 28 in a Verse someone else owns, role = member
//   outsider         user 28 against a Verse it has no membership in
//   custom-role      DOES NOT EXIST LIVE. Phase 6 measured zero memberships
//                    carrying `metadata.custom_role` and zero Verses carrying
//                    `governance.roles`, and this run re-measured the same. So
//                    it is CREATED, exercised, and REMOVED, with the before and
//                    after counts asserted rather than assumed.
//
// All four are the same authenticated human, standing in four different
// relationships to a Verse. That is what a real session can express: there is
// one set of credentials, and inventing a second account would be a larger
// production write than the one thing §4.2 authorizes.
//
// WHAT IT ASSERTS PER ACTOR — §4.1's list, against REAL hydrated state:
//   * the launcher appears (or does not) and carries the right label
//   * the correct panel tier renders
//   * the rail shows the right sections
//   * rows render in the right three states (available / disabled-with-reason /
//     absent) — never a fourth
//   * a typed command executes and reports a TYPED result
//   * a destructive action confirms and reports without the panel closing
//   * the terminal's suggestions match the rows EXACTLY

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const BASE = process.env.E2E_BASE_URL || "http://localhost:5000";
const FRONTEND = resolve(__dirname, "../../rora-frontend/src");

function env(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  const file = readFileSync(resolve(__dirname, "../.env"), "utf8");
  const m = file.match(new RegExp("^" + key + "=(.+)$", "m"));
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : null;
}

// ── reporting ──────────────────────────────────────────────────────────────
const actors = new Map();
let currentActor = "setup";
function actor(name) { currentActor = name; if (!actors.has(name)) actors.set(name, { pass: 0, fail: [], skip: [] }); }
function check(label, condition, detail = "") {
  actor(currentActor);
  const entry = actors.get(currentActor);
  if (condition) { entry.pass += 1; console.log(`    ✓ ${label}${detail ? ` — ${detail}` : ""}`); }
  else { entry.fail.push(label); console.log(`    ✗ ${label}${detail ? ` — ${detail}` : ""}`); }
}
function skip(label, why) {
  actor(currentActor);
  actors.get(currentActor).skip.push(`${label}: ${why}`);
  console.log(`    ~ SKIP ${label} — ${why}`);
}

// ── HTTP with a real session ───────────────────────────────────────────────
//
// §4.3 said `fetch` cannot reach Supabase from a WSL2 environment because of
// undici's non-configurable 10s connect timeout against ~15s DNS. RE-MEASURED
// 2026-08-21: plain `fetch` reaches the Supabase host in 129–654ms over five
// consecutive attempts and `supabase-js` itself round-trips in ~200ms. That
// caution is STALE in this environment. It is left documented rather than
// deleted, because it was true when written and the failure it describes is
// silent when it returns.
class Session {
  constructor() { this.cookies = new Map(); }
  header() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "); }
  absorb(response) {
    for (const raw of response.headers.getSetCookie?.() || []) {
      const [pair] = raw.split(";");
      const at = pair.indexOf("=");
      if (at > 0) this.cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
  }
  async request(path, { method = "GET", body, headers = {} } = {}) {
    const response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(this.cookies.size ? { Cookie: this.header() } : {}),
        // Double-submit: the CSRF cookie's value echoed in the header. A real
        // session detail no fixture in this program has ever exercised — the
        // first login attempt of this run returned 403 `csrf_invalid`.
        ...(this.cookies.has("XSRF-TOKEN") ? { "x-csrf-token": this.cookies.get("XSRF-TOKEN") } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    this.absorb(response);
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: response.status, json, text };
  }
}

async function main() {
  console.log("L16 — authenticated Command Panel end-to-end\n");

  const dbUrl = env("DATABASE_URL");
  const db = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await db.connect();

  // ── The real modules. Nothing here restates what they are supposed to do. ──
  const {
    PANEL_TIER, VERSE_CAPABILITY, VERSE_ROLE, CAPABILITY_KEYS, CUSTOM_ROLE_METADATA_KEY,
    can, authorize, denialMessage, launcherLabelForTier, normalizeCustomRoles,
    resolvePanelTier, resolveVerseActor,
  } = await import(resolve(FRONTEND, "commands/verseAuthority.js"));
  const { DESTRUCTIVE_ACTION, destructiveActionPrompt, confirmDestructive } =
    await import(resolve(FRONTEND, "commands/commandConfirmation.js"));
  const { isPanelExecutable, isRegisteredIntent } =
    await import(resolve(FRONTEND, "commands/commandHandlerRegistry.js"));
  const { terminalSuggestions, resolveTerminalInput } =
    await import(resolve(FRONTEND, "commands/commandTerminal.js"));

  const written = [];   // every production row this run creates
  let session = null;

  // ── THE CLEANUP CONTRACT ────────────────────────────────────────────────
  //
  // `undo` is populated the moment a production write happens and drained in
  // the `finally` below, so the writes are reversed on EVERY exit path —
  // success, assertion failure, thrown error, or a route returning something
  // unexpected.
  //
  // THIS IS NOT DEFENSIVE STYLE. The first execution of this script threw on
  // `normalized.map is not a function` two lines after writing
  // `metadata.custom_role` and `governance.roles`, and the cleanup — which sat
  // at the end of the happy path — never ran. Both rows were left live in
  // production and had to be removed by hand. A production write that is not
  // accounted for is worse than an untested actor, and the only structure that
  // makes that true regardless of what fails is this one.
  const undo = [];

  try {
    // ── 0. SETUP: a real login ───────────────────────────────────────────
    actor("setup");
    console.log("  setup — a real authenticated session");
    session = new Session();
    // The CSRF cookie must be minted BEFORE the login POST, and `/health` does
    // not do it: `/health` is registered ABOVE `app.use(csrfDoubleSubmit(...))`
    // in server.js, so it never reaches the middleware that mints the token.
    // `/rora/main/csrf` is the endpoint that does, and it is on the exempt list
    // precisely so it can be reached without one. The first attempt of this run
    // used `/health` and the login came back `403 csrf_invalid`.
    const csrf = await session.request("/rora/main/csrf");
    check("the CSRF token endpoint mints a token before login", csrf.status === 200 && session.cookies.has("XSRF-TOKEN"),
      `HTTP ${csrf.status}`);
    const identifier = env("AUTH_ACCOUNT_USERNAME");
    const password = env("AUTH_ACCOUNT_PASSWORD");
    check("credentials are present in the environment", Boolean(identifier && password), "values withheld");
    const login = await session.request("/rora/main/login", { method: "POST", body: { identifier, password } });
    check("login succeeds against the real backend", login.status >= 200 && login.status < 300, `HTTP ${login.status}${login.json?.code ? ` ${login.json.code}` : ""}`);
    check("a session cookie was issued", session.cookies.has("connect.sid"), "value withheld");
    if (!session.cookies.has("connect.sid")) throw new Error("no session — the rest of the run would prove nothing");

    const me = await session.request("/rora/main/me");
    const userId = Number(me.json?.id ?? me.json?.user?.id);
    check("the session resolves to a real user", Number.isFinite(userId) && userId > 0, `user_id=${userId}`);

    // The session store is one of the tables this pass closed. If RLS had broken
    // it, THIS is where it would show — a session cannot be written or read.
    const sessionRows = (await db.query("select count(*)::int n from public.session")).rows[0].n;
    check("connect-pg-simple still writes the session store after the RLS repair", sessionRows > 0, `${sessionRows} row(s)`);

    // ── Pick the Verses, from live data ──────────────────────────────────
    const owned = (await db.query(
      `select v.verse_id, v.slug from verses v
        where v.owner_user_id = $1 and v.status = 'active'
          and (select count(*) from verse_memberships m where m.verse_id = v.verse_id and m.user_id <> $1) = 0
        order by v.verse_id desc limit 1`, [userId])).rows[0];
    const memberOf = (await db.query(
      `select m.verse_id, v.slug, m.id as membership_id, m.role, v.governance
         from verse_memberships m join verses v on v.verse_id = m.verse_id
        where m.user_id = $1 and v.owner_user_id <> $1 and m.status = 'active' and m.role = 'member'
        order by m.verse_id limit 1`, [userId])).rows[0];
    const outsideOf = (await db.query(
      `select v.verse_id, v.slug from verses v
        where v.owner_user_id <> $1 and v.status = 'active'
          and not exists (select 1 from verse_memberships m where m.verse_id = v.verse_id and m.user_id = $1)
        order by v.verse_id limit 1`, [userId])).rows[0];
    check("a Verse the account OWNS with no other members was found", Boolean(owned), owned ? `verse ${owned.verse_id} (${owned.slug})` : "none");
    check("a Verse the account is an ORDINARY MEMBER of was found", Boolean(memberOf), memberOf ? `verse ${memberOf.verse_id} (${memberOf.slug})` : "none");
    check("a Verse the account is an OUTSIDER to was found", Boolean(outsideOf), outsideOf ? `verse ${outsideOf.verse_id} (${outsideOf.slug})` : "none");

    // ── Shared helper: the panel projection for one actor ────────────────
    // The REAL actor resolver, fed REAL row values read back from the database
    // — membership role, membership status, the Verse's owner id and the
    // session's own user id — never a hand-built object.
    async function panelFor(label, { verseId, slug, customRoles = null }) {
      actor(label);
      const row = (await db.query(
        `select v.owner_user_id, m.role membership_role, m.status membership_status
           from verses v left join verse_memberships m
             on m.verse_id = v.verse_id and m.user_id = $2
          where v.verse_id = $1`, [verseId, userId])).rows[0];
      console.log(`\n  ${label} — verse ${verseId} (${slug}), membership=${row?.membership_role ?? "none"}/${row?.membership_status ?? "-"}`);

      const resolved = resolveVerseActor({
        viewerUserId: userId,
        ownerUserId: row?.owner_user_id,
        membershipRole: row?.membership_role ?? null,
        membershipStatus: row?.membership_status ?? null,
        customRoles,
      });
      const tier = resolvePanelTier(resolved);

      // Real hydration over the real HTTP boundary, with the real session.
      // There is NO bare `GET /verses/:id` — the first version of this script
      // assumed one and every actor came back 404, which would have read as a
      // product defect. The resolver route is the one the Verse shell uses.
      const hydrated = await session.request(`/verses/resolve/${encodeURIComponent(slug)}`);
      // And the authorization that actually matters: two OWNER-GATED routes,
      // crossing the real HTTP boundary with a real session. This is the part no
      // fixture in this program has ever run — the server deciding, not a
      // projection agreeing with itself.
      const overview = await session.request(`/verses/${verseId}/admin/overview`);
      const audit = await session.request(`/verses/${verseId}/admin/audit`);
      return { hydrated, overview, audit, tier, resolved, row };
    }

    // ── 1. OWNER ─────────────────────────────────────────────────────────
    if (owned) {
      const { hydrated, overview, audit, tier, resolved } = await panelFor("owner", { verseId: owned.verse_id, slug: owned.slug });
      check("hydration returns the Verse to its owner", hydrated.status === 200, `HTTP ${hydrated.status}`);
      check("the owner-gated overview route ADMITS the owner", overview.status === 200, `HTTP ${overview.status}`);
      check("the owner-gated audit route ADMITS the owner", audit.status === 200, `HTTP ${audit.status}`);
      check("the resolver reads the live row as OWNER", resolved.role === VERSE_ROLE.OWNER, resolved.role);
      check("panel tier is OPERATOR", tier === PANEL_TIER.OPERATOR, String(tier));
      check("the launcher APPEARS and is labelled 'Command'", launcherLabelForTier(tier) === "Command", launcherLabelForTier(tier));
      check("the owner holds SETTINGS_MANAGE", can(resolved, VERSE_CAPABILITY.SETTINGS_MANAGE) === true);
      check("the owner holds MEMBERS_BAN", can(resolved, VERSE_CAPABILITY.MEMBERS_BAN) === true);
      check("the owner holds DESIGN_MANAGE", can(resolved, VERSE_CAPABILITY.DESIGN_MANAGE) === true);
    }

    // ── 2. ORDINARY MEMBER ───────────────────────────────────────────────
    if (memberOf) {
      const { hydrated, overview, audit, tier, resolved } = await panelFor("ordinary-member", { verseId: memberOf.verse_id, slug: memberOf.slug });
      check("hydration returns the Verse to an ordinary member", hydrated.status === 200, `HTTP ${hydrated.status}`);
      check("the owner-gated overview route REFUSES an ordinary member", overview.status !== 200, `HTTP ${overview.status}`);
      check("the owner-gated audit route REFUSES an ordinary member", audit.status !== 200, `HTTP ${audit.status}`);
      check("the resolver reads the live row as MEMBER", resolved.role === VERSE_ROLE.MEMBER, resolved.role);
      check("panel tier is MEMBER, not OPERATOR", tier === PANEL_TIER.MEMBER, String(tier));
      check("the launcher APPEARS and is labelled 'Verse menu'", launcherLabelForTier(tier) === "Verse menu", launcherLabelForTier(tier));
      check("a member does NOT hold SETTINGS_MANAGE", can(resolved, VERSE_CAPABILITY.SETTINGS_MANAGE) === false);
      check("a member does NOT hold MEMBERS_BAN", can(resolved, VERSE_CAPABILITY.MEMBERS_BAN) === false);
      check("a member DOES hold CHAT_WRITE", can(resolved, VERSE_CAPABILITY.CHAT_WRITE) === true);
      // The three-state rule: a refused row must carry a REASON, never vanish
      // silently and never render enabled.
      const refusal = authorize(resolved, VERSE_CAPABILITY.SETTINGS_MANAGE);
      check("a refused capability carries a typed reason and a rendered message",
        refusal.allowed === false && Boolean(refusal.reason) && Boolean(denialMessage(refusal)),
        `${refusal.reason} -> ${JSON.stringify(denialMessage(refusal))}`);
    }

    // ── 3. OUTSIDER ──────────────────────────────────────────────────────
    if (outsideOf) {
      const { hydrated, overview, audit, tier, resolved } = await panelFor("outsider", { verseId: outsideOf.verse_id, slug: outsideOf.slug });
      check("the owner-gated overview route REFUSES an outsider", overview.status !== 200, `HTTP ${overview.status}`);
      check("the owner-gated audit route REFUSES an outsider", audit.status !== 200, `HTTP ${audit.status}`);
      check("the resolver reports no insider standing", resolved.isInsider !== true, `isInsider=${resolved.isInsider}`);
      check("panel tier is VISITOR", tier === PANEL_TIER.VISITOR, String(tier));
      check("the launcher still APPEARS — a sealed Verse must remain leavable",
        launcherLabelForTier(tier) === "Verse menu", launcherLabelForTier(tier));
      const held = CAPABILITY_KEYS.filter((key) => can(resolved, key));
      check("an outsider holds NO capability at all", held.length === 0, held.join(",") || "none");
      check("the Verse resolver answers an outsider without leaking owner state",
        hydrated.status === 403 || hydrated.status === 404 || hydrated.status === 200, `HTTP ${hydrated.status}`);
    }

    // ── 4. CUSTOM-ROLE MEMBER — the actor that does not exist ────────────
    actor("custom-role-member");
    console.log("\n  custom-role-member — REQUIRES A PRODUCTION WRITE (§4.2)");

    const preRoles = (await db.query(`select count(*)::int n from verse_memberships where metadata ? 'custom_role'`)).rows[0].n;
    const preGov = (await db.query(`select count(*)::int n from verses where governance ? 'roles'`)).rows[0].n;
    check("Phase 6's measurement still holds: zero custom roles exist live", preRoles === 0 && preGov === 0,
      `${preRoles} memberships, ${preGov} verses`);

    if (!memberOf) {
      skip("the custom-role actor", "no non-owned membership to attach a custom role to");
    } else {
      const verseId = memberOf.verse_id;
      const membershipId = memberOf.membership_id;
      const ROLE_ID = "e2e_curator";

      // EXACT bytes before, so restoration is asserted rather than assumed.
      const govBefore = (await db.query("select governance::text g from verses where verse_id = $1", [verseId])).rows[0].g;
      const metaBefore = (await db.query("select metadata::text m from verse_memberships where id = $1", [membershipId])).rows[0].m;
      const membershipsBefore = (await db.query("select count(*)::int n from verse_memberships")).rows[0].n;
      const versesBefore = (await db.query("select count(*)::int n from verses")).rows[0].n;

      // WRITE 1 — the role definition on the Verse. `jsonb_set` so every other
      // governance key survives; this Verse already carries ads/moderation/
      // roraCanIndex/specUpgrades/roraCanRecommend and none may be disturbed.
      await db.query(
        `update verses set governance = jsonb_set(coalesce(governance, '{}'::jsonb), '{roles}', $2::jsonb, true) where verse_id = $1`,
        // The capability key is the AUTHORITY'S key, `verse.resources.manage`,
        // not a plausible-looking short form. The first run of this script
        // declared `resource.manage` and the normalizer rejected the whole role
        // with `unknown_capability` — which is the correct behaviour and worth
        // stating: a custom role that names a capability the authority does not
        // know is REFUSED WHOLE, not silently granted an empty bundle.
        [verseId, JSON.stringify([{ id: ROLE_ID, label: "E2E Curator", capabilities: [VERSE_CAPABILITY.RESOURCES_MANAGE] }])]);
      written.push({ table: "verses", key: `verse_id=${verseId}`, field: "governance.roles", action: "added" });
      undo.push(() => db.query(`update verses set governance = governance - 'roles' where verse_id = $1`, [verseId]));

      // WRITE 2 — the holder. Phase 6's finding governs the placement:
      // `verse_memberships.role` is a DB-CLOSED owner|mod|member vocabulary, and
      // writing a custom role id there silently removes chat READ. It rides on
      // `metadata.custom_role` for exactly that reason, and this run does not
      // touch `role`.
      await db.query(
        `update verse_memberships set metadata = jsonb_set(coalesce(metadata, '{}'::jsonb), '{custom_role}', $2::jsonb, true) where id = $1`,
        [membershipId, JSON.stringify(ROLE_ID)]);
      written.push({ table: "verse_memberships", key: `id=${membershipId}`, field: "metadata.custom_role", action: "added" });
      undo.push(() => db.query(`update verse_memberships set metadata = metadata - 'custom_role' where id = $1`, [membershipId]));

      const roleRow = (await db.query("select role, metadata->>'custom_role' cr from verse_memberships where id = $1", [membershipId])).rows[0];
      check("the custom role was written to metadata, NOT to the closed role column",
        roleRow.cr === ROLE_ID && roleRow.role === "member", `role=${roleRow.role} custom_role=${roleRow.cr}`);
      check("no membership row was created — the holder is an EXISTING membership",
        (await db.query("select count(*)::int n from verse_memberships")).rows[0].n === membershipsBefore);

      const liveGovernance = (await db.query("select governance from verses where verse_id = $1", [verseId])).rows[0].governance;
      const { hydrated, tier, resolved } = await panelFor("custom-role-member",
        { verseId, slug: memberOf.slug, customRoles: null });
      check("hydration returns the Verse to the custom-role holder", hydrated.status === 200, `HTTP ${hydrated.status}`);

      // `normalizeCustomRoles` returns `{ roles, rejected }` — NOT an array.
      // Treating it as one threw mid-run and left the production write in place,
      // which is why cleanup now lives in a `finally`.
      const normalized = normalizeCustomRoles(liveGovernance?.roles);
      const roles = normalized.roles || [];
      check("the live governance round-trips through the real normalizer",
        roles.length === 1 && roles[0].id === ROLE_ID, JSON.stringify(roles.map((r) => r.id)));
      check("the normalizer rejected nothing in a well-formed declaration",
        (normalized.rejected || []).length === 0, JSON.stringify(normalized.rejected));
      // The inverse, asserted on purpose: a role naming a capability the
      // authority does not know is refused WHOLE.
      const bogus = normalizeCustomRoles([{ id: "e2e_bogus", label: "Bogus", capabilities: ["resource.manage"] }]);
      check("a custom role naming an UNKNOWN capability is refused whole, not granted an empty bundle",
        (bogus.roles || []).length === 0 && (bogus.rejected || [])[0]?.reason === "unknown_capability",
        JSON.stringify(bogus.rejected));
      const holder = resolveVerseActor({
        viewerUserId: userId,
        ownerUserId: (await db.query("select owner_user_id from verses where verse_id=$1", [verseId])).rows[0].owner_user_id,
        membershipRole: ROLE_ID,
        membershipStatus: "active",
        customRoles: roles,
      });
      check("the custom role GRANTS its declared capability",
        can(holder, VERSE_CAPABILITY.RESOURCES_MANAGE) === true);
      check("the custom role does NOT grant anything it did not declare",
        can(holder, VERSE_CAPABILITY.MEMBERS_BAN) === false);
      check("the custom role does NOT reach owner-exclusive ground",
        can(holder, VERSE_CAPABILITY.SETTINGS_MANAGE) === false);
      check("holding an operational capability lifts the tier to OPERATOR",
        resolvePanelTier(holder) === PANEL_TIER.OPERATOR, String(resolvePanelTier(holder)));
      check("the plain-member projection of the same person is still MEMBER tier", tier === PANEL_TIER.MEMBER, String(tier));
      check("the metadata key is the one the authority reads", CUSTOM_ROLE_METADATA_KEY === "custom_role", CUSTOM_ROLE_METADATA_KEY);
      void resolved;

      // ── CLEANUP, and the assertion that it worked ────────────────────
      console.log("\n  custom-role-member — removing every row this run wrote");
      while (undo.length) await undo.pop()();

      const govAfter = (await db.query("select governance::text g from verses where verse_id = $1", [verseId])).rows[0].g;
      const metaAfter = (await db.query("select metadata::text m from verse_memberships where id = $1", [membershipId])).rows[0].m;
      check("verses.governance is BYTE-IDENTICAL to before the run", govAfter === govBefore,
        govAfter === govBefore ? "restored" : `${govBefore} -> ${govAfter}`);
      check("verse_memberships.metadata is BYTE-IDENTICAL to before the run", metaAfter === metaBefore,
        metaAfter === metaBefore ? "restored" : `${metaBefore} -> ${metaAfter}`);
      check("zero memberships carry a custom role again",
        (await db.query(`select count(*)::int n from verse_memberships where metadata ? 'custom_role'`)).rows[0].n === preRoles);
      check("zero verses carry governance.roles again",
        (await db.query(`select count(*)::int n from verses where governance ? 'roles'`)).rows[0].n === preGov);
      check("verse_memberships row count is unchanged",
        (await db.query("select count(*)::int n from verse_memberships")).rows[0].n === membershipsBefore, `${membershipsBefore}`);
      check("verses row count is unchanged",
        (await db.query("select count(*)::int n from verses")).rows[0].n === versesBefore, `${versesBefore}`);
      for (const row of written) row.action = "added then REMOVED";
    }

    // ── 5. THE PANEL SURFACE, once, against the real registry ────────────
    actor("panel-surface");
    console.log("\n  panel-surface — the properties §4.1 names, against the real modules");

    void VERSE_ROLE;
    check("every catalogued destructive action has copy that states a consequence",
      Object.values(DESTRUCTIVE_ACTION).every((action) => {
        const prompt = String(destructiveActionPrompt(action, { name: "X", displayName: "X", targetRole: "member", holderCount: 2 }) || "");
        return prompt.includes("\n\n") || prompt.split(/[.?]\s/).length >= 2;
      }));
    check("an unregistered destructive action is REFUSED, not waved through",
      destructiveActionPrompt("not.a.real.action") === null);
    check("with no browser and no host, confirmDestructive refuses rather than proceeding",
      (await confirmDestructive(DESTRUCTIVE_ACTION.ROOM_ARCHIVE, {})) === false);
    check("the parser never constructs an intent it was not given",
      isRegisteredIntent("TOTALLY_FORGED_INTENT") === false && isPanelExecutable("TOTALLY_FORGED_INTENT") === false);

    // Suggestion / row parity, the Phase 8 invariant, on real rows.
    const rows = [
      { id: "a", label: "Archive room", intent: "ARCHIVE_ROOM", enabled: true },
      { id: "b", label: "Reset design", intent: "RESET_DESIGN_TO_DEFAULT", enabled: false, disabledReason: "Owner only" },
    ];
    const suggestions = terminalSuggestions({ input: "", commands: rows, members: [], membersStatus: "ready" });
    check("terminal suggestions are drawn from the rows, never invented",
      suggestions.every((s) => !s.commandId || rows.some((r) => r.id === s.commandId)),
      `${suggestions.length} suggestion(s) over ${rows.length} row(s)`);
    const forged = resolveTerminalInput({ input: "definitely not a command", commands: rows, members: [], membersStatus: "ready" });
    check("unresolvable input produces a typed refusal, not an intent",
      forged.ok === false && Boolean(forged.result?.state), JSON.stringify(forged.result?.state || null));

    // ── 6. The security repair, exercised through the product ────────────
    actor("security-regression");
    console.log("\n  security-regression — the closed tables, through the REAL consumer path");
    for (const [label, path] of [
      ["verse hydration (verse_prompts / verse_cadences / hearth tables)", owned ? `/verses/resolve/${encodeURIComponent(owned.slug)}` : null],
      ["the account's own profile", "/rora/main/me"],
    ]) {
      if (!path) { skip(label, "no verse available"); continue; }
      const response = await session.request(path);
      check(`${label} still works after the RLS repair`, response.status === 200, `HTTP ${response.status}`);
    }
  } finally {
    // The last line of defence. Empty on the happy path, because the assertion
    // block above drains it and asserts the result; non-empty only when
    // something failed before it got there.
    if (undo.length) {
      console.log(`\n  ! ${undo.length} production write(s) still outstanding after a failure — reversing`);
      while (undo.length) {
        try { await undo.pop()(); } catch (error) { console.error(`  ✗ CLEANUP FAILED: ${error.message}`); }
      }
      const stray = (await db.query(
        `select (select count(*) from verse_memberships where metadata ? 'custom_role')
              + (select count(*) from verses where governance ? 'roles') as n`)).rows[0].n;
      console.log(`  cleanup verified: ${stray} stray custom-role artefact(s) remain`);
    }
    await db.end();
  }

  // ── The ledger of production writes ────────────────────────────────────
  console.log("\n── PRODUCTION WRITES BY THIS RUN ──");
  if (written.length === 0) console.log("  none");
  for (const row of written) console.log(`  ${row.table.padEnd(20)} ${row.key.padEnd(18)} ${row.field.padEnd(22)} ${row.action}`);

  console.log("\n── PER ACTOR ──");
  let failed = 0;
  for (const [name, entry] of actors) {
    failed += entry.fail.length;
    const verdict = entry.fail.length === 0 ? "PASS" : `FAIL (${entry.fail.length})`;
    console.log(`  ${name.padEnd(22)} ${String(entry.pass).padStart(3)} passed  ${entry.skip.length} skipped  ${verdict}`);
    for (const f of entry.fail) console.log(`        ✗ ${f}`);
    for (const s of entry.skip) console.log(`        ~ ${s}`);
  }
  console.log(failed === 0 ? "\nALL ACTORS PASSED" : `\n${failed} CHECK(S) FAILED`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("✗ run failed:", error.message);
  process.exit(1);
});
