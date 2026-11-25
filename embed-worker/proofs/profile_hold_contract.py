"""2.2.19z (#2693, #2708): the worker never holds a whole profile (`user_profile`, `verse_profile`) on `screening_unavailable`. Offline.

Account 28's whole profile was held on 22 Nov because a legacy-host picture could not be screened; that hold hid
the profile and silenced every push to and from the account. Each profile picture is screened as its own slot
subject (profileMediaAdmission.js), so the account-level subject is not held for an unscreenable picture.

Proved with the worker's own `screen_message_media` compiled from rora_embed_worker.py (fastapi and psycopg are
absent offline) and every database write recorded:
  * user_profile, no screenable target (legacy host) -> skipped/profile_hold_not_applied: no subject-state write,
    no moderation event, the job is finished as done; the same for a Verse persona (verse_profile, internal origin);
  * user_profile, a provider finding (remove, adult_policy_violation) -> still held (removed/actioned) as before;
  * user_profile, screening_unavailable together with another code -> still held (quarantined);
  * main_dm_message, no screenable target -> still held (quarantined): only the account profile changed.

    python3 -I proofs/profile_hold_contract.py
"""

import ast
import contextlib
import json
import logging
import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)

import media_policy as mp  # noqa: E402

WORKER = "media-worker:proof"
LEGACY = "https://legacyhost.supabase.co/storage/v1/object/public/pfp/a.jpg"


class Cursor:
    """Answers fetchone() from a script, records every execute()."""

    def __init__(self, log, answers):
        self.log, self.answers = log, answers

    def execute(self, sql, args=None):
        self.log.append((" ".join(str(sql).split())[:80], args))

    def fetchone(self):
        return self.answers.pop(0) if self.answers else None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class Conn:
    def __init__(self, cursor):
        self._cursor = cursor

    def cursor(self):
        return self._cursor

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def worker(recorder, *, subject_type, source, target=None, provider=None, current=None, media_url=LEGACY):
    with open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8") as handle:
        tree = ast.parse(handle.read())
    body = [node for node in tree.body if isinstance(node, ast.FunctionDef)
            and node.name in ("screen_message_media", "sanitize_general_result")]
    body += [node for node in tree.body if isinstance(node, ast.Assign)
             and any(isinstance(t, ast.Name) and t.id == "MESSAGE_SOURCE_TABLES" for t in node.targets)]
    assert len(body) == 3, "a worker function or table is missing"
    from typing import Any, Dict, List, Optional, Tuple  # noqa: F401
    log = recorder.setdefault("sql", [])
    snapshot = (source, "777")
    job = (41, 1)
    # First connection: account_is_hidden, the snapshot. Second: the locked snapshot, the job claim, the state row.
    scripts = [[(False,), snapshot], [snapshot, ("claimed", WORKER, 1), current]]

    def connect(_dsn, autocommit=True):
        return Conn(Cursor(log, scripts.pop(0)))

    def screen_media(url, kind):
        recorder["provider_called"] = True
        return provider

    def upsert(cur, **kwargs):
        recorder.setdefault("held", []).append(kwargs)
        return True

    def event(cur, subject_id, event_type, state, codes, subject_type=None):
        recorder.setdefault("events", []).append(event_type)

    namespace = {
        "Any": Any, "Dict": Dict, "List": List, "Optional": Optional, "Tuple": Tuple, "time": __import__("time"),
        "json": json, "logger": logging.getLogger("profile-hold-proof"), "WORKER_ID": WORKER,
        "DATABASE_URL": "postgres://proof", "MEDIA_DONE_SQL": "MEDIA_DONE_SQL (moderation_media_jobs)",
        "media_policy": mp, "safety_providers": types.SimpleNamespace(
            screen_media=screen_media, ACTION_PRIORITY={"pass": 0, "pending": 1, "retry": 2, "review": 3, "manual": 4, "remove": 5}),
        "media_assessment": types.SimpleNamespace(screening_context=lambda **_k: contextlib.nullcontext()),
        "human_approval_covers_job": lambda *_a: False,
        # Owner decision 25 Nov 2026: a DM's participant ages (None keeps Vision, as this proof always ran it).
        "dm_suitability_skip": lambda *_a: None,
        "_lazy_psycopg": lambda: types.SimpleNamespace(connect=connect),
        "extract_screenable_media": lambda attachments: [(a["url"], a.get("type") or "image") for a in attachments or []],
        "current_policy": lambda: {"active": True},
        "resolve_screening_target": lambda url, owner: target,
        "screening_store_for": lambda job_id: None,
        "legacy_object": lambda *a: {"capabilities": {}},
        "_legacy_timings": lambda *a: {},
        "legacy_media_safety": lambda subject, objects, result, policy, job, timings: {"recorded": result.get("action")},
        "upsert_moderation_subject_state": upsert, "record_scanner_event": event,
        "open_derived_child_safety_case": lambda *a, **k: None, "active_specialist_capabilities": lambda policy: [],
    }
    exec(compile(ast.Module(body=body, type_ignores=[]), "rora_embed_worker.py", "exec"), namespace)

    def run():
        return namespace["screen_message_media"](subject_type, "28", media_url, "image", None, 28, None, job)
    return run


