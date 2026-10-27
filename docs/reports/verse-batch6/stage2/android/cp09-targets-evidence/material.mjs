import {step,text,button,cap,back} from './flow.mjs';
const field=label=>`[...document.querySelectorAll('.v-command-panel label')].find(e=>e.textContent.trim().startsWith('${label}')).querySelector('input')`;
text(field('Title'),'CP09 field materials');text(field('URL'),'https://example.invalid/cp09-material');
cap('material-keyboard');button('Create resource');cap('material-created');back();
step('key','BACK');
step('button','Resources');
step('prefix','CP09 field materials');cap('material-fresh-detail');
