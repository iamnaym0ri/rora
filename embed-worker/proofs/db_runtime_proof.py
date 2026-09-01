#!/usr/bin/env python3
"""Embed worker DB runtime closure proof — real psycopg against Supavisor :6543.

The service-topology phase selected transaction mode for this worker and proved
the queue primitive at the pooler level, but could not run the worker's ACTUAL
Python runtime: psycopg was not installed and pip was unavailable. This closes
that one blocker.

WHAT MAKES THIS THE REAL RUNTIME, NOT A RESTATEMENT OF THE SQL:

  * the real module is imported with NO stubbing. `rora_embed_worker.py` is
    lazy-import hardened, so only fastapi and pydantic are needed at import
    time; torch, open_clip, Pillow and psycopg are all lazy. Nothing is faked.
  * the connection is opened through the worker's own `_lazy_psycopg()`.
  * the claim uses the worker's own `CLAIM_BATCH_SQL` inside the worker's own
    transaction boundary — `psycopg.connect(DATABASE_URL, autocommit=False)`,
    execute, `conn.commit()` — copied from `process_queue` rather than invented.
  * the heartbeat calls the worker's own `_record_worker_run()`.
  * the vector read uses the worker's own `GET_EXISTING_EMB_SQL`.

WHAT IT DELIBERATELY DOES NOT DO:

  * it never calls `process_queue`. That is the whole pipeline: it would need
    torch, download model weights, and process arbitrary live jobs.
  * it never calls `reap_stale_jobs`. That function rewrites every row stuck in
    `processing` past a threshold, which would touch unrelated restored data.
  * it never permanently modifies a real `verse_feed_post_features` row: the
    vector WRITE runs inside a transaction that is rolled back.
  * it does not load a model, call Vision, or fetch any image bytes.

SAFETY: refuses to run against a managed Supabase host, refuses any port other
than the Supavisor transaction endpoint unless explicitly overridden, and
refuses to seed fixtures if ANY unrelated pending job exists — because the
worker's real claim SQL selects by `status='pending'` with no worker filter and
would happily consume somebody else's row.
"""

import importlib.util
import json
import os
import re
import sys
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
WORKER_DIR = os.path.dirname(HERE)
WORKER_PATH = os.path.join(WORKER_DIR, "rora_embed_worker.py")

RUN = uuid.uuid4().hex[:8]
MARKER = f"topology-proof-{RUN}"
FIXTURE_JOBS = 12
CLAIMERS = 4

passed = 0
failures = []
notes = []


def check(label, fn):
    global passed
    try:
        fn()
        passed += 1
    except Exception as exc:  # noqa: BLE001 — a proof reports, it does not crash
        failures.append(f"{label} — {type(exc).__name__}: {exc}")


def note(text):
    notes.append(text)
    print(f"  · {text}")


# ─── Safety guard ────────────────────────────────────────────────────────────
# Checked BEFORE the worker module is imported and before any fixture exists.

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if not DATABASE_URL:
    print("ENVIRONMENT BLOCKED: DATABASE_URL is not set")
    sys.exit(2)


def _redact(url):
    """Host and port only. Never a password, never a full connection string."""
    m = re.match(r"^postgres(?:ql)?://(?:([^:@/]+)(?::[^@]*)?@)?([^:/?]+)(?::(\d+))?", url)
    if not m:
        return "unparseable"
    user, host, port = m.group(1) or "?", m.group(2), m.group(3) or "5432"
    return f"{user}@{host}:{port}"


TARGET = _redact(DATABASE_URL)
HOST = TARGET.split("@")[1].split(":")[0]
PORT = TARGET.rsplit(":", 1)[1]

if HOST.endswith(".supabase.co") or "supabase.co" in HOST:
    print(f"REFUSED: target resolves to a managed Supabase host ({HOST})")
    sys.exit(2)
if PORT != "6543" and os.environ.get("PROOF_ALLOW_ANY_PORT") != "1":
    print(f"REFUSED: expected the Supavisor transaction endpoint :6543, got :{PORT}")
    sys.exit(2)

print(f"target {TARGET} · run {RUN}")

# ─── Import the REAL worker module ───────────────────────────────────────────

spec = importlib.util.spec_from_file_location("rora_embed_worker", WORKER_PATH)
worker = importlib.util.module_from_spec(spec)
sys.modules["rora_embed_worker"] = worker
spec.loader.exec_module(worker)

psycopg = worker._lazy_psycopg()  # the worker's own import path
note(f"python {sys.version.split()[0]} · psycopg {psycopg.__version__} · "
     f"libpq {psycopg.pq.__impl__} {psycopg.pq.version()}")
