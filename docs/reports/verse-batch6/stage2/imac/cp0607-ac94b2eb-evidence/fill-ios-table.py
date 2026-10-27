from pathlib import Path
import json,hashlib
root=Path(__file__).resolve().parents[6]
# Resolve from workspace instead of assuming the reader's current directory.
root=Path('/Users/josh/Projects/rora-main-b4')
e=Path(__file__).resolve().parent
source=root/'.b6-builds/cp0607-round-ac94b2eb/docs/reports/verse-batch6/stage2/android/cp0607-setting-proof-table.md'
target=root/'docs/reports/verse-batch6/stage2/android/cp0607-setting-proof-table.md'
notes={
1:'P2 fixture: all3 Overview/current metrics rendered; reader/channel_hub/showcase_wall-overview. No production counts certified.',
2:'P2 native owner and mod attention row → Reports GET → Back. attention-reports-owner/mod receipts. Empty fixture queue only.',
3:'P2 native Hub attention row → Channel access. attention-channel-access. Source/F fixture requests; queue writes carry CP04, not rerun.',
4:'P2 native Overview → Setup → panel in all3 recipes. Remaining/unknown distinct. *-setup / *-setup-return.',
5:'Unobserved recipe-create destination on iPhone this delta; S/F unchanged, CP09 full editor journey pending.',
6:'P2 native toggle → uncertain → Check reads different boolean → not-applied and enabled; exactly1 PATCH, empty journal. comments-not-applied. Real Main projection not observed.',
7:'P2 all3 Insights real-serializer fixture values; *-insights. I read/query setup; P2 displayed values. No N/A field invented.',
8:'P2 current7d and unavailable/denied states. Window changes, refresh and history controls unobserved this delta; CP09 gap.',
9:'S/F supplied. iPhone breakdown disclosure not exercised; CP09 gap.',
10:'Unchanged CP04 evidence carries; new channel-specific entry unobserved this delta.',
11:'P2 installed stale/fine/outage fixture projections; stale is not good. health-stale/fine/outage. Refresh transition not observed, no live freshness claim.',
12:'P2 native Technical details expansion from stale Health. health-technical. History picker not exercised.',
13:'P2 authored actor/action/target/time render and system event exclusion. activity-authored / activity-return. I serializer fixture.',
14:'P2 native Technical activity → system record → nested Back. activity-technical/return; source systems not promoted to authored.',
15:'P2 all3 Setup counts/labels; old contract shows unavailable total, null command says Do this in the Verse. Refresh button not exercised.',
16:'P2 all3 visitor About, zero privileged requests; owner long-name200% fixture render. About legacy intent delegation remains deferred; OS scaling unobserved.',
17:'P2 member/visitor/custom tier presentation only. Profile edit/access workflows carry CP04; no new identity write proof.',
38:'S/F only. Actual Reader composer/publish round-trip pending; full-app check interrupted by system prompt before editor entry.',
39:'I independent58-test suite includes identity4xx outcome. Actual editor P2 pending: native search/command selection stopped before tap at OS prompt. No iPhone write claim.',
40:'I independent identity outcome checks; no actual editor change/save on iPhone. CP09/full-app follow-up.',
41:'I identity partial/refused outcome checks; CP05 note screening proof carries. Actual editor/native note write unobserved.',
42:'S/D supplied and prior CP05 F. Actual curator editor P2 pending at system-prompt checkpoint; no new image/profile mutation.',
43:'Unchanged CP05 F and supplied CUR D carry. No new iPhone favourite mutation or picker claim.',
44:'S/F only; actual Reader feature-work → Back pending. No real feature action.',
45:'P2 owner/mod Reports destination only in current family fixture. CP04 decision proof carries; no real report.',
46:'P2 native room name edit → one PATCH → refreshed list → Back. hub-room-return. I memory persistence only.',
47:'P2 field rendered; topic mutation not exercised. Supplied D retained, no per-field installed claim.',
48:'Unobserved create/private checkbox path; S/F as supplied. CP09 gap.',
49:'Archive-room confirmation/action not exercised this delta. Prior contract evidence retained.',
50:'P2 native name edit at100/200%CSS → Save above keyboard via internal scroll →1 PATCH/freshRooms → Back saved value. hub-saved-*; scaffold correction disclosed. Full-app host pending.',
51:'Creation/slug not exercised; no exact-field installed write claim.',
52:'P2 topic field rendered in focused editor; mutation unobserved. D supplied is separate.',
53:'Creation/kind not exercised; exact enum projection S/F only.',
54:'P2 existing read-policy value rendered; selector/write not exercised. D policy negatives remain attributed.',
55:'P2 existing write-policy value rendered; selector/write unobserved. D remains attributed.',
56:'P2 posting-mode value rendered; selector/write not exercised.',
57:'P2 archive-channel button visible; confirmation/write unobserved.',
58:'P2 list and focused form100/200%CSS do not auto-raise keyboard. Native field tap opens keyboard; outer0. Actual full-app verification pending, not OS Dynamic Type.',
59:'P2 native Overview attention→Channel access; empty requests/grants. CP04 actions carry; no new grant mutation.',
60:'S/F only. Actual Showcase composer entry/save/close pending at system prompt checkpoint.',
61:'S/F supplied return hook; iPhone full editor and Back pending. DOM-reparented scaffold placeholder failed (fixture failure retained), not a product verdict.',
62:'S/D supplied. Actual Showcase work editor/save/Back not exercised this delta.',
63:'S/D supplied. Actual series→work→panel navigation pending.',
64:'S/D supplied. No feature action on iPhone this delta.',
65:'CP05 resource P2 carries. Direct Showcase Add material entry not completed on iPhone; full-app follow-up.',
66:'S only; unified share unchanged, no native send/share performed. Full share/Back remains CP09.',
67:'CP04 report proof carries; no new Showcase-specific intake/decision path.',
68:'P2 panel task Back works in scaffold; actual Reader search reached but credential prompt blocked command tap. Full recipe Back labels/edge paths pending.',
69:'I independent final outcome cases; P2 admission projection only. No new iPhone upload or human-review operation.',
71:'P2 CP05-IOS-01 recheck PASS: native Load more→61 detail→quiet focus-refresh reads both cursors→detail retained→Back61 visible. resource-page2-refresh receipts / resource-page2-return.',
72:'P2 CP05-IOS-02 recheck PASS: Check→Open saved upload→Back→Continue draft retains title and clears Remove-it-here receipt. stored-draft-no-old-notice.',
73:'P2 installed admission projection contains distinct not_queued/queued/refused/withdrawn/unknown labels. pending-admission-labels. Setup query/DOM projection, not full list gestures.',
74:'P2 null-command Setup shows Do this in the Verse, separate unknown count. setup-no-command.',
75:'P2 same scoped comments check as row6:1 PATCH, differing GET settles, toggle enabled, journal empty. comments-not-applied.',
}
for i in range(19,37): notes[i]='P2 recipe Setup summary rendered; this individual step→action→save chain not exercised. S/F/D attribution at left remains scoped; CP09 gap.'
lines=[];index=-1;before=[];after=[];n=0
for line in source.read_text().splitlines():
 if line.startswith('|'):
  cells=[c.strip() for c in line.strip().strip('|').split('|')]
  sep=set(''.join(cells))<=set('-: ')
  if sep:line+=' --- |'
  else:
   index+=1
   header=index in [0,18,37,70]
   note='iPhone installed evidence / remaining gap' if header else notes[index]
   line+=' '+note+' |'
   if not header:
    n+=1;before.append(cells);after.append([c.strip() for c in line.strip().strip('|').split('|')][:-1])
 lines.append(line)
