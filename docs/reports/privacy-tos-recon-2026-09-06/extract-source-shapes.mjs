// Static extraction only; application modules are not executed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const root=process.cwd(),out=path.dirname(new URL(import.meta.url).pathname);
const require=createRequire(path.join(root,'rora-frontend/package.json'));
const {parse}=require('@babel/parser');
const files=execFileSync('rg',['--files','backend-logic','rora-frontend/src','rora-admin-portal/src','rora-landing/src','rora-waitlist/src','aestheticBuilder','-g','!**/node_modules/**','-g','!**/dist/**','-g','!**/*-dist/**'],{encoding:'utf8'}).trim().split('\n').filter(p=>/\.(m?js|cjs|jsx|ts|tsx)$/.test(p)&&!/(?:^|\/)(?:tests|__tests__|__harness__|fixtures)\//.test(p));
const key=n=>n?.name??n?.value??null;
const shape=n=>{
 if(n?.type==='ObjectExpression')return {type:'object',fields:n.properties.filter(p=>p.type==='ObjectProperty').map(p=>({name:String(key(p.key)??'[computed]'),...shape(p.value)})),spreads:n.properties.filter(p=>p.type==='SpreadElement').map(p=>key(p.argument)||'[expression]')};
 if(n?.type==='ArrayExpression')return {type:'array',element_shapes:n.elements.filter(Boolean).filter(x=>['ObjectExpression','ArrayExpression'].includes(x.type)).map(shape)};
 return {type:n?.type||'unknown',reference:n?.type==='Identifier'?n.name:undefined};
};
const shapes=[],gaps=[];
for(const file of files){
 const source=fs.readFileSync(file,'utf8');let ast;
 try{ast=parse(source,{sourceType:'unambiguous',plugins:['jsx',...(file.endsWith('.ts')||file.endsWith('.tsx')?['typescript']:[])]});}catch(e){gaps.push({path:file,error:'parse_failed',line:e.loc?.line});continue;}
 const walk=(node,anc=[])=>{
  if(!node||typeof node!=='object')return;
  if(node.type==='ObjectExpression'){
   const parent=anc.at(-1);let label=null;
   if(parent?.type==='CallExpression'&&parent.arguments.includes(node)){
    const callee=key(parent.callee?.property)||key(parent.callee);
    if(/insert|upsert|update|emit|record|Event|Signal|Payload|Subject|Report|invoke|textPart|json|object/.test(callee||''))label=callee;
   }
   if(parent?.type==='VariableDeclarator'&&/payload|context|meta|profile|event|row|attachment|request|snapshot|SCHEMA|DEFAULT/.test(parent.id?.name||''))label=parent.id.name;
   if(parent?.type==='ObjectProperty'&&/^(?:metadata|meta|context|payload|profiledata|acc_settings|settings|attachments|data|body|recommendationTraits)$/.test(String(key(parent.key))))label=String(key(parent.key));
   if(label)shapes.push({id:'SH-'+crypto.createHash('sha256').update(file+':'+node.loc.start.line+':'+node.loc.start.column+':'+label).digest('hex').slice(0,12),path:file,line:node.loc.start.line,column:node.loc.start.column,label,...shape(node),evidence_strength:'static field-shape candidate; reachability and spreads need flow evidence'});
  }
  for(const [k,v] of Object.entries(node)){if(['loc','start','end','extra','comments','tokens'].includes(k))continue;if(Array.isArray(v))for(const x of v)walk(x,[...anc,node]);else if(v&&typeof v==='object')walk(v,[...anc,node]);}
 };walk(ast);
}
fs.writeFileSync(path.join(out,'source-payload-shapes.json'),JSON.stringify({method:'Babel static AST extraction; field names/types/references only, no literal values; object spreads are explicitly unresolved',inspected_files:files.length,shapes,gaps},null,2)+'\n');
const clean=s=>s.replace(/\s+/g,' ').trim().replace(/[\w.+-]+@(?:gmail|outlook|hotmail|yahoo)\.com/gi,'[historical personal-domain public contact redacted]');
const policies=[];
for(const [doc,file]of[['terms','rora-frontend/src/pages/TermsOfService.jsx'],['privacy','rora-frontend/src/pages/PrivacyPolicy.jsx']]){
 for(const version of ['working_tree','committed_head']){
  const source=version==='working_tree'?fs.readFileSync(file,'utf8'):execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'});
  const ast=parse(source,{sourceType:'module',plugins:['jsx']});const claims=[];let section='';
  const visit=n=>{
   if(!n||typeof n!=='object')return;
   if(n.type==='ObjectProperty'&&key(n.key)==='id'&&n.value.type==='StringLiteral')section=n.value.value;
   if(n.type==='JSXElement'){
    const tag=n.openingElement.name.name;
    const txt=x=>x?.type==='JSXText'?x.value:x?.type==='StringLiteral'?x.value:x?.type==='JSXExpressionContainer'?txt(x.expression):(x?.children||[]).map(txt).join('');
    if(['h2','p','li'].includes(tag)){
     const text=clean(txt(n));
     if(tag==='h2')section=text.replace(/^\d+\.\s*/, '').toLowerCase().replace(/[^a-z0-9]+/g,'-');
     else if(text&&!/^(Last updated:|Sign in|You accepted|Accepted|Required version|Not yet|Current version)/.test(text))claims.push({id:`CLAIM-${doc}-${version}-${claims.length+1}`,section,text,path:file,line:n.loc.start.line});
    }
   }
   for(const[k,v]of Object.entries(n)){if(['loc','start','end','extra','comments'].includes(k))continue;if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object')visit(v);}
  };visit(ast);
  policies.push({id:`DOC-${doc}-${version}`,doc,version,path:file,source_sha256:crypto.createHash('sha256').update(source).digest('hex'),claims});
  fs.writeFileSync(path.join(out,`${doc}-${version}-extracted.txt`),claims.map(c=>`${c.section}\n${c.text}`).join('\n\n')+'\n');
 }
}
fs.writeFileSync(path.join(out,'policy-claims.json'),JSON.stringify(policies,null,2)+'\n');
for(const file of fs.readdirSync(out).filter(n=>n.endsWith('.txt'))){const p=path.join(out,file);fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace(/[\w.+-]+@(?:gmail|outlook|hotmail|yahoo)\.com/gi,'[historical personal-domain public contact redacted]'));}
process.stdout.write(JSON.stringify({files:files.length,shapes:shapes.length,parse_gaps:gaps,policy_claims:policies.map(d=>({id:d.id,claims:d.claims.length}))})+'\n');
