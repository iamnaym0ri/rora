import {readFileSync,writeFileSync} from 'node:fs';
import {attach,adb} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
if(adb('forward','--list').trim())throw Error('Existing attachment must not be replaced');
let s;
try{s=await attach({start:false});const result=await s.eval(readFileSync(process.argv[2],'utf8'));if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify(result)+'\n');}
finally{s?.close();adb('forward','--remove','tcp:9222');}
