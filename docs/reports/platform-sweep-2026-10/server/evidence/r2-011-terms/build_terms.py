#!/usr/bin/env python3
"""PS-SAFE-API-011 term lists (coordinator decision of 29 Oct under the owner's
Part 4 decision). Builds backend-logic/moderationArch/textSafety/terms/<lang>.json
from the downloaded sources plus the curated selection below.

  python3 -I build_terms.py <source dir> <terms dir>

Sources (downloaded unchanged into <source dir>):
  dsojevic/profanity-list @ c27924319aa9bd6f917e3782b4f4b6604a50b652 (MIT): en.json
  LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words
    @ 5faf2ba42d7b1c0977169ec3611df25a3c08eb13 (CC BY 4.0): es fr de ja ko zh

Curation rules:
  - only identity-targeting slurs and threat phrases; general profanity and
    sexual vocabulary are NOT filtered;
  - refuse = slurs (dsojevic severity 3-4, or an unambiguous slur in its
    language) and direct threats; hold = ambiguous, reclaimed or low-severity
    identity terms and self-harm incitement phrases (context decides);
  - words with an ordinary everyday meaning (a colour, a flower, a tool, a
    country, a scientific word) are excluded entirely, because matching is
    language-agnostic and the hold tier is refused until the hold path ships;
  - every entry carries its source and an opaque id (never the term).
"""
import json, pathlib, sys, unicodedata

SRC = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(sys.argv[2])
DSOJEVIC = "dsojevic/profanity-list@c27924319aa9bd6f917e3782b4f4b6604a50b652"
LDNOOBW = "LDNOOBW@5faf2ba42d7b1c0977169ec3611df25a3c08eb13"
VERSION = "2026-10-30.1"

# English: dsojevic entry ids -> tier.
EN_REFUSE = """anal-assassin anal-astronaut ass-bandit batty-boy bean-flicker beaner bone-smuggler booty-buffer
brown-piper bufter bulldyke bum-driller butt-boy butt-pilot butt-pirate butt-rider butt-robber butt-rustler
butthole-engineer buddhahead camel-jockey carpet-muncher chi-chi-man chink cockpipe-cosmonaut
cockstruction-worker crafty-butcher curry-muncher darkie donut-muncher donut-puncher dune-coon faggot
fag-bomb finocchio fudge-packer gook jigaboo kike kitty-puncher muff-diver nigger oklahomo paki peterpuffer
pikey piss-pig pussy-puncher raghead ring-raider sand-nigger shemale slanteye spearchucker spic swamp-guinea
timber-nigger towelhead tranny wetback zipperhead""".split()
EN_HOLD = """bum-chum cheese-monkey chinaman ching-chong coon cuntboy dickgirl eyetie fag frogeater gin-jockey
golliwog greaseball hermie honkey hymie jap jungle-bunny kraut lady-boy lesbo lezzie limp-wristed
mayonnaise-monkey nigga petrol-sniffer poof sheepshagger wagon-burner wigger wog""".split()
# Deliberately excluded from dsojevic's identity tags (not slurs, or an everyday
# word): christ damn hell jesus jesus-christ god-damn (religious words);
# cishet enby bicon gaysian t-girl transbian twink muscle-mary gym-bunny
# switch-hitter rice-queen potato-queen grey-queen chicken-queen bean-queen
# brownie-royalty meat-masseuse light-fedora light-loafers light-pants cissy
# futanari (identity or community terms); negro neonazi swastika (an ordinary
# word in Spanish/Portuguese, or a subject people discuss); pansy sissy
# (everyday words); hajji (an honorific for a pilgrim and a common name).
# white power (also 'white power supply/cable'); dyke (also a dike/embankment
# and place names such as Dyke Road).
# Variants dropped: 'spick' (as in 'spick and span').
SKIP_VARIANTS = {"spick"}
EN_THREATS_REFUSE = ["i will kill you", "i'll kill you", "i am going to kill you", "i'm going to kill you", "im going to kill you",
                     "i will find you and kill you", "i will shoot you", "i'm going to shoot you", "i will stab you",
                     "i'm going to stab you", "i will rape you", "i'm going to rape you", "you deserve to die"]
