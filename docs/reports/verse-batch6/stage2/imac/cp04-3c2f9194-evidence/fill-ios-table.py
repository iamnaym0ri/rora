from pathlib import Path
root=Path('/Users/josh/Projects/rora-main-b4')
p=root/'docs/reports/verse-batch6/stage2/android/cp04-setting-proof-table.md'
s=(root/'.b6-builds/cp04-round-3c2f9194/docs/reports/verse-batch6/stage2/android/cp04-setting-proof-table.md').read_text()
values={
'Roster, search, refresh':'P: IOS roster refresh/search → member → native edge Back retains query (roster-query-return).',
'Member context':'P: IOS Reader context/restriction and nested Back; Showcase moderator peer/member boundaries.',
'Role list':'P: IOS Reader/Hub list → editor → list/roster; fresh GET after save/removal.',
'Create role':'P: IOS Reader Review helper, generated role id + selected permission, save/GET/list (role-created).',
'Rename role':'P: IOS Hub HelperXYZ explicit save/GET; stable focus at130/200% CSS (role-200-reapplied).',
'Grouped permissions':'P: IOS native permission toggle → PUT capability → GET; all groups shown. Refusal visibility CP04-IOS-01 remains.',
'Save role / refusal':'P: IOS400 three reasons and409ROLE_IN_USE names New volunteers; draft retained. FAIL visible receipt: CP04-IOS-01, notice offscreen after Save.',
'Role revision / concurrent save':'P: IOS1PUT409→GET, draft retained, no auto-resend; explicit reapply preserves Greeter. FAIL notice visibility CP04-IOS-01.',
'Remove role':'P: IOS consequence/Keep no PUT; confirm onePUT revision+removeRoleIds→GET/list (role-removed).',
'Assign built-in/custom role':'S/F: independently read declaration/capability/request; no iOS picker write this turn. Android custom-role P remains attributed. Gap CP04-IOS-PROOF-01.',
'Timeout duration/note':'P: IOS typed fixture note, default60minutes, Keep noPOST; confirm→fresh restriction. Edited duration pending.',
'End timeout':'P: IOS confirmation/Keep noPOST; confirm→fresh no-timeout state (member-unmute).',
'Remove member':'P: IOS consequence/Keep noPOST; confirm→kick and fresh reads (member-kick).',
'Ban':'P: IOS owner confirmation/Keep noPOST; confirm→fresh banned state (member-ban).',
'Unban':'P: IOS owner confirmation/Keep noPOST; confirm→fresh active state (member-unban).',
'Owner note':'P: IOS typed note above keyboard→POST→filtered history; moderator controls absent (owner-history-verified).',
'Member history / older page':'P: IOS filtered note history and nested/edge Back; older cursor page pending CP04-IOS-PROOF-01.',
'Report member':'P: IOS member entry emits user target9 (persona id not substituted). Full T sheet/intake pending CP04-IOS-PROOF-01.',
'Report Verse/archive/wall':'S/F: declarations/providers independently read; full composed intake pending CP04-IOS-PROOF-01.',
'Create invitation':'P: IOS Hub field above keyboard→1POST→created fixture row and accurate receipt (invite-created). Reader/Showcase installed path pending.',
'List invite links':'P: IOS Hub list freshGET and revocation refresh (invite-list/invite-revoked). Separate list fixture; full host Back pending.',
'Revoke invite':'P: IOS native confirmation Cancel→0DELETE; confirm→1DELETE→GET revoked (invite-revoked). Full host Back pending.',
'Request Hub channel access':'S/F: unchanged declaration/source contract; installed full task pending CP04-IOS-PROOF-01.',
'Access request/grant list':'P: IOS Hub unknown plus explicit retry stays unknown (access-unknown-retry); no false empty.',
'Approve access':'S/F: source/contract carry; installed and new disposable proof pending CP04-IOS-PROOF-01.',
'Decline access':'S/F: source/contract carry; installed and new disposable proof pending CP04-IOS-PROOF-01.',
'Withdraw channel grant':'P carried only: cc688 exact-source recovery oneDELETE + failed/successful reads. Full request family/DB gap CP04-IOS-PROOF-01.',
'Reports status filter/list/older':'P: IOS Showcase queue/detail→edge Back. Status filter/older touch pending CP04-IOS-PROOF-01.',
'Report target/reason/detail':'P: IOS target/reason/reporter, exact detail reload; Reader review-only lacks decisions (report-detail/review-only).',
'Mark reviewing':'P: IOS confirmation note/Cancel0PATCH; explicit confirm→reviewing/fresh read (report-reviewing).',
'Escalate report':'P: IOS owner confirmation→escalated/fresh read (report-escalated).',
'Resolve report':'P: IOS standalone confirmation→resolved/fresh read (report-resolved).',
'Dismiss report':'P: IOS Another Lay→confirm→dismissed/fresh read (report-dismissed).',
'Optional report decision note':'P: IOS reviewing note carried in PATCH/read. FAIL decided-content note: CP04-IOS-02, field offered then omitted and cleared.',
'Remove resource':'P: IOS finalized report action-only PATCH→exactGET confirmed resource effect. Offered note defect CP04-IOS-02.',
'Restore resource':'P: IOS finalized report action-only restore→exactGET; prior decision preserved. Offered note defect CP04-IOS-02.',
'Restricted channels':'S/F: declared Hub-only source read; installed full page pending CP04-IOS-PROOF-01.',
'Check saved role/member change':'P: IOS explicit role CAS reload/reapply. Prior exact-source recovery carries narrowly; member lost-reply full path pending.',
'Check/retry same report decision':'P carried only: cc688 actual receipt/recovery attribution and resource exactGET paths. No new automatic resend observed; broader pending cases remain.',
'Dirty Back / Keep / Discard':'P: IOS Hub200% Rora sheet; Keep retains draft; Discard returns list without PUT; nested Back/roster edge verified.'}
lines=[];seen=[]
for l in s.splitlines():
 if l.startswith('| Setting / register ID'):l=l+' iOS independent review |'
 elif l.startswith('|---'):l=l+'---|'
 elif l.startswith('| '):
  key=l.split('|')[1].strip().split(' — ')[0];assert key in values,key;seen.append(key);l=l+' '+values[key]+' |'
 lines.append(l)
