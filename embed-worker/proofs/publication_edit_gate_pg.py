"""Run ONLY from backend-logic/tests/publicationGateEdits.pgproof.mjs, against its disposable clone.

The real worker module (rora_embed_worker.py) drives the assessment: the
whole-post scan, the human-decision checks, the snapshot fence and the fenced
release. Only two boundaries are doubled, deterministically:

  * safety_providers.screen_media  -> a verdict per URL from the command (no
    provider is ever called; unknown URLs answer "manual");
  * resolve_screening_target       -> the URL itself (no Storage read).

Commands arrive one JSON object per stdin line; each answer is one JSON line.

  {"op": "drain", "post": 1, "verdicts": {...}, "default": "manual",
   "during": {"edit": {...}} | {"human": {...}}}
      Claims every pending job of that post in turn (the CLAIM_MEDIA_BATCH_SQL
      shape, restricted to the post) and applies the same per-result status
      updates as process_media_scan_jobs.
  {"op": "scan", "post": 1, ...}
      The embedding-queue path: screen_post_for_publication without a job.

`during` runs once, inside the first provider call, i.e. after the worker took
its pre-scan snapshot and before it applies: a concurrent edit or a person's
decision arriving while the scan is in flight.

2026-10-06 (media-safety implementation): a job for a post that is not under an
active machine hold (soft_hidden + pending_review, no person's action) is now
skipped with reason `gate_not_pending` instead of re-scanning the whole post —
the N² sibling fix, and no implicit re-screen of visible content. Cells that
expected a scan of a NON-held post will observe `skipped/gate_not_pending`.
"""
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import rora_embed_worker as w  # noqa: E402
import psycopg  # noqa: E402

MARKER = "edit-gate-disposable"
assert os.environ.get("PROOF_FIXTURE_MARKER") == MARKER
host = urlsplit(w.DATABASE_URL).hostname or ""
assert host in ("127.0.0.1", "localhost") or host.startswith("172."), "disposable database only"


def query(sql, args=()):
    with psycopg.connect(w.DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute(sql, args)
        return cur.fetchall() if cur.description else cur.rowcount


assert query("SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()")[0][0] == MARKER

CLAIM_ONE_SQL = """
with job as (
  select id from moderation_media_jobs
  where status = 'pending' and available_at <= now() and subject_type = 'post' and subject_id = %s
  order by created_at asc limit 1
  for update skip locked
)
update moderation_media_jobs j
set status = 'claimed', attempts = j.attempts + 1, claimed_at = now(), claimed_by = %s, updated_at = now()
from job where j.id = job.id
returning j.id, j.attempts;
"""


def kind_of(url):
    lowered = str(url).lower().split("?")[0]
    if lowered.endswith(w.SCREENABLE_VIDEO):
        return "video"
    if lowered.endswith(w.SCREENABLE_IMAGE):
        return "image"
    return "unknown"


def run_during(during):
    if not during:
        return
    if during.get("reviewed"):
        reviewed = during["reviewed"]
        query("SELECT public.decide_reviewed_post_v1(%s,%s,%s,%s::uuid,%s::uuid)",
              (reviewed["post"], reviewed["action"], reviewed["version"], reviewed["actor"], reviewed["session"]))
    if during.get("edit"):
        edit = during["edit"]
        query("""UPDATE rora_posts SET text_content = %s,
                 metadata = jsonb_set(COALESCE(metadata, '{}'::jsonb), '{moderationGate}', %s::jsonb, true)
                 WHERE id = %s""", (edit["text"], json.dumps(edit["gate"]), edit["post"]))
    if during.get("human"):
        human = during["human"]
        cleared = ", metadata = metadata || jsonb_build_object('humanClearedAt', to_jsonb(clock_timestamp()), 'humanClearedBy', %s::text)" \
            if human.get("cleared") else ""
        args = (human["visibility"], human["decision"], human.get("actor"))
        if human.get("cleared"):
            args = args + (human.get("actor") or "proof-moderator",)
        query("UPDATE moderation_subject_state SET visibility_state = %s, decision_state = %s, actioned_by = %s::uuid"
              + cleared + ", updated_at = clock_timestamp() WHERE subject_type = 'post' AND subject_id = %s",
              args + (str(human["post"]),))


def install_doubles(command):
    verdicts = command.get("verdicts") or {}
    default = command.get("default") or "manual"
    pending = {"during": command.get("during")}
    calls = []

    def screen_media(url, kind):
        calls.append(url)
        if pending["during"] is not None:
            during, pending["during"] = pending["during"], None
            run_during(during)
        action = verdicts.get(url, default)
        return {"action": action, "reasonCodes": [] if action == "pass" else ["fixture_" + action],
                "opensChildSafetyCase": False, "detail": {}}

    w.safety_providers.screen_media = screen_media
    w.resolve_screening_target = lambda url, owner: {"url": url, "kind": kind_of(url), "sha256": "fixture"} if url else None
    return calls


def drain(command):
    post = str(command["post"])
    calls = install_doubles(command)
    results = []
    for _ in range(50):
        claimed = query(CLAIM_ONE_SQL, (post, w.WORKER_ID))
        if not claimed:
            break
        job_id, attempts = claimed[0]
        result = w.screen_post_for_publication(int(post), job=(job_id, attempts))
        action = result.get("action")
        if action == "stale":
            query(w.MEDIA_FAIL_SQL, (result["reason"], job_id, w.WORKER_ID, attempts))
            # The real loop leaves the backoff to the next tick; the proof needs
            # the retry now, and makes it due without touching anything else.
            query("UPDATE moderation_media_jobs SET available_at = now() WHERE id = %s AND status = 'pending'", (job_id,))
        elif action == "skipped":
            query(w.MEDIA_DONE_SQL, ("skipped", json.dumps(result, default=str), job_id, w.WORKER_ID, attempts))
        elif action in ("pending", "retry"):
            # A provider still working / failing transiently (2026-10-06): the
            # worker's own finalizer requeues it. The doubles here never return it.
            w.finalize_media_job({"id": job_id, "attempts": attempts}, result)
        results.append({"job": job_id, **{k: v for k, v in result.items() if k in ("action", "reason", "released", "completed", "scanned")}})
    return {"results": results, "providerCalls": calls}


def scan(command):
    calls = install_doubles(command)
    result = w.screen_post_for_publication(int(command["post"]))
    return {"results": [{k: v for k, v in result.items() if k in ("action", "reason", "released", "completed", "scanned")}],
            "providerCalls": calls}


for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        command = json.loads(line)
        answer = drain(command) if command["op"] == "drain" else scan(command)
        print(json.dumps({"ok": True, **answer}), flush=True)
    except Exception as exc:  # noqa: BLE001 - reported to the harness, which fails the step
        print(json.dumps({"ok": False, "error": f"{type(exc).__name__}: {str(exc)[:400]}"}), flush=True)
