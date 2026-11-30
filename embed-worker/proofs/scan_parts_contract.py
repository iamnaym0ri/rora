"""PLATFORM-SWEEP 15 (CS-1 chunk 2a, PS-SAFE-API-906): pipeline L2 on scanned part images. Offline.

The database's builder appends a PDF's, audio file's or video's scanned part images to its admission as
image objects (partBucket, partKey, partOf) and marks a PDF/audio parent `coveredByParts: n`. Proved here:
the parts decide a covered parent (a positive part blocks the whole upload); anything short of every part
being present keeps the old hold for a person; a part is fetched by its own location and never looked up;
the result names every digest the decision writer compares.

The real media_assessment, media_policy and media_result run. rora_embed_worker.py needs fastapi, which this
offline runner does not have, so its two changed functions (resolve_admission_object, screen_admission) are
compiled from the source file itself and run with the I/O (storage fetch, policy read, decision writer)
replaced by recorders.

    python3 proofs/scan_parts_contract.py
"""

import ast
import logging
import os
import sys
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)

import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import media_result as mres  # noqa: E402
import safety_providers as sp  # noqa: E402

POLICY_ID = "00000000-0000-4000-8000-000000000015"
PARENT = "a" * 64
PARTS = ["b" * 63 + str(i) for i in range(3)]


def worker_functions(recorder):
    """resolve_admission_object and screen_admission from rora_embed_worker.py, with recorded I/O."""
    source = open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8").read()
    tree = ast.parse(source)
    wanted = {"resolve_admission_object", "screen_admission", "_apply_outcome", "_timings", "_sum_timing", "_job_meta"}
    body = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in wanted]
    body += [node for node in tree.body if isinstance(node, ast.Assign)
             and any(isinstance(t, ast.Name) and t.id in ("_APPLIED_ACTIONS", "_STALE_SETTLED") for t in node.targets)]
    assert len([n for n in body if isinstance(n, ast.FunctionDef)]) == len(wanted)
    module = ast.Module(body=body, type_ignores=[])
    from typing import Any, Dict, List, Optional, Tuple  # noqa: F401
    namespace = {"Any": Any, "Dict": Dict, "List": List, "Optional": Optional, "Tuple": Tuple,
                 "media_policy": mp, "media_assessment": ma, "media_result": mres, "json": __import__("json"),
                 "time": __import__("time"), "logger": logging.getLogger("proof"), "FUNCTION_MAX_ATTEMPTS": 8,
                 "WORKER_ID": "media-worker:proof", "WORKER_BOOT_AT": None,
                 # Owner decision 25 Nov 2026 (dm_media_csam_only_contract.py): a DM's participant ages; None keeps
                 # Vision, as these proofs always ran it.
                 "dm_suitability_skip": lambda subject_type, subject_id: recorder.get("dm_skip")}

    def fetch(out, bucket, key):
        recorder.setdefault("fetched", []).append((bucket, key))
        data = recorder.get("bytes", {}).get(key)
        out["data"] = data
        out["fetchMs"] = 0
        if data is None:
            out["resolveError"] = {"kind": "transient", "code": "object_unreadable"}
        return out

    def connect(*_args, **_kwargs):
        recorder["database_lookup"] = True
        raise AssertionError("a part must never be looked up in the database")

    def call_apply(job_id, attempts, admission, policy, result):
        recorder["applied"] = result
        return ({"outcome": recorder.get("writer", "released")}, None, 1)

    namespace.update({"_fetch_admitted": fetch, "_connect": connect, "_call_apply": call_apply,
                      "current_policy": lambda: {"active": True, "versionId": POLICY_ID, "version": "1.1.0",
                                                 "mappingVersion": mp.MAPPING_VERSION, "required": ["suitability.image"],
                                                 "unknownRequired": []},
                      "screening_store_for": lambda job_id: None,
                      "OBJECT_BY_ID_SQL": "", "OBJECT_BY_DIGEST_SQL": ""})
    exec(compile(module, "rora_embed_worker.py", "exec"), namespace)  # noqa: S102 - the worker's own source
    return namespace


def admission(objects, required=("suitability.image",)):
    return {"id": "11111111-1111-4111-8111-111111111111", "subject_type": "verse_resource", "subject_id": "r1",
            "revision": "c" * 64, "owner_user_id": 7001, "state": "checking", "human_decision": None,
            "required_capabilities": list(required), "objects": objects}


