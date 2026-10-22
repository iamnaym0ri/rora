from pathlib import Path
import json,subprocess
E=Path(__file__).resolve().parent;R=E.parent.parent.parent/'slice-review-a4662cfa.md'
v=json.loads((E/'review-verification.json').read_text());assert v['failed']==0
s=json.loads((E/'iphone-verification.json').read_text());p=json.loads((E/'final-preservation.json').read_text())
old=subprocess.check_output(['git','show','511718b531810c5567eec261e4bdec3098c2bec3:docs/reports/verse-batch6/imac/slice-review-a4662cfa.md'],text=True);prefix=old[:old.index('## iOS artifacts ready')]
prefix=prefix.replace('# Ink state-color review checkpoint — a4662cfa','# Ink state-color review — a4662cfa')
a=prefix.index('**BLOCKED');b=prefix.index('## Completed source review',a)
prefix=prefix[:a]+'''**REVIEW-PASS. I6-SLICE-05 is closed on both phones; Unit B is clear for android to proceed to Unit C.** This is the bounded color-only review of exact a4662cfa, completed in retry a2. All unchanged passes from [33140e42](slice-review-33140e42.md) carry within their established scope. No whole-Stage1 completion, release authorization or owner acceptance is claimed.

P2 = paired physical evidence: fresh iPhone native captures/input here plus independently inspected A16 captures; I = isolated fixtures and computed-style/contrast checks; C = source/receipt inspection. CSS 200% is an isolated text-scale check on a physical phone, not an OS font-setting gesture.

'''+prefix[b:]
rows=[]
for palette in ['daylight','night']:
 vals=[]
 for size in [100,200]:
  d=json.loads((E/f'iphone-{palette}-{size}-insights.json').read_text());r=next(r for r in d['contrast']['rows'] if r['text']=='Telemetry returned an invalid response.');vals.append(f"{r['ratio']:.2f}:1 ({r['size']})")
 rows.append('| '+('Daylight Letters / cream' if palette=='daylight' else 'Night Margins / dark')+' | '+' | '.join(vals)+' |')
