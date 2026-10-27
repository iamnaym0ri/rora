import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url), here=new URL('./',import.meta.url);
const source=readFileSync(new URL('../server/cp09-proof-table.md',root),'utf8');
const rows=source.split('\n').filter(x=>/^\| \d+ \|/.test(x)).map(x=>x.split('|').slice(1,-1).map(x=>x.trim())).filter(r=>+r[0]<=93);
// P means the named client chain in the isolated native fixture, never a live write.
// A row may retain server/release gaps even when its client phone chain is P.
const spec=`
1|P|new:row01-*|Search, refresh, member detail and Back; fresh member-list GET.|None within this client chain.
2|P|cp04:a16-member-detail|Carry accepted member context native observation.|No new path; unchanged product.
3|P|new:row04-06-fresh|Role list and reopen reflect stored role IDs.|None within this client chain.
4|P|new:row04-06-*|Create Sweep readers, one PUT, new GET and reopen with stable ID.|Production migration #2 remains pending.
5|P|cp04:a16-role-keyboard-fixed|Carry rename/save native observation and stable identity fixture tests.|No new path; unchanged product.
6|P|new:row04-06-*|Grouped Access permission changed; exact native saved capability is verse.access.manage.|Not a repeat of every permission or custom-role permutation.
7|P|new:row04-06-*,new:row86-*,cp05:a16-role-refusal-visible|Success and 400/409 refusals; retained draft, no automatic resend.|Migration #2 pending; runtime server authorization is carried D.
8|P½|new:row86-conflict-*,cp04:a16-role-revision-conflict|Synthetic stale revision refused and draft kept.|Concurrent second-device edit UNVERIFIED; no second device in this fixture.
9|P|cp04:a16-role-removal|Carry role removal observation and fresh role projection.|Migration #2 pending.
10|P|new:row10-*,a16:custom-role-assigned,a16:custom-role-reopen|Built-in Moderator assignment plus carried custom-role assignment/reopen.|No real role action.
11|P|new:row11-*,a16:timeout-review,a16:timeout-saved|Moderator timeout duration/note changed, confirmed, fresh read and Back.|Peer/higher restriction carried from moderator-peer.
12|P|a16:timeout-ended|Carry timeout ending and fresh member state.|No new path; unchanged product.
13|P|new:row13-*|Remove member; fresh list shows left; Back/re-entry.|Fixture only.
14|P|new:row14-*|Ban; fresh list shows banned; Back/re-entry.|Fixture only; this is numbered row14, not release item14.
15|P|new:row15-*|Unban; fresh list returns active; Back/re-entry.|Fixture only.
16|P|cp04:a16-note-save-keyboard,cp04:a16-owner-history|Carry owner-only note save/history.|Owner-only authorization remains server D, not proven by native mock.
17|P|new:row17-*|First two history events, older third/end, Back and fresh first page.|Truthful three-record window; no claim of full live history.
18|P½|new:row18-form,new:row18-receipt,new:row18-fresh-queue,new:row18-back|Member report POST, receipt, new reports GET and Back.|Fullhost fixture omits target_summary for the new row; rendered target reread pending.
19|P½|a16:reader-member-report-entry,a16:reader-member-report-sent,a16:showcase-member-report-sent|Carry Reader archive and Showcase wall member report submission.|Hub Verse target/re-entry and cross-tier variants remain unobserved.
20|P½|new:row20-22-entry,new:row20-receipt,new:row21-fresh,new:row20-22-back,cp04:a16-hub-invite-created|Reader create/list/Back plus carried Hub creation.|Showcase/fullhost sheet not observed; existing Reader item14 release step pending.
21|P|new:row21-fresh,new:row22-fresh,new:row20-22-back|Fresh active links before/after revoke; nested Back.|Shared list mechanism; no real invites.
22|P½|new:row22-*,new:row20-22-back,cp04:a16-invite-revoked|DELETE, truthful receipt and fresh revoked list.|CP04 wrapper used native fallback confirm, not production Rora sheet; fullhost confirmation pending.
23|—|new:row23-fixture-path-unavailable|Attempted installed Hub member destination; no send performed. LG-C-members-13 receipt source-fixed by b2ebe9bcf; actual component behaviour 4/4, negative control 2/4.|Fixture active-channel projection disagrees with rooms policy; native request/receipt/Back/fresh unverified. No notification/grant promise remains in corrected copy; native observation still pending.
24|P|journeys:h3-waiting-summary,journeys:h3-pending-request,journeys:h3-approved-fresh-reopen,cp04:a16-hub-grants-unavailable|Carry waiting/request/grant reads, unavailable distinct from empty.|No new path; unchanged product.
25|P|journeys:h3-approve-confirm,journeys:h3-approved,journeys:h3-approved-fresh-reopen|Carry approval -> grant -> fresh re-entry chain.|No live access changes.
26|P|new:row26-*|Decline -> denied request retained/no grant -> fresh re-entry -> Back.|Fixture only.
27|P|journeys:h3-withdraw-confirm,journeys:h3-withdrawn,journeys:h3-final-withdrawn-fresh-history,journeys:h3-final-summary|Carry withdrawal -> fresh no-active-grant + approved request history.|No live access changes.
28|P|new:row28-*,new:row30-fresh,new:row31-fresh,new:row33-fresh|Status filters, older pages, fresh queue and Back.|Shared queue mechanism; all recipe/tier combinations not repeated.
29|P|cp04:a16-report-detail,journeys:r5-mod-target-reason|Carry target and reason native observations.|No new path; unchanged product.
30|P|new:row30-*|Reviewing decision, receipt, filtered fresh read and Back.|Fixture only.
31|P|new:row31-*|Escalate, receipt, filtered fresh read and Back.|Fixture only.
32|P|journeys:r5-mod-confirm,journeys:r5-mod-resolved,journeys:r5-open-queue-fresh,journeys:r5-final-resolved-queue|Carry actual moderator resolution and truthful queue/readback; owner observation also carried.|Migration #4 pending; second-device conflict separate/unverified.
33|P|new:row33-*|Dismiss, receipt, filtered fresh read and Back.|Migration #4 pending.
34|P|journeys:r5-mod-resolved,journeys:r5-final-resolved-queue,new:row39-fresh|Decision note retained in fresh report data/detail.|Migration #4 pending.
35|P|cp04:a16-report-remove-confirm,cp04:a16-report-restored|Carry report resource removal action and target read.|Server removal/bytes proof carried, no real moderation.
36|P|cp05:a16-final-report-restored|Carry report resource restore; unchanged product.|Server authorization/persistence carried D.
37|P|journeys:h2-final-policy-saved,journeys:h2-final-restricted-policy,journeys:h2-restricted-fresh|Carry same edited channel name/policy in fresh restricted list and Back.|No new path; unchanged product.
38|P|new:row38-*|Lost member and role saves, Check current state, fresh saved values and Back to roster; one mutation each, no resend.|Isolated fixture recovery; real-account pending actions untouched.
39|P½|new:row39-auto-checked,new:row39-fresh,new:row39-back|Lost decision auto-reconciled by fresh report GET; one PATCH, no resend.|Explicit retry branch and second-device decision conflict unobserved; migration #4 pending.
40|P|cp04:a16-dirty-back-final,cp04:a16-dirty-recheck,new:row86-conflict-back|Carry Keep/Discard; new refusal preserves dirty draft on Back.|Not real-account drafts.
41|P|new:row41-*|Member shelf -> detail -> Back, no management controls.|Fixture authority only; server read rules carried D.
42|P|new:row42-*,cp0607:a16-resource-page2-return|Page2 item61, description search item62, Back; carried quiet-refresh anchor proof.|Not 50-item truncation; source unchanged.
43|P|new:row43-*|Type/visibility filtered request, detail and Back.|Read-only; database filter proof remains as attributed in server table.
44|P|new:row44-*|Archived filter -> archived detail -> Back/fresh read.|Read-only.
45|P|new:row42-fresh,new:row52-53-fresh|Fresh resource detail after search and edit, nested Back.|Read-only detail chain; server authorization carried D.
46|P½|new:row46-*|Local fixture link opens bundled SVG; native Back returns to detail; fresh detail reopen and Back.|Different-origin external browser handoff/return unverified; only the isolated asset URL was opened.
47|P½|new:row47-*|Stored fixture file detail -> access GET -> Back/fresh detail.|Data URL does not open a viewer; fixture lacks storage projection. Private signed-byte viewer/return remains unverified, not a product failure attribution.
48|P|a16:resource-link-created,a16:resource-edit-saved|Carry native link creation with subsequent fresh detail/edit read.|No real external content created.
49|P|cp05:a16-resource-saved,new:row79-retried,new:row79-fresh|Carry text creation and new keyed retry/fresh detail.|Fixture persistence only.
50|P½|new:row50-*-receipt,new:row50-*-fresh,new:row50-*-back|Native synthetic PNG/PDF/TXT selection -> POST -> pending receipt -> Back/list GET.|Canned resource response is image/Moodboard for all three types; exact typed resource/admission projection still unverified. No clean approval/byte release tested.
51|P½|new:row50-image-fresh,cp05:a16-held-first,cp05:a16-held-read,cp05:a16-held-requeued|Pending shelf and held/requeue observations carried.|New fixture pendingMine omits admission projection; all review-state readbacks not proven here.
52|P|new:row52-53-*,a16:resource-edit-saved|Description and public visibility save/fresh detail; title edit carried.|Confirmed in fixture after fresh request.
53|P|new:row52-53-*,new:row53-final-*|Members -> public saved/fresh; public -> members refused, draft retained.|No live byte-access claim; server negative proof carried D.
54|P½|new:row54-*|Managed fixture hero excluded from generic shelf.|Direct-route/bytes negatives belong to carried D; owning-feature end-to-end replacement approval not observed.
55|P|a16:resource-attached,a16:resource-detached|Carry native attach/detach with fresh placement reads.|Full client mechanism observed, database proof carried.
56|P|cp05:a16-resource-archived,new:row82-archive-*|Archive and lost-reply check -> fresh archived state -> Back.|Bytes are not purged by this fixture observation.
57|P|a16:resource-restored,new:row82-restore-*|Restore and lost-reply check -> fresh active state -> Back.|Fixture only.
58|P|cp05:a16-resource-removed,new:row82-remove-*|Remove and lost-reply check -> fresh deleted state -> Back.|Byte purge/retention remains server D, not native proof.
59|P½|new:row59-*|Resource report POST -> receipt -> fresh queue -> Back.|New report target_summary missing in fixture, exact target rendering on reread pending.
60|P|new:row60-*|Compatible list/preview, real two-item count; both mode previews.|G13 in-memory authorization stays I; no new D claim.
61|P|new:row61-*|Both import modes: two resources, 2/0 placements; fresh detail/shelf, Back.|G13 persistence/auth I remains; no duplicate server proof promoted.
62|P|new:row62-*,fixes:setup-final-back|Reader Add reference -> link POST -> saved resource -> Back -> fresh detail/placement -> Back.|Synthetic local URL only; no real reference added.
63|P|targets:material-final-created,targets:material-final-fresh-detail,targets:material-final-wall-shelf|Carry full Showcase material add/fresh placement/shelf/Back.|No new path; unchanged product.
64|P|new:row64-*,images:checking-*,images:review-*|Hero/background native synthetic replacement, being-checked result, fresh slot read and Back.|Approval and live image bytes intentionally not exercised; current image remains.
65|P|new:row65-*|Native search image replacement, pending result, fresh slot read and Back.|Same controlled approval limit as row64.
66|P|new:row66-*|Position existing hero -> PATCH -> reopen/fresh value -> Back.|Other axis/background use same contract; no Main visual change.
67|P½|new:row67-*|Design -> Open Design Studio -> bootstrap -> real preview; hardware Back returns to recipe root.|Complete legacy/V1/V2 save/reset/fresh round-trips unverified. CP09-A16-STUDIO-BACK-01 proposed finding: panel-origin Back returned to recipe root. Navigation/freeze impact needs coordinator placement; no rewrite in this sweep.
68|P½|new:row68-*|Bound Reader Design page exposes Studio and withdraws legacy Customize, followed by Back.|Unbound legacy save/reset/fresh read unverified; current fullhost is bound and does not expose that control.
69|P|new:row69-destination,new:row70-final-*|Add-on list before/after attach/detach, fresh list and Back.|G14 list auth remains I; all section/tier placements not repeated.
70|P|new:row70-final-*,a16:addon-connected,a16:addon-pause-settled,a16:addon-resumed|Attach/detach new proof plus carried pause/resume, fresh services GET.|Fixture only; no real hosted tool activated.
71|P|cp04:a16-dirty-back-final,cp04:a16-dirty-recheck,new:row79-back|Dirty Back, Keep/Discard and pending-change guard carried.|No real drafts touched.
72|P|a16:verse-archived|Carry archive receipt and fresh archived list.|Client half only; live release pending.
73|P|a16:verse-restored,new:row84-fresh|Carry ordinary Restore plus new uncertain recovery fresh list.|Client half only.
74|P|targets:leave4-receipt,targets:leave4-main,targets:leave4-library,targets:leave4-persona-restored|Carry actual fixture Leave -> Main removal -> Library/rejoin same persona.|No real membership change; separate lost-response path row85.
75|P|cp04:a16-dirty-back-final,cp04:a16-dirty-recheck|Carry Exit/dirty guard observation.|Native wrapper/fullhost distinctions retained in original reports.
76|P½|new:row76-*,a16:curator-mixed-outcome|Remove first favourite -> PATCH profile + PUT ordered favourite IDs -> receipt and reopened editor; Back. Mixed refusal carried.|Fresh recipeState GET occurred, but no post-save reader/runtime GET; saved favourites after an independent runtime read remain unverified. No real favourites.
77|P½|a16:reader-note-refused|Carry Note2 refusal, nothing saved and draft retained.|G15 remains I; no production note writes; complete full-host re-entry not newly observed.
78|P½|new:row79-retried,new:row50-image-receipt,a16:resource-link-created|Keyed text/link/native-upload requests and truthful receipts.|Exact returned upload type/admission projection remains fixture gap; migration #5 pending.
79|P|new:row79-*|Missing initial create -> status not_found -> explicit same-key/body retry -> fresh detail -> Back.|Migration #5 pending; no blind resend.
80|P|new:row80-90-*,cp0607:a16-stored-draft-scoped|Stored upload -> Back -> continue saved text; prior task receipt cleared.|File bytes intentionally not retained; no re-upload claim.
81|P½|new:row81-*|Old unkeyed pending change checked, cannot safely retry/no POST.|Pending-draft dismissal/re-entry remains unobserved; old action is not recreated.
82|P|new:row82-*|Lost archive/remove/restore -> status read -> settled current state -> Back, one mutation each.|No resends; byte proof carried D only.
83|P|new:row83-*|Lost visual upload -> Check image update -> current Checking state, existing image retained -> fresh slot reopen -> Back.|No upload resend or clean approval/byte release; scoped pending-state confirmation only.
84|P|new:row84-*|Lost Restore -> check missing from list -> explicit same change -> active confirmed -> fresh Back/reopen.|Absence alone is not accepted as success.
85|P½|new:row85-*|Lost Leave -> explicit same-body retry -> already-left receipt -> Back.|Wrapper cannot prove Main/fresh membership after uncertain path; ordinary fullhost Leave row74 carried.
86|P|new:row86-*,cp05:a16-role-refusal-visible|400 carried; 409 in-use/revision notices at action, draft retained, no auto-resend.|Native 200% earlier evidence carried; no OS size change this turn.
87|P|cp05:a16-final-report-no-note,cp05:a16-final-report-restored|Carry finalized action-only report: optional note absent, prior decision kept.|Migration #4 pending.
88|P½|cp05:a16-held-first,cp05:a16-held-read,cp05:a16-held-requeued|Carry stored/held 503 -> status -> explicit requeue observation.|Other failure variants remain F; migration #5 pending, no held bytes released.
89|P½|cp0607:a16-admission-visible|Carry native unknown admission state presentation.|Full admission-unavailable recovery/re-entry variant not newly observed; migration #5 pending.
90|P|new:row90-*,new:row80-90-*|Stored upload no File -> check -> open saved resource -> fresh detail -> Back/continue draft.|No retained file bytes or resend.
91|P½|new:row91-*,cp05:a16-partial-placement|Partial/unknown placement states distinguish applied/not-applied/unknown.|Static settlement resource ID differs from created mock item; fresh resource detail unresolved. Migration #5 pending.
92|P|cp05:a16-access-refused,cp05:a16-refused-draft|Carry 403 settlement unknown, list refresh, no resend, draft kept.|Migration #5 pending.
93|P½|new:row93-*|404 settlement -> cannot confirm -> list refresh/no resend.|Back reaches dirty guard; full resumed-draft path unobserved. Unknown-code variants remain F; migration #5 pending.
`;
const aliases={new:'cp09-settings-evidence',cp04:'cp04-installed-evidence',cp05:'cp05-installed-evidence',cp0607:'cp0607-installed-evidence',a16:'cp09-a16-evidence',targets:'cp09-targets-evidence',journeys:'cp09-journeys-evidence',images:'cp09-images-evidence',fixes:'cp09-fixes-evidence'};
const map=Object.fromEntries(spec.trim().split('\n').map(line=>{const [n,grade,patterns,observed,pending]=line.split('|');return [n,{grade,patterns,observed,pending}]}));
const partialFT=new Set([18,19,22,23,39,46,47,50,51,54,59,67,68,76,77,78,81,85,88,89,91,93]);
const excluded=new Set(['attempt-row21-no-back.png','row70-detached-fresh.png','row76-back.png']);
const data=rows.map(r=>{const n=+r[0],m=map[n];assert.ok(m,`row ${n}`);const captures=[];
 for(const item of m.patterns.split(',')){const [alias,pat]=item.split(':'),folder=aliases[alias];const match=new RegExp('^'+pat.replaceAll('*','.*')+'\\.png$');for(const name of readdirSync(new URL(folder+'/',root)).filter(name=>match.test(name)))captures.push(folder+'/'+name);}
 if(!captures.length)throw Error(`No capture for row ${n}`);
 const auth=r[7],persist=r[8],serverOkay=['D','N/A'].includes(auth)&&['D','N/A'].includes(persist);
 const ft=!serverOkay?'—':r[14]==='met'?'met':partialFT.has(n)?'part':m.grade==='P'?'met':r[14];
 const up=[23,46,47,67,68].includes(n)?'part':r[15]==='met'||m.grade==='P'?'met':'part';
 const db=m.grade==='P'&&r[13]==='P'?'both':m.grade.startsWith('P')||r[13].startsWith('P')?'½':'—';
 return {n,family:r[1],setting:r[2],a16:m.grade,iphone:r[13],ft,up,db,live:r[17]||'—',server:r[18],auth,persist,observed:m.observed,pending:m.pending,captures:[...new Set(captures)].filter(p=>!excluded.has(p.split('/').at(-1))),baseline:{a16:r[12],ft:r[14],up:r[15],db:r[16]}};
});
assert.equal(data.length,93);
const count=(items,field)=>Object.fromEntries([...new Set(items.map(x=>x[field]))].map(k=>[k,items.filter(x=>x[field]===k).length]));
const counts={};for(const family of ['CP-04','CP-05','all']){const items=data.filter(x=>family==='all'||x.family===family);counts[family]={rows:items.length,a16:count(items,'a16'),FT:count(items,'ft'),UP:count(items,'up'),DB:count(items,'db'),before:{FT:count(items.map(x=>x.baseline),'ft'),UP:count(items.map(x=>x.baseline),'up'),DB:count(items.map(x=>x.baseline),'db')}};}
writeFileSync(new URL('row-map.json',here),JSON.stringify({source:'server/cp09-proof-table.md at base 3e5fa665',rows:data,counts},null,2)+'\n');
let out='# CP-09 A16 numbered device column — rows 1–93\n\n27 October 2026. CP-04 + CP-05 only; rows94–142 are outside this chunk. Base3e5fa665; device fixtures retain product741bef2a/src f67be442. Final product b2ebe9bcf/src f47487de changes only the row23 pending receipt copy, tested as a component and installed in the restored ordinary build; its native flow remains unverified. Corrected FINAL server5f938b1e and independent iPhone columns are carried exactly from [server table](../server/cp09-proof-table.md). [Scope, fixture limits and receipt](cp09-settings.md).\n\nP = complete named client fixture path observed natively; P½ = partial, with pending path named; — = no qualifying native chain. These are installed **isolated fixtures**, not production or owner acceptance. Auth/persistence D/I and release prerequisites are not upgraded by phone observations. Declaration/tier/source/request contracts remain the server table’s exact columns. New P paths bind destination → native input/request → fixture state → fresh GET → receipt → Back/re-entry; server authorization and durable persistence remain separately attributed. Read-only paths have no write.\n\nFT/UP/DB follow the server key; FT retains I-only gaps and named incomplete chains. DB both requires P on both phones, not P½. UP met means rendered, not an owner comprehension, contrast, TalkBack or full-host certification. The component host’s typography/safe-area styling is not a new presentation approval. Existing presentation findings remain. E1/E2 concern rows104–105 and are outside this 93-row count. Migration #2/#4/#5 and release item14 remain pending where listed.\n\n';
out+='| Family | Rows | A16 P / P½ / — | FT met / part / — | UP met / part / — | DB both / ½ / — |\n|---|---:|---|---|---|---|\n';
for(const [f,c] of Object.entries(counts))out+=`| ${f} | ${c.rows} | ${['P','P½','—'].map(k=>c.a16[k]||0).join(' / ')} | ${['met','part','—'].map(k=>c.FT[k]||0).join(' / ')} | ${['met','part','—'].map(k=>c.UP[k]||0).join(' / ')} | ${['both','½','—'].map(k=>c.DB[k]||0).join(' / ')} |\n`;
out+='\n| # | Setting / canonical IDs | A16 | iPhone carried | FT / UP / DB | Live prerequisite | Observation and pending path | Capture set |\n|---|---|---|---|---|---|---|---|\n';
for(const r of data)out+=`| ${r.n} | ${r.setting} | ${r.a16} | ${r.iphone} | ${r.ft} / ${r.up} / ${r.db} | ${r.live} | ${r.observed} **Limit:** ${r.pending} | [row ${r.n}](#row-${r.n}) |\n`;
out+='\n## Capture sets\n\nEach native PNG links to its contemporaneous read-only JSON/request snapshot when present. A capture filename is not itself a pass. Reports identify failed or superseded attempts. Older sets carry only unchanged product behaviour and their original limits.\n';
for(const r of data){out+=`\n### Row ${r.n}\n\n`;out+=r.captures.map(p=>`[${p.split('/').at(-1)}](${p})${existsSync(new URL(p.replace(/png$/,'json'),root))?` ([request/state](${p.replace(/png$/,'json')}))`:''}`).join(' · ')+'\n';}
writeFileSync(new URL('cp09-settings-a16-table.md',root),out);
process.stdout.write(JSON.stringify(counts,null,2)+'\n');
