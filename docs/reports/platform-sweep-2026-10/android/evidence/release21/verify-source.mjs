import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const git=(...a)=>execFileSync('git',a);
const hash=b=>createHash('sha256').update(b).digest('hex');
const release='78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd';
const previous='85b10e22ccc7936024b58d116487b95e304f324a';
const root='docs/reports/platform-sweep-2026-10/server/';
const inputs=[
 ['release-proposal-2-1.md','d02979287d10008e7761c2a64471bd18f82722149ac66c8e22a6f72dded2270b'],
 ['release-2-1/assembly-checks.txt','3146fe33485c2ff7a7c2bbcd33e8cb1862a37792a5904ff087f09ec67d724512'],
 ['release-2-1/pgproofs.txt','c080bcb9a9d0e78874bdd398f448209bad0e1c9a94cf6b1fd310f20a09261959'],
 ['store-forms.md','956c71c1245e2094d0e8b028ec5b250b6c707837b610d93ab2ee6c173257ac67'],
].map(([p,expected])=>{const actual=hash(git('show',`${release}:${root}${p}`));if(actual!==expected)throw Error('Input hash mismatch '+p);return {path:root+p,sha256:actual};});
const tree=c=>git('ls-tree','-r',c,'--','rora-frontend').toString().trim().split('\n').filter(s=>!s.includes('\trora-frontend/ios/'));
const before=tree(previous),after=tree(release);
if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Android/shared client changed');
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8'}).trim();
const devicePath=adb('shell','pm','path','com.rorasocial.app').replace(/^package:/,'');
if(!devicePath.startsWith('/data/app/')||!devicePath.endsWith('/base.apk')||devicePath.includes('\n'))throw Error('Unexpected APK path');
adb('pull',devicePath,'output/release21/installed.apk');
const apkHash=hash(readFileSync('output/release21/installed.apk'));
const previousApkHash=hash(readFileSync('output/release2-a1/rora-85b10e22-debug.apk'));
if(apkHash!==previousApkHash||apkHash!=='8d3d03f77077ba010ac409fd3c755d40b0c7b7d8f25a0d8f4c9ab33732fe757c')throw Error('Installed APK differs');
const result={at:new Date().toISOString(),release,previous,inputs,sharedAndroidFilesEqual:after.length,treeDigest:hash(after.join('\n')),frontendDiff:git('diff','--name-only',previous,release,'--','rora-frontend').toString().trim().split('\n'),apkHash,previousApkHash,apkBytes:readFileSync('output/release21/installed.apk').length,rebuild:false,reinstall:false};
writeFileSync(new URL('source-and-apk.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result,null,2)+'\n');
