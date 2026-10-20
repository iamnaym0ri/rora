"""Check recorded geometry; this supplements, never substitutes for native input."""
import json
from pathlib import Path

folder = Path(__file__).resolve().parent
def value(name):
    return json.loads((folder / (name + ".json")).read_text(encoding="utf-8-sig"))["value"]
def surface(name, prefix):
    return next(s for s in value(name)["surfaces"] if s["class"].startswith(prefix))

counts = {}
for name in ["joined", "library"]:
    cards = value(name)["cards"]
    assert cards
    assert all(0 <= c["rect"]["bottom"] - c["actions"]["bottom"] < 0.73 for c in cards)
    counts[name] = len(cards)
assert not value("owned")["cards"]
for name in ["aesthetic-comments-keyboard", "aesthetic-details", "aesthetic-preview-initial"]:
    titles = [t for t in value(name)["titles"] if "verse-font-aesthetics" in t["class"]]
    assert titles and all(t["font"].startswith('"Playwrite IS"') for t in titles)
    if name != "aesthetic-preview-initial":
        assert all(t["text"] == "Aesthetic" for t in titles)
    else:
        assert titles[0]["text"] == "✨ Aesthetic ✨"
assert value("fonts-loaded") == [{"family": "Playwrite IS", "status": "loaded"}]

for names, prefix in [
    (["saved-reader-share", "saved-share-keyboard", "saved-share-keyboard-closed"], "main-share-sheet-card"),
    (["aesthetic-comments", "aesthetic-comments-keyboard", "aesthetic-comments-restored"], "main-mobile-sheet"),
]:
    first = surface(names[0], prefix)["rect"]
    for name in names[1:]:
        current = surface(name, prefix)["rect"]
        assert all(abs(current[k] - first[k]) < 0.1 for k in ["y", "height", "bottom"])
    assert abs(first["bottom"] - 832) < 0.1
for name in ["profile-share-keyboard", "saved-share-keyboard", "aesthetic-comments-keyboard"]:
    assert value(name)["fields"][0]["focused"]
    assert value(name)["fields"][0]["length"] == 0
    assert value(name)["fields"][0]["rect"]["bottom"] < 474
for name in ["profile-share-rest", "profile-share-keyboard", "profile-share-restored"]:
    assert surface(name, "main-share-sheet-overlay")["rect"]["bottom"] == 832
parent = surface("saved-reader-share", "main-feed-post-overlay-backdrop")
child = surface("saved-reader-share", "main-share-sheet-overlay")
assert int(child["z"]) > int(parent["z"])
assert surface("saved-reader-child-back", "main-feed-post-overlay-backdrop")
assert len(value("saved-reader-child-back")["surfaces"]) == 1
assert not value("saved-reader-outside")["surfaces"]
assert value("preview-short")["route"] == "/main/aesthetics/preview"
assert value("preview-fast-result")["route"] == "/main/verses"
assert value("anime-edge-result")["route"] == "/main/verses"
assert value("settings-account")["titles"][0]["text"] == "Account"
assert value("settings-account-back")["titles"][0]["text"] == "Settings"
assert value("settings-root-back")["route"] == "/main/verses"
anime = value("anime-state")
assert anime["route"] == "/main/anime/preview" and anime["text"] == "Join"
assert ["aria-disabled", "true"] in anime["attributes"]
assert anime["stats"] == 0
print(f"PASS: {counts} mounted card measurements; fonts; keyboard anchoring; child stacking/outside; preview/settings gestures; Anime disabled Join.")
