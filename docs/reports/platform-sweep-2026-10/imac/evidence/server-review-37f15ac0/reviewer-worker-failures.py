"""Reviewer-only failure cases, mocked I/O and benign fixtures; no provider call."""
import os
import sys

sys.path.insert(0, os.path.join(sys.argv[1], "proofs"))
import scan_parts_contract as p  # noqa: E402

for action in ["manual", "remove", "retry", "pending"]:
    rec = {}
    fns = p.release_functions(
        rec, covers=[p.PostCoverRelease.cover(1)],
        screen=lambda url, kind: {"action": action if url.endswith("c1.jpg") else "pass", "reasonCodes": []},
    )
    verdict = fns["screen_post_for_publication"](5, job=(9, 1, {}))
    assert not rec.get("release_update"), action
    assert verdict.get("released") is not True, action
    print("PASS cover verdict", action, "never releases")
rec = {}
fns = p.release_functions(rec, covers=None, screen=p.PostCoverRelease.PASS)
verdict = fns["screen_post_for_publication"](5, job=(9, 1, {}))
assert not rec.get("release_update") and verdict.get("released") is not True
print("PASS missing registered covers never release")
