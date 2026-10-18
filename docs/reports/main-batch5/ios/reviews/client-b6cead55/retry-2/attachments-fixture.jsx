// Physical review harness. Exact candidate components; no upload/send/store.
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import MessageComposer from 'b5/MessageComposer';
import { ATTACHMENT_RULES, checkAttachment } from 'b5/attachmentTypes';
import { reorderAttachments } from 'b5/reorderAttachments';
const mount=document.createElement('div');mount.id='b5-component-fixture';
mount.style.cssText='position:fixed;inset:0;z-index:2147482000;background:black;color:white;padding:100px 16px 80px;overflow:auto;box-sizing:border-box';document.body.appendChild(mount);
const root=createRoot(mount), urls=[], events=[];
for(const type of ['touchstart','touchmove','touchend','click'])mount.addEventListener(type,e=>events.push({type,trusted:e.isTrusted,at:performance.now()}),true);
function Fixture(){
 const [files,setFiles]=useState([]),[notice,setNotice]=useState(''),input=useRef(null),text=useRef(null);
 window.__b5Components.result=()=>({count:files.length,order:files.map(f=>f.id),types:files.map(f=>f.type),sizes:files.map(f=>f.size),notice,events,rects:[...mount.querySelectorAll('[data-attachment-id]')].map(n=>({id:n.dataset.attachmentId,...n.getBoundingClientRect().toJSON()})),filenameNodes:mount.querySelectorAll('.main-chat-compose-file-name').length,gridCount:mount.querySelectorAll('.is-grouped-media > *').length});
 const pick=e=>{const valid=Array.from(e.target.files||[]).map(f=>checkAttachment(f,'chat'));setNotice(valid.some(f=>!f.ok)?'Some files were refused':'');setFiles(valid.filter(f=>f.ok).slice(0,ATTACHMENT_RULES.chat.maxFiles).map((r,i)=>{const url=URL.createObjectURL(r.file);urls.push(url);return{id:`picked-${i+1}`,name:r.file.name,type:r.file.type,size:r.file.size,previewUrl:url};}));e.target.value='';};
 return <section className="main-shell-root is-phone" style={{height:'auto',background:'black'}}>
 <p>Isolated composer. Pick five. Send disabled.</p>
 <MessageComposer activeMode="main" composerCanReply composerCanSendMedia canSendNow={false} activeSending={false} composerText="" onChangeComposerText={()=>{}} fileInputRef={input} composerInputRef={text} composerFiles={files} onPickComposerFiles={pick} onRemoveComposerFile={id=>setFiles(fs=>fs.filter(f=>f.id!==id))} onReorderComposerFiles={(a,b)=>setFiles(fs=>reorderAttachments(fs,a,b))} gifEnabled={false} attachmentsNotice={notice}/>
 <p>Layout-only pending group, following preview order.</p>
 <div className="main-chat-row is-self is-pending"><div className="main-chat-media is-grouped-media" data-media-count={files.length}>{files.map(f=>f.type.startsWith('video/')?<div key={f.id} className="main-chat-attachment-video"><video src={f.previewUrl} playsInline controls preload="metadata" /></div>:<button key={f.id} className="main-chat-attachment-link is-image"><img src={f.previewUrl}/></button>)}</div></div>
 </section>;
}
window.__b5Components={destroy(){root.unmount();mount.remove();urls.forEach(URL.revokeObjectURL);delete window.__b5Components;}};
root.render(<MemoryRouter><Fixture/></MemoryRouter>);
