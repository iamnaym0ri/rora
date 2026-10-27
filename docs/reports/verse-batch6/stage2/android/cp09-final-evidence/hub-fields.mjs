import {step,button,prefix,cap,back,text,tap,choose} from './flow.mjs';
const task=process.argv[2];
if(task==='room'){
 text(`document.querySelector('input[aria-label="Room name"]')`,' revised');back();text('document.querySelector("input[aria-label=Topic]")',' Synthetic topic');back();button('Save');cap('row119-120-saved');back();prefix('Welcome');cap('row119-120-fresh');back();prefix('#start-here');cap('row123-129-before');
}
if(task==='channel'){
 for(const [label,value] of [['Channel name',' revised'],['Slug','-revised'],['Topic',' Synthetic channel topic']]){text(`document.querySelector('input[aria-label="${label}"]')`,value);back();}
 cap('row123-129-fields');
}
