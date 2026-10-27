import {step,button,prefix,cap,back,tap,text,choose} from './flow.mjs';
const t=process.argv[2];
if(t==='report-submit'||t==='report-tail'){
 const n=process.argv[3];if(t==='report-submit'){text('document.querySelector("textarea")',`Synthetic row ${n} review`);back();button('Send report');cap(`row${n}-receipt`);}button('Close');step('aria','Open Verse menu');button('Reports');cap(`row${n}-fresh-queue`);back();cap(`row${n}-back`);
}
if(t==='report-queue'){button('Moderation');cap('row18-moderation');}
if(t==='resource-report-tail'){tap(`[...document.querySelectorAll("button")].find(e=>e.getAttribute("aria-label")==="Report resource")`);cap('row59-form');text('document.querySelector("textarea")','Synthetic resource review');back();button('Send report');cap('row59-receipt');button('Close');step('aria','Open Verse menu');button('Moderation');cap('row59-fresh-queue');back();cap('row59-back');}
if(t==='packs')for(const mode of ['default','library_only']){
 step('goto','Resource packs');button('Import starter pack');cap(`row60-${mode}-list`);prefix('Community reference kit');if(mode==='library_only')button('Library only');cap(`row60-${mode}-preview`);button('Import pack');cap(`row61-${mode}-receipt`);back();back();cap(`row61-${mode}-back`);prefix('Imported reference 1');cap(`row61-${mode}-fresh`);back();cap(`row61-${mode}-return`);
}
if(t==='addons'||t==='addons-tail'){
 if(t==='addons'){step('goto','Add-ons');prefix('Attach');}button('Connect service');cap('row70-final-attached');prefix('Detach');cap('row70-final-confirm');button('Yes, do it');cap('row70-final-fresh');back();cap('row70-final-back');
}
if(t==='narrow'){
 step('goto','Narrowing refused');prefix('Field guide 1');step('aria','Edit resource');choose('document.querySelector("main select")','members');step('aria','Save resource');cap('row53-final-refusal');back();cap('row53-final-kept');
}
if(t==='assets'){
 step('goto','Sweep assets');cap('row54-managed-excluded');prefix('Local fixture link');cap('row46-destination');
}
if(t==='life'){
 step('goto','Sweep lost Verse restore');prefix('Danger zone');cap('row84-before');prefix('Fixture community');cap('row84-unknown');button('Check saved status');cap('row84-checked');button('Retry same change');cap('row84-settled');back();prefix('Danger zone');cap('row84-fresh');back();cap('row84-back');
}
if(t==='leave-tail'){button('Leave this Verse');cap('row85-confirm');prefix('Leave Fixture');cap('row85-unknown');}
if(t==='leave-retry'){button('Retry leaving');cap('row85-settled');back();cap('row85-back');}
if(t==='visual-lost'){prefix('Apply replacement');cap('row83-unknown');button('Check image update');cap('row83-checked');back();prefix('Hero image');cap('row83-fresh');back();cap('row83-back');}
if(t==='role-lost'){step('goto','Sweep unknown roles');prefix('Roles');prefix('Helper');text('document.querySelector("input:not([type=checkbox])")',' settled');back();button('Save role');cap('row38-roles-unknown');button('Check current state');cap('row38-roles-checked');back();cap('row38-roles-back');}