base='evidence/slice-review-a4662cfa/retry-a2/'
body=f'''## iPhone retry completion [P2 iPhone component, I/C]

The owner-requested reconnect succeeded. The prior ordinary app, exact source refs, prepared ZIPs and every prepared asset were checked before any installation. The existing signed artifacts were reused: **no rebuild**, no repeated or uncertain installation. Fresh `check_go(ios-build)` and `check_go(ios-install)` allowed each in-place install. The first attempt's blocked checkpoint remains in Git history; it did not install either artifact.

Native taps entered Daylight Letters and Night Margins and opened Insights and Moderation at normal and 200%. Their failed headings and explanations are readable within each Verse's own palette. The 200% failure text wraps inside its card; the exact configured fonts remain: Daylight's IBM Plex Sans body and Night's IBM Plex Mono body, with the configured serif Verse names. The read-only collector records outerY0 and viewport zoom1 at the sampled states. No OS text setting changed.

| Verse / scheme | Normal failed explanation | 200% failed explanation |
|---|---|---|
{chr(10).join(rows)}

The four state-gallery configurations also pass composited AA for their error, failed, empty, notice, success, disabled, placeholder and metadata roles. These are **color specimens**, not certification of every disabled form's composition or of command operations. All 372 role appearances across the eight actual page states and four specimen configurations pass; repeated scroll captures are not counted as additional coverage. Native scrolling exposes representative state groups and metadata. [Phone receipt]({base}iphone-verification.json), [acceptance checks]({base}review-verification.json), [native event log]({base}walk-events.jsonl).

Primary captures (cream 200% Insights retains the dev clock below the fully visible failure text; a later notification-contaminated capture stays private): [cream normal Insights]({base}iphone-daylight-100-insights.png), [cream normal Moderation]({base}iphone-daylight-100-moderation-clean.png), [cream 200% Insights]({base}iphone-daylight-200-insights.png), [cream 200% Moderation]({base}iphone-daylight-200-moderation.png), [dark normal Insights]({base}iphone-night-100-insights.png), [dark normal Moderation]({base}iphone-night-100-moderation.png), [dark 200% Insights]({base}iphone-night-200-insights.png), [dark 200% Moderation]({base}iphone-night-200-moderation.png).

The large in-phone measurement helper timed out; a compact read-only style collector plus offline alpha composition supplied the measurements. Native swipe response errors were reconciled against fresh screen/scroll state, never blindly resent. A dev-only clock overlay was removed through its own native control; this adds no long-visit/lifecycle claim. Notification-contaminated images and intermediate captures remain private, with hashes recorded; the clean Moderation capture replaces it. No notification was touched. [Attempt notes]({base}attempt-notes.json), [collector]({base}collect-colors.js), [offline compositor]({base}colors-offline.py).

## Exact installed artifact and preservation [C/I, physical observation]

Composition **b77481c66b2d55e2f8064bde799d6760c5d2048b** = executable **f5e58bc76cb78325fad2ad48547226fac0f3d7e6** + native **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**. No other product tree was merged. Certificate SHA256 **f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4**, entitlements and app identity remain unchanged.

- Fixture ZIP **db4071d0e4c71490156f27763b9d97dc650271a37a713b1b4d450ed7b869910e**: installed once in place, all **153/153** bundled asset hashes verified through the installed app. Isolated hostname, blocked external requests and separate fixture storage.
- Ordinary ZIP **f177f336e42288a44f40ba17bb000799c0aeabb0c60c3538c7430df7aa6f3b96**: restored in place after fresh gates/preservation, all **152/152** bundled asset hashes verified. This ordinary development build remains installed. Fixture hooks, specimen control, clock and scale override are absent.

The inherited builds passed operations18/18, freeze9568/9568, Vite/Xcode, with ordinary isolation17. Their unchanged artifact hashes carry those results. Four inherited legal readiness issues and activationAllowed=false remain; this is not a release artifact bound to combined R.

Fresh before/after account **28**, **26 drafts + 3 failed actions**, every retained row, whole journal, durable value and push hashes are identical. Journal **{p['journalHash']}**. The previously proven two empty-draft TTL expiries explain the historical 28→26 count; no row expired or was lost in this attempt. Before ordinary restoration, a read-only private WebKit copy independently verified the legitimate journal and durable record while the fixture was installed. After restoration, the authenticated Main `/me` read and durable store agree again. No storage clearing, logout, account switch, real social action or network change occurred.

The final native surface is Main Feed, BODY focus, no dialog/keyboard, viewport896/top0. WDA and both owned forwards are stopped; the device lock is clear. [Before]({base}preinstall-preservation.json), [pre-restore private-copy receipt]({base}fresh-real-preservation.json), [after]({base}final-preservation.json), [ordinary assets]({base}ordinary-installed-assets.json), [fixture absence]({base}final-fixture-absence.json), [cleanup]({base}final-device-status.json).

## Carried scope and remaining work

SLICE-01–04, Ink arrival/work/continuous reading/Focus, NR-1 and keyboard isolation, nested/root Back, long-visit return, Main scroll restoration, last-index Exit Verse and the set8/Q5 seam passes carry by exact color-only source equality. The full journey was not repeated. Main fallback reconstruction is exact; no Main handler, copy, layout or control changes in this delta. Q10 is not in this client source.

**Nonblocking Unit C: I6-C-CMD-01** — engineering failure copy and legacy utility labels remain the previously named follow-up. No new Unit B acceptance defect was found. The specimen gallery is not a new product surface. No new system, creator option, permission or layout mutation was introduced. The independent server SR6-09 documentation correction remains separate work.

VERSE DIRECTION: **D2/D5/D8** advance through paired cream/dark failed-state and class color evidence, configured fonts and 100/200% readability; **D10** is protected by exact fallback/source equality. D1/D3/D4/D6/D7/D9 and V17/V18/Exit checks carry only their established Unit B scope; this does not certify all nine layouts or whole-Stage1 quality.

MAIN UI TOUCHED: none this delta/review; **owner Q5 21 Oct** is carried. No new button exception. NEW SYSTEM: none.

Next: android proceeds to Unit C, retaining I6-C-CMD-01. Server may consume this exact-source Unit B review; no assembly, production action or owner acceptance is implied. Fresh-session context: [iMac index](../index.md).
'''
R.write_text(prefix+body)
print(R)
