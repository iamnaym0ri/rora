const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const sheet = document.querySelector('.main-friends-sheet');
const list = sheet?.querySelector('.main-friends-list');
if (location.pathname !== '/main/feed' || !list?.isConnected || !list.clientHeight || !list.clientWidth) throw Error('Expected returned measurable Friends');
const before = list.scrollTop;
const range = list.scrollHeight - list.clientHeight;
// Simulated user-intent notification plus the browser's real scroll setter.
// This is not a trusted finger gesture or proof of native gesture arbitration.
list.dispatchEvent(new Event('touchstart', {bubbles:true}));
const requested = before > 1 ? before / 2 : Math.min(5, range);
list.scrollTop = requested;
const actual = list.scrollTop;
await wait(900);
const retained = list.scrollTop;
const scroll = {before,integerRange:range,requested,actual,retained,meaningfulChange:Math.abs(actual-before)>=1,stable:Math.abs(actual-retained)<0.1};
sheet.querySelector('[aria-label="Close"]').click();
await wait(900);
const cleanup = {sheetAbsent:!document.querySelector('.main-friends-sheet'),dialogs:document.querySelectorAll('[role="dialog"]').length,inert:document.querySelectorAll('[inert]').length,bodyOverflow:document.body.style.overflow,htmlOverflow:document.documentElement.style.overflow,focusLabel:document.activeElement?.getAttribute('aria-label'),activeIsEditable:!!document.activeElement?.matches('input,textarea,[contenteditable=true]')};
return {at:new Date().toISOString(),method:'Bounded inspector: simulated touch-start intent, actual DOM scroll readback, Close button activation',scroll,cleanup,pass:scroll.meaningfulChange&&scroll.stable&&cleanup.sheetAbsent&&cleanup.dialogs===0&&cleanup.inert===0&&cleanup.bodyOverflow!=='hidden'&&cleanup.htmlOverflow!=='hidden'&&!cleanup.activeIsEditable,limitations:['Existing short list only','No trusted physical finger gesture or interactive edge-Back certification','Delayed resize/session protections carried from exact-source independent review']};
