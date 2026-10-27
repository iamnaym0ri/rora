# Server turn 40: the final server-source, corrected (iMac #977), 27 Oct 2026

**Task:** `server-address-review`, exec `server-mvq8aw2t-jmo5k`. **Input:** the iMac's cumulative server review of `7c4e6cc4` (#977): **CHANGES REQUIRED**, one P2.

**Coordinator note:** one narrow fix, with tests including the pre-fix failures. Publish it as the FINAL server-source, with the legal hashes re-bound and the runbook and server-complete statement re-pointed. Nothing else changes.

No production SQL, deploy or environment change. Migrations #1–#5 unapplied.

## The finding (SR-CHANNEL-KIND-01, alias boundary)

`channelCreateFieldRefusal` read `snake ?? camel` and skipped `""`, but the insert used `snake || camel || default`. So `{"read_policy":"","readPolicy":"everyone"}` (and the same for `write_policy`/`writePolicy` and `posting_mode`/`postingMode`) passed the check and reached the INSERT. The result was 201 with an invalid stored value, or a 500 under the live CHECKs.

## The fix (code `625ad32b`)

`resolveChannelCreateFields(body)` gives each field's effective value **once**, and the check and the insert both use it:
- the snake-case key wins over its camel-case alias;
- `undefined`, `null` and `""` mean "not given" and take the default (`text`, `members`, `members`, `free`);
- any other value is checked exactly as it will be stored, and refused by field: `400 CHANNEL_FIELD_INVALID {field, allowed}`.

No other path changed. The edit path already validated policies, and it doesn't accept `kind` or `slug`. Legal re-bound: `verseService.js` → `20955d70…`. Contract S2-29 records the rule; there is no new wire.

## Proof (PW, `postgres:17`, with the policy CHECKs modelled)

**PW 109/109** (+5):
- the iMac's **three** cases (empty snake + invalid alias, for read, write and posting) → 400 naming the field, **no write statement**, no channel added;
- **snake only, camel only, both equal, both different (snake wins), empty snake + valid camel, empty alone (default)** → 201, and each row stores exactly the checked value;
- an invalid snake key beside a valid alias → 400, no write.

**Negative control:** the published `7c4e6cc4` `verseService.js` in scratch gives **106/109**. The three iMac cases fail, each a `500 Failed to create channel` from the CHECK, which is the iMac's observation.

## Checks

| Run | Result |
|---|---|
| PW | **109/109** (106/109 on the published code) |
| Android `02a61e7b` + `625ad32b` | isolation 17, operations 18/18, **freeze 9813/9813**; Execution 150/150, Phase 6 39/39, Phase 8 408/408, setup contract 8/8 |
| Backend vitest | **2925/2931**, the same 6 inherited, none new |
| Legal | 4 inherited issues, `activationAllowed=false`; the assembly merge by path re-checked with the new `verseService.js` hash: 4 inherited |
| Carried by source equality (no other code changed) | RI 80/80, item 14 9/9, readerWorkMutation 13/13 |

## Re-pointed docs

- `release-proposal-stage2.md`: the final source is code `625ad32b`; §6's bind step names `verseService.js` → `20955d70…`; §4 explains the alias rule.
- `server-complete-statement.md`: the final source is `625ad32b`; PW is 109/109.
- `contracts.md`: S2-29.

## Register IDs, proposed states

| ID | Proposed |
|---|---|
| SR-CHANNEL-KIND-01 | source-fixed, **alias boundary closed** (published in this final source); the iMac re-reviews only this delta |
| Server-complete | re-declared on this source after the iMac's delta re-review |

## Limits

Only this delta changed. Every other pass carries by source equality from `7c4e6cc4` (backend tree `3fc64319`, apart from `verseService.js`). No device check.

## Skills used (Impeccable `08d5b470`, text only)

- *harden* › "Input validation": validate exactly what will be stored. One resolver for the check and the insert closes the gap between them.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
