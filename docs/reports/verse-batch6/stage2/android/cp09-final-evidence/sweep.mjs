import {step,button,prefix,cap,back,tap,text,choose} from './flow.mjs';
export const search=(value,id)=>{tap('document.querySelector(".v-command-panel input")');step('text',value);back();tap(`[...document.querySelectorAll('[data-command-id]')].find(e=>e.dataset.commandId===${JSON.stringify(id)})`);};
const t=process.argv[2];
if(t==='studio'){
 step('aria','Open Verse menu');button('Design');cap('row67-origin');prefix('Open Design Studio');cap('row67-studio');back();cap('row67-clean-back');
}
if(t==='studio-dirty'){prefix('Open Design Studio');cap('row67-reopened');}
if(t==='info'){
 for(const [label,n] of [['Overview',94],['Insights',100],['Health',104],['Activity',106],['Setup',108],['About member',109]]){step('goto',label);cap(`row${n}-entry`);back();cap(`row${n}-back`);}
}
if(t==='hub-info'){step('goto','Hub insights');cap('row102-entry');}
if(t==='access'){step('goto','Sweep access request');step('aria','Open Verse menu');search('access','comms:request-access');cap('row23-destination');}
if(t==='favourites'){step('goto','Reader Reading Room');step('aria','Open Verse menu');search('curator','reader:edit-curator');tap('document.querySelector("input[type=checkbox]:checked")');button('Save curator profile');cap('row76-saved');}
if(t==='hub'){step('goto','Hub controls');cap('row119-131-entry');}
if(t==='invites'){step('goto','Reader Reading Room');step('aria','Open Verse menu');search('invite','comms:invite');cap('row20-entry');}