note(f"worker module imported with no stubs; WORKER_ID={worker.WORKER_ID}")

if worker.DATABASE_URL != DATABASE_URL:
    print("REFUSED: the worker module resolved a different DATABASE_URL than this harness")
    sys.exit(2)


def connect(autocommit=True):
    return psycopg.connect(worker.DATABASE_URL, autocommit=autocommit)


# ─── Fixture isolation precondition ──────────────────────────────────────────
# The worker's real CLAIM_BATCH_SQL is `where status='pending' ... limit N`,
# with NO worker or marker filter. Seeding fixtures while any unrelated pending
# job exists would risk consuming it, so the proof refuses instead.

with connect() as conn, conn.cursor() as cur:
    cur.execute("select count(*) from verse_embedding_jobs where status = 'pending'")
    pending_before = cur.fetchone()[0]

if pending_before != 0:
    print(f"REFUSED: {pending_before} unrelated pending job(s) exist. The worker's real claim "
          f"SQL has no marker filter and would consume them. Redesign the harness or drain "
          f"the queue before running this proof.")
    sys.exit(2)
note(f"queue precondition: {pending_before} unrelated pending jobs — fixtures cannot collide")

fixture_ids = []          # pending jobs the claim primitive is allowed to take
extra_cleanup_ids = []    # non-claimable probe rows, removed by the same cleanup

