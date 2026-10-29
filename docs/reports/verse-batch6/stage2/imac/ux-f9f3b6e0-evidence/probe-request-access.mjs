import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const root=process.cwd();
const require=createRequire(root+'/.b6-builds/ux-f9f3b6e0/rora-frontend/package.json');
const {transformSync}=require('esbuild');
const file=fs.readFileSync(root+'/.b6-builds/ux-f9f3b6e0/rora-frontend/src/blocks/features/actionSheetBlock.jsx','utf8');
const start=file.indexOf('function RequestAccessSheet('), end=file.indexOf('\nfunction ',start+20);
const code=transformSync(file.slice(start,end)+'\nglobalThis.subject=RequestAccessSheet;', {loader:'jsx',jsxFactory:'h',jsxFragment:'Fragment'}).code;
const h=(type,props,...children)=>({type:typeof type==='string'?type:type.name,props:props||{},children:children.flat(Infinity)});
const ctx={h,Fragment:'Fragment',useState:v=>[v,()=>{}],CommandChoice:function CommandChoice(){},axios:{post:()=>{throw Error('network forbidden')}}};vm.createContext(ctx);vm.runInContext(code,ctx);
const flatten=n=>n&&typeof n==='object'?[n,...(n.children||[]).flatMap(flatten)]:[];
const results=[];
for(const count of [0,1,2]) {
 for(const supplied of [false,true]){
  const tree=ctx.subject({payload:supplied?{channelId:101}:{},ctx:{verseId:71,verseRooms:[{name:'Fixture room',channels:Array.from({length:count},(_,i)=>({id:101+i,name:'Fixture '+i}))}]},close:()=>{}});
  const nodes=flatten(tree);const submit=nodes.find(n=>n.props['data-role']==='sheet-submit');
  results.push({channelCount:count,suppliedChannel:supplied,pickerCount:nodes.filter(n=>n.type==='CommandChoice').length,submitPresent:!!submit,submitDisabled:submit?.props.disabled??null});
 }
}
const one=results.find(x=>x.channelCount===1&&!x.suppliedChannel);
console.log(JSON.stringify({method:'I: isolated JSX render of exact RequestAccessSheet source; no HTTP',results,oneChannelSettingDeadEnd:one.submitDisabled===true&&one.pickerCount===0},null,2));
if(!(one.submitDisabled===true&&one.pickerCount===0))throw Error('hypothesis not reproduced');
