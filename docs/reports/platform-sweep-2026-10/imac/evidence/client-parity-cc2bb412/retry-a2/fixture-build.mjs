// Reviewer evidence tooling. Never part of the ordinary app or a release artifact.
import path from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve('.b6-builds/platform-sweep-client-parity-cc2bb412/source/rora-frontend');
const out=path.resolve('.b6-builds/platform-sweep-client-parity-cc2bb412/a2/fixtures');mkdirSync(out,{recursive:true});
const {build}=await import(pathToFileURL(path.join(root,'node_modules/esbuild/lib/main.js')));
const names=['cs6-observation','room-remove','native-retry','cs1','cs1-main-composer','parent-link'];
const inputs={};
for(const name of names){
 await build({absWorkingDir:root,entryPoints:[`tests/fixtures/platform-sweep-${name}.jsx`],outdir:path.join(out,name),bundle:true,format:'esm',target:'es2022',jsx:'automatic',minify:true,logLevel:'warning',loader:{'.svg':'dataurl','.png':'dataurl','.webp':'dataurl','.jpg':'dataurl','.woff2':'dataurl'},define:{'import.meta.env':JSON.stringify({DEV:true,PROD:false,VITE_MOBILE_BUNDLED:'1',VITE_BACKEND_URL:'https://fixture.invalid',VITE_API_BASE_URL:'https://fixture.invalid',VITE_MOBILE_SITE_ORIGIN:'https://rorasocial.com'}),'process.env.NODE_ENV':'"production"'},plugins:[{name:'reviewer-isolated-fixture',setup(b){
 b.onResolve({filter:/^@capacitor\/core$/},()=>({path:path.resolve('docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-cc2bb412/retry-a2/fixture-capacitor.mjs')}));
 b.onResolve({filter:/^livekit-client$/},()=>({path:path.join(root,'tests/fixtures/platform-sweep-call-sdk.mjs')}));
 b.onLoad({filter:/\.[cm]?[jt]sx?$/},args=>{
  if(args.path.includes('/node_modules/'))return;
  let text=readFileSync(args.path,'utf8');inputs[path.relative(root,args.path)]=createHash('sha256').update(text).digest('hex');
  if(args.path.includes('/tests/fixtures/'))text=text.replaceAll("location.hostname !== '127.0.0.1'","window.__PS_PHONE_FIXTURE__ !== true").replaceAll('location.search','window.__PS_QUERY__').replaceAll('`${location.origin}/tests/fixtures/cs1-shape.svg`',JSON.stringify('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="teal"/></svg>')).replaceAll('location.origin',JSON.stringify('https://fixture.invalid'));
  return {contents:text,loader:args.path.endsWith('jsx')?'jsx':'js'};
 });
 }}]});
}
writeFileSync(path.join(out,'source-hashes.json'),JSON.stringify(inputs,null,2));
console.log(JSON.stringify({fixtures:names,inputFiles:Object.keys(inputs).length,productSourceEdited:false,artifactIncluded:false}));
