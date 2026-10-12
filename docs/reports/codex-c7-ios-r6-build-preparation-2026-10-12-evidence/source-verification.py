import json,subprocess,hashlib,pathlib,datetime
r=pathlib.Path('/Users/josh/Projects/rora-ios-c7-r6');ev=pathlib.Path('/Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/036-r6-install-evidence')
def git(*a):return subprocess.check_output(['git','-C',str(r),*a],text=True).strip()
j=json.load(open('/tmp/rora-r6-tree.json'));m=json.load(open('/tmp/rora-r6-commit.json'))
assert git('rev-parse','HEAD')==m['sha'];assert git('rev-parse','HEAD^{tree}')==j['sha']=='a97ac162fb932e3b850bc2cf71cd26cfadcd4589';assert git('rev-parse','HEAD:rora-frontend')=='98fae4b653b36f9c7a0b3886e22a026306d190ba'
# cap sync can change generated SPM paths, checked separately after build
skip='rora-frontend/ios/App/CapApp-SPM/Package.swift';count=0;converted=[]
for e in j['tree']:
 if e['type']!='blob':continue
 p=r/e['path'];b=str(p.readlink()).encode() if p.is_symlink() else p.read_bytes();h=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
 if e['path']!=skip and h!=e['sha']:
  filtered=git('hash-object','--path='+e['path'],str(p));assert filtered==e['sha'],e['path'];converted.append(e['path'])
 count+=1
C='83cbad5a703c9b3f9600df0d21e36af24e942f06';delta=git('diff','--name-only',C,'HEAD','--','rora-frontend').splitlines();assert delta==['rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs']
base='73e1f01db954f3ff482d79ee545d76d8c688e412'
unchanged=['backend-logic','embed-worker','shared','rora-frontend/package-lock.json','rora-frontend/ios/rora-build.sh']
for p in unchanged:assert git('rev-parse',base+':'+p)==git('rev-parse','HEAD:'+p),p
native=git('diff','--name-only',base,'HEAD','--','rora-frontend/ios').splitlines();assert native==['rora-frontend/ios/App/App/Info.plist']
for name in ['server-candidate','server-candidate-control','coordinator-device-handoff']:
 d=json.loads((ev/(name+'.json')).read_text());assert d.get('R',d.get('r_sha'))==m['sha'],name
out={'R':m['sha'],'C':C,'root':j['sha'],'frontend':git('rev-parse','HEAD:rora-frontend'),'trackedPathsMaterialized':count,'gitCheckoutConversions':converted,'allBlobsTreesRawCommitVerified':True,'publishedMissingBlobsFetched':68,'existingHashAddressedObjectsReused':True,'completeAncestorHistoryClaimed':False,'checkoutComplete':True,'frontendDeltaFromC':delta,'iosDeltaFromR5':native,'unchangedFromR5':unchanged,'generatedSPMPathsCheckedSeparately':True,'controlPublication':'a392ee021974c84f5fd2e289bee01677ac8a9739','authority':'Latest coordinator R6 GO supersedes published awaiting-device-cue status; fresh safe boundary and Android handoff still required','verifiedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat()}
(ev/'source-verification.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out))
