import {mkdirSync,writeFileSync} from 'node:fs';
const out=new URL('../../../rora-frontend/output/playwright/c7batch/',import.meta.url);
mkdirSync(out,{recursive:true});
writeFileSync(new URL('vite.config.mjs',out),`import base from '../../../vite.config.js';\nexport default env=>({...base(env),cacheDir:'output/playwright/c7batch/vite-cache',server:{...base(env).server,hmr:false}});\n`);
writeFileSync(new URL('fullscreen.html',out),`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0} #list{position:absolute;top:70px;left:0;width:414px;height:689px;overflow:auto;overflow-anchor:none} .row{box-sizing:border-box;min-height:160px;border:1px solid gray} video{display:block;width:300px;height:300px} button{position:fixed;top:0} </style></head><body><div id="root"></div><script type="module" src="/output/playwright/c7batch/fullscreen.jsx"></script></body></html>`);
writeFileSync(new URL('fullscreen.jsx',out),`import React,{useRef,useState} from 'react';import{createRoot}from'react-dom/client';import useMessageScroll from '/src/main/messages/hooks/useMessageScroll.js';
function Fixture(){const scrollerRef=useRef(null);const[count,setCount]=useState(40),[key,setKey]=useState('first');const hook=useMessageScroll({scrollerRef,conversationKey:key,ready:true,messageCount:count,lastMessageKey:String(count),canLoadOlder:true,onReachTop:()=>{window.olderCalls++;return false}});
window.olderCalls??=0;window.fixture={append:()=>setCount(n=>n+1),switch:()=>setKey('second'),jump:hook.jumpToBottom};
return <><button onClick={hook.jumpToBottom}>Jump</button><div id="list" ref={scrollerRef} data-key={key}>{Array.from({length:count},(_,i)=><div className="row" key={i} data-message-id={i+1}>Message {i+1}{(i===20||i===39)&&<video controls playsInline data-fixture-video={i+1}/>}</div>)}</div></>}
createRoot(document.getElementById('root')).render(<Fixture/>);`);
