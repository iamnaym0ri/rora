import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const lock=JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json','utf8'));
if(lock.holder!=='android-mvzzgpsi-wbkbx'||Date.parse(lock.expires_at)<Date.now())throw Error('Own lock required');
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8'}).trim();
const rows=JSON.parse(readFileSync(new URL('generated-files.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
for(const row of rows){
 if(!/^sweep-r224-(post|room|discard)\.png$/.test(row.file))throw Error('Unexpected file');
 const path='/sdcard/Download/'+row.file;
 if(adb('shell',`if [ -e ${path} ]; then echo present; else echo absent; fi`)!=='absent')throw Error('File already exists; do not overwrite');
 adb('push',fileURLToPath(new URL(row.file,import.meta.url)),path);
 if(adb('shell','sha256sum',path).split(/\s+/)[0]!==row.sha256)throw Error('Device hash mismatch');
 row.pushedAt=new Date().toISOString();
}
writeFileSync(new URL('pushed-fixtures.json',import.meta.url),JSON.stringify(rows,null,2)+'\n');
process.stdout.write(JSON.stringify(rows)+'\n');
