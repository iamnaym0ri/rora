from pathlib import Path
import subprocess,json,hashlib,plistlib,re,sys,tempfile
app=Path(sys.argv[1]); out=Path(sys.argv[2])
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def manifest(p):
    files=sorted(x for x in p.rglob('*') if x.is_file())
    raw=''.join(sha(x)+'  '+str(x.relative_to(p))+'\n' for x in files)
    return {'files':len(files),'sha256':hashlib.sha256(raw.encode()).hexdigest()}
def info(p):
    pl=plistlib.loads((p/'Info.plist').read_bytes())
    en=plistlib.loads(subprocess.check_output(['codesign','-d','--entitlements',':-',str(p)],stderr=subprocess.DEVNULL))
    subprocess.run(['codesign','--verify','--deep','--strict',str(p)],check=True)
    with tempfile.TemporaryDirectory() as d:
        pre=str(Path(d)/'cert')
        subprocess.run(['codesign','-d','--extract-certificates='+pre,str(p)],check=True,stderr=subprocess.DEVNULL)
        cert=sha(Path(pre+'0'))
    return {'bundleId':pl['CFBundleIdentifier'],'version':pl['CFBundleShortVersionString'],'build':pl['CFBundleVersion'],'webViewHost':pl.get('RoraWebViewHost'),'binarySha256':sha(p/pl['CFBundleExecutable']),'leafCertificateSha256':cert,'entitlements':en,'signatureValid':True,'debugDylibs':{str(x.relative_to(p)):sha(x) for x in p.glob('*.debug.dylib')}}
j={'appPath':str(app),'app':info(app),'extension':info(app/'PlugIns/RoraNotificationService.appex'),'webManifest':manifest(app/'public'),'bundleManifest':manifest(app),'indexSha256':sha(app/'public/index.html'),'entries':re.findall(r'src="([^"]+\.js)"',(app/'public/index.html').read_text()),'capacitorConfig':json.loads((app/'capacitor.config.json').read_text())}
out.write_text(json.dumps(j,indent=2)+'\n');print(json.dumps({'artifact':str(out),'app':j['app']['binarySha256'],'web':j['webManifest']},indent=2))