def pdf_parent(count=3):
    return {"objectId": None, "bucket": "private-media", "objectKey": "verses/9/resources/doc.pdf", "sha256": PARENT,
            "mime": "application/pdf", "class": "pdf", "bytes": 4000, "coveredByParts": count}


def part(i, parent=PARENT):
    return {"partBucket": "private-media", "partKey": f"scan-parts/7001/p{i}.jpg", "sha256": PARTS[i], "mime": "image/jpeg",
            "class": "image", "bytes": 900, "partOf": parent, "partKind": "pdf_page" if i == 0 else "pdf_image", "partOrdinal": i}


def cap(outcome="pass", status="completed", codes=()):
    return sp.capability_result(status, provider="fixture", outcome=outcome if status == "completed" else None, reason_codes=codes)


class Coverage(unittest.TestCase):
    def test_covered_only_when_every_part_is_present(self):
        objects = [pdf_parent(3), part(0), part(1), part(2)]
        self.assertTrue(ma.covered_by_parts(objects[0], objects))
        self.assertFalse(ma.covered_by_parts(objects[0], objects[:3]), "a part missing")
        self.assertFalse(ma.covered_by_parts(pdf_parent(4), objects), "count above the parts")
        self.assertFalse(ma.covered_by_parts({**pdf_parent(3), "coveredByParts": True}, objects), "a bool is not a count")
        self.assertFalse(ma.covered_by_parts({**pdf_parent(3), "coveredByParts": "3"}, objects))
        self.assertFalse(ma.covered_by_parts({**pdf_parent(3), "coveredByParts": 0}, objects))
        self.assertFalse(ma.covered_by_parts({**pdf_parent(3), "class": "text"}, objects), "only pdf and audio")
        self.assertFalse(ma.covered_by_parts({**pdf_parent(3), "class": "video"}, objects), "a video is screened itself")
        wrong_parent = [pdf_parent(3), part(0), part(1), part(2, parent="d" * 64)]
        self.assertFalse(ma.covered_by_parts(wrong_parent[0], wrong_parent))
        not_image = [pdf_parent(3), part(0), part(1), {**part(2), "class": "pdf"}]
        self.assertFalse(ma.covered_by_parts(not_image[0], not_image))
        same_part_twice = [pdf_parent(3), part(0), part(0), part(1)]
        self.assertFalse(ma.covered_by_parts(same_part_twice[0], same_part_twice), "one part listed twice counts once")


class Decision(unittest.TestCase):
    def assessed(self, outcomes):
        covered = ma.covered_object(pdf_parent(len(outcomes)))
        parts = [{"objectId": None, "sha256": PARTS[i], "mime": "image/jpeg", "bytes": 900, "class": "image",
                  "required": ["suitability.image"], "capabilities": {"suitability.image": o}} for i, o in enumerate(outcomes)]
        return [covered] + parts

    def test_all_parts_clear_releases(self):
        d = ma.decide_subject(self.assessed([cap(), cap(), cap()]))
        self.assertEqual(d["action"], "release")
        self.assertTrue(d["complete"])

    def test_one_positive_part_blocks_the_whole_upload(self):
        d = ma.decide_subject(self.assessed([cap(), cap("refuse", codes=[mp.ADULT_POLICY_VIOLATION]), cap()]))
        self.assertEqual(d["action"], "refuse")

    def test_a_part_for_review_holds(self):
        self.assertEqual(ma.decide_subject(self.assessed([cap(), cap("review", codes=[mp.ADULT_POLICY_VIOLATION]), cap()]))["action"], "hold_review")

    def test_an_unfinished_part_never_releases(self):
        for unfinished in (cap(status="pending"), cap(status="failed"), cap(status="unavailable_required")):
            self.assertNotEqual(ma.decide_subject(self.assessed([cap(), unfinished]), attempt=3, max_attempts=3)["action"], "release")

    def test_an_uncovered_pdf_is_still_held_for_a_person(self):
        uncovered = {"objectId": None, "sha256": PARENT, "mime": "application/pdf", "bytes": 4000, "class": "pdf",
                     "required": [], "capabilities": {}}
        d = ma.decide_subject([uncovered])
        self.assertEqual(d["action"], "hold_review")
        self.assertIn(mp.UNSUPPORTED_MEDIA_CLASS, d["reasonCodes"])

    def test_the_result_names_every_digest_and_validates(self):
        objects = self.assessed([cap(), cap()])
        build = lambda objs: mres.build_result(subject={"type": "verse_resource", "id": "r1", "revision": "c" * 64}, objects=objs,  # noqa: E731
                                               policy={"versionId": POLICY_ID, "version": "1.1.0", "mappingVersion": mp.MAPPING_VERSION,
                                                       "required": ["suitability.image"]},
                                               decision=ma.decide_subject(objs), timings={}, job_id=1)
        objects[1]["partOf"] = PARENT
        self.assertIn("release with an unsupported media class", mres.validate_result(build(objects)),
                      "a release naming a PDF needs every one of its parts in the same result")
        objects[2]["partOf"] = PARENT
        result = build(objects)
        self.assertEqual(mres.validate_result(result), [])
        self.assertEqual({o["sha256"] for o in result["objects"]}, {PARENT, PARTS[0], PARTS[1]})
        self.assertEqual(result["objects"][0]["coveredByParts"], 2)
        self.assertEqual(result["objects"][1]["partOf"], PARENT)


