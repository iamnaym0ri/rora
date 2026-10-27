import {step,tap,button,prefix,cap,back,choose,text} from './flow.mjs';
const task=process.argv[2];
const search=(value,id)=>{
  const input='document.querySelector(".v-command-panel input")';
  if(step('read',`(${input}).value`).value)throw Error('Search must start empty');
  step('tap',input);step('text',value);back();step('command',id);
};
if(task==='h3-reopen'){
  search('access','owner:access-requests');
  step('reveal',"[...document.querySelectorAll('p')].find(e=>e.textContent==='No individual channel grants.')");
  cap('h3-final-withdrawn-fresh-history');back();
  button('Overview');cap('h3-final-summary');
}
if(task==='r5-fresh'){
  choose("[...document.querySelectorAll('select')].find(e=>e.getAttribute('aria-label')==='Report status')",'resolved');
  cap('r5-final-resolved-queue');prefix('Price list');cap('r5-final-reopened-detail');
}
if(task==='r4-exit'){
  search('featured','reader:feature-work');button('A place for thought 2');step('aria','Work options');
  button('Feature this work');cap('r4-final-feature-saved');back();back();
  step('aria','Close Command Panel');step('aria','Open Verse menu');
  button('Exit Verse');cap('r4-exit-main');
}
if(task==='r4-fresh'){
  search('featured','reader:feature-work');cap('r4-final-fresh-list');
  button('A place for thought 2');step('aria','Work options');cap('r4-final-still-featured');
  back();back();back();cap('r4-final-panel-back');
}
