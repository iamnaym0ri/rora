import {step,button,prefix,cap,back,tap} from './flow.mjs';
const scale=process.argv[2]||'108';
const open=(label)=>{step('goto',label);step('aria','Open Verse menu');};
open('Reader Reading Room');button('Members');prefix('Roles');cap(`extra-${scale}-roles`);
prefix('Helper');cap(`extra-${scale}-role-editor`);back();back();prefix('Member persona');
cap(`extra-${scale}-member-detail`);
for(const [label,key] of [['Change role','role-assignment'],['Add private note','owner-note'],['Member history','member-history'],['Timeout','timeout']]){prefix(label);cap(`extra-${scale}-${key}`);back();}
back();back();button('Resources');prefix('Source Link');cap(`extra-${scale}-resource-detail`);
step('aria','Edit resource');cap(`extra-${scale}-resource-edit`);back();
prefix('Archive');cap(`extra-${scale}-resource-archive`);button('Cancel');
prefix('Remove from library');cap(`extra-${scale}-resource-remove`);button('Cancel');back();
for(const name of ['Link','Text','File']){button(name);cap(`extra-${scale}-resource-${name}`);back();}
prefix('Import starter pack');cap(`extra-${scale}-packs`);back();back();button('Design');
for(const name of ['Hero image','Background image','Verse search image']){prefix(name);cap(`extra-${scale}-${name.replaceAll(' ','-')}`);back();}
back();button('Health');tap("document.querySelector('.v-command-panel summary')");cap(`extra-${scale}-health-detail`);
open('Hub Switchboard');button('Content and identity');button('Create channel');cap(`extra-${scale}-create-channel`);back();
button('Create room');cap(`extra-${scale}-create-room`);back();prefix('Welcome');cap(`extra-${scale}-edit-room`);back();
prefix('#start-here');cap(`extra-${scale}-edit-channel`);back();prefix('Open access requests');cap(`extra-${scale}-access`);
step('goto','Reports Reader');prefix('Price list');cap(`extra-${scale}-report-detail`);button('Resolve report');cap(`extra-${scale}-report-decision`);
step('goto','Reader member');step('aria','Open Verse menu');
// Member panel has its report command in Moderation, same shared report sheet.
prefix('Report');prefix('RReport this archive');cap(`extra-${scale}-report-sheet`);back();
process.stdout.write('Nested sweep finished\n');