class Worker(unittest.TestCase):
    def run_screen(self, objects, outcomes, writer="released"):
        recorder = {"writer": writer, "bytes": {o["partKey"]: b"jpeg" for o in objects if o.get("partKey")}}
        fns = worker_functions(recorder)
        calls = iter(outcomes)

        original = ma.assess_object

        def assess(resolved, **kwargs):
            if resolved.get("declaredClass") in mp.UNSUPPORTED_CLASSES:
                return original(resolved, **kwargs)  # the real path: an unsupported class asks no provider
            recorder.setdefault("assessed", []).append(resolved.get("sha256"))
            return {"objectId": None, "sha256": resolved.get("sha256"), "mime": resolved.get("mime"), "bytes": 900,
                    "class": "image", "required": ["suitability.image"], "capabilities": {"suitability.image": next(calls)}}

        ma.assess_object = assess
        try:
            answer = fns["screen_admission"]((1, 1), admission(objects), function_mode=True)
        finally:
            ma.assess_object = original
        return answer, recorder

    def test_parts_are_fetched_by_their_own_location_and_the_covered_parent_is_not(self):
        objects = [pdf_parent(3), part(0), part(1), part(2)]
        answer, rec = self.run_screen(objects, [cap(), cap(), cap()])
        self.assertEqual(rec["fetched"], [("private-media", f"scan-parts/7001/p{i}.jpg") for i in range(3)])
        self.assertEqual(rec["assessed"], PARTS)
        self.assertNotIn("database_lookup", rec)
        self.assertEqual(rec["applied"]["decision"]["action"], "release")
        self.assertEqual({o["sha256"] for o in rec["applied"]["objects"]}, {PARENT, *PARTS})
        self.assertEqual(answer["action"], "pass")

    def test_a_positive_part_refuses_the_subject(self):
        objects = [pdf_parent(3), part(0), part(1), part(2)]
        _answer, rec = self.run_screen(objects, [cap(), cap("refuse", codes=[mp.ADULT_POLICY_VIOLATION]), cap()], writer="refused")
        self.assertEqual(rec["applied"]["decision"]["action"], "refuse")

    def test_a_part_without_its_location_is_a_permanent_failure_and_never_looked_up(self):
        fns = worker_functions(rec := {})
        out = fns["resolve_admission_object"]({**part(0), "partKey": None}, 7001, use_database=True)
        self.assertEqual(out["resolveError"]["code"], "object_reference_missing")
        self.assertNotIn("database_lookup", rec)
        self.assertNotIn("fetched", rec)

    def test_an_incomplete_admission_keeps_the_hold(self):
        objects = [pdf_parent(3), part(0), part(1)]  # one part missing: not covered
        _answer, rec = self.run_screen(objects, [cap(), cap()], writer="held_for_review")
        self.assertEqual(rec["applied"]["decision"]["action"], "hold_review")
        self.assertIn(mp.UNSUPPORTED_MEDIA_CLASS, rec["applied"]["decision"]["reasonCodes"])


