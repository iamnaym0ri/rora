import {win32,posix} from 'node:path';
import assert from 'node:assert/strict';
// Exact operation from destinations.mjs:87, without loading/mutating the scanner.
const results=[];
for(const [platform,path,root] of [['windows',win32,'C:\\rw\\main-b4\\rora-frontend\\src'],['posix',posix,'/repo/rora-frontend/src']]){
 const candidate=path.resolve(root,'commands/commandConfirmation.js');
 const sliced=candidate.slice(root.length).replace(/^\//,'');
 const actual=path.resolve(root,sliced);
 const relative=path.relative(root,candidate).replaceAll('\\','/');
 const proposed=path.resolve(root,relative);
 assert.equal(proposed,candidate);
 if(platform==='windows')assert.notEqual(actual,candidate);else assert.equal(actual,candidate);
 results.push({platform,root,candidate,sliced,actual,relative,proposed,escapesSource:actual!==candidate});
}
process.stdout.write(JSON.stringify(results,null,2)+'\n');
