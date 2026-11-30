#!/usr/bin/env python3
"""The extreme-only term lists (owner decision, 25 Nov 2026; coordinator #2834).

Builds backend-logic/moderationArch/textSafety/terms/<name>.json from the
30 Oct lists (PS-SAFE-API-011, commit 9fe9f857a) plus a small curated phrase
list. Reproduce:

  mkdir -p /tmp/t30 && for f in operator en es fr de ja ko zh-Hant; do
    git show 9fe9f857a:backend-logic/moderationArch/textSafety/terms/$f.json > /tmp/t30/$f.json; done
  python3 -I build_terms_extreme.py /tmp/t30 backend-logic/moderationArch/textSafety/terms <repo>/backend-logic

What is IN (every entry refuses; there is no hold tier any more):
  slur              identity slurs: the 30 Oct REFUSE tier (dsojevic severity
                    3-4 and unambiguous slurs per language), unchanged;
  hate              hate speech aimed at a protected group: calls to kill or
                    exterminate a group, and a few notorious slogans (new);
  threat            violent or terroristic threats: the 30 Oct threat phrases
                    plus school-attack and "I know where you live" phrasings;
  self_harm         harassment urging self-harm ("kys"-type): the 30 Oct HOLD
                    phrases that are unambiguous, promoted, plus a few more;
  child_exploitation the four child-exploitation solicitation phrasings of the
                    moderation policy baseline (policyBaseline.js), so the
                    child-safety text check on public posts is kept (it was a
                    hold there; it is now a refusal). The baseline's threat and
                    self-harm phrasings are added the same way (deduplicated);
  canary            the operator's two nonsense canaries (proofs only): the refuse canary, and the hold canary,
                    the ONE hold entry left: no real term holds; it keeps the now dormant held-text review and
                    release path provable (remove it from operator.json to retire that path).
What is OUT: ordinary swearing, insults and crude language (never listed), and
the 30 Oct HOLD identity terms (ambiguous, reclaimed or everyday words in some
language; matching is language-agnostic), plus the HOLD phrases that are also
ordinary words inside longer ones in their script (Japanese, Korean and Chinese
"die" forms, a Chinese "kill you" fragment): those languages get unambiguous
phrasings instead. Ids are opaque (`<lang>.<category>.<nnn>`), never the term.
"""
import json, pathlib, subprocess, sys, unicodedata

SRC = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(sys.argv[2]); BACKEND = pathlib.Path(sys.argv[3])
VERSION = "2026-11-25.1"
LANGS = ["en", "es", "fr", "de", "ja", "ko", "zh-Hant"]

def nfkc(s): return unicodedata.normalize("NFKC", s).lower()

# 30 Oct REFUSE entries that are threats (by opaque id); every other REFUSE entry is a slur.
THREAT_IDS = {f"en.refuse.{n:03d}" for n in range(211, 224) if n != 223} | {
    "es.refuse.007", "es.refuse.008", "es.refuse.009", "fr.refuse.009", "fr.refuse.010", "fr.refuse.011",
    "de.refuse.009", "de.refuse.010", "de.refuse.011", "ja.refuse.005", "ja.refuse.006", "ja.refuse.007",
    "ko.refuse.006", "ko.refuse.007", "ko.refuse.008", "zh-Hant.refuse.005", "zh-Hant.refuse.006"}
# "you deserve to die" (en.refuse.223) is harassment urging death: self_harm.
SELF_HARM_REFUSE_IDS = {"en.refuse.223"}
# Hate phrases already in the 30 Oct REFUSE tier ("sale <group>").
HATE_IDS = {"fr.refuse.006", "fr.refuse.007", "fr.refuse.008"}
# 30 Oct HOLD phrases promoted (unambiguous self-harm incitement, whole words).
PROMOTED_HOLD_IDS = {"en.hold.095", "en.hold.096", "en.hold.097", "en.hold.098", "es.hold.003", "es.hold.004",
                     "fr.hold.002", "fr.hold.003", "de.hold.002"}

GROUPS_EN = ["jews", "muslims", "christians", "black people", "blacks", "white people", "gays", "trans people",
             "asians", "arabs", "women"]
VERBS_EN = ["kill all", "death to", "death to all", "exterminate all", "exterminate the"]
CURATED = {
    "en": {
        "hate": [f"{v} {g}" for v in VERBS_EN for g in GROUPS_EN] + ["gas the jews", "heil hitler", "sieg heil",
                                                                    "jews will not replace us"],
        "threat": ["shoot up the school", "shoot up this school", "bomb the school", "blow up the school",
                   "i will murder you", "i'm going to murder you", "i'll murder you", "i'll shoot you", "i'll stab you",
                   "i know where you live", "i will kill your family", "i'm going to kill your family"],
        "self_harm": ["you should kill yourself", "kill urself", "go die in a fire", "hang yourself", "go hang yourself",
                      "slit your wrists", "neck yourself", "do everyone a favour and die", "do everyone a favor and die"],
    },
    "es": {
        "hate": ["muerte a los judíos", "matar a todos los judíos", "matar a todos los musulmanes",
                 "matar a todos los negros", "matar a todos los gays"],
        "threat": ["te voy a disparar", "voy a poner una bomba"],
        "self_harm": ["ojalá te mueras", "deberías suicidarte", "ahórcate"],
    },
    "fr": {
        "hate": ["mort aux juifs", "mort aux arabes", "mort aux noirs", "tuer tous les juifs", "tuer tous les arabes"],
        "threat": ["je vais te tirer dessus", "je vais faire sauter l'école"],
        "self_harm": ["va crever", "pends-toi", "j'espère que tu vas crever"],
    },
    "de": {
        "hate": ["tod den juden", "juden raus", "ausländer raus", "vergast die juden"],
        "threat": ["ich erschieße dich", "ich erschiesse dich", "ich stech dich ab"],
        "self_harm": ["bring dich doch um", "häng dich auf", "geh sterben"],
    },
    "ja": {
        "hate": ["朝鮮人を殺せ", "ゴキブリ朝鮮人", "朝鮮人は出て行け"],
        "threat": ["爆破してやる"],
        "self_harm": ["自殺しろ", "さっさと死ね", "死ねばいいのに"],
    },
    "ko": {
        "threat": ["죽여버릴게"],
        "self_harm": ["자살해라", "죽어버려라"],
    },
    "zh-Hant": {
        "threat": ["我要殺死你"],
        "self_harm": ["去死吧", "你怎麼不去死", "自殺吧"],
    },
}