assert len(seen)==len(values)==40,(len(seen),len(values))
intro='''\n**iMac independent column, 26 October:** exact client `3c2f91942895f242e59778b71b66d96ba0c0dd0d`, delta `cc688ebc`; **IOS** = [iPhone report](../imac/cp04-3c2f9194-review.md) and [native evidence](../imac/cp04-3c2f9194-evidence/). Added by iMac at the owner/coordinator’s explicit request; original Android/source/DB cells are preserved. IOS P is installed **synthetic** behavior, paired with native screenshots/input and read-only geometry. It does not certify server persistence/live deployment. CP04-IOS-01 and CP04-IOS-02 remain reproduced; CP04-IOS-PROOF-01 names the open composed-host/pagination/authority population/write-proof links below. No canonical row or milestone is closed.\n'''
out='\n'.join(lines)+'\n';out=out.replace('## Evidence key and exact boundaries',intro+'\n## Evidence key and exact boundaries',1)
out+='''\n**iOS limits:** The40 rows now all have an explicit iOS evidence boundary.130% and200% are fixture CSS text stress, not OS Dynamic Type. The unchanged shell evidence carries; the fixture debug bar is not the ordinary safe-area host. Synthetic writes are account999071 only. The real account28 and its six recovery rows are checked before/after install in the iPhone report. Existing DB and server evidence above retain their original scopes. Full intake, invite host Back, access writes, older pagination, restricted channels, remaining role assignment and custom-tier populations remain CP04-IOS-PROOF-01 for CP09, not blanket installed passes.\n\n/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/android/cp04-setting-proof-table.md\n'''
p.parent.mkdir(parents=True,exist_ok=True);p.write_text(out);print('Added independent iOS column to',len(seen),'rows')