def done_rows(recorder):
    return [args for sql, args in recorder["sql"] if sql.startswith("MEDIA_DONE_SQL")]


class ProfileHold(unittest.TestCase):
    def test_profile_unscreenable_picture_is_not_held(self):
        rec = {}
        result = worker(rec, subject_type="user_profile", source={"user_id": 28, "profile_picture": LEGACY})()
        self.assertEqual((result["action"], result["reason"]), ("skipped", "profile_hold_not_applied"))
        self.assertEqual(result["reasonCodes"], [mp.SCREENING_UNAVAILABLE])
        self.assertNotIn("held", rec)
        self.assertNotIn("events", rec)
        done = done_rows(rec)
        self.assertEqual(len(done), 1)
        self.assertEqual(done[0][0], "done")
        self.assertEqual(json.loads(done[0][1])["reason"], "profile_hold_not_applied")

    def test_profile_finding_still_holds(self):
        rec = {}
        result = worker(rec, subject_type="user_profile", source={"user_id": 28, "profile_picture": LEGACY},
                        target={"url": LEGACY, "kind": "image", "sha256": "a" * 64, "mime": "image/jpeg"},
                        provider={"action": "remove", "reasonCodes": ["adult_policy_violation"]})()
        self.assertEqual(result["action"], "remove")
        self.assertEqual([(h["visibility_state"], h["decision_state"]) for h in rec["held"]], [("removed", "actioned")])
        self.assertEqual(rec["events"], ["auto_removed"])

    def test_profile_unavailable_with_another_code_still_holds(self):
        rec = {}
        worker(rec, subject_type="user_profile", source={"user_id": 28, "profile_picture": LEGACY},
               target={"url": LEGACY, "kind": "image", "sha256": "a" * 64, "mime": "image/jpeg"},
               provider={"action": "review", "reasonCodes": [mp.SCREENING_UNAVAILABLE, "adult_policy_violation"]})()
        self.assertEqual([(h["visibility_state"], h["reason_codes"]) for h in rec["held"]],
                         [("quarantined", [mp.SCREENING_UNAVAILABLE, "adult_policy_violation"])])

    def test_verse_persona_unscreenable_picture_is_not_held(self):
        # #2708: the persona hook's job for an internal-origin URL the per-URL path cannot resolve.
        rec = {}
        internal = "http://rora-tail-gateway.railway.internal:8080/storage/v1/object/public/rora-media/b.jpg"
        result = worker(rec, subject_type="verse_profile", source={"id": 901, "profiledata": {"banner": internal}},
                        media_url=internal)()
        self.assertEqual((result["action"], result["reason"]), ("skipped", "profile_hold_not_applied"))
        self.assertNotIn("held", rec)
        self.assertEqual(json.loads(done_rows(rec)[0][1])["reason"], "profile_hold_not_applied")

    def test_message_unscreenable_media_still_holds(self):
        rec = {}
        result = worker(rec, subject_type="main_dm_message", source={"id": 28, "media_url": LEGACY, "media_type": "image"})()
        self.assertEqual(result["action"], "manual")
        self.assertEqual([(h["visibility_state"], h["reason_codes"]) for h in rec["held"]],
                         [("quarantined", [mp.SCREENING_UNAVAILABLE])])
        self.assertEqual(rec["events"], ["auto_quarantined"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
