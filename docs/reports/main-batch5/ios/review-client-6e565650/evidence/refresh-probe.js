document.querySelector('.main-profile-section').scrollTop=0;
document.querySelector('.main-profile-stream-shell').scrollTop=0;
window.__b5RefreshProbe={setup:'DOM scroll position only; the next pull is native',requests:[],samples:[],before:performance.now()};
window.__b5RefreshObserver=new PerformanceObserver(items=>{for(const e of items.getEntries())if(e.name.includes('/main/'))window.__b5RefreshProbe.requests.push({path:new URL(e.name).pathname,at:e.startTime});});
window.__b5RefreshObserver.observe({type:'resource'});
window.__b5RefreshTimer=setInterval(()=>{const p=window.__b5RefreshProbe;p.samples.push({at:performance.now(),outer:document.querySelector('.main-profile-section')?.scrollTop,stream:document.querySelector('.main-profile-stream-shell')?.scrollTop,indicator:document.querySelector('.main-profile-pull-indicator')?{class:document.querySelector('.main-profile-pull-indicator').className,opacity:getComputedStyle(document.querySelector('.main-profile-pull-indicator')).opacity,transform:getComputedStyle(document.querySelector('.main-profile-pull-indicator')).transform}:null,refreshNodes:[...document.querySelectorAll('[class*=refresh],[aria-label*=refresh],[role=progressbar]')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.className)});},50);
return {ready:true,route:location.pathname};
