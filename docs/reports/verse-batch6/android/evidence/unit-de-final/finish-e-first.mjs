import {readFileSync} from 'node:fs';
import {tap,byLabel,command,scale,capture,textButton,keyboard,exit} from './matrix.mjs';
const prefix='E-homeRail-whiteCube-V2',origin=JSON.parse(readFileSync(new URL(prefix+'-origin.json',import.meta.url)));
await tap(byLabel('Close statement and keep draft'));scale(100,prefix);
await command('design:studio','Design Studio');
for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-studio-'+size,'.rd-studio-page');}
scale(100,prefix);await tap(byLabel('Open design map'));await tap(`document.querySelector('button[data-section="wall_canvas"]')`);await tap(textButton('Edit'));
for(const size of [100,200]){scale(size,prefix);await keyboard(prefix+'-studio-color-'+size,`document.querySelector('.dsx-prop[data-property="wallBackground"] .stc-hex input')`,'.rd-studio-page');}
await tap(byLabel('Close Design Studio'));await exit(prefix,origin);
