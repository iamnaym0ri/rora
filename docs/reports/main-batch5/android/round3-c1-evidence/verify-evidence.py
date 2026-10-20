"""Offline validation of the bounded C1 before/after browser evidence."""
import hashlib
import json
from pathlib import Path

folder = Path(__file__).resolve().parent
before = json.loads((folder / "before.json").read_text())
after = json.loads((folder / "after.json").read_text())
assert before["assertions"] == after["assertions"] == 67
failed = [row for row in before["results"] if not row["pass"]]
assert len(failed) == 12
assert all("Aesthetic" in row["label"] for row in failed)
assert not before["pass"] and after["pass"]
assert all(row["pass"] for row in after["results"])
assert not before["blockedExternalOrigins"] and not after["blockedExternalOrigins"]
for row in after["results"]:
    if "exact shared native token" in row["label"]:
        canonical = lambda value: [part.strip().strip('"') for part in value.split(",")]
        assert canonical(row["value"]["family"]) == canonical(row["value"]["nativeAesthetic"])
    if row["label"].startswith("Comments ") and row["label"].endswith("native family"):
        assert row["value"]["text"] in ("Aesthetic", "Tech", "Anime", "Car")
summary = json.loads((folder / "verification.json").read_text())
for name in ("before.json", "after.json", "browser-check.js"):
    # Git's text normalization is LF on all machines.
    data = (folder / name).read_bytes().replace(b"\r\n", b"\n")
    assert hashlib.sha256(data).hexdigest() == summary["evidenceSha256"][name]
print("PASS: 12 baseline Aesthetic failures; 67/67 corrected assertions; isolated reads; evidence hashes.")
