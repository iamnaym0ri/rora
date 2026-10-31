import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const root=new URL('../../',import.meta.url);
const source='77b3c22183a1df42cfa355ecf2a66a5f7cb544f3';
const serverSource='8a34c002ff2d2b73d9966b2699209c658143569e';
const iosSource='e0e0fc47f18579757a72ff34a499e7cacd3639ec';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const external=(role,commit)=>JSON.parse(git('show',`${commit}:docs/reports/platform-sweep-2026-10/${role}/findings.json`));
const server=external('server',serverSource),ios=external('imac',iosSource);
const existing=JSON.parse(readFileSync(new URL('findings.json',root),'utf8')).filter(f=>Number(f.id.split('-').at(-1))<414);
const f=(n,area,surface,title,severity,status,supersedes,evidence,proposed_fix,owner_decision_needed=false)=>({id:`PS-${area}-${surface.toUpperCase()}-${n}`,workstream:area==='STORE'?'C':area==='SEC'||area==='MON'?'A':'B',surface,title,criterion:`PLATFORM-SWEEP revision1 legacy reconciliation; ${area==='STORE'?'Google Play policy pin2026-10-28':area==='SEC'||area==='MON'?'OWASP MASVS v2.1.0 / ASVS5.0.0 applicability':'WCAG2.2 and Material conventions audit pin2026-10-28'}`,severity,evidence,status,supersedes,proposed_fix,owner_decision_needed});
const added=[
 f(414,'UX','android','F-WA7a own-read refresh fix exists; a new-message badge/push transition remains unverified','P2','fixed-unverified',['F-WA7a'],[
 `src/main/messages/useMessagesUnread.js:17,87 and MessagesSection.jsx:1553 @${source}: own-read announcement refreshes authoritative unread-summary. Historical C6 fix8ca9fb88 is recorded in docs/reports/phase8b-product-readiness-android-2026-10-05.md:443`,
 'evidence/final-checks/read-badge-sample.json: installed account30/thread2 native open -> POST read200 -> GET unread-summary200/direct0/lookInto0; dock has no badge. Already-read thread; no incoming message or read-mark transition',
 '44/44 focused badge/push/helper tests pass. push-device-state.json: notification permission granted, app-op default allow, zero active Rora notifications while app backgrounded. No raw notifications/tokens saved',
 'No fresh background notification was generated; current sample does not prove delivery latency or close the original lag under its trigger'
 ],'Carry the existing implementation. Close only with a coordinated new-message/read/background delivery receipt using30/28 or an isolated end-to-end fixture; no extra sender action during this checkpoint.'),
 f(415,'UX','android','Reader About access-label correction is source-reviewed; full setting inventory is outside the narrowed sweep','P3','fixed-unverified',['CP09-ABOUT-ACCESS-LABEL-01'],[
 `src/commands/commandInformation.js:6 @${source} maps the existing Reader capability to Comment on Reader works; shared descriptors/authority unchanged`,
 'docs/reports/verse-batch6/stage2/android/client-candidate.md:23 and client-candidate-proof.md:15 carry role-derived component checks and A16 reader-about-label fixture',
 `Independent source review docs/reports/verse-batch6/stage2/imac/client-review-411d40c7.md at${iosSource} confirms the label fix and explicitly does not upgrade whole setting110`,
 'No fresh ordinary-phone label observation in this sweep. Old assertion that the generic label is still current is superseded; no new per-setting work required'
 ],'Carry the narrow label implementation/review. Retain physical ordinary-runtime limit separately; do not reopen the removed142-row/per-setting audit.'),
 f(416,'UX','web','Legacy predefined-cover GIF path was retired; the old network closure is not newly reproduced','P3','fixed-unverified',['R-005'],[
 `src/main/utils/verseVisuals.js:1-58 @${source} no longer imports the four predefined cover GIFs; fallback hero/background/browse URLs are null, using server Verse metadata instead`,
 'Old recon R-005 targeted API-prefixed bundled tech/car/anime/grunge GIF requests. Its exact fallback path no longer exists; current Overview entry evidence does not prove every media request',
 'Checkpoint6 Overview/Owned/Reader navigation observed; no current four-GIF network replay or blind hostname replacement'
 ],'Treat the old bundled-GIF path as retired in source. Preserve the remaining no-blocked-media observation limit; do not reintroduce stand-in heroes or expand this into a redesign.'),
 f(417,'SEC','android','Legacy native deep-link and packaging closure remains partial','P2','fixed-unverified',['R-020'],[
 'evidence/asset-links.json, apk-manifest.txt, source-audit.json and security-tests.tap: current association files, exported-link validation and native URL boundaries exist;50 isolated/config checks passed in checkpoint1',
 'The original blanket claim that no App Links/Universal Links exist is obsolete. This sweep did not prove physical cold app-link opening or the old web main-chunk size condition',
 'Emulator offline fallback is observed, not an offline web cache. New PWA/offline features remain outside this batch'
 ],'Carry current association/intent implementation and bounded tests. Retain device handoff and legacy bundle-size limits for triage; do not add a PWA as audit work.'),
 f(418,'SEC','android','Native system-browser PKCE exists; fresh provider completion is not proven on preserved phones','P2','fixed-unverified',['R-021'],[
 'Checkpoint1 source audit and50 native boundary/config tests trace system-browser PKCE and checked native return; current product is ccee4b3f, not the September embedded-web-only flow',
 'Fresh Google/Discord completion from signed-out cold state was not run on account30/28 because logout/account switching is prohibited. Authenticated web is explicitly skipped by owner directive182',
 'No credentials held/exported, phone cookies copied or owner sessions revoked'
 ],'Carry implemented native flow. Use an owner-provisioned isolated login session for final provider completion if triaged; preserve current phone accounts.'),
 f(419,'STORE','store','Dedicated deletion page exists; Play Console deletion-URL acceptance is unknown','P2','open',['R-018'],[
 'evidence/store/public-pages.txt: live /delete-account renders a dedicated request path; in-app confirmation was reached/cancelled on A16. The old missing-web-page assertion is obsolete',
 'R-018 exact closure is Play Console Data safety deletion URL accepted. UNKNOWN (owner supplies); no Console access or submission performed',
 `Actual purge completion is separate server PS-DEL-API-008 at${serverSource}; reaching either UI does not establish account deletion completion`
 ],'Owner supplies the Console deletion-URL acceptance receipt. Final Data safety form and D1 purge completion must agree; do not submit destructive phone deletion.',true),
 f(420,'MON','android','Native crash-vitals and versioned client-error intake closure is unverified','P2','open',['R-023'],[
 'AAB bounded SDK scan found FCM/Installations and no exact Crashlytics markers; no Sentry/Crashlytics source integration was identified. This is bounded source/artifact evidence, not absence of all OS crash telemetry',
 'R-023 requires a crash visible in Play vitals/Organizer plus a versioned JS error intake receipt. Neither was generated on the preserved accounts; Console outcome UNKNOWN (owner supplies)',
 `Server PS-MON-API-034 at${serverSource} owns logger/APM/alert routing; this entry retains the distinct native/client closure evidence instead of declaring that server source sufficient`
 ],'Reconcile with server034 and the final signed store test. Use a disposable test crash/error and record Console/intake receipts; never crash or reset the owner phones to fabricate closure.',true),
 f(421,'UX','android','CP filter edge-target defect closed within its reviewed geometry scope','P2','verified',['CP-UX-IOS-FILTER-01','FILTER-01'],[
 'evidence/integrity/cp-filter-edge.png and native phone-actions.jsonl: current A16 right-edge tap on46px filter target opens sheet without keyboard; Back/CP/Exit returns work',
 'Exact iMac1023f9a1f3dbc62a0d32963a267a15183f731a7f review ux-ccee4b3f-review.md passes ccee4b3f; current commandResources.css unchanged from that reviewed source',
 'Closure is only the original filter geometry defect; broader resource writes, complete setting rows and owner acceptance are not inferred'
 ],'Carry the narrow independent/installed geometry closure; no new fix or owner-acceptance claim.')
];
const findings=[...existing,...added];writeFileSync(new URL('findings.json',root),JSON.stringify(findings,null,2)+'\n');
const ids=[...Array.from({length:36},(_,i)=>`R-${String(i+1).padStart(3,'0')}`),...Array.from({length:10},(_,i)=>`A${String(i+1).padStart(2,'0')}`),'W-6','SR-MODHIST-GRANT-01','SR-PURGE-COPYREVIEW-01','F-WA7a','F-WA7b','CP09-ABOUT-ACCESS-LABEL-01','CP09-IOS-SEARCH-FOCUS-01','CP09-IOS-LIGHT-ACTION-01','CP10-IOS-READ-FAIL-01','CP10-IOS-HEALTH-STATE-01','FILTER-01','CP-UX-IOS-FILTER-01'];
const groups=[{role:'android',commit:'containing report commit; product '+source,rows:findings},{role:'server',commit:serverSource,rows:server},{role:'imac',commit:iosSource,rows:ios}];
const positives=new Set(['R-030','R-031','R-032']);
const unresolvedNotes={
 'R-007':'Server-owned auth-gate fan-out/catalog availability risk. No superseding PS row found in current server register; retain old ID for server/coordinator reconciliation, no Android closure.',
 'R-036':'Server/operator image-source exception expiry/status. No superseding PS row found in current server register; preserve protected media and retain old ID, no Android closure.'
};
const map=ids.map(id=>{const targets=groups.flatMap(g=>g.rows.filter(f=>f.supersedes?.includes(id)).map(f=>({role:g.role,id:f.id,status:f.status,source:g.commit})));return {oldId:id,targets,disposition:targets.length?'superseded-with-explicit-state':positives.has(id)?'historical-positive-carried-with-original-limits':'external-mapping-required',note:unresolvedNotes[id]||null};});
writeFileSync(new URL('evidence/final-checks/legacy-map.json',root),JSON.stringify({source,serverSource,iosSource,criterion:'PLATFORM-SWEEP r1 explicit old-ID reconciliation; peer states attributed, not independently approved',rows:map},null,2)+'\n');
const counts=Object.fromEntries(['P0','P1','P2','P3'].map(s=>[s,findings.filter(f=>f.severity===s).length]));
const states=Object.fromEntries(['open','fixed-unverified','verified'].map(s=>[s,findings.filter(f=>f.status===s).length]));
process.stdout.write(JSON.stringify({findings:findings.length,counts,states,legacyIds:map.length,externalMapping:map.filter(m=>m.disposition==='external-mapping-required').map(m=>m.oldId)})+'\n');