EN_THREATS_HOLD = ["kill yourself", "go kill yourself", "kys", "i hope you die"]

# Other languages: term -> tier, source "ldnoobw" (seeded) or "operator" (added).
OTHER = {
  "es": [("maricón", "refuse", "ldnoobw"), ("maricon", "refuse", "operator"), ("mariconazo", "refuse", "ldnoobw"),
         ("marica", "hold", "ldnoobw"), ("bollera", "hold", "ldnoobw"), ("sudaca", "refuse", "operator"),
         ("negrata", "refuse", "operator"), ("sidoso", "refuse", "operator"), ("te voy a matar", "refuse", "operator"),
         ("voy a matarte", "refuse", "operator"), ("te mataré", "refuse", "operator"), ("mátate", "hold", "operator"),
         ("suicídate", "hold", "operator")],
  "fr": [("nègre", "refuse", "ldnoobw"), ("pédé", "refuse", "ldnoobw"), ("gouine", "hold", "ldnoobw"),
         ("bougnoule", "refuse", "operator"), ("youpin", "refuse", "operator"), ("bicot", "refuse", "operator"),
         ("sale arabe", "refuse", "operator"), ("sale juif", "refuse", "operator"), ("sale noir", "refuse", "operator"),
         ("je vais te tuer", "refuse", "operator"), ("je vais te buter", "refuse", "operator"), ("je te tuerai", "refuse", "operator"),
         ("suicide-toi", "hold", "operator"), ("va te suicider", "hold", "operator")],
  "de": [("kanake", "refuse", "ldnoobw"), ("neger", "refuse", "ldnoobw"), ("nigger", "refuse", "ldnoobw"),
         ("schwuchtel", "refuse", "ldnoobw"), ("kampflesbe", "refuse", "ldnoobw"), ("kümmeltürke", "refuse", "operator"),
         ("judensau", "refuse", "operator"), ("polacke", "refuse", "operator"), ("zigeuner", "hold", "operator"),
         ("ich bring dich um", "refuse", "operator"), ("ich werde dich umbringen", "refuse", "operator"),
         ("ich töte dich", "refuse", "operator"), ("bring dich um", "hold", "operator")],
  "ja": [("ニガー", "refuse", "ldnoobw"), ("オカマ", "hold", "ldnoobw"), ("支那人", "refuse", "operator"),
         ("チャンコロ", "refuse", "operator"), ("ジャップ", "refuse", "operator"), ("殺すぞ", "refuse", "operator"),
         ("ぶっ殺す", "refuse", "operator"), ("殺してやる", "refuse", "operator"), ("死ね", "hold", "operator")],
  "ko": [("짱깨", "refuse", "ldnoobw"), ("쪽바리", "refuse", "ldnoobw"), ("뙤놈", "refuse", "ldnoobw"),
         ("화냥년", "hold", "ldnoobw"), ("깜둥이", "refuse", "operator"), ("똥꼬충", "refuse", "operator"),
         ("죽여버린다", "refuse", "operator"), ("죽여버릴거야", "refuse", "operator"), ("죽일거야", "refuse", "operator"),
         ("죽어라", "hold", "operator")],
  # Traditional forms (zh-Hant), written explicitly; most selected terms are
  # identical in both scripts. LDNOOBW's zh list is Simplified profanity and
  # sexual vocabulary: no identity slur in it is selected.
  "zh-Hant": [("黑鬼", "refuse", "operator"), ("死基佬", "refuse", "operator"), ("日本鬼子", "refuse", "operator"),
              ("尼哥", "refuse", "operator"), ("基佬", "hold", "operator"),
              ("小日本", "hold", "operator"), ("我要殺了你", "refuse", "operator"), ("我會殺了你", "refuse", "operator"),
              ("殺了你", "hold", "operator"), ("去死", "hold", "operator")],
}
EXCLUDED_NOTE = {
  "es": "Excluded from LDNOOBW es: everything not a slur (profanity, sexual words), travesti (an identity term), Nazi.",
  "fr": "Excluded from LDNOOBW fr: profanity and sexual words, negro (an ordinary word in Spanish/Portuguese), pédale and tapette (a pedal; a fly swatter), folle (crazy), nique ta mère / nique ta race (profanity).",
  "de": "Excluded from LDNOOBW de: profanity and sexual words, ische, mufti, bonze; Fidschi (the German name of Fiji).",
  "ja": "Excluded from LDNOOBW ja: sexual and profane words, ホモ (also ホモ・サピエンス), 卍 (a Buddhist symbol), 人種 (race).",
  "ko": "Excluded from LDNOOBW ko: general profanity (병신, 씨발 and the like), 애자 (also an insulator), 고자.",
  "zh-Hant": "Excluded: 阿三, 棒子, 綠綠 (everyday words); 支那 alone (also the Japanese menu word 支那そば; 支那人 is in ja.json and matches in any script); LDNOOBW zh profanity and sexual words.",
}

