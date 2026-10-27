import {step,button,prefix,cap,back,tap,text} from './flow.mjs';
import {search} from './extras.mjs';
const t=process.argv[2];
if(t==='reference-fresh'){back();prefix('Synthetic reference');cap('row62-fresh');back();cap('row62-back');}
if(t==='reference-save'||t==='reference-tail'){
 if(t==='reference-save'){text('document.querySelector(".v-command-panel form input")','Synthetic reference');back();}text('document.querySelector("[data-role=resource-url-input]")','https://b6-reader-fixture.local/reference');back();button('Create resource');cap('row62-receipt');prefix('Synthetic reference');cap('row62-fresh');back();cap('row62-back');
}
if(t==='favourites'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');search('curator','reader:edit-curator');cap('row76-destination');tap('document.querySelector("input[type=checkbox]:checked")');button('Save curator profile');cap('row76-receipt');
}
if(t==='favourites-fresh'){
 step('aria','Open Verse menu');search('curator','reader:edit-curator');cap('row76-fresh');back();cap('row76-back');
}
if(t==='design'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');button('Design');cap('row67-design-destination');
}