def post_functions(recorder, *, covers, screen):
    """screen_post_for_publication and video_part_targets from the worker source, with recorded I/O (chunk 2c)."""
    source = open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8").read()
    tree = ast.parse(source)
    wanted = {"screen_post_for_publication", "video_part_targets"}
    body = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in wanted]
    body += [node for node in tree.body if isinstance(node, ast.Assign)
             and any(isinstance(t, ast.Name) and t.id in ("POST_MAX_SCREENS",) for t in node.targets)]
    assert len([n for n in body if isinstance(n, ast.FunctionDef)]) == len(wanted)
    from typing import Any, Dict, List, Optional, Tuple  # noqa: F401
    snapshot = {"post": {"id": 5, "user_id": 7001, "media": ["v"], "verse_type": None}, "state": {"decision_state": "pending_review"}}

    class Cursor:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def execute(self, sql, params=None): recorder.setdefault("sql", []).append(sql.split()[0])
        def fetchone(self): return ("claimed", "media-worker:proof", 1)

    class Conn:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def cursor(self): return Cursor()

    class Psycopg:
        @staticmethod
        def connect(*_a, **_k): return Conn()

    def screen_media(url, kind):
        recorder.setdefault("screened", []).append((url, kind))
        return screen(url, kind)

    video = {"url": "https://storage.invalid/v.mp4", "kind": "video", "sha256": "e" * 64, "mime": "video/mp4", "bucket": "b", "key": "posts/v.mp4"}
    namespace = {"Any": Any, "Dict": Dict, "List": List, "Optional": Optional, "Tuple": Tuple, "time": __import__("time"),
                 "json": __import__("json"), "quote": __import__("urllib.parse").parse.quote, "SUPABASE_URL": "https://storage.invalid",
                 "media_policy": mp, "media_assessment": ma, "WORKER_ID": "media-worker:proof", "DATABASE_URL": "postgres://proof",
                 "MEDIA_DONE_SQL": "UPDATE done", "_lazy_psycopg": lambda: Psycopg,
                 "moderation_post_snapshot": lambda cur, post_id, lock=False: snapshot,
                 "human_approval_covers_job": lambda *a: False,
                 "current_policy": lambda: {"active": True, "versionId": POLICY_ID, "required": ["suitability.image"], "mappingVersion": mp.MAPPING_VERSION},
                 "active_specialist_capabilities": lambda policy: [], "open_derived_child_safety_case": lambda *a, **k: None,
                 "publication_hold_active": lambda state: True,
                 "extract_screenable_media": lambda media: [("v", "video")],
                 "screening_store_for": lambda job_id: None,
                 "resolve_screening_target": lambda url, owner: dict(video),
                 "registered_video_parts": lambda target, owner: recorder.setdefault("covers_for", []).append((target["key"], owner)) or covers,
                 "safety_providers": type("SP", (), {"screen_media": staticmethod(screen_media), "strongest": staticmethod(sp.strongest)}),
                 "sanitize_general_result": lambda r: {"action": r.get("action"), "reasonCodes": list(r.get("reasonCodes") or [])},
                 "legacy_object": lambda target, kind, result, policy: {"sha256": (target or {}).get("sha256"), "class": kind, "capabilities": {}},
                 "post_source_revision": lambda post: "rev", "legacy_media_safety": lambda *a, **k: {"record": True},
                 "_legacy_timings": lambda *a, **k: {}, "post_tier_disposition": lambda post, action, codes: {},
                 "release_publication_hold": lambda cur, post_id, **k: recorder.setdefault("released", True),
                 "record_scanner_event": lambda *a, **k: None,
                 "upsert_moderation_subject_state": lambda cur, **k: recorder.setdefault("held", k) or True}
    exec(compile(ast.Module(body=body, type_ignores=[]), "rora_embed_worker.py", "exec"), namespace)  # noqa: S102
    return namespace


