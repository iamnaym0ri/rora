import pathlib,zipfile,hashlib,json
root=pathlib.Path('C:/rw/main-b4'); front=root/'rora-frontend'; ev=root/'docs/reports/platform-sweep-2026-10/android/evidence/release225-call-draft1'
sha=lambda b:hashlib.sha256(b).hexdigest()
apk=front/'android/app/build/outputs/apk/debug/app-debug.apk'
with zipfile.ZipFile(apk) as z:
    names=z.namelist(); ordinary=json.loads((ev/'bundle-proof.json').read_text()); preview=json.loads((ev/'preview-manifest.json').read_text())
    # Every ordinary and preview web byte must survive packaging unchanged.
    normal=[{'path':p.relative_to(front/'dist-mobile').as_posix(),'match':sha(p.read_bytes())==sha(z.read('assets/public/'+p.relative_to(front/'dist-mobile').as_posix()))} for p in (front/'dist-mobile').rglob('*') if p.is_file()]
    debug=[{'path':f['path'],'match':f['sha256']==sha(z.read('assets/public/'+f['path']))} for f in preview['files']]
    assert all(x['match'] for x in normal+debug)
    has_class=any(b'CallUiPreviewActivity' in z.read(n) for n in names if n.endswith('.dex')); assert has_class
release=front/'android/app/build/intermediates/assets/release/mergeReleaseAssets'
assert release.exists(),str(release)
markers=[p.relative_to(release).as_posix() for p in release.rglob('*') if p.is_file() and ('call-ui-preview' in p.name or b'call-preview.invalid' in p.read_bytes() or b'Simulated people and cameras' in p.read_bytes())]
assert not markers,markers
manifest=front/'android/app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml'
if not manifest.exists(): manifest=front/'android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml'
assert manifest.exists(),str(manifest)
assert 'CallUiPreviewActivity' not in manifest.read_text()
result={'source':'27dd7845fc8ef4934d4b9f6ad2fcf61ebd19b98a','apkSha256':sha(apk.read_bytes()),'apkBytes':apk.stat().st_size,'ordinaryAssetMatches':len(normal),'previewAssetMatches':len(debug),'debugClassPresent':has_class,'releasePreviewAssets':markers,'releasePreviewActivity':False,'releaseManifest':manifest.relative_to(front).as_posix(),'releaseAssetRoot':release.relative_to(front).as_posix()}
(ev/'artifact-proof.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
