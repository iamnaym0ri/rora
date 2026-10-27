// Isolated DOM setup only, never product CSS or navigation proof.
// Supplied fixture omits .is-phone, the Verse overlay wrappers and viewport-fit.
// Restore their source-defined shape: verseNav.jsx runtime marker, Verse.jsx
// overlay wrappers, verse-reader-phone.css:106-116, vite.mobile.config.mjs.
if(location.origin!=='capacitor://b6-reader-fixture.local')throw Error('fixture only');
document.querySelector('meta[name=viewport]').content='width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
const main=document.querySelector('main.cp-prototype');
main.classList.add('is-phone');
const root=main.querySelector('.rd-command-page');
if(root&&!root.classList.contains('v-overlay-root')){
 root.classList.add('v-overlay-root','variant-modal');
 root.style.removeProperty('height'); // supplied fixture's inline 100% overrides the real keyboard-aware CSS
 const panel=document.createElement('div');panel.className='v-overlay-panel v-overlay-panel--command-panel';
 const sheet=document.createElement('div');sheet.className='v-sheet';
 while(root.firstChild)sheet.appendChild(root.firstChild);
 panel.appendChild(sheet);root.appendChild(panel);
}
document.querySelector('.cp-review-controls').style.display='none';
return {method:'fixture scaffold setup, not a product change',root:main.className,overlay:root?.className,viewport:document.querySelector('meta[name=viewport]').content};
