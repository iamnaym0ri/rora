import {step,button,prefix,cap,back,text,choose} from './flow.mjs';
step('goto','Roles duplicate');prefix('Roles');prefix('Helper');
text("document.querySelector('input:not([type=checkbox]):not([type=search])')",' CP09');back();
button('Save role');cap('duplicate-role-refused');
step('goto','Role removed');prefix('Member persona');button('Change role');
choose("document.querySelector('select')",'helper');
cap('unknown-role-before');button('Review change');cap('unknown-role-confirm');
button('Confirm change');cap('unknown-role-refused');
