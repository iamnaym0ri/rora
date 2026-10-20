from pathlib import Path
import subprocess,json,hashlib,plistlib
root=Path('/Users/josh/Projects/rora-main-b4'); checkout=root/'.b5-builds/owner-fixes-dec33f21'; e=root/'.b5-builds/owner-fixes-dec33f21-evidence'; app=checkout/'rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app'
subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True)
ents=subprocess.check_output(['codesign','-d','--entitlements',':-',str(app)],stderr=subprocess.DEVNULL)
(e/'signed-entitlements.plist').write_bytes(ents);ent=plistlib.loads(ents)
assert set(ent['com.apple.developer.associated-domains'])=={'applinks:app.rorasocial.com','applinks:rorasocial.com'}
assert ent['com.apple.developer.team-identifier']=='9W8CN9V8NR'
assert ent['application-identifier']=='9W8CN9V8NR.com.rorasocial.app'
assert ent['aps-environment']=='development'
assert ent['com.apple.developer.usernotifications.communication'] is True
group='9W8CN9V8NR.com.rorasocial.app.notifications'
assert group in ent['keychain-access-groups']
nse=app/'PlugIns/RoraNotificationService.appex'
nseinfo=plistlib.loads((nse/'Info.plist').read_bytes())
assert nseinfo['CFBundleIdentifier']=='com.rorasocial.app.NotificationService'
nseents=plistlib.loads(subprocess.check_output(['codesign','-d','--entitlements',':-',str(nse)],stderr=subprocess.DEVNULL))
assert nseents['keychain-access-groups']==[group]
(e/'extension-entitlements.json').write_text(json.dumps(nseents,indent=2)+'\n')
info=plistlib.loads((app/'Info.plist').read_bytes());assert info['CFBundleIdentifier']=='com.rorasocial.app'
subprocess.run(['codesign','-d','--extract-certificates='+str(e/'signer'),str(app)],check=True,capture_output=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
cert=sha(e/'signer0'); assert cert=='f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4'
assert info['RoraWebViewHost']=='app.rorasocial.com'
assembly=subprocess.check_output(['git','-C',str(checkout),'rev-parse','HEAD'],text=True).strip()
assert assembly=='dec33f2181d378b97cae4d62e7281a672d27692d'
assert subprocess.check_output(['git','-C',str(checkout),'status','--porcelain','--untracked-files=no'],text=True)==''
archive=e/('Rora-B5-owner-fixes-'+assembly[:8]+'.app.zip')
subprocess.run(['ditto','-c','-k','--sequesterRsrc','--keepParent',str(app),str(archive)],check=True)
manifest={str(p.relative_to(app/'public')):sha(p) for p in sorted((app/'public').rglob('*')) if p.is_file()}
(e/'web-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
# Hash installed asset bytes through read-only Web Inspector after install.
(e/'assets.js').write_text('const manifest='+json.dumps(manifest)+'''; const results=[];for(const [path,hash]of Object.entries(manifest)){const r=await fetch('/'+path);const b=await r.arrayBuffer();const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');results.push({path,ok:r.ok&&h===hash,actual:h});}window.__ownerFixesAssetResult={count:results.length,matching:results.filter(r=>r.ok).length,mismatches:results.filter(r=>!r.ok)};return window.__ownerFixesAssetResult;''')
receipt={'source':assembly,'configuration':'Debug iPhoneOS; release-channel bundle','codeCommit':'7e5e51fa99dde20e50f9a0d1945720ea3e38c9da','previousBuild':'ceadd08d5bd11f43848965b92cfd3e30c5eefe48','base':'55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3','archiveSha256':sha(archive),'certificateSha256':cert,'entitlements':ent,'assetCount':len(manifest),'executableSha256':sha(app/'App'),'dylibSha256':sha(app/'App.debug.dylib')}
(e/'build.json').write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps(receipt))
