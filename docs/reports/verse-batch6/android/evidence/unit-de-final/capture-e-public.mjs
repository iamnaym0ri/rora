import {pause,save,read,byLabel,key,tap,scale,textButton,capture,run,dir} from './matrix.mjs';
import {existsSync} from 'node:fs';
if(!existsSync(new URL('./chooser-install.json',import.meta.url)))throw Error('Safe pause before public for the Verse chooser correction');
// Last fixture case. The control reloads to an anonymous public projection;
// it changes no legitimate account and the adapter denies all external writes.
await tap(textButton('Open signed-out gallery fixture'));await pause(1200);
for(const size of [100,200]){
 scale(size,'E-public');const s=await capture('E-public-home-'+size,'.sw-phone');
 if(!s.route.startsWith('/showcase/')||s.buttons.some(b=>b.label==='Open Verse menu'))throw Error('Public entry authority');
}
scale(100,'E-public');await tap(byLabel('Share wall'));await pause(500);
await capture('E-public-share-wall','body');
save('E-public-proof',read(`window.__B6_DEVICE_FIXTURE__`));
await tap(`document.querySelector('.sw-phone-piece')`);await pause(350);
for(const size of [100,200]){
 scale(size,'E-public');await capture('E-public-work-'+size,'.sw-phone');
 if(read(`!!document.querySelector('[data-role=showcase-discussion],button[aria-label="Manage work"]')`))throw Error('Public private controls');
}
scale(100,'E-public');await tap(byLabel('Share work'));await pause(600);
run(['shot',dir+'E-public-work-share.png']);const status=run(['status']);save('E-public-work-share-status',status);if(!status.topActivity?.startsWith('com.rorasocial.app/'))await key('BACK');
await capture('E-public-work-share-dismissed','.sw-phone');
