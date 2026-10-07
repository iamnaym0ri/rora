/**
 * MOD media-safety rehearsal on the REAL migrations (01..15) over production's
 * schema in a disposable Supabase Postgres, with a real PostgREST in front of
 * it and THE MOD WORKSTREAM'S OWN CODE talking to it through supabase-js
 * (admission, held-media queue, human decisions, release effects, the
 * child-safety reporting store). Proves:
 *
 *   - a Verse DM with media is held at insert; admissionMarkerOf reads the
 *     database's marker; the JS unread predicate agrees with
 *     dm_thread_unread_counts_v1;
 *   - decideHeldAdmission → media_safety_human_decision_v1 (real parameter
 *     names, through PostgREST): clear releases, replay, restricted path,
 *     typed refusals; a direct visible write fails RMS01 and maps typed;
 *   - SLOT ADMISSIONS NOW INSERT as service_role, through the API's own admit
 *     functions: persona picture '<sub>:pfp', board cover '<board>', Verse
 *     visual '<verse>:heroImageUrl', Resource '<resource>' — each with
 *     required capabilities — and a worker-equivalent automated release
 *     installs every one into its live field;
 *   - a CANONICAL Verse (created and canonicalized by the product itself) is
 *     released with canonicalWriter=true / installed=false and the release
 *     effect, run by the real drainer, writes the image through the canonical
 *     configuration writer;
 *   - the held-media queue lists slot admissions (owner, stage, hold reason,
 *     admitted_at) through real PostgREST filters; its decision path refuses a
 *     moderator's clear of an admission restricted by its OWN codes and takes
 *     the restricted path for a safety operator; stale revision is 409;
 *   - the reporting store passes p_session_ref; a dead session is a typed 403.
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql REDIS_URL= \
 *     node tests/modMediaSafetyVerse.pgproof.mjs [--out=/abs/receipt.json]
 *
 * Internal Docker network, no published ports, synthetic people only, no
 * credentials: the service key is a JWT signed with a per-run secret.
 */
import http from "node:http";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";

process.env.DOTENV_CONFIG_PATH = "/nonexistent/mod-verse-proof.env";

const { openProof, assert, asApiRole, rejects } = await import("./helpers/mediaSafetySchemaProof.mjs");
const F = await import("./helpers/mediaSafetySchemaFixtures.mjs");

const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const b64 = (value) => Buffer.from(value).toString("base64url");
const jwt = (payload, secret) => { const h = b64(JSON.stringify({ alg: "HS256", typ: "JWT" })), p = b64(JSON.stringify(payload)); return `${h}.${p}.${createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url")}`; };

const proof = await openProof("mod-verse");
const { env } = proof;
const DB = await env.clone("ms_mod_verse");
const c = await env.client(DB, { user: "supabase_admin" });
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const rows = async (sql, params = []) => (await c.query(sql, params)).rows;

