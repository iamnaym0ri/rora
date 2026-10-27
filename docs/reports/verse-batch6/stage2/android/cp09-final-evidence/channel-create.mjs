import {step,button,prefix,cap,back,text,tap} from './flow.mjs';
for(const [label,value] of [['Name','Synthetic channel'],['Slug','synthetic-channel'],['Topic','Synthetic channel description']]){text(`document.querySelector('input[aria-label="${label}"]')`,value);back();}
step('aria','Kind');button('media');button('Create channel');cap('row124-126-saved');back();prefix('#Synthetic channel');cap('row124-126-fresh');back();cap('row119-131-back');
