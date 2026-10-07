"""content_tier.py against its authority, backend-logic/moderationArch/moderation/verseContentTier.js.

    python3 proofs/content_tier_contract.py

Two parts:
  1. The cases of backend-logic/tests/verseContentTier.contract.mjs, in the
     same order, plus the worker-relevant cases of
     modMediaSafetyMatureRules.contract.mjs (a MATURE relaxation is
     classify_mature, never pass; the SFW launch holds it; the tier comes only
     from the authoritative Verse row; restricted codes are never relaxed).
  2. PARITY: the JS module itself (through node) and this mirror are run over
     the same input grid, and every output must be identical. A divergence
     fails here rather than in production. Skipped (and said so) without node.
"""

import itertools
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import content_tier as ct  # noqa: E402

AUTHORITY = os.path.join(os.path.dirname(os.path.dirname(HERE)), "backend-logic", "moderationArch", "moderation",
                         "verseContentTier.js")
OFF, ON = {}, {"RORA_MATURE_VERSES_ENABLED": "true"}
checks = []


def check(name, actual, expected):
    ok = actual == expected
    checks.append(ok)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}")
    if not ok:
        print(f"        expected {expected!r}\n        actual   {actual!r}")


# ── 1. the Node contract cases, same order ───────────────────────────────────
check("the switch is off by default", ct.mature_verses_enabled(OFF), False)
check("only the literal 'true' enables it", ct.mature_verses_enabled({"RORA_MATURE_VERSES_ENABLED": "1"}), False)
check("with the switch off, a Verse that already says mature is still STANDARD",
      ct.resolve_tier({"contentTier": "mature"}, OFF), ct.STANDARD)
check("with the switch on, a mature Verse resolves to MATURE", ct.resolve_tier({"contentTier": "mature"}, ON), ct.MATURE)
check("an unset or unknown tier is STANDARD, switch on or off",
      {ct.resolve_tier(g, e) for e in (OFF, ON) for g in (None, {}, {"contentTier": "anything-else"})}, {ct.STANDARD})
check("every floor code is a floor violation", all(ct.is_floor_violation([c]) for c in ct.FLOOR_REASON_CODES), True)
check("the floor removes in a MATURE Verse",
      all(ct.apply_tier("review", [c], ct.MATURE) == {"action": "remove", "floor": True, "reasonCodes": [c]}
          for c in ct.FLOOR_REASON_CODES), True)
check("a floor code mixed with a relaxable one still removes",
      ct.apply_tier("review", ["adult_policy_violation", "csam_suspected_derived"], ct.MATURE)["action"], "remove")
check("STANDARD does not soften anything",
      (ct.apply_tier("remove", ["adult_policy_violation"], ct.STANDARD)["action"],
       ct.apply_tier("review", ["adult_policy_violation"], ct.STANDARD)["action"]), ("remove", "review"))
relaxed = ct.apply_tier("remove", ["adult_policy_violation"], ct.MATURE)
check("MATURE turns a purely adult-content verdict into classify_mature, never pass",
      (relaxed["action"], relaxed["relaxedBy"]), ("classify_mature", ct.MATURE))
check("MATURE does not permit a verdict resting on anything else",
      (ct.apply_tier("remove", ["credible_threat"], ct.MATURE)["action"],
       ct.apply_tier("remove", ["adult_policy_violation", "credible_threat"], ct.MATURE)["action"],
       ct.apply_tier("remove", ["adult_policy_violation", "violent_imagery"], ct.MATURE)["action"]),
      ("remove", "remove", "remove"))
check("MATURE never turns unscreened into clean",
      (ct.apply_tier("manual", [], ct.MATURE)["action"], ct.apply_tier("review", ["screening_unavailable"], ct.MATURE)["action"]),
      ("manual", "review"))
check("with the switch off, no Verse can host adult material",
      {ct.apply_tier("remove", ["adult_policy_violation"], ct.resolve_tier(g, OFF))["action"]
       for g in (None, {}, {"contentTier": "mature"}, {"contentTier": "standard"})}, {"remove"})

