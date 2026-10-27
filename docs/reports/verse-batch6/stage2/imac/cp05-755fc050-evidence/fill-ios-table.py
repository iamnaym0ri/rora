from pathlib import Path
import json, subprocess
E=Path(__file__).resolve().parent
root=Path('/Users/josh/Projects/rora-main-b4')
rel=Path('docs/reports/verse-batch6/stage2/android/cp05-setting-proof-table.md')
original=subprocess.check_output(['git','show','755fc0508d7913c6d3e18ad94a4e54aab6281685:'+str(rel)],cwd=root,text=True)
values=[
'P/F member shelf rendered with shared rows; visitor refused; custom resource manager rendered. `resources-tier-*`. Real shared-shelf route entry remains host gap.',
'P/F native Load more beyond50 and search item62 passed. CP05-IOS-01: quiet refresh while detail open drops loaded page/return position. `resource-page2-*`, `resource-search-return`.',
'S/F forwarding reviewed; P selector changes not exercised. CP05-IOS-PROOF-01.',
'P/F Archive and Restore detail observed; native Archived filter selection unobserved. `resource-archived`, `resource-restored`.',
'P/F native detail/edit/Back and exact fixture GET; unavailable detail fails closed. Page2 return defect CP05-IOS-01. `resource-saved-edit`, `managed-detail-refused`.',
'S reviewed; no new native external-browser opening proof. CP05-IOS-PROOF-01.',
'S access-gated read reviewed; no native external-file opening proof. CP05-IOS-PROOF-01.',
'I focused create/recovery tests; native link form/submission unobserved. Text/upload evidence is not link proof.',
'P/F Hub200% native title/body/create, fresh item, receipt; internal scroll exposes field and submit above keyboard508pt, outer0. `resource-create-200-*`, `resource-created-receipts`.',
'P/F native Upload/Check/Retry with synthetic provisioned PNG; File object/hash retained. Native file picker, PDF/type variants unobserved. `admission-*`, `native-recovery-summary`.',
'P/F pending list/status and queued/refused/held distinction. `resources-state-pending`, `admission-*`; partial list availability remains S/F.',
'P/F native title edit/Save, exact fresh fixture value, clean Back. Description editing not separately exercised. `resource-saved-edit`, `resource-search-return`.',
'P/F injected narrowing refusal on native Save retains edited title and unchanged stored value. Native visibility selector transition unobserved; byte-access D carries. `visibility-refused`.',
'P/F refreshed list excludes synthetic managed item; item becoming managed after list returns unavailable detail with no Edit. `managed-excluded-*`, `managed-detail-*`; direct HTTP/storage D carries.',
'P/F native attach/detach confirmation, changed-scope events and placement refresh. `resource-attached`, `resource-detach-confirm`, `resource-lifecycle-receipts`.',
'P/F native confirmation and archived state; file-kept copy distinguished. `resource-archive-confirm`, `resource-archived`.',
'P/F native Restore and active state/fresh list. `resource-restored`, `resource-lifecycle-receipts`.',
'P/F native severe confirmation, deleted fixture state and irreversible removal receipt. `resource-remove-confirm`, `resource-removed`; real byte disposal D carries.',
'S/F report payload reviewed; native target-sheet route not mounted by this fixture. CP05-IOS-PROOF-01; no real report created.',
'P/F incompatible list withheld; compatible preview, native nested Back. `packs-withheld`, `pack-preview`.',
'P/F native import refreshes shelf with Imported reference and changedScopes event. Other import mode selector unobserved. `pack-imported-receipts`, `physical-family.txt`.',
'S/I provider intent reviewed; full Reader entry→panel route unmounted. CP05-IOS-PROOF-01.',
'S/I corrected OPEN_COMMAND_PANEL/resources/create intent reviewed; native wall/provider entry unmounted. CP05-IOS-PROOF-01.',
'P/F Appearance pending state, Hero task and Back observed; native replacement picker/upload not exercised. `appearance-pending-*`; live image remains distinct.',
'P/F index shows Not approved for Search image; native Search image editor/upload unobserved. `appearance-refused-index`.',
'P/F native Hero slider→dirty Back→Keep editing→Save→fresh position read→clean Back. `appearance-position-*`. Background position not separately exercised.',
'C unchanged implementation carry only; no new native legacy/V1/V2 round-trip. CP05-IOS-PROOF-01.',
'C unchanged implementation carry only; no new native customize/reset proof. CP05-IOS-PROOF-01.',
'P/F supplied Moderation section displays add-ons and consent data; other section placement remains S/F. `addons-section`, `addon-consent`.',
'P/F native attach/pause/resume with fixture binding reads; detach and lost-response recovery not physically exercised. `addon-*-receipts`, `physical-family.txt`.',
'P/F image dirty Back sheet/Keep editing; resource saved Back clean. Full host Exit unmounted. `appearance-position-leave-sheet`, `resource-search-return`.',
'P/F native cancel sends0POST; confirm archives and fresh owner list. `verse-archive-confirm`, `verse-archived`, `verse-lifecycle-receipts`.',
'P/F native Restore and fresh archived list; Back/re-entry. Lost reply uses explicit repeat. `verse-restored`, `verse-danger-reentry`, `verse-restore-retried`.',
'P/F native already-left receipt and explicit Return; lost reply explicit same-body retry. Success/date projection remains S/F/D. `leave-already-left`, `leave-retry-settled`.',
'P/F local dirty Back and explicit post-Leave return. Full panel/root Exit and CP05 edge hook absent from supplied fixture; CP05-IOS-PROOF-01.',
'C recovered server projection equality carries; no new native favourite write; CP07/09 gap.',
'S/I exact refusal code/noteId mapping reviewed/tested; native Reader identity editor not mounted. CP07/09 gap.',
'P/F text and upload UUID/body journal observed; link native unobserved. `resource-created-receipts`, `admission-*-receipts`.',
'P/F fresh operation GET precedes explicit retry; same UUID/body/File object+hash; repeat503 retains operation. `native-recovery-summary.json`.',
'P/F held-upload text retained across reload, File lost safely, existing item opened then original draft continued. `stored-no-file-*`; no native picker claim.',
'S/I legacy refusal reviewed; no native old unkeyed journal setup. CP05-IOS-PROOF-01.',
'S/I status-first mutation comparator reviewed; native confirmed archive/restore/remove observed, lost-reply variants not. CP05-IOS-PROOF-01.',
'S/I position/pending/live comparison reviewed; no native lost-image upload. CP05-IOS-PROOF-01.',
'P/F absent archived row is unconfirmed; Check sends noPOST; explicit same-body Restore settles. `verse-restore-unconfirmed`, `verse-restore-retried-receipts`.',
'P/F first lost reply retains journal; explicit retry repeats same body, already-left settles. `leave-lost`, `leave-retry-settled-receipts`.',
'P/F Reader400/ShowcaseROLE_IN_USE409 at100%; Hubrevision409 at200% corrected fixture host; notice besideSave visible, draft/revision retained, continued INPUT typing. CP04-IOS-01 reviewed/installed scoped; `role-*`, `revision-conflict-*`.',
'P/F native finalized Remove/Restore: no unsupported note field, action-only PATCH, prior note intact; report edge Back works. CP04-IOS-02 reviewed/installed scoped; `final-*`.',
'P/F both initial stored/held503 codes plus repeat503 observed. Same UUID/body/File, status first, repeated failure retains pending. `admission-*`, `native-recovery-summary`.',
'P/F not_queued→queued; decided/withdrawn with published synthetic operation packet; no auto-requeue/resend. `admission-decided`, `admission-withdrawn`.',
'P/F final54f37cf7 actual handler: no-File Check→Open saved upload→Back→Continue draft keeps text durably and sends noPOST. CP05-IOS-02 stale receipt remains. `stored-no-file-*`.',
'P/F native Check shows distinct missing/unknown placement copy and no resend. Static fixture item unavailable on detail; not a fresh-read success. `partial-read-settled`, `placement-unknown-settled`.',
'P/F exactly1POST then403 Check, durable draft before settlement; reload/Continue restores text and no resend. `refused-read-settled`, `refused-draft-reopened`.',
'P/F404 Check retains unconfirmed operation, refreshes list and no resend. Unknown other packets I only. `missing-access-settled-receipts`.'
]
assert len(values)==53
lines=[];i=0;oldrows=[];newrows=[]
for l in original.splitlines():
 if l.startswith('| Setting / register ID '):l=l+' iOS independent review |'
 elif l.startswith('|---'):l=l+'---|'
 elif l.startswith('| '):
  oldrows.append(l);l=l+' '+values[i]+' |';newrows.append(l);i+=1
 lines.append(l)
