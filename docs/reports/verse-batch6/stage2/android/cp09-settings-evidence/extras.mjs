import {step,button,prefix,cap,back,tap,text,choose} from './flow.mjs';
export const search=(value,id)=>{const input='document.querySelector(".v-command-panel input")';step('tap',input);step('text',value);back();tap(`[...document.querySelectorAll('[data-command-id]')].find(e=>e.dataset.commandId===${JSON.stringify(id)})`);};
const t=process.argv[2];
if(t==='decline-reopen'){search('access','owner:access-requests');cap('row26-fresh');back();cap('row26-back');}
if(t==='access-request'){step('goto','Sweep access request');step('aria','Open Verse menu');search('access','comms:request-access');cap('row23-form');text('document.querySelector(".v-sheet textarea")','Fixture access request');back();button('Send request');cap('row23-receipt');button('Done');cap('row23-back');}
if(t==='decline'){
 step('goto','Hub access journey');step('aria','Open Verse menu');search('access','owner:access-requests');cap('row26-request');step('aria','Deny request 799');button('Deny request');cap('row26-receipt');back();search('access','owner:access-requests');cap('row26-fresh');back();cap('row26-back');
}
if(t==='decline-tail'){
 tap("[...document.querySelectorAll('[data-command-id]')].find(e=>e.dataset.commandId==='owner:access-requests')");cap('row26-request');step('aria','Deny request 799');button('Deny request');cap('row26-receipt');back();search('access','owner:access-requests');cap('row26-fresh');back();cap('row26-back');
}
if(t==='position'){
 step('goto','Appearance');prefix('Hero image');tap('document.querySelector("input[type=range]")');step('key','22');button('Save position');cap('row66-receipt');back();prefix('Hero image');cap('row66-fresh');back();cap('row66-back');
}
if(t==='addons'){
 step('goto','Add-ons');cap('row69-destination');
}
if(t==='invites'){
 step('goto','Invites');cap('row20-22-entry');prefix('Create invite link');button('Create invite');cap('row20-receipt');back();prefix('Active invite links');cap('row21-fresh');prefix('Revoke link');cap('row22-confirm');
}
if(t==='role-refusals'){
 for(const [name,n] of [['Sweep role in use','86-inuse'],['Sweep role conflict','86-conflict']]){
  step('goto',name);prefix('Roles');prefix('Helper');text("document.querySelector('input:not([type=checkbox])')",' sweep');back();button('Save role');cap(`row${n}-refused`);back();cap(`row${n}-back`);
 }
}
if(t==='member-report'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');button('Members');prefix('Member persona');prefix('Report member');cap('row18-form');
}
if(t==='resource-report'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');button('Resources');prefix('Source Link');step('aria','Report resource');cap('row59-form');
}
if(t==='reference'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');search('reference','reader:add-reference');cap('row62-destination');
}
if(t==='legacy'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');search('customize','reader:design');cap('row68-destination');
}