class PostCovers(unittest.TestCase):
    cover = staticmethod(lambda i: {"url": f"https://storage.invalid/c{i}.jpg", "kind": "image", "sha256": str(i) * 64, "mime": "image/jpeg",
                                    "bucket": "b", "key": f"scan-parts/7001/x/{i}.jpg", "partOf": "e" * 64, "partKind": "video_cover"})

    def run_post(self, covers, screen):
        rec = {}
        fns = post_functions(rec, covers=covers, screen=screen)
        verdict = fns["screen_post_for_publication"](5, job=(9, 1, {}))
        return verdict, rec

    def test_a_post_video_and_its_registered_covers_are_screened_in_one_verdict(self):
        verdict, rec = self.run_post([self.cover(1)], lambda url, kind: {"action": "pass", "reasonCodes": []})
        self.assertEqual(rec["screened"], [("https://storage.invalid/v.mp4", "video"), ("https://storage.invalid/c1.jpg", "image")])
        self.assertEqual(rec["covers_for"], [("posts/v.mp4", 7001)])
        self.assertEqual(verdict["action"], "pass")
        self.assertTrue(rec.get("released"))

    def test_a_positive_cover_removes_the_post(self):
        verdict, rec = self.run_post([self.cover(1)], lambda url, kind: {"action": "remove" if url.endswith("c1.jpg") else "pass",
                                                                           "reasonCodes": [mp.ADULT_POLICY_VIOLATION] if url.endswith("c1.jpg") else []})
        self.assertEqual(verdict["action"], "remove")
        self.assertEqual(rec["held"]["visibility_state"], "removed")
        self.assertNotIn("released", rec)

    def test_an_incomplete_cover_set_holds_the_post_for_a_person(self):
        verdict, rec = self.run_post(None, lambda url, kind: {"action": "pass", "reasonCodes": []})
        self.assertEqual(rec["screened"], [("https://storage.invalid/v.mp4", "video")])
        self.assertEqual(verdict["action"], "manual")
        self.assertIn("screening_unavailable", verdict["reasonCodes"])
        self.assertNotIn("released", rec)

    def test_no_registered_covers_screens_the_video_as_before(self):
        verdict, rec = self.run_post([], lambda url, kind: {"action": "pass", "reasonCodes": []})
        self.assertEqual(rec["screened"], [("https://storage.invalid/v.mp4", "video")])
        self.assertEqual(verdict["action"], "pass")

    def test_over_the_screen_budget_the_post_is_held_not_truncated(self):
        verdict, rec = self.run_post([self.cover(i % 10) for i in range(64)], lambda url, kind: {"action": "pass", "reasonCodes": []})
        self.assertNotIn("screened", rec)
        self.assertEqual(verdict["action"], "manual")
        self.assertIn("awaiting_manual_review", verdict["reasonCodes"])

    def test_video_part_targets_rule(self):
        fns = post_functions({}, covers=[], screen=lambda *a: {})
        rule = fns["video_part_targets"]
        self.assertEqual(rule([], "e" * 64), [], "no registered set")
        full = [(2, "b", "k0", "1" * 64, "video_cover", 0), (2, "b", "k1", "2" * 64, "video_cover", 1)]
        targets = rule(full, "e" * 64)
        self.assertEqual([t["key"] for t in targets], ["k0", "k1"])
        self.assertTrue(all(t["kind"] == "image" and t["partOf"] == "e" * 64 and t["url"].startswith("https://storage.invalid/storage/v1/object/public/b/") for t in targets))
        self.assertIsNone(rule([(2, "b", "k0", "1" * 64, "video_cover", 0), (2, None, None, None, "video_cover", 1)], "e" * 64), "a part no longer stored")
        self.assertIsNone(rule([(2, None, None, None, None, None)], "e" * 64), "every part row gone")
        self.assertIsNone(rule([(2, "b", "k0", "1" * 64, "video_cover", 0)], "e" * 64), "fewer rows than registered")


