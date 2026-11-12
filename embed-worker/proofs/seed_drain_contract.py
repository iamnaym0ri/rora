"""Pexels seed images restored (owner decision 12 Nov 2026). Offline, standard library only.

    python3 -I embed-worker/proofs/seed_drain_contract.py

Proved with the real seed_drain module and the worker's own process_seed_asset_job, _run_seed_row and
_fail_seed_row compiled from rora_embed_worker.py with the database, model and matcher replaced by recorders:

  * Only an APPROVED image is processed. An image in review or blocked is left exactly as it is: no status change,
    no features, no moderation write, no publication; its job closes with a `kept_<status>` note.
  * An approved image: processing -> embeddings -> aesthetic match -> features -> clean/visible subject state ->
    processed (feed eligible) -> job done. No screening function is called; the pause refusal is gone.
  * No embedding at all fails the job (nothing marked processed).
  * Failures requeue with a bounded delay and give up after MAX_SEED_ASSET_RETRIES (asset `error`).
  * The drainer claims until nothing is due, keeps going past a failed image, honours a time budget, and its
    background thread drains again on every wake (startup, /process).
  * Wiring: startup and /process both wake the drainer; the refusal and the disabled loop are gone.
"""

import ast
import os
import sys
import threading
import time
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)

import seed_drain as sd  # noqa: E402

with open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8") as _handle:
    SOURCE = _handle.read()
TREE = ast.parse(SOURCE)
SQL_NAMES = ("DONE_SEED_SQL", "DONE_SEED_WITH_NOTE_SQL", "ERROR_SEED_SQL", "REQUEUE_SEED_SQL", "UPSERT_SEED_FEATURES_SQL",
             "UPDATE_SEED_ASSET_PROCESSING_SQL", "MARK_SEED_ASSET_QUEUED_SQL", "MARK_SEED_ASSET_PROCESSED_SQL",
             "MARK_SEED_ASSET_ERROR_SQL")


class Recorder:
    def __init__(self, asset):
        self.asset = asset
        self.sql = []          # (constant name, params)
        self.features = None
        self.subject = None
        self.screened = 0

    def name_of(self, statement):
        for name in SQL_NAMES:
            if self.namespace[name] == statement:
                return name
        return "OTHER"


def worker(recorder, embeddings=None, attempts=3):
    wanted = {"process_seed_asset_job", "_run_seed_row", "_fail_seed_row"}
    body = [n for n in TREE.body if isinstance(n, ast.FunctionDef) and n.name in wanted]
    body += [n for n in TREE.body if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in SQL_NAMES for t in n.targets)]
    assert len([n for n in body if isinstance(n, ast.FunctionDef)]) == len(wanted)

    class Cursor:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def execute(self, statement, params=None):
            recorder.sql.append((recorder.name_of(statement), params))

    class Conn:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def cursor(self):
            return Cursor()

    psycopg = type("P", (), {"connect": staticmethod(lambda *a, **k: Conn())})
    from typing import Any, Dict, List, Optional, Tuple  # noqa: F401
    namespace = {
        "Any": Any, "Dict": Dict, "List": List, "Optional": Optional, "Tuple": Tuple,
        "logger": __import__("logging").getLogger("proof"), "DATABASE_URL": "postgres://proof",
        "AESTHETIC_MATCH_THRESH": 0.2, "AESTHETIC_TOPK": 3, "MAX_SEED_ASSET_RETRIES": attempts,
        "_lazy_psycopg": lambda: psycopg, "should_process": sd.should_process, "failure_action": sd.failure_action,
        "fetch_seed_asset_context": lambda cur, asset_id: dict(recorder.asset),
        "compute_seed_asset_embeddings": lambda row: embeddings if embeddings is not None else {
            "img_emb": [0.1, 0.2], "txt_emb": None, "emb_model": "ViT/proof", "emb_version": 3},
        "vec_literal": lambda arr: None if not arr else "[" + ",".join(str(x) for x in arr) + "]",
        "classify_aesthetic": lambda **k: ("grunge", 0.31, ["grunge", "y2k"], "{}"),
        "upsert_moderation_subject_state": lambda **k: setattr(recorder, "subject", k),
        "check_image_safety": lambda *a, **k: setattr(recorder, "screened", recorder.screened + 1),
    }
    recorder.namespace = namespace
    exec(compile(ast.Module(body=body, type_ignores=[]), "rora_embed_worker.py", "exec"), namespace)
    return namespace


ROW = ("job-1", "asset-1", "aesthetics", {}, 1)


