import {step,button,prefix,cap,back,tap,text} from './flow.mjs';
const search=(value,id)=>{tap('document.querySelector(".v-command-panel input")');step('text',value);back();tap(`[...document.querySelectorAll('[data-command-id]')].find(e=>e.dataset.commandId===${JSON.stringify(id)})`);};
const task=process.argv[2];
if(task==='member-report'){
 step('goto','Hub Switchboard');step('aria','Open Verse menu');button('Members');prefix('Member persona');prefix('Report member');text('document.querySelector(".v-sheet textarea")','Synthetic member target check');back();button('Send report');cap('row18-final-sent');button('Close');step('aria','Open Verse menu');button('Moderation');
 tap(`[...document.querySelectorAll('button')].filter(e=>e.textContent.trim().startsWith('Member persona')).at(-1)`);cap('row18-final-target');back();cap('row18-final-back');
}
if(task==='archive-room'){
 step('goto','Hub controls');prefix('Reading room');button('Archive');cap('row122-final-confirm');button('Yes, do it');cap('row122-final-saved');back();cap('row122-final-fresh');
}
if(task==='archive-channel'){
 step('goto','Hub controls');prefix('#general');button('Archive channel');cap('row130-final-confirm');button('Yes, do it');cap('row130-final-saved');back();cap('row130-final-fresh');
}
if(task==='favourites'){
 step('goto','Reader Reading Room');step('aria','Open Verse menu');search('curator','reader:edit-curator');tap('document.querySelector("input[type=checkbox]:checked")');button('Save curator profile');cap('row76-final-saved');back();back();cap('row76-before-exit');
}
if(task==='about'){
 step('goto','Reader member');step('aria','Open Verse menu');button('About');cap('row110-entry');
}
if(task==='favourites-fresh'){
 tap(`[...document.querySelectorAll('.main-verses-mobile-card')].find(e=>e.textContent.includes('Daylight Rooms')).querySelector('button.main-verses-mobile-enter')`);cap('row76-runtime-entry');step('aria','Open Verse menu');search('curator','reader:edit-curator');cap('row76-runtime-fresh');back();cap('row76-runtime-back');
}
if(task==='notes-fresh'){
 back();button('Exit Verse');cap('row114-exit');tap(`[...document.querySelectorAll('.main-verses-mobile-card')].find(e=>e.textContent.includes('Daylight Rooms')).querySelector('button.main-verses-mobile-enter')`);cap('row114-runtime-entry');step('aria','Open Verse menu');search('identity','reader:edit-profile');back();cap('row114-runtime-fresh');button('Cancel');back();cap('row114-final-back');
}