assert before==after and n==72,(n,index)
text='\n'.join(lines)+'\n'
text=text.replace('iPhone review remains pending.', 'The separate iPhone column below records the partial review on ac94b2eb; the system-prompt checkpoint prevents a final round verdict.')
text=text.replace('The Installed column names the A16 fixture subset;', 'The original Installed column names the A16 fixture subset (its pending wording is historical);')
text+='\n## iPhone review checkpoint — 26 October 2026\n\nIndependent iMac review of exact `ac94b2ebbb88e879a5bf508e0aac6e415204a1ff`, delta `755fc050`. The 72 iPhone cells cover 49 settings, 18 setup mappings and 5 carry rows, retaining every original Android attribution cell. P2 means native input/installed rendering over isolated fixtures; setup navigation, scaffold and synthetic response injection remain I. Scaffold fixes restore the omitted phone marker, wrappers and keyboard-aware height; these are not full-runtime proof. No OS text-size setting changed. Full-app source was separately built and installed, but a system credential prompt interrupted the Reader command tap before editor entry. Ordinary ZIP3cb50089 is built, not yet restored. No final round-parity or owner acceptance.\n\nSee [iMac checkpoint](../imac/cp0607-ac94b2eb-review.md), [checkpoint receipt](../imac/cp0607-ac94b2eb-evidence/ios-install-checkpoint.json), and [table integrity](../imac/cp0607-ac94b2eb-evidence/proof-table-integrity.json). CP0607-IOS-PROOF-01 carries the full-app Reader/Hub/Showcase, edge Back, untested per-field writes and Main projection gaps; CP09-TEXTSCALE-01 remains owner-pending.\n'
target.write_text(text)
(e/'proof-table-integrity.json').write_text(json.dumps({'source':'ac94b2ebbb88e879a5bf508e0aac6e415204a1ff','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'dataRows':n,'settingRows':49,'setupMappings':18,'carryRows':5,'originalAndroidCells':sum(map(len,before)),'allOriginalDataCellsExact':before==after,'tableColumnCounts':[11,5,11,6],'iOSCellsFilled':n},indent=2)+'\n')
print('72 iOS cells; original data cells exact',sum(map(len,before)))
