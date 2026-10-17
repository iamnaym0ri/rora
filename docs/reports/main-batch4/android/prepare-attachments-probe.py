"""Isolated actual composer/selection handlers; no application API or sends."""
from pathlib import Path
import json, shutil, subprocess
root = Path(__file__).resolve().parents[4]
frontend = root / 'rora-frontend'
out = frontend / 'output/playwright/main-batch4-attachments'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
section = (frontend / 'src/main/messages/MessagesSection.jsx').read_text(encoding='utf-8')
handlers = section[section.index('  const onPickComposerFiles = useCallback('):section.index('  const selectGif = useCallback(')]
fixture = '''import React, {useState, useRef, useEffect, useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router';
import MessageComposer from '../../../src/main/messages/components/MessageComposer.jsx';
import {makeComposerDraft, revokeComposerDraft} from '../../../src/main/messages/lib/messageNormalize.js';
import {ATTACHMENT_RULES, attachmentAccept, attachmentNotice, checkAttachment} from '../../../src/main/messages/lib/attachmentTypes.js';
import '../../../src/index.css';
import '../../../src/App.css';
import '../../../src/theme/theme.css';
import '../../../src/main/main.css';
const state = window.__attach = {created:[], revoked:[], sends:0};
const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
URL.createObjectURL = file => {const url=create(file); state.created.push({url,name:file.name,type:file.type}); return url;};
URL.revokeObjectURL = url => {state.revoked.push(url); revoke(url);};
function Composer() {
 const [composerFiles,setComposerFiles]=useState([]), [composerText,setComposerText]=useState('ordinary draft');
 const [attachmentsNotice,setAttachmentsNotice]=useState(''), [savedDraft,setSavedDraft]=useState({text:'ordinary draft'});
 const [selectedGif,setSelectedGif]=useState(null);
 const composerInputRef=useRef(), fileInputRef=useRef(), filesRef=useRef([]);
 const surface=new URLSearchParams(location.search).get('surface') || 'chat';
 const composerUsesSingleNativeMedia=surface==='channelHub', composerCanSendMedia=true;
 filesRef.current=composerFiles;
 useEffect(()=>()=>filesRef.current.forEach(revokeComposerDraft),[]);
 state.snapshot=()=>({files:composerFiles.map(({id,name,type,size,previewUrl})=>({id,name,type,size,previewUrl})),text:composerText,savedDraft,notice:attachmentsNotice});
 state.pick=files=>onPickComposerFiles({target:{files,value:'selected'}});
 HANDLERS
 return <MessageComposer activeMode={surface==='chat'?'main':'lookInto'} composerCanReply composerCanSendMedia activeSending={false} canSendNow={false}
 composerText={composerText} onChangeComposerText={setComposerText} onSend={()=>state.sends++} fileInputRef={fileInputRef} composerInputRef={composerInputRef}
 onPickComposerFiles={onPickComposerFiles} attachmentAccept={attachmentAccept(surface)} onRemoveComposerFile={removeComposerFile} composerFiles={composerFiles}
 selectedGif={selectedGif} attachmentsNotice={attachmentsNotice} gifEnabled={false} />;
}
function Fixture(){const [mounted,setMounted]=useState(true);state.unmount=()=>setMounted(false);return <main className="main-shell-root is-phone" style={{height:'100dvh',display:'flex',flexDirection:'column',justifyContent:'flex-end'}}>{mounted?<Composer/>:null}</main>;}
createRoot(document.getElementById('root')).render(<MemoryRouter><Fixture/></MemoryRouter>);
'''.replace('HANDLERS', handlers)
(out / 'fixture.jsx').write_text(fixture,encoding='utf-8',newline='\n')
(out / 'index.html').write_text('<!doctype html><html class="main-shell-viewport-lock" data-rora-theme="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fonts/rora-fonts.css"></head><body class="main-shell-viewport-lock"><div id="root" class="main-shell-viewport-lock"></div><script type="module" src="./fixture.jsx"></script></body></html>',encoding='utf-8')
(out / 'vite.config.mjs').write_text("import original from '../../../vite.config.js';\nimport {fileURLToPath} from 'node:url';\nexport default env=>({...original(env),envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url))});\n",encoding='utf-8')
shutil.copyfile(frontend / 'public/brand/default-avatar.png',out / 'photo.png')
shutil.copyfile(root / 'embed-worker/proofs/fixtures/real-encoder/mp4_faststart.mp4',out / 'clip.mp4')
shutil.copyfile(root / 'embed-worker/proofs/fixtures/real-encoder/webm_seekable.webm',out / 'clip.webm')
exe=subprocess.check_output(['node','-p',"require('playwright').chromium.executablePath()"],cwd=frontend,text=True).strip()
(out / 'chromium.config.json').write_text(json.dumps({'browser':{'browserName':'chromium','launchOptions':{'headless':True,'executablePath':exe,'channel':'chromium'},'contextOptions':{'serviceWorkers':'block','viewport':{'width':390,'height':844}}}}),encoding='utf-8')
print(out)
