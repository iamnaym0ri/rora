from pathlib import Path
import zipfile,hashlib,json,subprocess
p=Path('output/b6-f-candidate-ordinary.apk');sha=lambda b:hashlib.sha256(b).hexdigest()
with zipfile.ZipFile(p) as z:
 names=[n for n in z.namelist() if n.startswith('assets/public/') and not n.endswith('/')]
 markers=[b'b6-reader-fixture.local',b'__B6_DEVICE_FIXTURE__',b'White Cube homeRail V2',b'Open signed-out gallery fixture']
 bad=[n for n in names if any(x in z.read(n) for x in markers)]
 config=json.loads(z.read('assets/capacitor.config.json'))
 value={'source':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'apkSha256':sha(p.read_bytes()),'assets':{n:sha(z.read(n)) for n in names},'forbiddenFixtureMarkers':bad,'config':config}
Path('docs/reports/verse-batch6/android/evidence/unit-f-candidate/final-artifact.json').write_text(json.dumps(value,indent=2)+'\n')
print(json.dumps({'sha':value['apkSha256'],'assets':len(names),'bad':bad}))
assert not bad and config['server']['hostname']=='localhost'
