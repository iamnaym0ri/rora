const button = [...document.querySelectorAll('button')].find(node => node.getAttribute('aria-label') === 'Feed');
if (!button) throw Error('Feed navigation control unavailable');
if (document.activeElement?.matches('input,textarea,[contenteditable=true]')) throw Error('Editable active');
button.click();
const deadline = Date.now() + 12000;
while (Date.now() < deadline && !document.querySelector('[aria-label="Open Friends Corner"]')) await new Promise(resolve => setTimeout(resolve, 100));
await new Promise(resolve => setTimeout(resolve, 700));
return {at:new Date().toISOString(),path:location.pathname,phoneFeed:!!document.querySelector('.main-feed-section.is-phone-feed'),friendsControl:!!document.querySelector('[aria-label="Open Friends Corner"]'),viewport:{width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth}};
