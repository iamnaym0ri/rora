window.__b5CentreObserver?.disconnect();cancelAnimationFrame(window.__b5CentreFrame);
window.__b5CentreFrames=[];let until=0;
const sample=()=>{const el=document.querySelector('.main-shared-verse-dialog'),ov=document.querySelector('.main-shared-verse-overlay');
 if(el){const b=el.getBoundingClientRect(),s=getComputedStyle(el);window.__b5CentreFrames.push({at:performance.now(),height:b.height,top:b.top,transform:s.transform,opacity:getComputedStyle(ov).opacity,closing:ov.classList.contains('is-closing')});}
 else window.__b5CentreFrames.push({at:performance.now(),absent:true});
 if(performance.now()<until)window.__b5CentreFrame=requestAnimationFrame(sample);
};
window.__b5CentreObserver=new MutationObserver(()=>{if(performance.now()<until)return;until=performance.now()+1200;sample();});
window.__b5CentreObserver.observe(document.querySelector('.main-shell-root'),{subtree:true,childList:true,attributes:true,attributeFilter:['class','style']});
return {ready:true,method:'DOM animation samples supporting subsequent native input, not touch proof'};
