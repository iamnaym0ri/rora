"""The same cases as backend-logic/tests/verseContentTier.contract.mjs, in the
same order. A divergence between the Node authority and this mirror shows up
here rather than in production.

    python3 proofs/content_tier_contract.py
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import content_tier as ct  # noqa: E402

checks = []


def check(name, actual, expected):
    ok = actual == expected
    checks.append(ok)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}")
    if not ok:
        print(f"        expected {expected!r}\n        actual   {actual!r}")


def switch(on):
    if on:
        os.environ["RORA_MATURE_VERSES_ENABLED"] = "true"
    else:
        os.environ.pop("RORA_MATURE_VERSES_ENABLED", None)


switch(False)
check("the switch is off by default", ct.mature_verses_enabled(), False)
os.environ["RORA_MATURE_VERSES_ENABLED"] = "1"
check("only the literal 'true' enables it", ct.mature_verses_enabled(), False)
switch(False)

check("with the switch off, a Verse that already says mature is still STANDARD",
      ct.resolve_tier({"contentTier": "mature"}), ct.STANDARD)
switch(True)
check("with the switch on, a mature Verse resolves to MATURE",
      ct.resolve_tier({"contentTier": "mature"}), ct.MATURE)
for governance in (None, {}, {"contentTier": "anything-else"}):
    check(f"unset/unknown tier is STANDARD ({governance!r})",
          ct.resolve_tier(governance), ct.STANDARD)

check("every floor code is a floor violation",
      all(ct.is_floor_violation([c]) for c in ct.FLOOR_REASON_CODES), True)
check("the floor removes in a MATURE Verse",
      all(ct.apply_tier("review", [c], ct.MATURE)["action"] == "remove" for c in ct.FLOOR_REASON_CODES), True)
check("a floor code mixed with a relaxable one still removes",
      ct.apply_tier("review", ["adult_policy_violation", "csam_suspected_derived"], ct.MATURE)["action"],
      "remove")

check("STANDARD does not soften a removal",
      ct.apply_tier("remove", ["adult_policy_violation"], ct.STANDARD)["action"], "remove")
check("STANDARD does not soften a review",
      ct.apply_tier("review", ["adult_policy_violation"], ct.STANDARD)["action"], "review")

check("MATURE permits a purely adult-content verdict",
      ct.apply_tier("remove", ["adult_policy_violation"], ct.MATURE)["action"], "pass")
check("MATURE does not permit a verdict resting on anything else",
      ct.apply_tier("remove", ["adult_policy_violation", "credible_threat"], ct.MATURE)["action"], "remove")
check("MATURE does not permit violent imagery either (corrected classifier code)",
      ct.apply_tier("review", ["adult_policy_violation", "violent_imagery"], ct.MATURE)["action"], "review")
check("the legacy derived code stays on the floor (historic holds stay restricted)",
      ct.is_floor_violation(["csam_suspected_derived"]), True)
check("MATURE never turns unscreened into clean",
      ct.apply_tier("manual", [], ct.MATURE)["action"], "manual")

switch(False)
check("with the switch off, no Verse can host adult material",
      {ct.apply_tier("remove", ["adult_policy_violation"], ct.resolve_tier(g))["action"]
       for g in (None, {}, {"contentTier": "mature"}, {"contentTier": "standard"})},
      {"remove"})

print(f"\n{sum(checks)}/{len(checks)} content-tier mirror checks passed")
sys.exit(0 if all(checks) else 1)
