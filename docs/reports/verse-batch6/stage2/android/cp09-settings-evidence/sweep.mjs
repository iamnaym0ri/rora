import {step,button,prefix,cap,back,tap,text,choose} from './flow.mjs';
const t=process.argv[2], go=name=>step('goto',name), fresh=label=>{back();prefix(label);};
const input="document.querySelector('input:not([type=checkbox]):not([type=search])')";
const replace=(expr,value)=>{tap(expr);step('key','123');for(let i=0;i<80;i++)step('key','DEL');step('text',value);back();};
if(t==='roles'){
 go('Members');prefix('Roles');button('Create role');text(input,'Sweep readers');back();
 tap("document.querySelector('.cp-permissions label')");cap('row04-06-draft');button('Save role');cap('row04-06-receipt');
 back();prefix('Roles');prefix('Sweep readers');cap('row04-06-fresh');back();back();cap('row04-06-back');
}
if(t==='members'){
 go('Members');text("document.querySelector('input[type=search]')",'Member persona');back();cap('row01-search');step('aria','Refresh members');cap('row01-fresh');prefix('Member persona');cap('row01-detail');back();cap('row01-back');prefix('Member persona');
 button('Change role');choose('document.querySelector("select")','mod');button('Review change');cap('row10-confirm');button('Confirm change');cap('row10-receipt');fresh('Member persona');cap('row10-fresh');back();
}
if(t==='actions'){
 go('Members');prefix('Member persona');
 for(const [label,n] of [['Ban',14],['Unban',15],['Remove member',13]]){
  prefix(label);cap(`row${n}-destination`);button('Review change');button('Confirm change');cap(`row${n}-receipt`);fresh('Member persona');cap(`row${n}-fresh`);
 }
}
if(t==='timeout'){
 go('Members mod');prefix('Member persona');prefix('Timeout');text('document.querySelector("textarea")','Fixture timeout explanation');back();button('Review change');cap('row11-confirm');button('Confirm change');cap('row11-receipt');fresh('Member persona');cap('row11-fresh');back();cap('row11-back');
}
if(t==='history'){
 go('Sweep history');prefix('Member persona');prefix('Member history');cap('row17-first');button('Load older history');cap('row17-older');back();prefix('Member history');cap('row17-fresh');back();cap('row17-back');
}
if(t==='report-states'){
 for(const [label,status,n] of [['Review report','reviewing',30],['Escalate report','escalated',31],['Dismiss report','dismissed',33]]){
  go('Reports Hub');prefix('Price list');button(label);cap(`row${n}-confirm`);tap(`[...document.querySelectorAll('.ch-task-confirm button')].find(e=>e.textContent===${JSON.stringify(label)})`);cap(`row${n}-receipt`);back();choose('document.querySelector("select")',status);prefix('Price list');cap(`row${n}-fresh`);back();cap(`row${n}-back`);
 }
}
if(t==='report-older'){
 go('Sweep reports older');choose('document.querySelector("select")','');cap('row28-first');button('Load older reports');cap('row28-older');prefix('Price list');back();cap('row28-back');choose('document.querySelector("select")','resolved');choose('document.querySelector("select")','');cap('row28-fresh');
}
if(t==='report-recover'){
 go('Report conflict');prefix('Price list');button('Resolve report');text('document.querySelector("textarea")','Sweep decision note');back();tap("[...document.querySelectorAll('.ch-task-confirm button')].find(e=>e.textContent==='Resolve report')");cap('row39-unknown');button('Check decision status');cap('row39-checked');back();choose('document.querySelector("select")','resolved');prefix('Price list');cap('row39-fresh');back();cap('row39-back');
}
if(t==='member-recover'){
 go('Sweep unknown member');prefix('Member persona');prefix('Timeout');button('Review change');button('Confirm change');cap('row38-unknown');button('Check current state');cap('row38-checked');back();cap('row38-back');prefix('Continue saved draft');back();
}
if(t==='report-recover-tail'){
 cap('row39-auto-checked');back();choose('document.querySelector("select")','resolved');prefix('Price list');cap('row39-fresh');back();cap('row39-back');
}
if(t==='resources'){
 go('Resources member');cap('row41-list');prefix('Field guide 1');cap('row41-detail');back();cap('row41-back');
 go('Resources');
}
if(t==='resource-tail'){
 button('Load more');prefix('Beyond fifty');cap('row42-page2-detail');back();cap('row42-back');
 text("document.querySelector('input[aria-label=\"Search resources\"]')",'buried search phrase');back();cap('row42-search');prefix('Field guide 62');cap('row42-fresh');back();cap('row42-search-back');
 go('Resources');choose("document.querySelector('[data-role=resource-type-filter]')",'text');choose("document.querySelector('[data-role=resource-visibility-filter]')",'members');cap('row43-filter');prefix('Field guide 1');back();cap('row43-back');choose("document.querySelector('[data-role=resource-status-filter]')",'archived');cap('row44-fresh');prefix('Field guide 4');back();cap('row44-back');
}
if(t==='edit'){
 go('Resources');prefix('Field guide 1');step('aria','Edit resource');text('document.querySelector("textarea")',' Sweep saved description');back();choose('document.querySelector("main select")','public');cap('row52-53-edit');step('aria','Save resource');cap('row52-53-receipt');back();prefix('Field guide 1');cap('row52-53-fresh');back();cap('row52-53-back');
}
if(t==='narrow'){
 go('Narrowing refused');prefix('Field guide 1');step('aria','Edit resource');choose('document.querySelector("main select")','public');step('aria','Save resource');cap('row53-refusal');back();cap('row53-kept');
}
if(t==='stored'){
 go('Sweep stored upload');button('Check saved resource');cap('row90-check');button('Open saved upload');cap('row90-detail');back();cap('row90-back');button('Continue draft');cap('row80-90-draft');back();cap('row80-90-back');
}
if(t==='old'){
 go('Sweep old upload');cap('row81-pending');button('Check saved resource');cap('row81-checked');back();cap('row81-back');
}
if(t==='stored-tail'){prefix('Continue saved resource draft');cap('row80-90-draft');back();cap('row80-90-back');}
if(t==='retry-tail'){button('Keep editing');button('Retry same addition');cap('row79-retried');back();prefix('Sweep 79');cap('row79-fresh');back();cap('row79-final-back');}
if(t==='recover-create'){
 const variant=process.argv[3],n=process.argv[4];go(variant);button('Text');text('document.querySelector("input")','Sweep '+n);back();text('document.querySelector("textarea")','Retained fixture text');back();tap("document.querySelector('[data-role=resource-form-submit]')");cap(`row${n}-unknown`);button('Check saved resource');cap(`row${n}-checked`);back();cap(`row${n}-back`);
}
if(t==='lost-resource'){
 const [variant,label,n]=process.argv.slice(3);go(variant);
 if(label==='Restore')choose("document.querySelector('[data-role=resource-status-filter]')",'archived');
 prefix(label==='Restore'?'Field guide 4':'Field guide 1');prefix(label);cap(`row82-${n}-confirm`);
 if(label!=='Restore')tap("[...document.querySelectorAll('[role=alertdialog] button')].find(e=>['Confirm','Yes, do it'].includes(e.textContent.trim()))");
 cap(`row82-${n}-unknown`);button('Check saved resource');cap(`row82-${n}-checked`);back();cap(`row82-${n}-back`);
}
if(t==='life'){
 go('Sweep lost Verse restore');cap('row84-before');prefix('Restore');cap('row84-unknown');
}
if(t==='leave'){
 go('Sweep lost leave');prefix('Leave Verse');cap('row85-confirm');button('Leave Verse');cap('row85-unknown');button('Retry leaving');cap('row85-settled');
}
