import {step,button,prefix,cap,back,tap} from './flow.mjs';
const task=process.argv[2];
if(task==='human-fresh'){back();button('Resources');cap('row142-fresh');prefix('Synthetic image');cap('row142-detail');back();cap('row142-back');}
if(task==='admission'){
 const n=process.argv[3];button('Check saved resource');cap(`row${n}-checked`);button('Retry same addition');cap(`row${n}-retried`);back();cap(`row${n}-back`);
}
if(task==='admission-fresh'){
 const n=process.argv[3];prefix('Synthetic image');cap(`row${n}-detail`);step('aria','Back');prefix('Synthetic image');cap(`row${n}-fresh`);step('aria','Back');cap(`row${n}-return`);
}
if(task==='old-draft'){
 button('Keep editing');cap('row81-kept');button('Discard draft');cap('row81-discarded');back();button('Resources');cap('row81-reentry');
}
if(task==='partial-fresh'||task==='unknown-fresh'){
 const name=task==='partial-fresh'?'partial':'unknown';prefix(`Final ${name}`);cap(`row91-${name}-fresh-detail`);step('aria','Back');cap(`row91-${name}-final-back`);
}
if(task==='hidden-reentry'){
 button('Keep editing');cap('row93-kept');step('aria','Back');button('Discard changes');cap('row93-discarded');button('Check saved resource');cap('row93-reentry');
}
