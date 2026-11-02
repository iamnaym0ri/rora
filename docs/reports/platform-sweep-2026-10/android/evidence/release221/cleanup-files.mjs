import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const holder='android-managed android-mvycm8tg-amyk6';
const lock=JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json','utf8'));
if(lock.holder!==holder||Date.parse(lock.expires_at)<Date.now())throw Error('Own lock required');
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8'}).trim();
const rows=[];
for(const kind of ['dm','post']){
 const file='sweep-release221-'+kind+'-20261101.png';
 const bytes=readFileSync(new URL(file,import.meta.url));
 const sha256=createHash('sha256').update(bytes).digest('hex');
 const target='/sdcard/Download/'+file;
 const deviceHash=adb('shell','sha256sum',target).split(/\s+/)[0];
 if(sha256!==deviceHash)throw Error('Generated file mismatch');
 adb('shell','rm',target);
 const absence=adb('shell',`if [ ! -e ${target} ]; then echo absent; else echo present; fi`);
 if(absence!=='absent')throw Error('File still present');
 rows.push({at:new Date().toISOString(),file,sha256,deviceHash,bytes:bytes.length,absence});
}
writeFileSync(new URL('generated-file-cleanup.json',import.meta.url),JSON.stringify(rows,null,2)+'\n');
process.stdout.write(JSON.stringify(rows)+'\n');
