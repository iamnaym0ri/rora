// Read-only compositor: checks direct text, control values and placeholders.
// It composites alpha backgrounds AND foregrounds through every group opacity.
function commandTextContrast(root) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = value => { ctx.clearRect(0,0,1,1); ctx.fillStyle = value; ctx.fillRect(0,0,1,1); const c=[...ctx.getImageData(0,0,1,1).data]; return [c[0],c[1],c[2],c[3]/255]; };
  const over = (a,b) => { const alpha=a[3]+b[3]*(1-a[3]); return alpha ? [0,1,2].map(i=>(a[i]*a[3]+b[i]*b[3]*(1-a[3]))/alpha).concat(alpha) : [0,0,0,0]; };
  const lum = c => c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const rows=[],unsupported=[];
  for (const element of [root,...root.querySelectorAll('*')]) {
    if (element.closest('svg,script,style') || !element.getClientRects().length) continue;
    const css=getComputedStyle(element), rect=element.getBoundingClientRect();
    if(!rect.width||!rect.height||css.visibility!=='visible')continue;
    const text=[...element.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
    const control=element.matches('select') ? element.selectedOptions[0]?.textContent : element.matches('input:not([type=hidden],[type=checkbox],[type=radio],[type=file],[type=range]),textarea') ? element.value||element.placeholder : '';
    if(!text&&!control)continue;
    const placeholder=!text&&!element.value&&!!element.placeholder;
    const ink=placeholder?getComputedStyle(element,'::placeholder'):css;
    const paintedInk=ink.webkitTextFillColor && ink.webkitTextFillColor!=='currentcolor' ? ink.webkitTextFillColor : ink.color;
    let fg=rgba(paintedInk); if(placeholder)fg[3]*=Number(ink.opacity);
    let candidates=[{fg,bg:[0,0,0,0]}]; const chain=[];
    for(let e=element;e;e=e.parentElement){
      const style=getComputedStyle(e);
      let layers=[rgba(style.backgroundColor)];
      if(style.backgroundImage!=='none') {
        // Bound gradients by every stop, including transparent stops. The
        // fixtures use sRGB gradients on one side of the text luminance. All
        // stop combinations must pass, not merely an average background.
        const stops=style.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g);
        if(!stops||/url\(/.test(style.backgroundImage)) unsupported.push({text:text||control,class:element.className,background:style.backgroundImage});
        else layers=stops.map(c=>over(rgba(c),rgba(style.backgroundColor))).concat(layers);
      }
      candidates=candidates.flatMap(c=>layers.map(layer=>{
        const f=over(c.fg,layer),b=over(c.bg,layer);f[3]*=Number(style.opacity);b[3]*=Number(style.opacity);return {fg:f,bg:b};
      }));
      // Identical colour paths need not be sampled repeatedly.
      candidates=[...new Map(candidates.map(c=>[JSON.stringify(c),c])).values()];
      chain.push({class:e.className,background:style.backgroundColor,image:style.backgroundImage,opacity:style.opacity});
    }
    const samples=candidates.map(c=>{
      const fg=over(c.fg,[255,255,255,1]),bg=over(c.bg,[255,255,255,1]);
      const a=lum(fg),b=lum(bg);return {fg,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    }).sort((a,b)=>a.ratio-b.ratio);
    const {fg:foreground,bg:background,ratio}=samples[0];
    rows.push({text:text||control,tag:element.tagName,class:element.className,placeholder,disabled:element.matches(':disabled')||!!element.closest('.is-disabled'),font:css.fontFamily,size:css.fontSize,foreground:paintedInk,compositedForeground:foreground,compositedBackground:background,backgroundSamples:samples.length,ratio,chain});
  }
  return {rows,unsupported,failures:rows.filter(r=>!Number.isFinite(r.ratio)||r.ratio<4.5)};
}

const root=document.querySelector(ROOT_SELECTOR);if(!root)throw Error('Missing capture root');
const frame=root.getBoundingClientRect(),a=document.activeElement,cover=Math.max(innerHeight-visualViewport.height,Number(window.__roraKeyboardCover)||0,parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0);
const rows=[...root.querySelectorAll('h1,h2,h3,button,input,textarea,select')].filter(e=>e.getBoundingClientRect().height&&e.getBoundingClientRect().bottom>0&&e.getBoundingClientRect().top<innerHeight&&!e.closest('[inert],.dsx-specbox,.ch-phone-context-nav,.ch-phone-room-tabs')).map(e=>({text:e.innerText||e.getAttribute('aria-label'),r:e.getBoundingClientRect().toJSON(),font:getComputedStyle(e).fontFamily,label:e.getAttribute('aria-label')}));
const contrast=commandTextContrast(root);
return {at:new Date().toISOString(),method:'Native screenshot and touch; Inspector measurements',origin:location.origin,route:location.pathname+location.search,outer:scrollY,scale:visualViewport.scale,cover,visible:innerHeight-cover,viewport:{height:innerHeight,vv:visualViewport.height,top:visualViewport.offsetTop},frame:frame.toJSON(),overlays:[...root.querySelectorAll('.main-gif-modal-card')].map(e=>e.getBoundingClientRect().toJSON()),field:{tag:a.tagName,rect:a.getBoundingClientRect().toJSON(),label:a.getAttribute('aria-label'),value:a.value},rows,overflow:rows.filter(e=>e.r.left<frame.left-1||e.r.right>frame.right+1),contrast:contrast.failures.filter(r=>!r.disabled&&!r.chain.some(c=>Number(c.opacity)===0||/dsx-specbox|dsx-sr/.test(c.class))),contrastRows:contrast.rows.map(({text,ratio,class:cls,placeholder,disabled})=>({text,ratio,class:cls,placeholder,disabled})),images:[...root.querySelectorAll('img')].map(e=>({src:e.src,naturalWidth:e.naturalWidth,naturalHeight:e.naturalHeight})),floor:root.querySelector('.ch-phone-floor')?.scrollTop,inert:!!document.querySelector('.rora-verse-runtime [inert]'),text:root.innerText};
