// Temporary in-app button into the installed public native-return event owner.
// This is NOT an OS Universal Link test. No network mutation is performed.
if(window.__b5Links)throw Error('Previous link probe remains');
const panel=document.createElement('div');panel.id='b5-link-probe';panel.style.cssText='position:fixed;left:10px;right:10px;top:110px;z-index:2147483000;background:black;color:white;padding:10px';
const traces=[],events=[];let timer=null;
function sample(){return {at:performance.now(),path:location.pathname+location.search,cover:!!document.querySelector('.native-launch-hold'),profile:!!document.querySelector('.main-profile-section'),visiblePosts:[...document.querySelectorAll('.main-profile-focused-post-card[data-post-key]')].filter(n=>n.getBoundingClientRect().height>0).map(n=>({id:n.dataset.postKey,rect:n.getBoundingClientRect().toJSON()})),post:[...document.querySelectorAll('[data-post-key]')].map(n=>n.dataset.postKey),dialogs:[...document.querySelectorAll('[role=dialog]')].map(n=>n.getAttribute('aria-label'))};}
const ready=e=>events.push(e.detail);window.addEventListener('rora:share-destination-ready',ready);
function link(name,url){const b=document.createElement('button');b.textContent=name;b.style.cssText='padding:12px;color:white;background:#441322;border:1px solid white;margin:3px';b.onclick=e=>{traces.push({tap:name,trusted:e.isTrusted,before:sample()});clearInterval(timer);timer=setInterval(()=>traces.push(sample()),16);setTimeout(()=>clearInterval(timer),12000);window.dispatchEvent(new CustomEvent('rora:oauth-return',{detail:url}));};panel.appendChild(b);}
link('Profile','https://rorasocial.com/s/profile/iamnaym0ri');
link('Main post 72','https://rorasocial.com/s/post/72');
document.body.appendChild(panel);
window.__b5Links={add:link,result:()=>({traces,events,now:sample()}),destroy(){clearInterval(timer);window.removeEventListener('rora:share-destination-ready',ready);panel.remove();delete window.__b5Links;}};
return {buttons:[...panel.querySelectorAll('button')].map(n=>({text:n.textContent,rect:n.getBoundingClientRect().toJSON()}))};