try:
    # ─── §1 Actual driver connection ─────────────────────────────────────────

    def t_connect():
        with connect() as conn, conn.cursor() as cur:
            cur.execute("select 1")
            assert cur.fetchone()[0] == 1
            cur.execute("select current_setting('server_version_num')::int")
            note(f"connected through :{PORT}; server_version_num={cur.fetchone()[0]}")
    check("§1.1 real psycopg connects to Supavisor :6543 and executes a SELECT", t_connect)

    def t_commit_rollback():
        # Deliberately NOT a temp table. A temp table is SESSION state, and this
        # programme has already been caught once by transaction mode preserving
        # session state whenever the pool happens to be quiet. Proving commit and
        # rollback against a real, durable table is the only reading that cannot
        # be a quiet-pool artifact.
        probe_post_id = 989000
        with connect(autocommit=False) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """insert into verse_embedding_jobs
                       (post_id, verse_type, status, payload, created_at)
                       values (%s, 'aesthetics', 'error', %s::jsonb, now()) returning id""",
                    (probe_post_id, json.dumps({"marker": MARKER, "phase": "commit"})),
                )
                committed_id = cur.fetchone()[0]
            conn.commit()

            with conn.cursor() as cur:
                cur.execute(
                    """insert into verse_embedding_jobs
                       (post_id, verse_type, status, payload, created_at)
                       values (%s, 'aesthetics', 'error', %s::jsonb, now()) returning id""",
                    (probe_post_id + 1, json.dumps({"marker": MARKER, "phase": "rollback"})),
                )
                rolled_back_id = cur.fetchone()[0]
            conn.rollback()

        # Read back on a DIFFERENT connection, so the answer cannot come from
        # whatever backend happened to still be attached.
        with connect() as conn, conn.cursor() as cur:
            cur.execute("select count(*) from verse_embedding_jobs where id=%s", (committed_id,))
            assert cur.fetchone()[0] == 1, "commit did not persist"
            cur.execute("select count(*) from verse_embedding_jobs where id=%s", (rolled_back_id,))
            assert cur.fetchone()[0] == 0, "rollback did not discard"

        # Seeded as `error`, never `pending`, so it is not claimable and must
        # NOT join the claim fixture set — but it still has to be cleaned up.
        extra_cleanup_ids.append(committed_id)
    check("§1.2 commit persists and rollback discards on a REAL table, read back on another connection",
          t_commit_rollback)

    def t_reconnect():
        conn = connect()
        with conn.cursor() as cur:
            cur.execute("select 1")
        conn.close()
        assert conn.closed, "connection did not close"
        with connect() as fresh, fresh.cursor() as cur:
            cur.execute("select 2")
            assert cur.fetchone()[0] == 2, "a new connection did not work after close"
    check("§1.3 a closed connection is followed by a healthy new one", t_reconnect)

    # ─── §2 Fixtures ─────────────────────────────────────────────────────────

    def t_seed():
        with connect() as conn, conn.cursor() as cur:
            for i in range(FIXTURE_JOBS):
                cur.execute(
                    """insert into verse_embedding_jobs
                       (post_id, verse_type, status, payload, created_at)
                       values (%s, %s, 'pending', %s::jsonb, now()) returning id""",
                    (990000 + i, "aesthetics", json.dumps({"marker": MARKER, "proof": True})),
                )
                fixture_ids.append(cur.fetchone()[0])
        assert len(fixture_ids) == FIXTURE_JOBS
        note(f"seeded {len(fixture_ids)} uniquely marked fixture jobs")
    check("§2.1 bounded, uniquely marked fixtures are created", t_seed)

    # ─── §3 The claim primitive, through the worker's real boundary ──────────

    claimed_by = {}

    def t_claim_concurrent():
        def claimer(n):
            worker_id = f"{MARKER}-w{n}"
            got = []
            # EXACTLY the worker's boundary from process_queue: a fresh
            # connection with autocommit=False, the real CLAIM_BATCH_SQL, an
            # explicit commit.
            for _ in range(FIXTURE_JOBS):
                with psycopg.connect(worker.DATABASE_URL, autocommit=False) as conn:
                    with conn.cursor() as cur:
                        cur.execute(worker.CLAIM_BATCH_SQL, (2, worker_id))
                        rows = cur.fetchall() or []
                    conn.commit()
                if not rows:
                    break
                got.extend(r[0] for r in rows)
            return worker_id, got

        with ThreadPoolExecutor(max_workers=CLAIMERS) as pool:
            results = list(pool.map(claimer, range(CLAIMERS)))

        seen = []
        for worker_id, ids in results:
            for job_id in ids:
                claimed_by[job_id] = worker_id
            seen.extend(ids)

        duplicates = len(seen) - len(set(seen))
        assert duplicates == 0, f"{duplicates} double-claims"
        missing = set(fixture_ids) - set(seen)
        assert not missing, f"{len(missing)} fixtures never claimed"
        foreign = set(seen) - set(fixture_ids)
        assert not foreign, f"claimed {len(foreign)} rows that were not fixtures"
        note(f"{CLAIMERS} concurrent claimers · {len(set(seen))}/{FIXTURE_JOBS} claimed · "
             f"{duplicates} double-claims · {len(foreign)} unrelated rows touched")
    check("§3.1 concurrent claimers take every fixture exactly once", t_claim_concurrent)

    def t_claim_persisted():
        with connect() as conn, conn.cursor() as cur:
            cur.execute(
                "select id, status, locked_by, attempts from verse_embedding_jobs "
                "where id = any(%s) order by id",
                (fixture_ids,),
            )
            rows = cur.fetchall()
        assert len(rows) == FIXTURE_JOBS
        for job_id, status, locked_by, attempts in rows:
            assert status == "processing", f"job {job_id} status is {status}"
            assert locked_by == claimed_by[job_id], f"job {job_id} ownership mismatch"
            assert attempts == 1, f"job {job_id} attempts is {attempts}"
        note("commit persisted: every fixture is 'processing', owned by its claimer, attempts=1")
    check("§3.2 the committed claim persisted with correct ownership and status", t_claim_persisted)

    def t_rollback_discards():
        target = fixture_ids[0]
        with connect(autocommit=False) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "update verse_embedding_jobs set status='pending', locked_by=null where id=%s",
                    (target,),
                )
            conn.rollback()
        with connect() as conn, conn.cursor() as cur:
            cur.execute("select status, locked_by from verse_embedding_jobs where id=%s", (target,))
            status, locked_by = cur.fetchone()
        assert status == "processing", f"rollback leaked: status is {status}"
        assert locked_by == claimed_by[target], "rollback leaked an ownership change"
    check("§3.3 a rolled-back claim change leaves no state behind", t_rollback_discards)

    def t_done_sql():
        # The worker's own completion statement.
        target = fixture_ids[1]
        with connect(autocommit=False) as conn:
            with conn.cursor() as cur:
                cur.execute(worker.DONE_SQL, (target,))
            conn.commit()
        with connect() as conn, conn.cursor() as cur:
            cur.execute("select status from verse_embedding_jobs where id=%s", (target,))
            assert cur.fetchone()[0] == "done"
    check("§3.4 the worker's real DONE_SQL commits a status transition", t_done_sql)

    # ─── §4 Heartbeat — the worker's real function ──────────────────────────

    def t_heartbeat():
        started = time.time()
        worker.WORKER_ID = f"{MARKER}-hb"          # scope the run_id to this proof
        worker._record_worker_run(started, claimed=FIXTURE_JOBS, done=1, errors=0)
        run_id = f"{worker.WORKER_ID}:{int(started * 1000)}"
        with connect() as conn, conn.cursor() as cur:
            cur.execute(
                "select outcome, rows_affected, detail from platform_process_runs "
                "where process_key=%s and run_id=%s",
                (worker.HEARTBEAT_PROCESS_KEY, run_id),
            )
            row = cur.fetchone()
        assert row is not None, "the heartbeat write did not land"
        outcome, rows_affected, detail = row
        assert outcome == "succeeded", f"outcome is {outcome}"
        assert rows_affected == 1
        assert detail["workerId"] == worker.WORKER_ID
        note(f"heartbeat via the worker's own _record_worker_run committed and read back "
             f"(process_key={worker.HEARTBEAT_PROCESS_KEY})")
    check("§4.1 the worker's real heartbeat writes and is read back through :6543", t_heartbeat)

    def t_heartbeat_never_raises():
        # Its contract is that a heartbeat failure never breaks a batch.
        saved = worker.DATABASE_URL
        worker.DATABASE_URL = "postgresql://invalid:invalid@127.0.0.1:1/none"
        try:
            worker._record_worker_run(time.time(), claimed=0, done=0, errors=0, failed=True)
        finally:
            worker.DATABASE_URL = saved
    check("§4.2 a failing heartbeat is swallowed, never raised", t_heartbeat_never_raises)

    # ─── §5 Vector operations ────────────────────────────────────────────────

    feature_row = None

    def t_vector_read():
        nonlocal_holder = {}
        with connect() as conn, conn.cursor() as cur:
            cur.execute(
                "select post_id, verse_type from verse_feed_post_features "
                "where img_emb is not null limit 1"
            )
            nonlocal_holder["row"] = cur.fetchone()
        assert nonlocal_holder["row"], "no vector-bearing feature row exists"
        post_id, verse_type = nonlocal_holder["row"]
        globals()["feature_row"] = (post_id, verse_type)

        # The worker's own SQL.
        with connect() as conn, conn.cursor() as cur:
            cur.execute(worker.GET_EXISTING_EMB_SQL, (post_id, verse_type))
            row = cur.fetchone()
        assert row is not None, "GET_EXISTING_EMB_SQL returned nothing"
        img_emb_text = row[0]
        assert img_emb_text and img_emb_text.startswith("["), "img_emb did not read back as a vector"
        dims = img_emb_text.count(",") + 1
        note(f"vector read through the worker's GET_EXISTING_EMB_SQL: {dims} dimensions, "
             f"emb_version={row[2]}")
    check("§5.1 a pgvector column reads through the worker's real SQL", t_vector_read)

    def t_vector_similarity():
        post_id, verse_type = feature_row
        with connect() as conn, conn.cursor() as cur:
            # A bounded read-only vector distance query — the operation ranking
            # depends on, exercised through psycopg over :6543.
            cur.execute(
                """select f2.post_id, (f1.img_emb <=> f2.img_emb) as dist
                   from verse_feed_post_features f1
                   join verse_feed_post_features f2
                     on f2.verse_type = f1.verse_type and f2.post_id <> f1.post_id
                   where f1.post_id = %s and f1.verse_type = %s and f2.img_emb is not null
                   order by dist asc limit 3""",
                (post_id, verse_type),
            )
            rows = cur.fetchall()
        assert rows, "vector similarity returned no rows"
        assert all(0.0 <= float(d) <= 2.0 for _, d in rows), "cosine distances out of range"
        note(f"pgvector similarity query returned {len(rows)} neighbours, "
             f"nearest distance {float(rows[0][1]):.4f}")
    check("§5.2 a pgvector similarity query executes over :6543", t_vector_similarity)

    def t_vector_write_rolled_back():
        post_id, verse_type = feature_row
        with connect() as conn, conn.cursor() as cur:
            cur.execute(
                "select top_aesthetic from verse_feed_post_features where post_id=%s and verse_type=%s",
                (post_id, verse_type),
            )
            before = cur.fetchone()[0]

        # A real write path, deliberately NOT committed: a production-like
        # feature row must not be permanently modified by a proof.
        with connect(autocommit=False) as conn:
            with conn.cursor() as cur:
                cur.execute(worker.UPDATE_LABEL_SQL,
                            (MARKER, [MARKER], 0.5, json.dumps({"proof": MARKER}), post_id, verse_type))
                assert cur.rowcount == 1, "the label update matched no row"
                cur.execute(
                    "select top_aesthetic from verse_feed_post_features where post_id=%s and verse_type=%s",
                    (post_id, verse_type),
                )
                assert cur.fetchone()[0] == MARKER, "the write was not visible inside its transaction"
            conn.rollback()

        with connect() as conn, conn.cursor() as cur:
            cur.execute(
                "select top_aesthetic from verse_feed_post_features where post_id=%s and verse_type=%s",
                (post_id, verse_type),
            )
            after = cur.fetchone()[0]
        assert after == before, f"the rolled-back vector write LEAKED: {before!r} -> {after!r}"
        note("vector/label write proven inside a transaction and rolled back; the real row is untouched")
    check("§5.3 the worker's real label/vector write works and rolls back cleanly", t_vector_write_rolled_back)

    # ─── §6 Failure behaviour ────────────────────────────────────────────────

    def t_exception_then_healthy():
        try:
            with connect(autocommit=False) as conn:
                with conn.cursor() as cur:
                    cur.execute("select 1")
                    cur.execute("select * from a_table_that_does_not_exist_%s" % RUN)
                conn.commit()
        except Exception:
            pass  # expected
        # The next operation on a NEW connection must be healthy.
        with connect() as conn, conn.cursor() as cur:
            cur.execute("select 42")
            assert cur.fetchone()[0] == 42
    check("§6.1 a failed transaction is followed by a healthy operation", t_exception_then_healthy)

    def t_dropped_connection():
        conn = connect()
        with conn.cursor() as cur:
            cur.execute("select pg_backend_pid()")
            pid = cur.fetchone()[0]

        # Terminating a backend in TRANSACTION mode is not a targeted act. The
        # pooler shares upstream backends between clients, so the terminating
        # connection can be handed the very backend it is killing and die with
        # it. Both outcomes are the same underlying event — a pooled backend
        # went away — so both are accepted, and which one happened is recorded.
        killer_died = False
        try:
            with connect() as killer, killer.cursor() as cur:
                cur.execute("select pg_terminate_backend(%s)", (pid,))
        except Exception:
            killer_died = True

        victim_died = False
        try:
            with conn.cursor() as cur:
                cur.execute("select 1")
        except Exception:
            victim_died = True
        finally:
            try:
                conn.close()
            except Exception:
                pass

        assert killer_died or victim_died, "terminating a backend was not observed by either client"

        # The property that actually matters: the worker opens a fresh
        # connection per operation, so recovery is structural rather than
        # something the code has to implement.
        with connect() as fresh, fresh.cursor() as cur:
            cur.execute("select 7")
            assert cur.fetchone()[0] == 7
        note(f"terminated a pooled backend (observed by: "
             f"{'terminator' if killer_died else ''}{'+' if killer_died and victim_died else ''}"
             f"{'holder' if victim_died else ''}); the worker's connect-per-operation "
             f"pattern recovered on the next call")
    check("§6.2 a dropped pooled connection surfaces cleanly and the next call recovers",
          t_dropped_connection)