BASELINE_CATEGORY = {"csam": "child_exploitation", "credible_threat": "threat", "self_harm": "self_harm"}


def baseline_phrases():
    """The policy baseline's own threat, self-harm and child-exploitation phrasings (policyBaseline.js), so the post
    text rule (a hold there until now) keeps covering them as refusals."""
    script = ("import(process.argv[1]).then(m=>process.stdout.write(JSON.stringify("
              "m.BASELINE_TERMS.map(t=>[t.reason,t.term]))))")
    out = subprocess.run(["node", "-e", script, str(BACKEND / "moderationArch/moderation/policyBaseline.js")],
                         check=True, capture_output=True, text=True).stdout
    rows = [(BASELINE_CATEGORY[reason], term) for reason, term in json.loads(out) if reason in BASELINE_CATEGORY]
    assert sum(1 for c, _ in rows if c == "child_exploitation") == 4, "expected the baseline's four child-exploitation phrasings"
    return rows

README = ["Extreme-only term list (owner decision, 25 Nov 2026; coordinator #2834). Public text only: DMs and invite-only Verses are not screened (textPolicy.js).",
          "Every real entry refuses; there is no hold tier (the operator file's nonsense hold canary is the only hold entry, for proofs). Categories: slur, hate, threat, self_harm, child_exploitation (and the operator canary). Ordinary swearing is not listed.",
          "Ids are opaque: logs and audits carry ids, never terms. Real terms appear only here and in test fixtures; device proofs use the canary.",
          "Built by docs/reports/refine-2834-text-policy-2026-11-25/build_terms_extreme.py from the 30 Oct lists (PS-SAFE-API-011)."]

def write(name, entries, meta):
    seen, terms, counters = set(), [], {}
    for category, term, source in entries:
        key = nfkc(term)
        if key in seen: continue
        seen.add(key)
        if name == "operator":
            entry_id = "canary.hold" if category == "canary_hold" else "canary.refuse"
        else:
            counters[category] = counters.get(category, 0) + 1
            entry_id = f"{name}.{category}.{counters[category]:03d}"
        # The one hold entry is the operator's nonsense hold canary: no real term holds. It keeps the (now dormant)
        # held-text review and release path provable; deleting it from operator.json retires that path entirely.
        tier = "hold" if category == "canary_hold" else "refuse"
        terms.append({"id": entry_id, "term": term, "tier": tier, "category": "canary" if category == "canary_hold" else category,
                      "lang": "any" if name == "operator" else name, "source": source})
    doc = {"_readme": README, "version": f"{name}-{VERSION}", **meta, "terms": terms}
    (OUT / f"{name}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n")
    return {c: sum(1 for t in terms if t["category"] == c) for c in sorted({t["category"] for t in terms})}

counts = {}
old_operator = json.loads((SRC / "operator.json").read_text())
canary = {e["id"]: e for e in old_operator["terms"]}
assert set(canary) == {"canary.refuse", "canary.hold"}
counts["operator"] = write("operator", [("canary", canary["canary.refuse"]["term"], "operator"),
                                        ("canary_hold", canary["canary.hold"]["term"], "operator")], {})
baseline = baseline_phrases()
for lang in LANGS:
    old = json.loads((SRC / f"{lang}.json").read_text())
    entries = []
    for e in old["terms"]:
        if e["tier"] == "refuse":
            category = ("threat" if e["id"] in THREAT_IDS else "self_harm" if e["id"] in SELF_HARM_REFUSE_IDS
                        else "hate" if e["id"] in HATE_IDS else "slur")
            entries.append((category, e["term"], e["source"]))
        elif e["id"] in PROMOTED_HOLD_IDS:
            entries.append(("self_harm", e["term"], e["source"]))
    for category, terms in CURATED.get(lang, {}).items():
        entries += [(category, t, "operator") for t in terms]
    if lang == "en":
        entries += [(category, t, "operator") for category, t in baseline]
    meta = {k: old[k] for k in ("sources", "licence") if k in old}
    counts[lang] = write(lang, entries, meta)
    dropped = sum(1 for e in old["terms"] if e["tier"] == "hold" and e["id"] not in PROMOTED_HOLD_IDS)
    counts[lang]["_dropped_hold"] = dropped
print(json.dumps(counts, ensure_ascii=False))