const A = 9701, B = 9702, THREAD = randomUUID(), WORKER = "media-worker:mod-proof";
const POLICY = randomUUID();
let rest = null, proxy = null;
try {
  F.applyMigrations(env, DB, F.MIGRATIONS.filter((m) => m !== "12_storage_quicktime"));
  await F.seedBucket(c);
  env.psql(DB, F.sqlFile("12_storage_quicktime"));
  await F.seedPeople(c, [A, B]);
  const { verseType, subs } = await F.seedVerse(c, { userIds: [A, B], verseType: "ms_mod", subaccountBase: 7_970_000 });
  await F.seedDmThread(c, { threadId: THREAD, verseType, subaccountIds: [subs[A], subs[B]] });
  await c.query(`INSERT INTO moderation_policy_versions (id, version, policy_config, is_active, activated_at)
    VALUES ($1,'1.1.0','{"mediaSafety":{"mappingVersion":"sfw-2026-10-06.1"}}',true,now())`, [POLICY]);
  const accounts = {};
  for (const tier of ["mod", "admin"]) {
    const acc = await one(`INSERT INTO privileged_accounts (username, password_hash, totp_secret, tier) VALUES ($1,'x','x',$2) RETURNING id`, [`ms-mod-${tier}`, tier]);
    const ses = await one(`INSERT INTO privileged_sessions (account_id, session_token_hash, tier_at_creation, expires_at) VALUES ($1,$2,$3, now()+interval '1 hour') RETURNING id`, [acc.id, F.sha(`mod-${tier}`), tier]);
    accounts[tier] = { id: acc.id, tier, session: ses.id };
  }

  // ── PostgREST (real) + a /rest/v1 gateway stand-in ──
  const secret = randomBytes(48).toString("base64url"), now = Math.floor(Date.now() / 1000);
  const serviceKey = jwt({ role: "service_role", iss: "mod-verse", iat: now, exp: now + 7200 }, secret);
  rest = `${env.name}-modrest`;
  docker(["run", "-d", "--name", rest, "--network", env.name, "--label", "rora.proof=media-safety", "--memory=256m",
    "-e", `PGRST_DB_URI=postgres://authenticator@${env.host}:5432/${DB}`, "-e", "PGRST_DB_SCHEMAS=public",
    "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000", "postgrest/postgrest:v14.12"]);
  const restUrl = `http://${JSON.parse(docker(["inspect", rest]))[0].NetworkSettings.Networks[env.name].IPAddress}:3000`;
  for (let i = 0; i < 80; i += 1) { try { if ((await fetch(`${restUrl}/`, { signal: AbortSignal.timeout(1500) })).status < 500) break; } catch { /* starting */ } await sleep(250); }
  proxy = http.createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    try {
      if (!req.url.startsWith("/rest/v1/")) { res.writeHead(404); return res.end(); }
      const upstream = await fetch(`${restUrl}${req.url.slice("/rest/v1".length)}`, { method: req.method,
        headers: Object.fromEntries(Object.entries(req.headers).filter(([k]) => !["host", "content-length", "connection"].includes(k))),
        body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
      res.writeHead(upstream.status, Object.fromEntries([...upstream.headers].filter(([k]) => !["content-encoding", "transfer-encoding", "connection"].includes(k))));
      return res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) { res.writeHead(502); return res.end(String(error.message)); }
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));

  // ── The API's code, pointed at this database (no .env, no production) ──
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${proxy.address().port}`, SUPABASE_SERVICE_ROLE_KEY: serviceKey, SUPABASE_ANON_KEY: serviceKey,
    SUPABASE_MEDIA_BUCKET: "rora-media", REDIS_URL: "", NODE_ENV: "test", LOG_LEVEL: process.env.LOG_LEVEL || "silent",
    // The canonical lane is what this proof is about; in production the flag is the operator's.
    VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED: "1",
  });
  for (const family of ["DATA", "INDEX", "VERIFIER"]) {
    process.env[`RORA_${family}_KEY_PROOF`] = randomBytes(32).toString("base64");
    process.env[`RORA_${family}_KEY_ACTIVE`] = "proof";
  }

  const { supabase } = await import("../shared/db.js");
  const { decideHeldAdmission, admissionMarkerOf, HUMAN_DECISIONS } = await import("../moderationArch/mediaSafety/humanAdmissionDecision.js");
  const { mapAdmissionGuardError } = await import("../moderationArch/moderation/repository.js");
  const { buildMediaAdmission } = await import("../shared/mediaAdmission.js");
  const { admitVerseProfileSlot } = await import("../verseArch/services/verseProfileMediaAdmission.js");
  const { admitBoardCover, admitVerseVisual } = await import("../verseArch/services/verseSlotMediaAdmission.js");
  const { admitResourceMedia, pendingResourceMarker, isResourcePendingAdmission } = await import("../verseArch/resources/resourceMediaAdmission.js");
  const { createSupabaseReportingStore } = await import("../moderationArch/childSafety/childSafetyReportingService.js");
  const { listHeldMedia, decideHeldMedia } = await import("../moderationArch/mediaSafety/heldMediaService.js");
  const { describeAdmissionMediaReview, readAdmissionForReview } = await import("../moderationArch/privilege/subjectMediaReviewService.js");
  const { drainReleaseOutbox } = await import("../roraArch/services/mediaReleaseDrainer.js");
  const { drainerHandlerFor, VERSE_RELEASE_SUBJECT_TYPES } = await import("../verseArch/services/mediaReleaseEffects.js");
  const verseService = await import("../verseArch/verseService.js");
  const verseEffects = new Map(VERSE_RELEASE_SUBJECT_TYPES.map((type) => [type, drainerHandlerFor()]));

  // ── Helpers ──
  let objectN = 0;
  const uploadOf = async (owner, key) => {
    const obj = await F.seedObject(c, { ownerId: owner, key: `${key}/${objectN++}.jpg` });
    return { mediaId: obj.id, bucket: "rora-media", objectKey: obj.key, sha256: obj.sha256, mime: "image/jpeg", mediaClass: "image",
      bytes: obj.bytes, publicUrl: `/media/owned/${obj.id}` };
  };
  async function claim(subjectId) {
    const claimed = (await rows(`SELECT j FROM media_safety_claim_jobs_v1($1, 50) j`, [WORKER])).map((r) => r.j);
    const mine = claimed.find((j) => j.subjectId === String(subjectId));
    const others = claimed.filter((j) => j !== mine).map((j) => j.jobId);
    if (others.length) await c.query(`UPDATE moderation_media_jobs SET status='pending', claimed_by=NULL, claimed_at=NULL, attempts=attempts-1 WHERE id = ANY($1::bigint[])`, [others]);
    assert.ok(mine, `a screening job exists for ${subjectId}`);
    return mine;
  }
  const result = (adm, job, { action = "release", verdict = "pass", codes = [], caps } = {}) => ({
    schema: "rora.media-safety.v1",
    subject: { type: adm.subject_type, id: adm.subject_id, revision: adm.revision },
    objects: adm.objects.map((o) => ({ objectId: o.objectId ?? null, sha256: o.sha256, mime: o.mime, bytes: o.bytes, class: o.class })),
    policy: { versionId: POLICY, version: "1.1.0", mappingVersion: "sfw-2026-10-06.1", required: adm.required_capabilities },
    capabilities: caps ?? Object.fromEntries(adm.required_capabilities.map((cap) => [cap, { status: "completed", outcome: "pass" }])),
    suitability: { verdict, reasonCodes: codes },
    childSafety: { status: "not_screened" },
    decision: { action, complete: true, writer: "system:media-worker", jobId: job.jobId },
  });
  const workerDecides = async (admissionId, options) => {
    const adm = await one(`SELECT * FROM media_admissions WHERE id=$1`, [admissionId]);
    const job = await claim(adm.subject_id);
    return (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`,
      [job.jobId, WORKER, job.attempt, adm.id, adm.revision, POLICY, result(adm, job, options)])).r;
  };

  async function heldDm({ restricted = false } = {}) {
    const obj = await F.seedObject(c, { ownerId: A, key: `verse/${verseType}/dm/${THREAD}/${objectN++}.jpg` });
    const envelope = buildMediaAdmission({ objects: [{ objectId: obj.id, sha256: obj.sha256, mime: obj.mime, class: "image", bytes: obj.bytes }] });
    const id = randomUUID();
    const row = await one(`INSERT INTO dm_messages (id, thread_id, sender_subaccount_id, content, media_url, media_type, media_storage_provider,
        media_storage_bucket, media_storage_object_key, media_admission)
      VALUES ($1,$2,$3,'[attachment]',$4,'image/jpeg','supabase','rora-media',$5,$6) RETURNING id, visible_at, media_admission`,
    [id, THREAD, subs[A], obj.url, obj.key, envelope]);
    if (restricted) await c.query(`UPDATE moderation_subject_state SET reason_codes = reason_codes || '["child_safety_review_priority"]'::jsonb
      WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]);
    const state = await one(`SELECT * FROM moderation_subject_state WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]);
    return { id, row, state, envelope };
  }

  // ── Messages and human decisions ──
  await proof.check("a Verse DM with media is held at insert; admissionMarkerOf reads the database's marker", async () => {
    const { row, state, envelope } = await heldDm();
    assert.equal(row.visible_at, null);
    assert.deepEqual([state.visibility_state, state.decision_state], ["soft_hidden", "pending_review"]);
    const marker = admissionMarkerOf(state);
    assert.equal(marker?.revision, envelope.revision, "the API's revision is kept");
    assert.equal((await one(`SELECT state FROM media_admissions WHERE id=$1`, [marker.admissionId])).state, "checking");
    return { admission: marker.admissionId };
  });

  await proof.check("unread/latest predicates exclude the held row and agree with dm_thread_unread_counts_v1", async () => {
    const count = async () => [Number((await one(`SELECT unread_count FROM dm_thread_unread_counts_v1($1, ARRAY[$2]::uuid[])`, [subs[B], THREAD])).unread_count),
      (await one(`SELECT count(*)::int n FROM dm_messages WHERE thread_id=$1 AND sender_subaccount_id<>$2 AND visible_at IS NOT NULL
        AND visible_at > '2026-01-01T00:00:00Z'`, [THREAD, subs[B]])).n];
    assert.deepEqual(await count(), [0, 0]);
    await c.query(`INSERT INTO dm_messages (id, thread_id, sender_subaccount_id, content) VALUES ($1,$2,$3,'plain text')`, [randomUUID(), THREAD, subs[A]]);
    assert.deepEqual(await count(), [1, 1], "the JS predicate counts exactly what the SQL function counts");
    return { unread: 1 };
  });

  await proof.check("decideHeldAdmission (through PostgREST): a moderator's clear releases with first delivery; a retry replays", async () => {
    const { id, state } = await heldDm();
    const r = await decideHeldAdmission({ marker: admissionMarkerOf(state), decision: HUMAN_DECISIONS.CLEAR, actor: accounts.mod,
      sessionId: accounts.mod.session, note: "proof", ipAddress: "127.0.0.1" });
    assert.equal(r.released, true);
    assert.ok((await one(`SELECT visible_at FROM dm_messages WHERE id=$1`, [id])).visible_at);
    assert.equal((await one(`SELECT delivery FROM media_safety_release_outbox WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id])).delivery, "first_delivery");
    assert.equal((await one(`SELECT action_type FROM privilege_audit_log WHERE id=$1`, [r.auditId])).action_type, "media_admission_clear");
    const again = await decideHeldAdmission({ marker: admissionMarkerOf(state), decision: "clear", actor: accounts.mod, sessionId: accounts.mod.session });
    assert.equal(again.replayed, true);
    return { outcome: r.outcome };
  });

  await proof.check("restricted subject: moderator and plain admin refused (typed 403); the restricted path clears", async () => {
    const { state } = await heldDm({ restricted: true });
    const marker = admissionMarkerOf(state);
    for (const actor of [accounts.mod, accounts.admin]) {
      const e = await decideHeldAdmission({ marker, decision: "clear", actor, sessionId: actor.session }).then(() => null, (x) => x);
      assert.deepEqual([e?.code, e?.status], ["restricted_review_required", 403]);
    }
    const ok = await decideHeldAdmission({ marker, decision: "clear", actor: accounts.admin, sessionId: accounts.admin.session, restricted: true });
    assert.equal(ok.released, true);
    return { restricted: "admin path" };
  });

  await proof.check("a stale session and a stale revision are typed refusals; refuse works", async () => {
    const { state } = await heldDm();
    const marker = admissionMarkerOf(state);
    const s = await decideHeldAdmission({ marker, decision: "hold", actor: accounts.mod, sessionId: randomUUID() }).then(() => null, (x) => x);
    assert.equal(s?.code, "moderator_session_required");
    const r = await decideHeldAdmission({ marker: { ...marker, revision: "0".repeat(64) }, decision: "refuse", actor: accounts.mod,
      sessionId: accounts.mod.session }).then(() => null, (x) => x);
    assert.equal(r?.code, "review_conflict");
    assert.equal((await decideHeldAdmission({ marker, decision: "refuse", actor: accounts.mod, sessionId: accounts.mod.session,
      reasonCodes: ["adult_policy_violation"] })).outcome, "refused");
    return { session: s.code, revision: r.code };
  });

  await proof.check("a direct visible write on a held subject fails RMS01 and maps to a typed refusal", async () => {
    const { id } = await heldDm();
    const api = await asApiRole(env, DB, "service_role");
    try {
      const failure = await rejects(() => api.query(`UPDATE moderation_subject_state SET visibility_state='visible', decision_state='clean'
        WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]), /media_admission_release_required|RMS01/);
      const mapped = mapAdmissionGuardError(failure);
      assert.deepEqual([mapped.code, mapped.status], ["media_admission_release_required", 409]);
      return { sqlstate: failure.code };
    } finally { await api.end(); }
  });

  // ── Slots: the API's own admit functions, as service_role through PostgREST ──
  const slots = {};
  await proof.check("slot admissions INSERT as service_role through the API's admit functions, one subject per slot, with capabilities", async () => {
    const pfp = await admitVerseProfileSlot({ subAcc: { id: subs[A], user_id: A }, slot: "pfp",
      uploaded: await uploadOf(A, `verse/${verseType}/profile/${subs[A]}/pfp`), mode: "enforce" });
    const board = await one(`INSERT INTO verse_boards (subaccount_id, verse_type, name) VALUES ($1,$2,'Proof board') RETURNING id`, [subs[A], verseType]);
    const cover = await admitBoardCover({ boardId: board.id, ownerUserId: A, uploaded: await uploadOf(A, `verse/${verseType}/boards/${A}`), mode: "enforce" });
    const plain = await one(`INSERT INTO verses (compiled_payload, slug, owner_user_id, builder_config, status, visibility)
      VALUES ('{}','ms-mod-plain',$1,'{"showcase":{"title":"t"}}','active','public') RETURNING verse_id`, [A]);
    const visual = await admitVerseVisual({ verseId: plain.verse_id, ownerUserId: A, slot: "hero", field: "heroImageUrl",
      positionField: "heroImagePosition", position: "40.0% 60.0%", uploaded: await uploadOf(A, `verse/${plain.verse_id}/design/hero`), mode: "enforce" });
    const resource = await one(`INSERT INTO verse_resources (verse_id, resource_type, title, storage_bucket, storage_object_key, visibility,
        storage_access_mode, moderation_status, metadata, created_by_user_id)
      VALUES ($1,'image','Proof image','rora-media',$2,'public','public','removed',$3,$4) RETURNING *`,
    [plain.verse_id, `verse/${plain.verse_id}/resources/r.jpg`, JSON.stringify({ mediaAdmission: pendingResourceMarker() }), A]);
    const res = await admitResourceMedia({ resourceId: resource.id, ownerUserId: A, mode: "enforce",
      file: { buffer: Buffer.from("resource-bytes"), mimetype: "image/jpeg" },
      storage: { storage_bucket: "rora-media", storage_object_key: resource.storage_object_key, mime_type: "image/jpeg", size_bytes: 14 } });
    Object.assign(slots, { pfp: pfp.row, cover: cover.row, visual: visual.row, resource: res.row, board, plain, resourceRow: resource });
    const shapes = [];
    for (const r of [pfp.row, cover.row, visual.row, res.row]) {
      const db = await one(`SELECT subject_type, subject_id, state, required_capabilities, origin FROM media_admissions WHERE id=$1`, [r.id]);
      shapes.push({ type: db.subject_type, id: db.subject_id, state: db.state, caps: db.required_capabilities, origin: db.origin });
    }
    assert.deepEqual(shapes.map((s) => s.id), [`${subs[A]}:pfp`, String(board.id), `${plain.verse_id}:heroImageUrl`, String(resource.id)]);
    for (const s of shapes) {
      assert.equal(s.state, "checking", `${s.type} starts checking`);
      assert.deepEqual(s.caps, ["suitability.image"], `${s.type} names what the worker must screen`);
    }
    assert.ok(shapes.every((x) => x.origin === "api"));
    return { shapes };
  });

  await proof.check("a worker-equivalent automated release installs all four slot shapes into their live fields", async () => {
    const out = {};
    for (const [name, row] of Object.entries({ pfp: slots.pfp, cover: slots.cover, visual: slots.visual, resource: slots.resource })) {
      const r = await workerDecides(row.id);
      assert.equal(r.outcome, "released", `${name}: ${JSON.stringify(r)}`);
      out[name] = r.slot || null;
    }
    const persona = await one(`SELECT profiledata->>'pfp' v FROM verse_sub_accounts WHERE id=$1`, [subs[A]]);
    assert.equal(persona.v, slots.pfp.pending_target.value);
    const board = await one(`SELECT cover_image_url FROM verse_boards WHERE id=$1`, [slots.board.id]);
    assert.equal(board.cover_image_url, slots.cover.pending_target.value);
    const verse = await one(`SELECT builder_config->'showcase' s FROM verses WHERE verse_id=$1`, [slots.plain.verse_id]);
    assert.equal(verse.s.heroImageUrl, slots.visual.pending_target.value);
    assert.equal(verse.s.title, "t", "siblings kept");
    assert.equal(out.visual?.installed, true);
    assert.equal((await one(`SELECT moderation_status FROM verse_resources WHERE id=$1`, [slots.resourceRow.id])).moderation_status, "clean");
    // The drainer then runs the Verse effects (real handlers, real effect ledger).
    const drained = await drainReleaseOutbox({ db: supabase, owner: "mod-proof-slots", effects: verseEffects, limit: 50 });
    const pending = await rows(`SELECT subject_type, done_at, last_error FROM media_safety_release_outbox
      WHERE subject_type = ANY($1) AND done_at IS NULL`, [VERSE_RELEASE_SUBJECT_TYPES]);
    assert.deepEqual(pending, [], "every Verse slot release completed its effects");
    const res = await one(`SELECT metadata FROM verse_resources WHERE id=$1`, [slots.resourceRow.id]);
    assert.equal(isResourcePendingAdmission({ moderation_status: "clean", metadata: res.metadata }), false, "the Resource's pending marker is settled");
    return { slot: out, drained };
  });

  await proof.check("canonical Verse: the DB leaves the image to the canonical writer and the release effect writes it there", async () => {
    // Created the way an owner creates one: the product's create handler, which
    // canonicalizes a recipe Verse when the authority-aware writers are on.
    const created = { status: 0, body: null };
    const res = { statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; }, set() { return this; }, setHeader() { return this; },
      json(body) { created.status = this.statusCode; created.body = body; return this; } };
    await verseService.createVerseInstance({ user: { id: A }, headers: {}, query: {}, params: {}, body: {
      template_key: "aesthetic_club",
      // The creator's own shape (rora-frontend VerseCreatorFlow.jsx builderConfig).
      builder_config: { name: "MS canonical", slug: "ms-mod-canon", tagline: "", description: "", archetype: "editorial_journal", privacy: "public",
        showcase: { title: "MS canonical", description: "", heroImageUrl: "", backgroundImageUrl: "", browseAnimationUrl: "" },
        tone: "expressive", hero: { type: "palette", value: "dusk" }, accent_color: null, feedSort: "latest",
        features: { boards: false, chat_room: false, discovery_rail: false }, feedFamily: "text_image", feedCompositionMode: "text_first",
        layoutPreset: "three_region", useDrawer: true, navbarPreset: "control",
        navbar: { slots: { left: [{ type: "title" }], center: [], right: [{ type: "profile" }] } }, recipe: "reader" } } }, res);
    assert.ok(created.status < 300, `created: ${created.status} ${JSON.stringify(created.body)?.slice(0, 300)}`);
    const verseId = Number(created.body?.verse?.verse_id ?? created.body?.verse?.id);
    const authority = await one(`SELECT config_authority, config_revision FROM verse_configs WHERE verse_id=$1`, [verseId]);
    assert.equal(authority?.config_authority, "canonical", "the product canonicalized the new Verse");
    const before = await one(`SELECT builder_config FROM verses WHERE verse_id=$1`, [verseId]);
    const visual = await admitVerseVisual({ verseId, ownerUserId: A, slot: "hero", field: "heroImageUrl", positionField: "heroImagePosition",
      position: "25.0% 75.0%", uploaded: await uploadOf(A, `verse/${verseId}/design/hero`), mode: "enforce", previousValue: null });
    const r = await workerDecides(visual.row.id);
    assert.deepEqual([r.outcome, r.slot?.installed, r.slot?.canonicalWriter], ["released", false, true]);
    assert.deepEqual((await one(`SELECT builder_config FROM verses WHERE verse_id=$1`, [verseId])).builder_config, before.builder_config,
      "the frozen builder_config is not written (no VL018)");
    const drained = await drainReleaseOutbox({ db: supabase, owner: "mod-proof-canon", effects: verseEffects, limit: 50 });
    const box = await one(`SELECT done_at, effects, last_error FROM media_safety_release_outbox WHERE admission_id=$1`, [visual.row.id]);
    assert.ok(box.done_at, `outbox done (${box.last_error || "no error"})`);
    assert.ok(box.effects?.verse_visual_apply, "the apply effect is recorded once");
    const after = await one(`SELECT config_revision, config::text body FROM verse_configs WHERE verse_id=$1`, [verseId]);
    assert.ok(after.body.includes(visual.row.pending_target.value), "the canonical config carries the released image");
    assert.ok(Number(after.config_revision) > Number(authority.config_revision), "a new canonical revision");
    return { verseId, revision: [authority.config_revision, after.config_revision], drained };
  });

  // ── The held-media queue and its decisions ──
  await proof.check("held-media list (real PostgREST filters): slot admissions with owner, stage, hold reason and admitted_at", async () => {
    const banner = await admitVerseProfileSlot({ subAcc: { id: subs[A], user_id: A }, slot: "banner",
      uploaded: await uploadOf(A, `verse/${verseType}/profile/${subs[A]}/banner`), mode: "hold_all" });
    slots.banner = banner.row;
    const open = await listHeldMedia({});
    const mine = open.items.find((i) => i.admissionId === banner.row.id);
    assert.ok(mine, "an awaiting_review slot admission is listed");
    assert.deepEqual([mine.subjectType, mine.subjectId, mine.stage, mine.holdReason, mine.owner.username, mine.target.field, mine.slot],
      ["verse_profile", `${subs[A]}:banner`, "human", "admission_mode_hold_all", `ms_user_${A}`, "banner", true]);
    assert.ok(mine.admittedAt);
    assert.ok(!JSON.stringify(open.items).includes(banner.row.pending_target.value), "the pending value never leaves");
    assert.ok(!open.items.some((i) => i.state === "checking"), "fresh checking admissions are not listed");
    const later = await listHeldMedia({ now: () => Date.now() + 2 * 60 * 60 * 1000 });
    assert.ok(later.items.some((i) => i.state === "checking" && i.longRunning && i.stage === "automated"), "overdue checks are listed as automated");
    const review = await describeAdmissionMediaReview({ actor: accounts.mod, admission: await readAdmissionForReview(banner.row.id) });
    assert.deepEqual([review.available, review.items.length, review.items[0]?.kind], [true, 1, "image"]);
    return { total: open.total, overdueTotal: later.total };
  });

  await proof.check("held-media decision: restricted by the ADMISSION's own code — moderator refused, safety operator cleared; stale revision 409", async () => {
    const cover = await admitBoardCover({ boardId: slots.board.id, ownerUserId: A, uploaded: await uploadOf(A, `verse/${verseType}/boards/${A}/r`), mode: "enforce" });
    const held = await workerDecides(cover.row.id, { action: "hold_review", verdict: "review", codes: ["csam_match"],
      caps: { "suitability.image": { status: "completed", outcome: "pass" }, "child_safety.known_image": { status: "completed", outcome: "match" } } });
    assert.equal(held.outcome, "held_for_review");
    const adm = await one(`SELECT state, hold_reason, revision FROM media_admissions WHERE id=$1`, [cover.row.id]);
    assert.deepEqual([adm.state, adm.hold_reason], ["awaiting_review", "csam_match"]);
    const dbSeesRestricted = (await one(`SELECT media_safety_restricted_subject_v1('board_cover', $1) r`, [String(slots.board.id)])).r;
    const mod = await decideHeldMedia({ actor: accounts.mod, sessionId: accounts.mod.session, admissionId: cover.row.id, decision: "clear",
      revision: adm.revision }).then(() => null, (e) => e);
    assert.deepEqual([mod?.code, mod?.status], ["child_safety_restricted", 403]);
    const review = await describeAdmissionMediaReview({ actor: accounts.admin, admission: await readAdmissionForReview(cover.row.id) });
    assert.equal(review.reason, "child_safety_bytes_withheld", "no bytes at any tier");
    const stale = await decideHeldMedia({ actor: accounts.admin, sessionId: accounts.admin.session, admissionId: cover.row.id, decision: "clear",
      revision: "f".repeat(64) }).then(() => null, (e) => e);
    assert.deepEqual([stale?.code, stale?.status], ["review_conflict", 409]);
    const intents = [];
    const ok = await decideHeldMedia({ actor: accounts.admin, sessionId: accounts.admin.session, admissionId: cover.row.id, decision: "clear",
      revision: adm.revision, recordRestrictedIntent: async (x) => { intents.push(x); } });
    assert.equal(ok.released, true);
    assert.equal(intents.length, 1, "the restricted intent is audited before the decision");
    const hd = (await one(`SELECT human_decision FROM media_admissions WHERE id=$1`, [cover.row.id])).human_decision;
    return { dbSeesRestrictedForSlot: dbSeesRestricted, humanDecision: { tier: hd?.tier, restricted: hd?.restricted ?? null } };
  });

  await proof.check("held-media decision through the real function: a moderator keeps a persona banner held, then clears it; it installs", async () => {
    const adm = await one(`SELECT revision FROM media_admissions WHERE id=$1`, [slots.banner.id]);
    const hold = await decideHeldMedia({ actor: accounts.mod, sessionId: accounts.mod.session, admissionId: slots.banner.id, decision: "hold",
      revision: adm.revision, reasonCodes: ["spam"] }).then((x) => x, (e) => e);
    assert.equal(hold.outcome, "held_for_review", JSON.stringify(hold));
    const clear = await decideHeldMedia({ actor: accounts.mod, sessionId: accounts.mod.session, admissionId: slots.banner.id, decision: "clear",
      revision: adm.revision });
    assert.equal(clear.released, true);
    assert.equal((await one(`SELECT profiledata->>'banner' v FROM verse_sub_accounts WHERE id=$1`, [subs[A]])).v, slots.banner.pending_target.value);
    return { outcome: clear.outcome };
  });

  // ── Child-safety reporting store: session references ──
  await proof.check("reporting store passes p_session_ref (migration 13); a dead session is a typed 403; prepared cannot be retracted", async () => {
    const kase = `RORA-${randomUUID()}`;
    await c.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id, opened_by, assessment_ref, state)
      VALUES ($1,'post','1',$2,'proof','open')`, [kase, accounts.admin.id]);
    const store = createSupabaseReportingStore(supabase);
    const objectId = randomUUID();
    const review = { decision: "report", basis: "human_review", reviewedAt: new Date().toISOString(), actorId: accounts.admin.id };
    const dead = await store.prepare({ caseReference: kase, objectId, actorId: accounts.admin.id, sessionId: randomUUID(),
      idempotencyKey: `${kase}:${objectId}`, review }).then(() => null, (e) => e);
    assert.deepEqual([dead?.code, dead?.status], ["safety_operator_session_required", 403]);
    const prepared = await store.prepare({ caseReference: kase, objectId, actorId: accounts.admin.id, sessionId: accounts.admin.session,
      idempotencyKey: `${kase}:${objectId}`, review });
    assert.equal(prepared.state, null);
    const retract = await store.transition({ id: prepared.id, fromStates: [null], state: "retracted", actorId: accounts.admin.id,
      sessionId: accounts.admin.session }).then(() => null, (e) => e);
    assert.equal(retract?.code, "submission_state_conflict");
    const send = await store.transition({ id: prepared.id, fromStates: [null], state: "submitted", actorId: accounts.admin.id,
      sessionId: accounts.admin.session }).then(() => null, (e) => e);
    assert.equal(send?.code, "reporting_disabled", "nothing is 'sent' while policy keeps reporting off");
    return { prepared: prepared.id };
  });
} finally {
  if (proxy) proxy.close();
  if (rest) { try { docker(["rm", "-f", rest]); } catch { /* gone */ } }
  await c.end().catch(() => {});
  await proof.finish();
}