finally:
    # ─── §7 Cleanup ──────────────────────────────────────────────────────────
    cleanup_error = None
    remaining = None
    hb_remaining = None
    try:
        with connect() as conn, conn.cursor() as cur:
            all_ids = fixture_ids + extra_cleanup_ids
            if all_ids:
                cur.execute("delete from verse_embedding_jobs where id = any(%s)", (all_ids,))
            cur.execute(
                "delete from platform_process_runs where process_key=%s and run_id like %s",
                (worker.HEARTBEAT_PROCESS_KEY, f"{MARKER}%"),
            )
            cur.execute(
                "select count(*) from verse_embedding_jobs where id = any(%s)",
                ((fixture_ids + extra_cleanup_ids) or [-1],),
            )
            remaining = cur.fetchone()[0]
            cur.execute(
                "select count(*) from platform_process_runs where run_id like %s",
                (f"{MARKER}%",),
            )
            hb_remaining = cur.fetchone()[0]
    except Exception as exc:  # noqa: BLE001
        cleanup_error = exc

    def t_cleanup():
        assert cleanup_error is None, f"cleanup failed: {cleanup_error}"
        assert remaining == 0, f"{remaining} fixture job(s) remain"
        assert hb_remaining == 0, f"{hb_remaining} heartbeat row(s) remain"
    check("§7.1 every fixture is removed and the removal is verified", t_cleanup)

    def t_queue_restored():
        with connect() as conn, conn.cursor() as cur:
            cur.execute("select count(*) from verse_embedding_jobs where status='pending'")
            after = cur.fetchone()[0]
        assert after == pending_before, f"pending count changed: {pending_before} -> {after}"
        note(f"queue left as found: {after} pending jobs")
    check("§7.2 the queue is left exactly as it was found", t_queue_restored)

total = passed + len(failures)
print(f"\nEmbed worker DB runtime proof — {passed}/{total} checks passed")
if notes:
    print("\nMEASURED:")
    for n in notes:
        print(f"  · {n}")
if failures:
    print("\nFAILURES:")
    for f in failures:
        print(f"  ✗ {f}")
    sys.exit(1)
sys.exit(0)
