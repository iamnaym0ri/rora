"""Read existing ordinary artifact only. Output metadata/counts, never matched secret values.
No network, install, product edits, or dynamic exploit probes.
"""
from pathlib import Path
import json,hashlib,plistlib,re,subprocess,datetime,sys
E=Path(__file__).resolve().parent
ROOT=E.parents[5]
APP=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'.b6-builds/ux-ccee4b3f-artifacts/ordinary.app'
LABEL=sys.argv[2] if len(sys.argv)>2 else 'artifact-audit'
SRC=ROOT/'.b6-builds/ux-ccee4b3f/rora-frontend'
sha=lambda b:hashlib.sha256(b).hexdigest()
assert APP.is_dir(),APP
manifests=[]
for p in sorted(APP.rglob('*.xcprivacy')):
 data=plistlib.loads(p.read_bytes());manifests.append({'path':str(p.relative_to(APP)),'sha256':sha(p.read_bytes()),'data':data})
patterns={
 'private-key':rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
 'aws-access-key':rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b',
 'github-token':rb'\bgh[pousr]_[A-Za-z0-9]{30,}\b',
 'stripe-secret':rb'\bsk_live_[A-Za-z0-9]{16,}\b',
 'google-api-key':rb'\bAIza[0-9A-Za-z_-]{35}\b',
 'jwt-literal':rb'\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{16,}\b',
 'slack-token':rb'\bxox[baprs]-[A-Za-z0-9-]{15,}\b',
}
hits=[];files=0;total=0;bins=[]
required=['_mach_absolute_time','_stat','_fstat','_lstat','_getattrlist','_getattrlistbulk','_statfs','_fstatfs','_gettimeofday','_SecItemAdd','_SecItemCopyMatching','_SecItemUpdate','_SecItemDelete']
selectors=[b'NSUserDefaults',b'standardUserDefaults',b'systemUptime',b'activeInputModes',b'volumeAvailableCapacity',b'creationDate',b'modificationDate']
for p in sorted(APP.rglob('*')):
 if not p.is_file():continue
 data=p.read_bytes();files+=1;total+=len(data)
 for kind,pattern in patterns.items():
  count=len(re.findall(pattern,data))
  if count:hits.append({'path':str(p.relative_to(APP)),'kind':kind,'count':count})
 if data[:4] not in [b'\xcf\xfa\xed\xfe',b'\xca\xfe\xba\xbe']:continue
 n=subprocess.run(['xcrun','nm','-u',str(p)],capture_output=True,text=True)
 nm=n.stdout
 sym={s:len(re.findall(r'(?m)\b'+re.escape(s)+r'$',nm)) for s in required}
 linked=subprocess.run(['xcrun','otool','-L',str(p)],capture_output=True,text=True).stdout.splitlines()[1:]
 bins.append({'path':str(p.relative_to(APP)),'sha256':sha(data),'nmExit':n.returncode,'imports':{k:v for k,v in sym.items() if v},'selectorPresence':{s.decode():s in data for s in selectors},'swiftTimingImports':[line.strip() for line in nm.splitlines() if 'Dispatch' in line and ('TimeV3now' in line or 'uptimeNanoseconds' in line)],'linkedLibraries':[l.strip().split(' (')[0] for l in linked]})
packages=[]
for name in ['ios','app','browser','camera','filesystem','push-notifications','share']:
 p=SRC/'node_modules/@capacitor'/name/'package.json';d=json.loads(p.read_text());packages.append({'name':d['name'],'version':d['version'],'packageJsonSha256':sha(p.read_bytes())})
resolved=SRC/'ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved'
ents=[]
for p in [APP,APP/'PlugIns/RoraNotificationService.appex']:
 r=subprocess.run(['codesign','-d','--entitlements',':-',str(p)],capture_output=True)
 d=plistlib.loads(r.stdout);ents.append({'target':str(p.relative_to(APP)),'entitlements':d})
verify=subprocess.run(['codesign','--verify','--deep','--strict',str(APP)],capture_output=True,text=True)
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':'ccee4b3f49c8df3767257d44e2a45bd81913d373','scope':'Phase 1 Release audit archive' if LABEL=='archive-audit' else 'existing Debug artifact','manifests':manifests,'nativePackages':packages,'resolved':json.loads(resolved.read_text()),'binaries':bins,'signing':{'verifyExit':verify.returncode,'entitlements':ents},'secretScan':{'files':files,'bytes':total,'patternNames':list(patterns),'matches':hits,'limits':'Pattern scan only; no entropy scan or guarantee of absence. All candidate values suppressed. Embedded provisioning profile and signatures included.'}}
(E/(LABEL+'.json')).write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({'manifests':[x['path'] for x in manifests],'packages':packages,'binaryApiEvidence':[{k:x[k] for k in ['path','imports','selectorPresence']} for x in bins],'secretScan':out['secretScan'],'codesignVerifyExit':verify.returncode},indent=2))