class SeedJob(unittest.TestCase):
    def test_approved_image_is_processed_without_screening(self):
        r = Recorder({"moderation_status": "approved", "image_url": "https://images.pexels.com/x.jpeg", "promoted_post_id": None})
        outcome = worker(r)["_run_seed_row"](ROW)
        self.assertEqual(outcome, "done")
        self.assertEqual([name for name, _ in r.sql], ["UPDATE_SEED_ASSET_PROCESSING_SQL", "UPSERT_SEED_FEATURES_SQL",
                                                        "MARK_SEED_ASSET_PROCESSED_SQL", "DONE_SEED_SQL"])
        features = dict(r.sql)["UPSERT_SEED_FEATURES_SQL"]
        self.assertEqual(features[0:2], ("asset-1", "aesthetics"))
        self.assertEqual(features[6:9], ("grunge", ["grunge", "y2k"], 0.31))
        self.assertEqual((r.subject["subject_type"], r.subject["visibility_state"], r.subject["decision_state"]),
                         ("seed_asset", "visible", "clean"))
        self.assertEqual(r.screened, 0)

    def test_review_or_blocked_image_is_left_as_it_is(self):
        for status in ("review", "blocked", None):
            with self.subTest(status):
                r = Recorder({"moderation_status": status})
                self.assertEqual(worker(r)["_run_seed_row"](ROW), "skipped")
                self.assertEqual(r.sql, [("DONE_SEED_WITH_NOTE_SQL", (f"kept_{status or 'unknown'}", "job-1"))])
                self.assertIsNone(r.subject)

    def test_no_embedding_fails_and_marks_nothing_processed(self):
        r = Recorder({"moderation_status": "approved"})
        with self.assertRaises(Exception):
            worker(r, embeddings={"img_emb": None, "txt_emb": None, "emb_model": "m", "emb_version": 1})["_run_seed_row"](ROW)
        self.assertNotIn("MARK_SEED_ASSET_PROCESSED_SQL", [n for n, _ in r.sql])

    def test_failures_requeue_then_give_up(self):
        r = Recorder({})
        fail = worker(r, attempts=3)["_fail_seed_row"]
        fail(("job-1", "asset-1", "aesthetics", {}, 1), RuntimeError("fetch"))
        self.assertEqual([n for n, _ in r.sql], ["MARK_SEED_ASSET_QUEUED_SQL", "REQUEUE_SEED_SQL"])
        self.assertEqual(r.sql[1][1][1], 30)
        r.sql.clear()
        fail(("job-1", "asset-1", "aesthetics", {}, 3), RuntimeError("fetch"))
        self.assertEqual([n for n, _ in r.sql], ["MARK_SEED_ASSET_ERROR_SQL", "ERROR_SEED_SQL"])

    def test_policy_helpers(self):
        self.assertTrue(sd.should_process("approved"))
        self.assertTrue(sd.should_process(" Approved "))
        for status in ("review", "blocked", "", None, "pending"):
            self.assertFalse(sd.should_process(status))
        self.assertEqual(sd.failure_action(1, 3), ("requeue", 30))
        self.assertEqual(sd.failure_action(2, 3), ("requeue", 60))
        self.assertEqual(sd.failure_action(3, 3), ("error", None))
        self.assertEqual(sd.failure_action(20, 50), ("requeue", 300))


class Drainer(unittest.TestCase):
    def make(self, rows, fail_on=()):
        queue = list(rows)
        seen, failed = [], []

        def claim(limit):
            batch, queue[:] = queue[:limit], queue[limit:]
            return batch

        def run(row):
            if row in fail_on:
                raise RuntimeError("boom")
            seen.append(row)
            return "skipped" if row == "review" else "done"

        return sd.SeedDrainer(claim, run, lambda row, err: failed.append(row), batch=3), queue, seen, failed

    def test_drains_until_nothing_is_due_and_survives_a_failure(self):
        drainer, queue, seen, failed = self.make(["a", "b", "bad", "review", "c", "d", "e"], fail_on=("bad",))
        counts = drainer.drain()
        self.assertEqual(counts, {"claimed": 7, "done": 5, "skipped": 1, "failed": 1})
        self.assertEqual(failed, ["bad"])
        self.assertEqual(queue, [])

    def test_time_budget(self):
        ticks = iter([0.0, 0.0, 5.0, 11.0, 11.0, 11.0])
        drainer = sd.SeedDrainer(lambda n: ["x"] * n, lambda r: "done", lambda r, e: None, batch=2,
                                 clock=lambda: next(ticks, 99.0))
        counts = drainer.drain(max_seconds=10)
        self.assertEqual(counts["claimed"], 4)

    def test_background_thread_drains_on_every_wake(self):
        drainer, queue, seen, _ = self.make(["a", "b"])
        drainer.wake("startup")
        deadline = time.time() + 5
        while (queue or len(seen) < 2) and time.time() < deadline:
            time.sleep(0.02)
        self.assertEqual(seen, ["a", "b"])
        queue.extend(["c"])
        drainer.wake("process")
        while len(seen) < 3 and time.time() < deadline:
            time.sleep(0.02)
        self.assertEqual(seen, ["a", "b", "c"])
        self.assertEqual(drainer.stats["last_wake"], "process")
        drainer.stop()


class Wiring(unittest.TestCase):
    def function(self, name):
        return next(n for n in TREE.body if isinstance(n, ast.FunctionDef) and n.name == name)

    def test_refusal_and_disabled_loop_are_gone(self):
        self.assertNotIn('raise RuntimeError("source_permission_review_required")', SOURCE)
        self.assertNotIn("while False and", SOURCE)

    def test_startup_and_process_wake_the_drainer(self):
        for name, reason in (("_startup", "startup"), ("process_queue", "process")):
            text = ast.get_source_segment(SOURCE, self.function(name))
            self.assertIn(f'seed_drainer().wake("{reason}")', text, name)

    def test_seed_job_calls_no_screening(self):
        text = ast.get_source_segment(SOURCE, self.function("process_seed_asset_job"))
        for screening in ("check_image_safety", "evaluate_safety", "screen_", "safety_providers", "media_assessment"):
            self.assertNotIn(screening, text)


if __name__ == "__main__":
    unittest.main(verbosity=1)
