import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'}).trim();
const fixture=JSON.parse(readFileSync(new URL('fixtures.json',import.meta.url)));
const results=[];
for(const row of fixture.records){
 if(!/^sweep-r3-shapes\.(png|webm|pdf)$/.test(row.name))throw Error('Unexpected path');
 const path=`/sdcard/Download/${row.name}`;
 const observed=adb('shell','sha256sum',path).split(/\s/)[0];
 if(observed!==row.sha256)throw Error('Generated-file identity changed; keep file');
 adb('shell','rm','--',path);
 let absent=false;try{adb('shell','test','-e',path)}catch(error){absent=error.status===1;}
 if(!absent)throw Error('File remains');results.push({name:row.name,sha256:row.sha256,absent});
}
writeFileSync(new URL('generated-file-cleanup.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),results},null,2)+'\n');
process.stdout.write(JSON.stringify(results)+'\n');
