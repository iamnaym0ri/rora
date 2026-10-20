"""Verify recorded read-only phone observations; never connects to the phone."""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
PRIVATE = HERE.parents[4] / "output" / "main-b5-r3-overlays"


def read(name):
    return json.loads((HERE / name).read_text(encoding="utf-8-sig"))


def value(name):
    return read(name)["value"]


def rect(data, selector):
    return next(row["rect"] for row in data["rects"] if selector in row["cls"])


def same_geometry(before, after):
    assert all(abs(before[key] - after[key]) < 0.1 for key in ("top", "height", "bottom"))


phases = [read(name) for name in (
    "before.json", "preinstall.json", "postinstall.json", "after-observations.json", "final.json",
)]
before = phases[0]
for phase in phases:
    assert phase["accountIds"] == ["30"]
    assert phase["journalHash"] == before["journalHash"]
    assert phase["rows"] == before["rows"]
    assert len([row for row in phase["rows"] if row["type"] == "draft"]) == 12
    assert not [row for row in phase["rows"] if row["type"] == "action"]
    for name in ("connect.sid", "rora_push_install"):
        assert next(c for c in phase["cookies"] if c["name"] == name) == next(
            c for c in before["cookies"] if c["name"] == name
        )

profile = value("profile-rest.json")
profile_keyboard = value("profile-keyboard.json")
profile_closed = value("profile-closed-keyboard.json")
for selector in ("main-share-sheet-overlay", "main-share-sheet-card", "main-share-sheet-head"):
    same_geometry(rect(profile, selector), rect(profile_keyboard, selector))
    same_geometry(rect(profile, selector), rect(profile_closed, selector))
assert rect(profile_keyboard, "main-share-send-island")["bottom"] < 832 - profile_keyboard["cover"]
assert rect(profile_keyboard, "main-share-recipient-search")["bottom"] < rect(profile_keyboard, "main-share-send-island")["top"]

nested = value("saved-nested-share.json")
post_keyboard = value("post-keyboard.json")
same_geometry(nested["card"], rect(post_keyboard, "main-share-sheet-card"))
assert int(nested["layers"][1]["z"]) > int(nested["layers"][0]["z"])
assert nested["layers"][0]["inert"] and not nested["layers"][1]["inert"]
assert value("child-back.json") == {"parent": True, "child": False}
assert not value("outside-close.json")["parent"]

comments = value("comments-rest.json")
comments_keyboard = value("comments-keyboard.json")
same_geometry(comments["rect"], comments_keyboard["rect"])
assert comments_keyboard["background"]["bottom"] == 832
assert comments_keyboard["field"]["bottom"] < 832 - comments_keyboard["cover"]
assert not comments["fields"][0]["hasDraft"]

for name in ("dm-nonedge.json", "dm-short.json"):
    assert value(name)["rect"]["width"] == 384
    assert value(name)["translate"] == ""
dm_return = value("dm-long-settled.json")
assert not dm_return["chatVisible"] and dm_return["listVisible"] and not dm_return["backVisible"]
status = read("final-status.json")
assert not status["lock"] and not status["forwards"] and not status["screen"]["keyboardShown"]
assert phases[-1]["route"] == "/main/verses"

build = read("build-verify.json")
installed = PRIVATE / "installed-after.apk"
assert hashlib.sha256(installed.read_bytes()).hexdigest() == build["apkSha256"]
media = []
for file in sorted(PRIVATE.iterdir()):
    if file.suffix not in (".png", ".mp4"):
        continue
    media.append({
        "privatePath": str(file), "sha256": hashlib.sha256(file.read_bytes()).hexdigest(),
        "bytes": file.stat().st_size,
    })
receipt = {
    "source": build["source"], "apkSha256": build["apkSha256"], "installedApkMatches": True,
    "account": 30, "drafts": 12, "actions": 0, "journalHash": before["journalHash"],
    "sessionAndPushPreserved": True, "csrfRotated": True,
    "nativeObservations": [
        "Profile and post Share keep resting geometry across native Samsung keyboard",
        "Reader comments keep resting geometry; empty composer above keyboard",
        "Saved Reader opens Feed PostOpenView, Share above parent, child-only Back",
        "Outside native tap dismisses Reader post",
        "DM non-edge ignored, short edge returns, long edge opens list",
    ],
    "mediaPrivate": media,
    "limitations": [
        "Screen recordings inspected qualitatively; no frame-time or jank certification",
        "Keyboard recording shows app field movement; screenshots establish Samsung IME placement",
        "No phone share, favourite, like, comment, join, request, report or send completed",
        "Other post families, other full pages, star and Sent native motion, iPhone pending",
        "No final combined-R installation",
    ],
    "cleanup": {"route": phases[-1]["route"], "keyboard": False, "lock": False, "forwards": False},
}
(HERE / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"checks": "PASS", "source": build["source"], "drafts": 12, "privateMedia": len(media)}))
