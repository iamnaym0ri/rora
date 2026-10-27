import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),here=new URL('./',import.meta.url);
const source=readFileSync(new URL('../server/cp09-proof-table.md',root),'utf8');
const canonical=source.split('\n').filter(x=>/^\| \d+ \|/.test(x)).map(x=>x.split('|').slice(1,-1).map(x=>x.trim()));
const previous=JSON.parse(readFileSync(new URL('cp09-settings-evidence/row-map.json',root))).rows;
const aliases={new:'cp09-final-evidence',old:'cp09-settings-evidence',a16:'cp09-a16-evidence',targets:'cp09-targets-evidence',journeys:'cp09-journeys-evidence',cp04:'cp04-installed-evidence',cp05:'cp05-installed-evidence',cp0607:'cp0607-installed-evidence'};
// Each promotion names the actual native sequence. No database/iPhone proof is inferred.
const spec=`
18|P|new:row18-final-*|Member report POST then GET /reports/900008 renders the submitted member and exact reason/details; Back to queue.|Earlier row18-target opened seeded report and is excluded; corrected mapping uses member.id, not Main profile ID.
19|P|new:row19-hub-*,a16:reader-member-report-sent,a16:showcase-member-report-sent|Hub Verse report, fresh newly created target detail and Back; Reader/Showcase member report entry/submission carried.|Hub readback uses synthetic owner authority; no real reports or new moderation permission.
20|P|new:row20-fullhost-*,new:row21-fullhost-fresh|Full-host Reader invite creation, receipt, list and Back.|Shared mechanism; Showcase invocation not repeated. No real invite.
22|P|new:row22-fullhost-*|Rora confirmation, revoke, fresh revoked list and nested Back in full host.|No native fallback confirm used in this sequence.
23|P|new:row23-form,new:row23-receipt,new:row23-back,new:row23-reentry|Member access task, native send, pending receipt and Back/re-entry; truthful approval requirement.|No grant or notification promised. Own pending-list read is not an exposed member API; owner decision/read chain is rows24–27.
50|P|new:row50-*-receipt,new:row50-*-fresh,new:row50-*-back|PNG as image, PDF as pdf, TXT as file; exact type/MIME/name/title and queued admission retained by fresh list GET; native picker and Back.|No clean approval or held-byte release; file is the supported type for TXT, not text-note upload.
51|P|new:row50-*-fresh,new:row142-*,cp05:a16-held-read|Pending uploads retain admission in fresh lists; human review reads Awaiting review, detail and Back/reopen; held read carried.|All rows are synthetic; no approval or byte release.
59|P|new:row59-form,new:row59-sent,new:row59-fresh-target,new:row59-back|Resource report POST then fresh queue/detail renders Source Link and submitted details; Back.|Fixture state only; server authorization/persistence remains its existing attribution.
67|P½|new:row67-*|Studio clean native Back returns to Design. Dirty Back opens guard, Back/Keep retains preview, Discard returns to Design.|CP09-A16-STUDIO-BACK-01 source-fixed and native observed. Full legacy/V1/V2 apply/reset remains unverified.
76|P|new:row76-final-saved,new:row76-runtime-*,new:row76-final-return|Favourite save followed by independent reader/runtime GET after Exit/Enter; editor shows the saved single favourite and returns to panel.|Supersedes previous recipeState-only proof. No real favourite action.
77|P|new:row77-result,new:row77-exit-guard,new:row77-kept,new:row77-discarded,new:row77-reentry,new:row77-final-back|Typed refusal names Note2, keeps draft; Keep/Discard guard, reopen unchanged notes and panel Back. One notes PUT, no resend.|Server G15 remains I; this native proof does not become disposable-DB proof.
78|P|new:row50-*-receipt,new:row50-*-fresh,old:row79-retried|Keyed text/link carry; exact native file upload projection now confirmed for image/pdf/file.|Migration #5 remains release prerequisite; no live writes.
81|P½|new:row81-final-*,old:row81-*|Old unkeyed pending addition cannot safely retry; Check and return to list retain the notice with no POST.|No dismissal/retry control is exposed for this legacy pending operation. Full-host remount remains unverified; component launcher reload reseeds its journal, so it cannot prove that path.
88|P|new:row88-final-*|Stored/held 503, status read not-queued, explicit same-key/body retry, pending receipt, fresh queued list and detail/reopen/Back.|No second resource created and no automatic resend. Migration #5 pending; no held bytes released.
89|P|new:row89-final-*|Admission-state unavailable first response remains uncertain; status read resolves held/not-queued, explicit same operation queues it, fresh queued projection/detail/re-entry agree.|No unsupported state becomes success; migration #5 pending. Unknown-code branches retain prior fixture coverage.
91|P|new:row91-partial-*,new:row91-unknown-*|Partial and unknown placement settlement names what is missing/uncertain, opens the actual created resource; Back/list and fresh detail GET agree, one POST each.|Migration #5 pending; synthetic placement only.
93|P|new:row93-hidden-*,new:row93-kept,new:row93-discarded,new:row93-reentry|404 settlement stays cannot-confirm/no resend; Keep retains fields, discard returns to list with submitted operation still pending, repeated status check remains truthful.|Unknown-code variants retain prior F coverage; migration #5 pending. No claim that inaccessible means success or not committed.
94|P|new:row94-*,targets:reader-100-overview,targets:hub-100-overview,targets:showcase-100-overview|Recipe Overview entry, meaningful current values, fresh summary request and Back; carried three schemes.|Unknown/stale fixtures and capability populations carry source-specific coverage; no live census claimed.
95|P|new:row95-destination,new:row94-back|Reports needing you opens Moderation and returns through the panel.|Empty queue in this component fixture; actual target and decisions have rows28–36 and118.
96|P|journeys:h3-waiting-summary,journeys:h3-pending-request,journeys:h3-final-summary|Carry waiting1 → matching access request → approval/withdrawal → waiting0 fresh summary.|No live request/action. Server live-data prerequisite retained.
97|P|new:row97-destination,new:row108-final-back|Three remaining setup steps open Setup with applicable labels/counts; Back.|Individual step completion proofs remain with their setting rows.
98|P½|new:row98-destination,new:row98-back|Quick create dispatch reaches the runtime task in component fixture.|Wrapper has no complete publisher; actual publisher entry is rows111/133. A component dispatch is not publication proof.
99|P|a16:comments-settled,a16:comments-unconfirmed-visible|Carry comments setting fresh check and truthful uncertain-save recovery.|No new mutation; server B5 D8 proof remains separate.
100|P|new:row100-*,targets:reader-100-insights,targets:hub-100-insights,targets:showcase-100-insights|Insights values from summary.metrics, applicable recipe panels, entry/Back.|No live analytics census; no privilege expansion inferred from fixtures.
101|P|new:row101-history,new:row102-expanded,new:row104-fresh|Window30d, refresh GET, Over time expansion and Back to index.|Read-only fixture serializer; production history availability remains server evidence.
102|P|new:row102-entry,new:row102-expanded,new:row101-history|Hub channel breakdown expands and renders channel counts alongside selected window.|No new analytics collected.
103|P½|new:row103-*|Channel activity command destination and native Back.|Read-only; exact available data only, no channel mutation.
104|P|new:row104-*|Health refresh, stale availability/freshness, Back.|E1/E2 live worker/freshness prerequisites remain open.
105|P|new:row105-detail,new:row104-fresh,new:row107-back|Technical detail expansion retains stale reading/time, return through Health.|E1/E2 unchanged; no production health repair claimed.
106|P|new:row106-*|Authored Activity actor/action/target/time, Refresh and Back.|Storage/audit D proof carried from server, no synthetic event written live.
107|P|new:row107-*|Technical Activity one level down and Back.|No invented authored events.
108|P|new:row108-*|Setup applicable labels/counts, real recipeState GET on Refresh, Back.|Independent server counts/auth remain I where listed.
109|P|new:row109-*,targets:reader-100-about,targets:showcase-100-about|About member, correct description and capability-appropriate actions, Back.|Visitor/custom-role population carries previous installed inventory, not 72 repeated journeys.
110|P½|new:row110-*|Full-host Reader member About shows Verse identity, membership/role and capability list; Back and re-entry retain the projection.|The generic capability label Post in Verse chat appears on Reader. CP09-ABOUT-ACCESS-LABEL-01 is a P3 label/applicability finding for final truth review; no authority change made.
111|P½|new:row111-fixed-*|Reader composer opens from panel; fixed clean native Back returns to panel, dirty Back uses existing Keep/Discard guard.|CP09-A16-READER-COMPOSE-BACK-01 source-fixed. Fixture has no create-work mutation transport, so successful publication remains unverified. Earlier row111-back is the retained failure.
112|P|a16:reader-identity-saved,a16:reader-identity-reopen,targets:reader-100-content-and-identity|Carry native archive display name save and reopened current value.|Runtime server auth/persistence D carried; no repeated write on unchanged code.
113|P|a16:reader-identity-saved,a16:reader-identity-reopen|Carry native archive description save and reopened current value.|iPhone description remains partial; no promotion of independent evidence.
114|P|new:row114-*,new:row77-reentry|Notes PUT succeeds, independent reader/runtime GET after Exit/Enter, reopened textarea matches the exact sent text; Back. Refused path separately verified.|Server G15 remains I; no durable database claim.
115|P½|a16:curator-field-keyboard,a16:curator-mixed-outcome,a16:curator-return|Curator name/bio fields, saved/refused outcomes and panel return carried.|Image approval/bytes and all successful field variants are not certified by the mixed-refusal proof.
116|P|new:row76-*|Favourite IDs saved, independent reader/runtime GET after Exit/Enter, editor reopens same IDs and Back.|Synthetic favourite only; no real social mutation.
117|P|journeys:r4-final-feature-saved,journeys:r4-final-fresh-list,journeys:r4-final-still-featured,journeys:r4-final-panel-back|Carry feature mutation, fresh work list and panel-origin Back.|No new layout changes.
118|P|journeys:r5-mod-target-reason,journeys:r5-mod-confirm,journeys:r5-mod-resolved,journeys:r5-final-resolved-queue|Carry moderator target/reason/decision/fresh resolved queue and Back.|Second-device decision remains unverified, tracked row39; migration #4 pending.
119|P|new:row119-120-*,new:row119-131-back|Room name edited, PATCH, actual rooms GET, editor reopened and Back.|Name typed at old caret is retained exactly in evidence, not rewritten to an intended value.
120|P|new:row119-120-*,new:row119-131-back|Room topic edited, saved and actual fresh rooms projection/reopened editor.|Fixture only.
121|P|new:row121-*|Private room created, actual room POST/GET, fresh private row and Back.|Private flag is creation-time control; no real private room.
122|P|new:row122-final-*|Archive room Rora confirmation, DELETE, actual rooms GET excludes row, Back.|No restore promised; message retention belongs to server D.
123|P|new:row123-129-*,new:row119-131-back|Channel name saved and rooms GET/reopen agrees.|Existing channel path.
124|P|new:row124-126-*|Channel slug on creation, POST exact slug and actual rooms GET/reopen.|Creation-only slug; typed suffix appended to generated slug and evidence records actual value.
125|P|new:row123-129-*,new:row124-126-*|Channel topic create/edit, save and fresh projection.|Fixture only.
126|P|new:row124-126-*|Media channel kind selected at creation, fresh channel projection.|Kind is creation-only, not falsely presented as editable later.
127|P|new:row123-129-*|Owner read policy selected, saved, fresh projection and reopen.|Authority enforcement stays server D; no real access change.
128|P|new:row128-picker,new:row123-129-*|Moderator write policy selected, saved, fresh projection and reopen.|Rora picker/keyboard evidence; no real role change.
129|P|new:row123-129-*|Free posting mode selected, saved, fresh projection and reopen.|Server constraint proof remains separate.
130|P|new:row130-final-*|Channel archive Rora confirmation, DELETE, actual fresh rooms GET removes row, Back.|No restore promised.
131|P|new:row119-131-entry,new:row121-entry,new:row124-126-entry,new:row119-131-back,targets:hub-108-content-and-identity|Focused task landing without auto keyboard, native typing/save and Back; normal OS scaling carried.|200% and installed OS1.08 prior evidence retained, no OS change this turn.
132|P|journeys:h3-waiting-summary,journeys:h3-approved-fresh-reopen,journeys:h3-final-withdrawn-fresh-history,cp04:a16-hub-grants-unavailable|Carry requests, grants, approved/withdrawn history and unavailable state.|Server grant-read unavailable fix already integrated; no new API assumptions.
133|P½|new:row133-*|Showcase new-work destination from panel, native Back/cancel.|Fixture cannot persist new-work upload/publication; no false success claimed.
134|P|a16:showcase-statement-reopen,a16:showcase-statement-return|Carry statement save, fresh editor and return to panel.|Release item14 for existing Verses remains pending.
135|P½|a16:showcase-series-saved,a16:showcase-save-keyboard,a16:showcase-works-panel-return|Existing work editor, keyboard/save and panel return carried.|Not every title/statement/details field has its own native write/reread proof; server D unchanged.
136|P|a16:showcase-series-saved,a16:showcase-works-panel-return|Carry series label mutation/fresh projection and panel return.|No iPhone promotion; item14 pending.
137|P|a16:showcase-featured,a16:showcase-works-panel-return|Carry featured work change and existing wall operations/return.|Item14 pending; ordinary consumers unchanged.
138|P|targets:material-final-created,targets:material-final-fresh-detail,targets:material-final-wall-shelf|Carry Add material, fresh detail, wall shelf and Back.|Item14 pending; synthetic link only.
139|P½|new:row139-*|Share wall command invokes the existing operation; missing fixture link response gives Could not create a wall link; Back returns to panel.|Fixture lacks the audience link-creation transport, so no share destination opened and none was sent. Successful share/OS handoff remains unverified.
140|P½|a16:showcase-member-report-sent,cp04:a16-report-detail,cp05:a16-final-report-restored|Showcase member report plus shared moderation chain carried.|New Showcase target readback/cross-tier whole journey not independently repeated; no second device.
141|P|a16:showcase-works-panel-return,journeys:r4-final-panel-back|Reader/Showcase panel-origin Back and labels carried unchanged.|No layout redesign or new Main adapter.
142|P|new:row142-*|Human-stage upload reports Awaiting review, fresh pending shelf retains it, Back/re-entry.|No automatic approval/release of held media.
`;
const specs=Object.fromEntries(spec.trim().split('\n').map(line=>{const[n,grade,patterns,observed,pending]=line.split('|');return [n,{grade,patterns,observed,pending}]}));
const data=canonical.map(r=>{
 const n=+r[0],m=specs[n],old=previous.find(x=>x.n===n);if(!m){assert.ok(old);return old;}
 const captures=[];for(const item of m.patterns.split(',')){const [alias,pat]=item.split(':'),folder=aliases[alias];const re=new RegExp('^'+pat.replaceAll('*','.*')+'\\.png$');for(const file of readdirSync(new URL(folder+'/',root)).filter(f=>re.test(f)))captures.push(folder+'/'+file);}
 assert.ok(captures.length,'No capture row'+n);
 const a16=m.grade,iphone=r[13],auth=r[7],persist=r[8];
 const serverOkay=['D','N/A'].includes(auth)&&['D','N/A'].includes(persist);
 const ft=!serverOkay?(old?.ft||r[14]):a16==='P'?'met':r[14]==='met'?'met':'part';
 return {n,family:r[1],setting:r[2],a16,iphone,ft,up:a16==='P'?'met':r[15]==='met'?'met':'part',db:a16==='P'&&iphone==='P'?'both':a16.startsWith('P')||iphone.startsWith('P')?'½':'—',live:r[17]||'—',server:r[18],auth,persist,observed:m.observed,pending:m.pending,captures:[...new Set(captures)],baseline:{a16:old?.a16||r[12],ft:old?.ft||r[14],up:old?.up||r[15],db:old?.db||r[16]}};
});
assert.equal(data.length,142);assert.equal(new Set(data.map(r=>r.n)).size,142);
const count=(items,k)=>Object.fromEntries([...new Set(items.map(x=>x[k]))].map(v=>[v,items.filter(x=>x[k]===v).length]));
const counts=Object.fromEntries(['CP-04','CP-05','CP-06/07','all'].map(f=>{const rows=data.filter(x=>f==='all'||x.family===f);return [f,{rows:rows.length,a16:count(rows,'a16'),FT:count(rows,'ft'),UP:count(rows,'up'),DB:count(rows,'db')}]}));
writeFileSync(new URL('row-map.json',here),JSON.stringify({base:'ce76bc7f',product:'a734c95dc',server:'5f938b1e',rows:data,counts},null,2)+'\n');
let out='# CP-09 A16 numbered device column — rows 1–142\n\n27 October 2026. Base ce76bc7f; product a734c95dc. [Report](cp09-final.md). Canonical declaration → capability → destination → request → authorization → persistence → fresh read → receipt → Back links remain in the unchanged [server table](../server/cp09-proof-table.md). This column supplements those links with installed isolated-fixture native evidence, not live writes or owner acceptance.\n\nP means the named client path was observed natively; P½ means the listed portion only; — means no native chain. It is not a complete all-tier/platform certificate. D/I server and independent iPhone attributions are unchanged. FT retains source/in-memory gaps; UP rendered does not certify TalkBack or owner comprehension. DB both requires P on both existing columns. Second device, TalkBack and real accounts remain UNVERIFIED.\n\n';
out+='| Family | Rows | A16 P / P½ / — | FT met / part / — | UP met / part / — | DB both / ½ / — |\n|---|---:|---|---|---|---|\n';
for(const[f,c]of Object.entries(counts))out+=`| ${f} | ${c.rows} | ${['P','P½','—'].map(k=>c.a16[k]||0).join(' / ')} | ${['met','part','—'].map(k=>c.FT[k]||0).join(' / ')} | ${['met','part','—'].map(k=>c.UP[k]||0).join(' / ')} | ${['both','½','—'].map(k=>c.DB[k]||0).join(' / ')} |\n`;
out+='\n| # | Setting / canonical IDs | A16 | iPhone carried | FT / UP / DB | Live prerequisite | Observation and remaining path | Evidence |\n|---|---|---|---|---|---|---|---|\n';
for(const r of data)out+=`| ${r.n} | ${r.setting} | ${r.a16} | ${r.iphone} | ${r.ft} / ${r.up} / ${r.db} | ${r.live} | ${r.observed} **Limit:** ${r.pending} | [row ${r.n}](#row-${r.n}) |\n`;
out+='\n## Capture sets\n\nNew captures pair native PNGs with read-only request/state JSON. Earlier captures retain original source and limitations. Raw failed attempts are retained separately and never counted as passes.\n';
for(const r of data){out+=`\n### Row ${r.n}\n\n`+r.captures.map(p=>`[${p.split('/').at(-1)}](${p})${existsSync(new URL(p.replace(/png$/,'json'),root))?` ([state](${p.replace(/png$/,'json')}))`:''}`).join(' · ')+'\n';}
writeFileSync(new URL('cp09-final-a16-table.md',root),out);process.stdout.write(JSON.stringify(counts,null,2)+'\n');