def release_functions(recorder, *, covers, screen, media_kind="video"):
    """Release 2.1 F1: screen_post_for_publication AND the REAL release_publication_hold from the worker source.

    The post's gate satisfies every release condition except the screen count, so the count is what decides.
    The apply cursor records the release UPDATE and reports one row changed.
    """
    source = open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8").read()
    tree = ast.parse(source)
    wanted = {"screen_post_for_publication", "release_publication_hold", "video_part_targets"}
    body = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in wanted]
    body += [node for node in tree.body if isinstance(node, ast.Assign)
             and any(isinstance(t, ast.Name) and t.id in ("POST_MAX_SCREENS",) for t in node.targets)]
    assert len([n for n in body if isinstance(n, ast.FunctionDef)]) == len(wanted)
    from typing import Any, Dict, List, Optional, Tuple  # noqa: F401
    gate = {"hold": True, "holdReason": "uncertain_result", "reasonCodes": [],
            "checks": {"sourceRevision": "rev", "policy": {"active": True}, "hardPolicy": {"ran": True},
                       "text": {"enabled": True, "hits": 0}, "media": {"required": True}}}
    snapshot = {"post": {"id": 5, "user_id": 7001, "media": ["m"], "verse_type": None, "metadata": {"moderationGate": gate}},
                "state": {"decision_state": "pending_review", "visibility_state": "soft_hidden", "metadata": {"publicationGate": gate}}}

    class Cursor:
        rowcount = 0
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def execute(self, sql, params=None):
            recorder.setdefault("sql", []).append(" ".join(sql.split())[:60])
            if "UPDATE public.moderation_subject_state" in sql:
                recorder["release_update"] = True
                self.rowcount = 1
        def fetchone(self): return ("claimed", "media-worker:proof", 1)

    class Conn:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def cursor(self): return Cursor()

    class Psycopg:
        @staticmethod
        def connect(*_a, **_k): return Conn()

    def screen_media(url, kind):
        recorder.setdefault("screened", []).append((url, kind))
        return screen(url, kind)

    target = ({"url": "https://storage.invalid/v.mp4", "kind": "video", "sha256": "e" * 64, "mime": "video/mp4", "bucket": "b", "key": "posts/v.mp4"}
              if media_kind == "video" else
              {"url": "https://storage.invalid/i.jpg", "kind": "image", "sha256": "f" * 64, "mime": "image/jpeg", "bucket": "b", "key": "posts/i.jpg"})
    namespace = {"Any": Any, "Dict": Dict, "List": List, "Optional": Optional, "Tuple": Tuple, "time": __import__("time"),
                 "json": __import__("json"), "quote": __import__("urllib.parse").parse.quote, "SUPABASE_URL": "https://storage.invalid",
                 "media_policy": mp, "media_assessment": ma, "WORKER_ID": "media-worker:proof", "DATABASE_URL": "postgres://proof",
                 "MEDIA_DONE_SQL": "UPDATE done", "_lazy_psycopg": lambda: Psycopg,
                 "moderation_post_snapshot": lambda cur, post_id, lock=False: snapshot,
                 "human_approval_covers_job": lambda *a: False,
                 "current_policy": lambda: {"active": True, "versionId": POLICY_ID, "required": ["suitability.image"], "mappingVersion": mp.MAPPING_VERSION},
                 "active_specialist_capabilities": lambda policy: [], "open_derived_child_safety_case": lambda *a, **k: None,
                 "publication_hold_active": lambda state: True,
                 "extract_screenable_media": lambda media: [("m", media_kind)],
                 "screening_store_for": lambda job_id: None,
                 "resolve_screening_target": lambda url, owner: dict(target),
                 "registered_video_parts": lambda t, owner: covers,
                 "safety_providers": type("SP", (), {"screen_media": staticmethod(screen_media), "strongest": staticmethod(sp.strongest)}),
                 "sanitize_general_result": lambda r: {"action": r.get("action"), "reasonCodes": list(r.get("reasonCodes") or [])},
                 "legacy_object": lambda t, kind, result, policy: {"sha256": (t or {}).get("sha256"), "class": kind, "capabilities": {}},
                 "post_source_revision": lambda post: "rev", "legacy_media_safety": lambda *a, **k: {"record": True},
                 "_legacy_timings": lambda *a, **k: {}, "post_tier_disposition": lambda post, action, codes: {},
                 "record_scanner_event": lambda *a, **k: recorder.setdefault("events", []).append(a[2] if len(a) > 2 else None),
                 "upsert_moderation_subject_state": lambda cur, **k: recorder.setdefault("held", k) or True}
    exec(compile(ast.Module(body=body, type_ignores=[]), "rora_embed_worker.py", "exec"), namespace)  # noqa: S102
    namespace["_snapshot"] = snapshot
    return namespace


