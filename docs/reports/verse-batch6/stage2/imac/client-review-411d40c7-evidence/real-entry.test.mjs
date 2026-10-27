// Independent source/fixture proof. No DOM, HTTP, database, app build or device.
// Actual candidate AST expressions/functions execute with explicit hook/transport doubles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
const root=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const ref=process.env.CP_TEST_SOURCE_REF || '411d40c7490cbd5a4d65026f194eb1ff655f522c';
const baseline=path.join(root,'.b6-builds/cp09-3c5c32d3');
const require=createRequire(import.meta.url);
const ts=require(path.join(root,'.b6-builds/release-9a2ca7cc/rora-frontend/node_modules/typescript'));
const {compileVersePayload}=require(path.join(baseline,'backend-logic/verseArch/templateCompiler/compiler.cjs'));
assert.equal(execFileSync('git',['rev-parse',`${ref}:backend-logic`],{encoding:'utf8'}),execFileSync('git',['rev-parse','3c5c32d3:backend-logic'],{encoding:'utf8'}));
const source=file=>execFileSync('git',['show',`${ref}:rora-frontend/src/${file}`],{encoding:'utf8'});
const host='blocks/features/showcase/ShowcaseHost.jsx', editor='blocks/features/showcase/ShowcaseStatementEditor.jsx';
const ast=file=>ts.createSourceFile(file,source(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
function find(file,predicate){const tree=ast(file),matches=[];function walk(n){if(predicate(n))matches.push(n);ts.forEachChild(n,walk);}walk(tree);assert.equal(matches.length,1);return {node:matches[0],tree};}
function evaluate(expression,bindings){const out=ts.transpileModule('const subject = '+expression+';',{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,module:ts.ModuleKind.None}});return new Function(...Object.keys(bindings),out.outputText+';return subject;')(...Object.values(bindings));}
function actualFunction(file,name,bindings){const {node,tree}=find(file,n=>(ts.isFunctionDeclaration(n)&&n.name?.text===name)||(ts.isVariableDeclaration(n)&&n.name.getText()==name));let expression=node;if(ts.isVariableDeclaration(node)){expression=node.initializer;if(ts.isCallExpression(expression)&&expression.expression.getText()==='useCallback')expression=expression.arguments[0];}return evaluate(expression.getText(tree).replace(/^export\s+(?:default\s+)?/,''),bindings);}
const config={name:'Synthetic Statement Review',slug:'synthetic-statement-review',tone:'intimate',privacy:'public',hero:{type:'palette',value:'#cf4a3a'},archetype:'gallery_showcase',recipe:'showcase_wall',variant:'studio_lookbook',recipeStarter:'starter_studio_lookbook',tagline:'Current canonical statement',description:'Description fallback'};
function project(tagline=config.tagline){const result=compileVersePayload('aesthetic_club',{...config,tagline},{verseId:9700});assert.equal(result.valid,true,JSON.stringify(result.errors));return result.payload;}
const fixture={verse:project()};
assert.equal(Object.hasOwn(fixture.verse,'builder_config'),false);
assert.equal(fixture.verse.manifest.builderSurface.tagline,config.tagline);
writeFileSync(new URL('./real-entry-fixture.json',import.meta.url),JSON.stringify(fixture,null,2)+'\n');
function initial(rawPayload){const {node,tree}=find(host,n=>ts.isPropertyAssignment(n)&&n.name.getText()==='statementValue');return evaluate(node.initializer.getText(tree),{verse:{rawPayload}});}
function mount(initialValue,onSaved,response){let durable,hookIndex=0;const states=[],requests=[],notices=[],effects=[];const React={createElement:(type,props,...children)=>({type,props:props||{},children})};
 const render=actualFunction(editor,'ShowcaseStatementEditor',{React,Check:'Check',X:'X',RotateCcw:'Retry',useDurableDraft:(_scope,seed)=>{durable??=structuredClone(seed);return [durable,fn=>{durable=typeof fn==='function'?fn(durable):fn;},{discard:()=>notices.push('discarded'),notice:''}];},useState:seed=>{const i=hookIndex++;states[i]??=seed;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},useRef:seed=>({current:seed}),useEffect:fn=>effects.push(fn),nativeSessionBoundary:{account:()=>9701},recoveryOwner:()=>()=>true,recoveryStore:{get:()=>durable,flush:async()=>true},generateIdempotencyKey:()=> 'synthetic-statement-key',axios:{patch:async(url,body)=>{requests.push({url,body:structuredClone(body)});return {data:{verse:response||{builder_config:{tagline:'FROZEN PRE-CUTOVER'},compiled_payload:project(body.builder_config.tagline)}}};}},confirmRora:m=>notices.push(m),failRora:m=>notices.push(m),showcaseDefiniteFailure:()=>false,showcaseFailureNotice:e=>String(e)});
 const tree=render({verseId:9700,initialValue,actions:{readRuntime:async()=>{}},onClose(){},onSaved});effects.forEach(fn=>fn());
 const nodes=[];function walk(n){if(!n||typeof n!=='object')return;nodes.push(n);for(const child of n.children||[])for(const value of Array.isArray(child)?child:[child])walk(value);}walk(tree);
 const save=nodes.find(n=>n.props['aria-label']==='Save statement');assert.ok(save);return {save,requests,notices,durable:()=>durable};}
const observations={source:ref,fixtureKeys:Object.keys(fixture.verse),canonical:config.tagline,initial:initial(fixture)};
// Record actual failure state before each assertion; TAP failures remain failures.
test('real compiled entry opens with canonical raw statement, without builder_config',()=>{assert.equal(initial(fixture),config.tagline);});
test('unchanged Save sends no PATCH and cannot clear the current statement',async()=>{const m=mount(initial(fixture));observations.unchangedSaveDisabled=m.save.props.disabled;if(!m.save.props.disabled)await m.save.props.onClick();observations.unchangedRequests=m.requests;observations.unchangedNotices=m.notices;assert.equal(m.requests.length,0);});
test('post-save editor uses compiled response and survives fresh entry without local builder_config',async()=>{let rawPayload=structuredClone(fixture);const expected='Canonical new statement';const response={builder_config:{tagline:'FROZEN PRE-CUTOVER'},compiled_payload:project(expected)};const applyVerseUpdate=actualFunction('verseNav.jsx','applyVerseUpdate',{setRawPayload:update=>{rawPayload=update(rawPayload);}});const onSaved=actualFunction(host,'onStatementSaved',{verse:{rawPayload,applyVerseUpdate,refreshRecipeState:async()=>{}},setComposer(){},refresh:async()=>{}});const m=mount(expected,onSaved,response);await m.save.props.onClick();observations.afterSave={localValue:initial(rawPayload),localCanonical:rawPayload.verse.manifest.builderSurface.tagline,responseCanonical:response.compiled_payload.manifest.builderSurface.tagline,frozenResponse:response.builder_config.tagline};rawPayload={verse:response.compiled_payload};observations.afterFreshEntry=initial(rawPayload);assert.equal(observations.afterSave.localCanonical,expected,'confirmed canonical projection should be consumed');assert.equal(initial(rawPayload),expected,'fresh entry must retain authoritative raw value');});
test('stale builder_config injected by a Design update cannot override canonical statement',()=>{const withStale={verse:{...project(),builder_config:{tagline:'FROZEN PRE-CUTOVER'}}};observations.staleColumnInitial=initial(withStale);assert.equal(initial(withStale),config.tagline);});
test('blank raw tagline remains blank, distinct from description fallback',()=>{assert.equal(initial({verse:project('')}),'');});
process.on('exit',()=>writeFileSync(new URL('./real-entry-observations.json',import.meta.url),JSON.stringify(observations,null,2)+'\n'));
