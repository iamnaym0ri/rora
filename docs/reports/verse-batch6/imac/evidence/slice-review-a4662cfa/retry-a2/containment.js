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
    const control=element.matches('select') ? element.selectedOptions[0]?.textContent : element.matches('input:not([type=hidden]),textarea') ? element.value||element.placeholder : '';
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

// Read-only geometry shared by the isolated browser sweep and A16 evidence.
function commandContainment(root) {
  const selectors = 'h1,h2,h3,h4,button,input,textarea,select,label,[class*="-headline"],[class*="-subhead"],[class*="-title"],[class*="-card"],[class*="-group"],[class*="-surface"],[class*="-row"],.v-command-panel-control-commands,.v-command-panel-section-actions,.v-command-panel-insights-state > strong,.rd-cmsg';
  const rows = [];
  const failures = [];
  const px = value => parseFloat(value) || 0;
  for (const element of root.querySelectorAll(selectors)) {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (!rect.width || !rect.height || style.visibility === 'hidden' || style.position === 'absolute' || style.position === 'fixed') continue;
    const parent = element.parentElement;
    const box = parent.getBoundingClientRect();
    const parentStyle = getComputedStyle(parent);
    const left = box.left + px(parentStyle.borderLeftWidth) + px(parentStyle.paddingLeft);
    const right = box.right - px(parentStyle.borderRightWidth) - px(parentStyle.paddingRight);
    const row = { tag: element.tagName, class: element.className, text: (element.getAttribute('aria-label') || element.textContent || '').trim().slice(0, 90), left: rect.left, right: rect.right, allowedLeft: left, allowedRight: right, parent: parent.className, font: style.fontFamily, size: style.fontSize };
    rows.push(row);
    if (rect.left < left - 1 || rect.right > right + 1) failures.push({ ...row, kind: 'box' });
    // A control can fit an already-overflowing label. Check the full inset
    // chain too, so a wide ancestor cannot make that control a false pass.
    for (let ancestor = parent.parentElement; ancestor && root.contains(ancestor); ancestor = ancestor.parentElement) {
      const bounds = ancestor.getBoundingClientRect();
      const css = getComputedStyle(ancestor);
      const aLeft = bounds.left + px(css.borderLeftWidth) + px(css.paddingLeft);
      const aRight = bounds.right - px(css.borderRightWidth) - px(css.paddingRight);
      if (rect.left < aLeft - 1 || rect.right > aRight + 1) { failures.push({ ...row, kind: 'ancestor-inset', ancestor: ancestor.className, ancestorLeft: aLeft, ancestorRight: aRight }); break; }
    }
    // Headings can paint outside their box even when their grid item fits.
    if (element.matches('h1,h2,h3,h4,[class*="-headline"],[class*="-subhead"],[class*="-title"]')) {
      const range = document.createRange();
      range.selectNodeContents(element);
      for (const line of range.getClientRects()) {
        if (line.left < rect.left - 1 || line.right > rect.right + 1) failures.push({ ...row, kind: 'heading-text', textLeft: line.left, textRight: line.right });
      }
    }
  }
  // Canvas resolves CSS Color 4 (including color-mix's color(srgb ...)) to
  // byte channels; treating its 0..1 channels as 0..255 gives false failures.
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const rgb = value => { context.clearRect(0, 0, 1, 1); context.fillStyle = value; context.fillRect(0, 0, 1, 1); const c = [...context.getImageData(0, 0, 1, 1).data]; return [c[0], c[1], c[2], c[3] / 255]; };
  const luminance = color => color.slice(0, 3).map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
  const resourceContrast = [...root.querySelectorAll('.v-command-panel-resource-row-main > strong, .v-command-panel-resource-row-main > span, .v-command-panel-resource-tags > span, .v-command-panel-resource-type-icon')].map(element => {
    let background = [255, 255, 255];
    const chain = [];
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) chain.unshift(ancestor);
    for (const ancestor of chain) {
      const color = rgb(getComputedStyle(ancestor).backgroundColor);
      const alpha = color[3] ?? 1;
      background = background.map((c, i) => c * (1 - alpha) + color[i] * alpha);
    }
    const foreground = rgb(getComputedStyle(element).color);
    const composite = foreground.slice(0, 3).map((c, i) => c * foreground[3] + background[i] * (1 - foreground[3]));
    const a = luminance(composite), b = luminance(background);
    return { text: element.textContent, foreground, background, contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
  });
  return { rows, failures, resourceContrast, outer: window.scrollX, scale: document.documentElement.dataset.roraTextScale || '1' };
}

if(!window.__B6_DEVICE_FIXTURE__)throw new Error('fixture required');const root=document.querySelector('.rd-command-page .v-command-panel');if(!root)throw new Error('panel required');const c=commandTextContrast(root),g=commandContainment(root);const sample=document.querySelector('[data-b6-state-samples]');return {at:new Date().toISOString(),path:location.pathname,method:'read-only Inspector geometry and composited color; native screenshots/input separate',viewport:{width:innerWidth,height:innerHeight,vvHeight:visualViewport.height,zoom:visualViewport.scale},adjust:document.documentElement.style.webkitTextSizeAdjust,outerY:scrollY,rows:g.rows,failures:g.failures,contrast:{...c,rows:c.rows.map(({chain,...r})=>r)},probe:{rootFont:getComputedStyle(document.documentElement).fontSize},sample:sample?{scrollTop:sample.scrollTop,clientHeight:sample.clientHeight,scrollHeight:sample.scrollHeight}:null};