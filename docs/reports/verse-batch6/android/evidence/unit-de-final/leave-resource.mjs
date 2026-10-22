import {key,tap,byLabel,scale} from './matrix.mjs';
await key('BACK');scale(100,'resource-stop');await tap(byLabel('Close create form'));await tap(byLabel('Back to Verse menu'));await tap(`document.querySelector('.v-command-panel-index-exit')`);
