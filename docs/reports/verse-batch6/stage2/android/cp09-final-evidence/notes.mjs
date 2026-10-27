import {step,button,cap,back,text} from './flow.mjs';
const mode=process.argv[2]||'refuse',n=mode==='save'?114:77;
text(`[...document.querySelectorAll('[role=dialog] textarea')].filter(e=>!e.id).at(-1)`,' Synthetic note.');back();button('Save identity');cap(`row${n}-result`);
if(mode!=='save'){button('Cancel');cap('row77-exit-guard');}
