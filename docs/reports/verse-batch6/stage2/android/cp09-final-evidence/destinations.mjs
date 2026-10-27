import {step,button,prefix,cap,back,tap,text,choose} from './flow.mjs';
const search=(value,id)=>{tap('document.querySelector(".v-command-panel input")');step('text',value);back();tap(`[...document.querySelectorAll('[data-command-id]')].find(e=>e.dataset.commandId===${JSON.stringify(id)})`);};
const task=process.argv[2];
if(task==='reader-new'||task==='showcase-new'||task==='share'||task==='channel'){
 const [variant,query,id,n]=task==='reader-new'?['Reader Reading Room','publish','reader:new-work',111]:task==='showcase-new'?['Showcase Home Rail','new','showcase:new-work',133]:task==='share'?['Showcase Home Rail','share','showcase:share-wall',139]:['Hub Switchboard','activity','stats:channel-activity',103];
 step('goto',variant);step('aria','Open Verse menu');search(query,id);cap(`row${n}-destination`);back();cap(`row${n}-back`);
}
if(task==='note-entry'){
 step('goto','Reader refused note');step('aria','Open Verse menu');search('identity','reader:edit-profile');back();cap('row77-final-entry');
}
if(task==='hub-report'){
 step('goto','Hub Switchboard');step('aria','Open Verse menu');search('report','moderation:report-verse');cap('row19-hub-form');text('document.querySelector(".v-sheet textarea")','Synthetic verse target check');back();button('Send report');cap('row19-hub-sent');button('Close');step('aria','Open Verse menu');button('Moderation');prefix('Kiln Assembly');cap('row19-hub-target');back();cap('row19-hub-back');
}
if(task==='note-good-entry'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');search('identity','reader:edit-profile');back();cap('row114-entry');
}
if(task==='note-reopen'){
 step('command','reader:edit-profile');back();cap('row77-reentry');button('Cancel');back();cap('row77-final-back');
}
if(task==='old'){
 step('goto','Sweep old upload');button('Check saved resource');cap('row81-final-check');step('aria','Back');cap('row81-final-back');
}
if(task==='partial'||task==='unknown'||task==='hidden'){
 const n=task==='hidden'?93:91;step('goto',task==='partial'?'Sweep partial':task==='unknown'?'Sweep placement unknown':'Sweep hidden settlement');button('Text');text('document.querySelector("main input")',`Final ${task}`);back();text('document.querySelector("main textarea")','Retained fixture text');back();tap("document.querySelector('[data-role=resource-form-submit]')");cap(`row${n}-${task}-initial`);button('Check saved resource');cap(`row${n}-${task}-checked`);step('aria','Back');cap(`row${n}-${task}-back`);
}