assert i==53
lines.append('''
## Independent iOS review — 26 Oct 2026, retries a2/a3/a4

Exact client755fc050, delta3c2f9194; shared treee3f87d82. **Review complete with changes required: CP05-IOS-01 pagination (P2) and CP05-IOS-02 stale receipt (P3), batched into increment4.** Ordinary ZIP58886836 is now installed in place; all152 assets match, fixture absent, account28/session and six draft/action rows preserved, final Feed observed. CP05-IOS-OWNER-USE-01 is resolved for this restore. Earlier Android text/cells are retained verbatim; the earlier pending-iPhone sentence above is superseded by this column. P/F means native interaction on isolated fixture data, not backend persistence or full recipe-host proof. Unobserved paths are not certified by either build or installation. The a4 report-only correction restores the missing separator before this iOS column; actual column counts and all original cells are checked in proof-table-integrity-a4.json.

Artifacts in the iOS cells are relative to [iMac evidence](../imac/cp05-755fc050-evidence/), with paired PNG/JSON where named, and full findings/method/limits in the [iPhone review](../imac/cp05-755fc050-review.md). CP04-IOS-01/02 and the named S2-23 paths are reviewed/installed at the stated scope. CP05-IOS-PROOF-01 covers the missing full-host/edge/entry paths, native selectors/picker, all-tier/layout population, unchanged Design Studio/Reader paths and lost-response paths explicitly noted in cells.200% is physical CSS stress, not OS Dynamic Type. No owner acceptance or production readiness inferred. Existing CP04 proof gaps remain open.
''')
(root/rel).write_text('\n'.join(lines).rstrip()+'\n')
cells=lambda row:row.strip().split('|')[1:-1]
assert all(len(cells(a))==11 and len(cells(b))==12 and cells(a)==cells(b)[:11] for a,b in zip(oldrows,newrows))
assert all(len(cells(l))==12 for l in lines if l.startswith('|'))
(E/'proof-table-integrity-a4.json').write_text(json.dumps({'client':'755fc0508d7913c6d3e18ad94a4e54aab6281685','rows':i,'originalAndroidCellsRetained':True,'originalColumns':11,'amendedColumns':12,'headerAndSeparatorColumnsMatch':True,'iOSCells':len(values),'ordinaryInstalled':True,'scope':'Only added independent iOS column and note; all 583 original Android cells checked against exact git-show source. Prior prefix-only check missed the separator defect; old receipt retained as historical.'},indent=2)+'\n')
