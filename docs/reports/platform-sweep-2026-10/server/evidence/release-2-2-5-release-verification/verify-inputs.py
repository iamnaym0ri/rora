import hashlib, json, pathlib, subprocess
refs={'android':'cac35b01d2b852e0c767edd398c483c0693be8d3','imac':'1a915ab00027f2b984bfc2ece8bda0117ff5a873'}
entries='''android release225-installed.md 40dfcb85d3bf7b8d40858349d9343d2f41cd3f021d07b64f3750b8118174451e
android context.md f7016ef2c1611a73023af566bce9a70463bf97d92ecf4f2ceb91e156c8150f20
android findings.json bc7946e228f27d410207dade57b98a3460307bdc003d74bea3a62f1203149740
android social-ledger.md fbaea2d0acb05de38bc1beec74c9d21e489987470c723c296c25621a80fbf2b2
android evidence/release225-installed/artifact.json 7207a8e7a610e451ebe1eee9b82cb08b1029544e8e06725622db255c9273ee99
android evidence/release225-installed/preservation-comparison.json 5ffdd7155f6fc62a296daa32bc6ad7cf322569a78446d86bdb755c9f13f8bc67
android evidence/release225-installed/call-controls.json 7bbe40fa2ac9f71074a1d77d736ee00c82a4e4bdc7acce6f196129bed2fa33d7
android evidence/release225-installed/owner-island-confirmation.json b5921d0322417682505d0240b129f7faf36250f3218ea568a4973e492f34f2c0
android evidence/release225-installed/final-live-reads.json fab8110224e81da4d630d675842b2929b89ecf53f3827c5530e80ad062ab4653
android evidence/release225-installed/viewer-final-purge.json b519c0af3d137e348d4404a510272f8446cf9b1db79e4a4f37dda93284a96a82
android evidence/release225-installed/integrity.json e81312211f9c14ff2b5412469404f6cd4281c588825d0a6079d3f3d8ddb2c8a8
imac context.md dd48ade9bb5263f03aa68b32ab71370b4bca4769dde258863c7bc6c3e600a093
imac ios-release-ddfbe34e.md add27a0046a7551aced9f50418b15d957c21914b7e01b7301941567afa12df2b
imac findings.json 18d6794cb8fb8228671316d2e078c73e95e061fe1c63f360454c681c485f35b0
imac evidence/release225-ddfbe34e/retry2/completion.json fe27e185ff5644d5fabd7e867f04a4f9f61cbb1786bf2311f3dbc9bbf90276e6
imac evidence/release225-ddfbe34e/retry2/final-after-call.json 8bb0c807f1ccfba52f6b1efd4cdcc368e70a46141a6835357ea80b125f7f870b'''
out=[]
for line in entries.splitlines():
 role,path,want=line.split();full='docs/reports/platform-sweep-2026-10/'+role+'/'+path
 b=subprocess.check_output(['git','show',refs[role]+':'+full]);h=hashlib.sha256(b).hexdigest();assert h==want
 local=pathlib.Path('tmp/r225-release-mw5fkst1')/role/path;local.parent.mkdir(parents=True,exist_ok=True);local.write_bytes(b)
 out.append({'source':refs[role],'path':full,'sha256':h,'expected':want,'pass':True})
result={'release':'ddfbe34e8a03efd6bb8284e139cfc19375f7c678','artifacts':out,'pass':True,'binaryLimitation':'APK/app ZIP receipt URIs are not accessible by this server toolset. Binary hashes and installed readback proofs carry from hash-verified peer reports, not an independent binary download.'}
pathlib.Path(__file__).with_name('inputs.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'suppliedArtifacts':len(out),'pass':True}))
