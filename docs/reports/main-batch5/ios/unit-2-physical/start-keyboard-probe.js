// Passive geometry alongside native keyboard capture; does not focus the field.
const field = [...document.querySelectorAll('textarea')].find(e => { const r=e.getBoundingClientRect(); return r.top>100 && r.bottom<790 && r.width>0; });
if (!field) throw new Error('No visible field');
const form = field.closest('.main-profile-comment-composer-gap') || field.parentElement;
const started = performance.now();
const frames = [];
const sample = () => ({t:Math.round(performance.now()-started),focused:document.activeElement===field,chars:field.value.length,
  field:field.getBoundingClientRect().toJSON(),form:form.getBoundingClientRect().toJSON(),
  viewport:{height:visualViewport.height,top:visualViewport.offsetTop,scale:visualViewport.scale},scrollX,scrollY,
  header:document.querySelector('.main-topbar')?.getBoundingClientRect().toJSON(),
  border:getComputedStyle(field).borderColor,
  scrollports:[...document.querySelectorAll('*')].filter(e=>e.clientHeight>100 && e.scrollHeight>e.clientHeight+20 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map(e=>({class:e.className,top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight}))});
const timer=setInterval(()=>{if(frames.length<1000)frames.push(sample());},32);
window.__b5Keyboard={stop:()=>{clearInterval(timer);delete window.__b5Keyboard;return {method:'passive geometry paired with native tap',frames};}};
return sample();
