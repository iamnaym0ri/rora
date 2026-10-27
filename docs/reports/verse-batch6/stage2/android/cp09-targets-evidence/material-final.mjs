import {step,text,button,prefix,cap,back} from './flow.mjs';
step('goto','Showcase Home Rail');step('aria','Open Verse menu');button('Content and identity');prefix('Add a material');
const field=label=>`[...document.querySelectorAll('.v-command-panel label')].find(e=>e.textContent.trim().startsWith('${label}')).querySelector('input')`;
text(field('Title'),'CP09 final materials');text(field('URL'),'https://example.invalid/cp09-material');
cap('material-final-keyboard');button('Create resource');cap('material-final-created');back();back();
button('Resources');prefix('CP09 final materials');cap('material-final-fresh-detail');back();back();
step('aria','Close Command Panel');step('aria','Studio Materials');cap('material-final-wall-shelf');