class PostCoverRelease(unittest.TestCase):
    """Release 2.1 F1: release_publication_hold counted covers as extra media, so a post video with cover art never auto-released."""
    cover = staticmethod(PostCovers.cover)
    PASS = staticmethod(lambda url, kind: {"action": "pass", "reasonCodes": []})

    def run_post(self, covers, screen, media_kind="video"):
        rec = {}
        fns = release_functions(rec, covers=covers, screen=screen, media_kind=media_kind)
        return fns["screen_post_for_publication"](5, job=(9, 1, {})), rec, fns

    def test_a_video_whose_cover_also_passed_is_released(self):
        verdict, rec, _ = self.run_post([self.cover(1)], self.PASS)
        self.assertEqual(len(rec["screened"]), 2)
        self.assertEqual((verdict["expected"], verdict["completed"], verdict["scanned"], verdict["attachments"]), (2, 2, 2, 1))
        self.assertTrue(verdict["released"])
        self.assertTrue(rec.get("release_update"))

    def test_a_video_with_two_covers_all_passing_is_released(self):
        verdict, rec, _ = self.run_post([self.cover(1), self.cover(2)], self.PASS)
        self.assertEqual(verdict["expected"], 3)
        self.assertTrue(verdict["released"])

    def test_an_uncertain_cover_keeps_the_post_held(self):
        verdict, rec, _ = self.run_post([self.cover(1)], lambda url, kind: {"action": "manual" if url.endswith("c1.jpg") else "pass", "reasonCodes": []})
        self.assertEqual(verdict["action"], "manual")
        self.assertNotIn("release_update", rec)
        self.assertEqual(rec["held"]["visibility_state"], "quarantined")

    def test_an_uncertain_video_with_a_passing_cover_keeps_the_post_held(self):
        verdict, rec, _ = self.run_post([self.cover(1)], lambda url, kind: {"action": "manual" if kind == "video" else "pass", "reasonCodes": []})
        self.assertNotEqual(verdict["action"], "pass")
        self.assertNotIn("release_update", rec)

    def test_a_video_without_covers_and_an_image_release_exactly_as_before(self):
        verdict, rec, _ = self.run_post([], self.PASS)
        self.assertEqual((verdict["expected"], verdict["completed"]), (1, 1))
        self.assertTrue(verdict["released"])
        verdict, rec, _ = self.run_post([], self.PASS, media_kind="image")
        self.assertEqual((verdict["expected"], verdict["completed"]), (1, 1))
        self.assertTrue(verdict["released"])

    def test_the_release_never_loosens_a_short_or_inconsistent_verdict(self):
        rec = {}
        fns = release_functions(rec, covers=[], screen=self.PASS)
        release, snap = fns["release_publication_hold"], fns["_snapshot"]

        class Cur:
            rowcount = 1
            def execute(self, *a, **k): rec["update"] = rec.get("update", 0) + 1

        base = {"action": "pass", "completed": 2, "scanned": 2, "expected": 2, "attachments": 1}
        self.assertTrue(release(Cur(), 5, snapshot=snap, verdict=dict(base)))
        for bad in ({"completed": 1}, {"scanned": 1}, {"attachments": 0}, {"expected": 0, "completed": 0, "scanned": 0},
                    {"expected": "2"}, {"action": "manual"}):
            self.assertFalse(release(Cur(), 5, snapshot=snap, verdict={**base, **bad}), bad)
        # A verdict without the planned count keeps the old rule: exactly one passed screen per attachment.
        self.assertTrue(release(Cur(), 5, snapshot=snap, verdict={"action": "pass", "completed": 1}))
        self.assertFalse(release(Cur(), 5, snapshot=snap, verdict={"action": "pass", "completed": 2}))
        # The gate conditions still apply: a gate reason code holds the post whatever the count.
        snap["state"]["metadata"]["publicationGate"]["reasonCodes"] = ["adult_policy_violation"]
        snap["post"]["metadata"]["moderationGate"] = snap["state"]["metadata"]["publicationGate"]
        self.assertFalse(release(Cur(), 5, snapshot=snap, verdict=dict(base)))


class Placeholders(unittest.TestCase):
    def test_a_registered_part_without_a_location_is_a_permanent_failure_and_never_covers(self):
        fns = worker_functions(rec := {})
        out = fns["resolve_admission_object"]({"partOf": PARENT, "partUnavailable": True, "sha256": None, "class": "image"}, 7001)
        self.assertEqual(out["resolveError"], {"kind": "permanent", "code": "scan_part_unavailable"})
        self.assertNotIn("fetched", rec)
        placeholder = [pdf_parent(1), {**part(0), "partKey": None, "partBucket": None, "partUnavailable": True}]
        self.assertFalse(ma.covered_by_parts(placeholder[0], placeholder))


if __name__ == "__main__":
    unittest.main(verbosity=1)