# ── worker-relevant mature-rules cases ───────────────────────────────────────
check("no tier relaxation ever produces pass",
      any(ct.apply_tier(a, codes, t)["action"] == "pass" and a != "pass"
          for a in ("remove", "review", "manual") for t in (ct.STANDARD, ct.MATURE)
          for codes in ([], ["adult_policy_violation"], ["violent_imagery"], ["csam"])), False)
check("the SFW launch holds classify_mature; only a screener pass publishes",
      (ct.launch_disposition(relaxed), ct.launch_disposition({"action": "manual"})["publish"],
       ct.launch_disposition({"action": "pass"})["publish"], ct.launch_disposition({"action": "anything"})["publish"]),
      ({"action": "review", "publish": False, "reason": "mature_distribution_disabled"}, False, True, False))
check("mature distribution is disabled even with the tier switch on", ct.mature_distribution_enabled(ON), False)
row = {"verse_id": 42, "status": "active", "governance": {"contentTier": "mature"}}
check("the tier comes only from the authoritative Verse row for the content's numeric id",
      (ct.resolve_authoritative_tier(42, row, ON), ct.resolve_authoritative_tier(42, row, OFF),
       ct.resolve_authoritative_tier(43, row, ON), ct.resolve_authoritative_tier("aesthetics", row, ON),
       ct.resolve_authoritative_tier(None, row, ON), ct.resolve_authoritative_tier(42, {**row, "status": "archived"}, ON),
       ct.resolve_authoritative_tier(True, {**row, "verse_id": 1}, ON), ct.resolve_authoritative_tier(42, None, ON)),
      ("mature", "standard", "standard", "standard", "standard", "standard", "standard", "standard"))
check("every restricted child-safety code is unrelaxable in every tier",
      {(c, t): ct.apply_tier("review", ["adult_policy_violation", c], t)["action"]
       for c in ("csam", "child_safety_review_priority") for t in (ct.STANDARD, ct.MATURE)},
      {(c, t): "review" for c in ("csam", "child_safety_review_priority") for t in (ct.STANDARD, ct.MATURE)})
check("a restricted child-safety state wins over every other axis",
      ct.evaluate_mature_eligibility({"verdict": "pass", "reasonCodes": []}, {"status": "match"},
                                     {"surface": "verse_post", "tier": "mature"}, ON, True)["reason"],
      "child_safety_restricted")

# ── 2. PARITY with the JS authority ──────────────────────────────────────────
ACTIONS = ["pass", "review", "remove", "manual", "classify_mature", "weird"]
CODE_SETS = [[], ["adult_policy_violation"], ["violent_imagery"], ["adult_policy_violation", "violent_imagery"],
             ["screening_unavailable"], ["credible_threat"], ["adult_policy_violation", "csam"],
             '["adult_policy_violation"]', "adult_policy_violation", None, [None, " ", "csam_match"], [1, True, 2.5],
             "not json [", {"x": 1}] + [[c] for c in ct.FLOOR_REASON_CODES] + \
            [[c] for c in ("csam", "child_safety_review_priority", "csam_uncertain")]
TIERS = ["standard", "mature", "other"]
IDS = [42, "42", " 42 ", "4.0", "aesthetics", None, True, False, 0, -1, 43, 4.5, "", "  "]
ROWS = [{"verse_id": 42, "status": "active", "governance": {"contentTier": "mature"}},
        {"verse_id": "42", "governance": {"contentTier": "MATURE "}},
        {"verse_id": 42, "status": "archived", "governance": {"contentTier": "mature"}},
        {"verse_id": True, "governance": {"contentTier": "mature"}}, None,
        {"verse_id": 42, "status": "active", "governance": None}]
SUITABILITY = [{"verdict": v, "reasonCodes": c} for v in ("pass", "review", "refuse")
               for c in ([], ["adult_policy_violation"], ["violent_imagery"], ["csam_match"], ["adult_policy_violation", "csam"])]
CHILD = [{"status": "not_screened", "restrictedReview": False}, {"status": "match"}, {"status": "suspicion"},
         {"status": "unknown", "restrictedReview": True}]