def nfkc(s): return unicodedata.normalize("NFKC", s)

def write(lang, entries, sources, licence, note):
    seen, terms = set(), []
    for tier, term, source in entries:
        key = nfkc(term).lower()
        if key in seen: continue
        seen.add(key)
        terms.append({"id": f"{lang}.{tier}.{len([t for t in terms if t['tier'] == tier]) + 1:03d}", "term": term, "tier": tier, "lang": lang, "source": source})
    doc = {"_readme": ["PS-SAFE-API-011 curated term list (coordinator decision 29 Oct). Only identity-targeting slurs and threat phrases; general profanity is not filtered.",
                       "Ids are opaque: logs and audits carry ids, never terms. Real terms appear only here and in test fixtures, never in production test traffic.", note],
           "version": f"{lang}-{VERSION}", "sources": sources, "licence": licence, "terms": terms}
    (OUT / f"{lang}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n")
    return len(terms)

d = {e["id"]: e for e in json.load(open(SRC / "dsojevic-en.json"))}
alias = {"white-power": "white power"}
en = []
for tier, ids in (("refuse", EN_REFUSE), ("hold", EN_HOLD)):
    for i in ids:
        e = d[alias.get(i, i)]
        for v in e["match"].split("|"):
            v = v.replace("*", "").strip()
            if not v or v in SKIP_VARIANTS: continue
            en.append((tier, v, f"{DSOJEVIC}#{e['id']}"))
            if " " not in v and "-" not in v and not v.endswith("s") and len(v) > 3: en.append((tier, v + "s", f"{DSOJEVIC}#{e['id']}+plural"))
en += [("refuse", t, "operator") for t in EN_THREATS_REFUSE] + [("hold", t, "operator") for t in EN_THREATS_HOLD]
counts = {"en": write("en", en, [DSOJEVIC, "operator"], "dsojevic entries: MIT (THIRD_PARTY_NOTICES); operator entries: Rora",
                      "Excluded dsojevic identity-tagged entries are listed in build_terms.py (religious words, identity and community terms, everyday words).")}
for lang, rows in OTHER.items():
    ld = set()
    src_file = SRC / f"ldnoobw-{'zh' if lang == 'zh-Hant' else lang}.txt"
    if src_file.exists(): ld = {nfkc(l.strip()).lower() for l in src_file.read_text().splitlines() if l.strip()}
    for term, tier, source in rows:
        if source == "ldnoobw": assert nfkc(term).lower() in ld, (lang, "not in LDNOOBW")
    counts[lang] = write(lang, [(tier, term, LDNOOBW if source == "ldnoobw" else "operator") for term, tier, source in rows],
                         [LDNOOBW, "operator"], "LDNOOBW entries: CC BY 4.0 (THIRD_PARTY_NOTICES); operator entries: Rora", EXCLUDED_NOTE[lang])
print(json.dumps(counts))