AUDIENCE = [{"surface": s, "tier": t, "viewerEligibility": {"mayViewMature": m}, "websiteOptIn": o}
            for s in ("verse_post", "verse_dm", "main_dm") for t in ("mature", "standard")
            for m in (True, False) for o in (True, False)]

grid = {
    "applyTier": [[a, c, t] for a, c, t in itertools.product(ACTIONS, CODE_SETS, TIERS)],
    "authoritative": [[i, r, e] for i, r, e in itertools.product(IDS, ROWS, (OFF, ON))],
    "eligibility": [[s, c, a, e, d] for s, c, a, e, d in itertools.product(SUITABILITY, CHILD, AUDIENCE, (OFF, ON), (False, True))],
}
NODE = r"""
const m = await import(process.argv[1]);
const g = JSON.parse(require('fs').readFileSync(0, 'utf8'));
""".replace("require('fs')", "(await import('node:fs'))")
NODE += r"""
const out = {
  applyTier: g.applyTier.map(([a, c, t]) => { const r = m.applyTier(a, c, t);
    return { tier: r, launch: m.launchDisposition(r, { distributionEnabled: false }), launchOn: m.launchDisposition(r, { distributionEnabled: true }) }; }),
  authoritative: g.authoritative.map(([i, r, e]) => m.resolveAuthoritativeTier({ contentVerseId: i, verseRow: r }, e)),
  eligibility: g.eligibility.map(([s, c, a, e, d]) => m.evaluateMatureEligibility({ suitability: s, childSafety: c, audience: a, env: e, distributionEnabled: d })),
};
process.stdout.write(JSON.stringify(out));
"""

if shutil.which("node") and os.path.isfile(AUTHORITY):
    completed = subprocess.run(["node", "--input-type=module", "-e", NODE, AUTHORITY], input=json.dumps(grid),
                               capture_output=True, text=True, timeout=120)
    if completed.returncode != 0:
        check("the JS authority ran", completed.stderr[-500:], "")
    else:
        js = json.loads(completed.stdout)
        py_apply = []
        for a, c, t in grid["applyTier"]:
            r = ct.apply_tier(a, c, t)
            py_apply.append({"tier": r, "launch": ct.launch_disposition(r, False), "launchOn": ct.launch_disposition(r, True)})
        mismatches = [(grid["applyTier"][i], js["applyTier"][i], py_apply[i]) for i in range(len(py_apply))
                      if js["applyTier"][i] != py_apply[i]]
        check(f"applyTier + launchDisposition identical on {len(py_apply)} inputs", mismatches[:3], [])
        py_auth = [ct.resolve_authoritative_tier(i, r, e) for i, r, e in grid["authoritative"]]
        mismatches = [(grid["authoritative"][i], js["authoritative"][i], py_auth[i]) for i in range(len(py_auth))
                      if js["authoritative"][i] != py_auth[i]]
        check(f"resolveAuthoritativeTier identical on {len(py_auth)} inputs", mismatches[:3], [])
        py_elig = [ct.evaluate_mature_eligibility(s, c, a, e, d) for s, c, a, e, d in grid["eligibility"]]
        mismatches = [(grid["eligibility"][i], js["eligibility"][i], py_elig[i]) for i in range(len(py_elig))
                      if js["eligibility"][i] != py_elig[i]]
        check(f"evaluateMatureEligibility identical on {len(py_elig)} inputs", mismatches[:3], [])
        check("FLOOR_REASON_CODES identical", ct.FLOOR_REASON_CODES, tuple(json.loads(subprocess.run(
            ["node", "--input-type=module", "-e",
             "const m = await import(process.argv[1]); process.stdout.write(JSON.stringify(m.FLOOR_REASON_CODES))",
             AUTHORITY], capture_output=True, text=True, timeout=60).stdout)))
else:
    print("  SKIP  parity with the JS authority (node or the authority file unavailable)")

print(f"\n{sum(checks)}/{len(checks)} content-tier mirror checks passed")
sys.exit(0 if all(checks) else 1)
