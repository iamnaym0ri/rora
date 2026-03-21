const yt="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ01234567890",Le=new WeakMap,ke=new WeakMap,ft=(n,l)=>{const u=n.body||n.documentElement,o=n.createElement("div"),r=n.createElement("div");return o.style.position="absolute",o.style.overflow="hidden",o.style.visibility="hidden",o.style.pointerEvents="none",o.style.inset="-9999px auto auto -9999px",r.style.fontFamily=l,r.style.display="inline",r.style.visibility="hidden",r.style.fontSize="100px",r.style.fontWeight="normal",r.style.fontStyle="normal",r.style.letterSpacing="normal",r.style.lineHeight="normal",r.style.whiteSpace="nowrap",o.appendChild(r),u.appendChild(o),{container:o,tester:r}},Fe=(n,l)=>{const{container:u,tester:o}=ft(n,l);let r="";for(const v of yt)o.textContent=v,r+=`${v}:${o.offsetWidth}x${o.offsetHeight}|`;return u.remove(),r},bt=n=>{const l=Le.get(n);if(l)return l;const u=n.body||n.documentElement,o=n.createElement("iframe");o.style.visibility="hidden",o.style.position="absolute",o.style.pointerEvents="none",o.style.inset="-9999px auto auto -9999px",u.appendChild(o);const r=o.contentDocument?.documentElement,v=r?window.getComputedStyle(r,null).getPropertyValue("font-family"):"serif";return o.remove(),Le.set(n,v),v},wt=(n,l)=>{const u=l,r=`${bt(n)}, ${l}`.split(","),v=Fe(n,u);for(const h of r){const y=h.trim();if(y&&v===Fe(n,y))return y}return""},ee=n=>{const l=Number.parseInt(n,10).toString(16);return l.length===1?`0${l}`:l},$t=n=>{const l=n.match(/rgba?\(([^)]+)\)/i);if(!l)return n;const[u="0",o="0",r="0"]=l[1].split(",").map(v=>v.trim());return`#${ee(u)}${ee(o)}${ee(r)}`},xt=n=>{const l=window.getComputedStyle(n,null),u=l.getPropertyValue("font-family").trim(),o=l.getPropertyValue("color").trim();return{color:o,colorHex:$t(o),fontFamily:u,fontSize:l.getPropertyValue("font-size").trim(),fontStyle:l.getPropertyValue("font-style").trim(),fontWeight:l.getPropertyValue("font-weight").trim(),letterSpacing:l.getPropertyValue("letter-spacing").trim(),lineHeight:l.getPropertyValue("line-height").trim(),renderedFont:wt(n.ownerDocument,u)||"Unknown",textTransform:l.getPropertyValue("text-transform").trim()}},Et=n=>{const l=n.ownerDocument,u=n.tagName.toLowerCase(),o=ke.get(l),r=o?.get(u);if(r)return r;const v=l.body||l.documentElement,h=l.createElement("iframe");h.style.visibility="hidden",h.style.position="absolute",h.style.pointerEvents="none",h.style.inset="-9999px auto auto -9999px",v.appendChild(h);const y=h.contentDocument,g=new Map;if(y?.body){const d=y.createElement(u);y.body.appendChild(d);const p=h.contentWindow?.getComputedStyle(d);if(p)for(let M=0;M<p.length;M+=1){const E=p.item(M);!E||E.startsWith("--")||g.set(E,p.getPropertyValue(E).trim())}}h.remove();const w=o||new Map;return w.set(u,g),ke.set(l,w),g},St=n=>{const l=window.getComputedStyle(n),u=Et(n),o=new Set,r=[],v=[];for(let y=0;y<l.length;y+=1){const g=l.item(y);if(!g||o.has(g)||g.startsWith("--"))continue;const w=l.getPropertyValue(g).trim();if(!w)continue;o.add(g);const d={name:g,value:w};r.push(d),u.get(g)!==w&&v.push(d)}const h=y=>y.sort((g,w)=>{const d=g.name.startsWith("-"),p=w.name.startsWith("-");return d!==p?d?1:-1:g.name.localeCompare(w.name)});return h(r),h(v),{allEntries:r,visibleEntries:v}};(async n=>{const l={banner:"show",computed:"show",dom:"show",font:"show",hw:"show",layout:"show",pin:"show"},u=await chrome.storage.sync.get(["options"]);let o=Object.assign({},l,u.options||{});const r=`chrome-extension://${chrome.runtime.id}/options/index.html`,v="pesticide-shadow-host",h="pesticide_ui_prefs",y=n.location.hostname||"__default__",g="__global__",w=()=>{n.open(r,"_blank")};let d=document.getElementById(v);d&&d.remove(),d=document.createElement("div"),d.id=v,d.style.all="initial",d.style.position="fixed",d.style.left="0",d.style.top="0",d.style.zIndex="2147483647",document.body.appendChild(d);const p=d.attachShadow({mode:"open"}),M=document.createElement("style");M.textContent=await fetch(chrome.runtime.getURL("result.css")).then(e=>e.text()),p.appendChild(M);const E=document.createElement("style");E.id="pesticide-page-style",document.head.appendChild(E);const c=document.createElement("div");c.id="pesticide-card",c.innerHTML=`
    <div class="drag-handle" id="pesticide-drag-handle">
      <div class="drag-dots" aria-hidden="true">⋮⋮⋮</div>
      <div id="pesticide-pin-tip" class="pin-tip" aria-live="polite"></div>
      <div class="toolbar">
        <button id="pesticide-pin-btn" title="Pin/Unpin banner" type="button">📌</button>
        <button id="pesticide-options-btn" title="Open options" type="button">⚙</button>
        <button id="pesticide-hide-btn" title="Hide/Show banner (same as Ctrl)" type="button">◱</button>
        <button id="pesticide-close-btn" title="Quit inspector (same as Esc)" type="button">×</button>
      </div>
    </div>
    <div class="content" id="pesticide-content"></div>
    <div class="resize-handle resize-right" data-resize="right"></div>
    <div class="resize-handle resize-bottom" data-resize="bottom"></div>
    <div class="resize-handle resize-corner" data-resize="corner"></div>
  `,p.appendChild(c);const z=p.getElementById("pesticide-content"),O=p.getElementById("pesticide-drag-handle"),Me=p.getElementById("pesticide-close-btn"),He=p.getElementById("pesticide-hide-btn"),U=p.getElementById("pesticide-pin-btn"),Ie=p.getElementById("pesticide-options-btn"),N=p.getElementById("pesticide-pin-tip");let H=o?.banner==="hide",k=!1,_=!1,te=0,ne=0,S=null,j="",V=!1,C=null,se=0,ie=0,oe=0,ae=0,I=null,le=!1,W=!1,R=!1;const L=(e,t=0)=>{const s=parseFloat(e||"");return Number.isFinite(s)?s:t},x=(e,t,s)=>Math.min(Math.max(e,t),s),a=e=>String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\"/g,"&quot;").replace(/'/g,"&#39;"),q=e=>{const t=(e||"").trim();return t==="0px"||t==="0"||t==="none"?"–":t},re=e=>e.endsWith("px")?e.slice(0,-2):e,$=e=>re(q(e)),D=e=>{const t=q(e);return t==="–"?"":re(t)},ce=e=>e.trim().replace(/^['"]+|['"]+$/g,"").toLowerCase(),de=["`outline` doesn't affect layout - perfect for debugging without shifting elements.","`aspect-ratio: 1` makes a perfect square from any width.","`gap` works in both Flexbox and Grid - no more margin hacks.","`clamp(min, preferred, max)` replaces many responsive media queries.","`currentColor` inherits the element's text color for borders, shadows, and more.","`minmax()` lets Grid tracks flex without collapsing too small.","`position: sticky` needs an offset like `top: 0` to actually stick.","`:where()` keeps selector specificity at zero, which is ideal for utility-safe overrides.","`pointer-events: none` lets clicks pass through an element to whatever is beneath.","`will-change: transform` can hint the browser to promote an element to its own layer."],pe=()=>{const e=o?.pin!=="hide";E.textContent=!H&&e?"* { cursor: pointer !important; }":""},Be=()=>{o?.pin!=="hide"?(N.textContent="Tip: click anywhere on the page to pin/unpin",N.style.display="block"):(N.textContent="",N.style.display="none")},K=()=>{c.style.display=H?"none":"block",pe(),Be()},me=(e,t="page")=>{e&&!S||(k=e,c.classList.toggle("is-pinned",k),U.textContent=k?"📍":"📌",U.title=k?"Unpin banner":"Pin banner")},he=()=>{const e=de[Math.floor(Math.random()*de.length)];z.innerHTML=`
      <div class="welcome">
        <div class="welcome-brand">
          <div class="welcome-title">🐛 Pesticide</div>
          <div class="welcome-subtitle">Advanced CSS Debugger</div>
          <div class="welcome-slogan">✦ CSS is awesome! ✦</div>
        </div>
        <div class="welcome-prompt">
          <span class="welcome-pulse-dot" aria-hidden="true"></span>
          <span>Hover any element to start inspecting</span>
        </div>
        <div class="welcome-tip">
          <div class="tip-label">💡 CSS tip</div>
          <div class="tip-text">${a(e)}</div>
        </div>
      </div>
    `},Ve=e=>{const t=ce(e.renderedFont);return e.fontFamily.split(",").map(s=>{const i=a(s.trim());return ce(s)===t?`<span class="font-match">${i}</span>`:i}).join(", ")},We=e=>`<div class="info-grid">${e.map(({copy:t,label:s,swatch:i,value:m})=>{const f=i?`<span class="color-swatch" style="background:${a(i)}"></span>`:"",b=t?`<span class="copyable" data-copy="${a(t)}" title="Click to copy ${a(s.toLowerCase())}">${m}</span>`:m;return`
          <div class="info-key">${a(s)}</div>
          <div class="info-value">${f}<span>${b}</span></div>
        `}).join("")}</div>`,T=(e,t)=>`<button class="section-hide-btn" type="button" data-hide-option="${e}" title="Hide ${a(t)} section">✕</button>`,Re=e=>`
    <details class="panel"${W?" open":""} id="pesticide-font-panel">
      <summary>
        <span class="panel-summary-main">
          <span class="panel-title line">Font: <b class="panel-title-value">${a(e.renderedFont)}</b></span>
        </span>
        <span class="panel-summary-side">${T("font","Font")}</span>
      </summary>
      <div class="panel-body">
        ${We([{label:"Font stack",value:Ve(e)},{label:"Font size",value:`<span>${a(e.fontSize)}</span>`},{label:"Font weight",value:`<span>${a(e.fontWeight)}</span>`},{label:"Line height",value:`<span>${a(e.lineHeight)}</span>`},{label:"Font style",value:`<span>${a(e.fontStyle)}</span>`},{label:"Letter spacing",value:`<span>${a(e.letterSpacing)}</span>`},{label:"Text transform",value:`<span>${a(e.textTransform)}</span>`},{copy:e.colorHex,label:"Text color",swatch:e.color,value:`<span>${a(e.colorHex)}</span> <span class="value-muted">${a(e.color)}</span>`}])}
      </div>
    </details>
  `,Te=e=>{const t=V?e.allEntries:e.visibleEntries,s=j.trim().toLowerCase(),i=s?t.filter(({name:m,value:f})=>m.toLowerCase().includes(s)||f.toLowerCase().includes(s)):t;return`
      <details class="panel"${R?" open":""} id="pesticide-computed-panel">
        <summary>
          <span class="panel-summary-main">Computed Style</span>
          <span class="panel-summary-side">
            <span class="panel-meta">${i.length}/${e.allEntries.length}</span>
            ${T("computed","Computed Style")}
          </span>
        </summary>
        <div class="panel-body">
          <div class="panel-controls">
            <label class="input-label panel-control-grow" for="pesticide-computed-filter">Filter properties</label>
            <label class="checkbox-label" for="pesticide-computed-show-all">
              <input
                id="pesticide-computed-show-all"
                type="checkbox"
                ${V?"checked":""}
              />
              <span>Show all</span>
            </label>
          </div>
          <input
            id="pesticide-computed-filter"
            class="text-input"
            type="text"
            value="${a(j)}"
            placeholder="display, font, margin, grid, color..."
          />
          ${V?"":`<div class="panel-hint">Showing the properties that differ from a clean default <code>&lt;${a(S?.tagName.toLowerCase()||"element")}&gt;</code>. Turn on <b>Show all</b> for the full computed list.</div>`}
          ${i.length>0?`<div class="computed-grid">${i.map(({name:m,value:f})=>`
                      <div class="computed-name">${a(m)}</div>
                      <div class="computed-value">${a(f)}</div>
                    `).join("")}</div>`:'<div class="empty-state">No computed properties match this filter.</div>'}
        </div>
      </details>
    `},ze=async e=>{const t=await chrome.storage.sync.get("options"),s=Object.assign({},l,t.options||{},o||{},{[e]:"hide"});await chrome.storage.sync.set({options:s})},Oe=()=>{const e=p.querySelector(".cheatsheet");e&&(e.open=le,e.addEventListener("toggle",()=>{le=e.open}));const t=p.getElementById("pesticide-font-panel");t&&(t.open=W,t.addEventListener("toggle",()=>{W=t.open,ue()}));const s=p.getElementById("pesticide-computed-panel");s&&(s.open=R,s.addEventListener("toggle",()=>{R=s.open,ue()}));const i=p.getElementById("pesticide-computed-filter");i&&(i.value=j,i.addEventListener("input",()=>{const b=i.selectionStart??i.value.length;if(j=i.value,S){X(S);const F=p.getElementById("pesticide-computed-filter");F?.focus(),F?.setSelectionRange(b,b)}}));const m=p.getElementById("pesticide-computed-show-all");m&&(m.checked=V,m.addEventListener("change",()=>{V=m.checked,S&&X(S)}));const f=p.getElementById("pesticide-options-inline");f&&f.addEventListener("click",b=>{b.preventDefault(),w()})},X=e=>{S=e;const t=[];let s=e;for(;s?.parentNode;){if(s instanceof Element){const Q=s.nodeName.toLowerCase(),J=s.id?`#${s.id}`:"",Z=s.classList.toString()?`.${s.classList.toString().split(" ").filter(Boolean).join(".")}`:"";t.push(`<b>${a(Q+J+Z)}</b>`)}s=s.parentNode}const i=n.getComputedStyle(e),m=i.getPropertyValue("padding-top"),f=i.getPropertyValue("padding-bottom"),b=i.getPropertyValue("padding-left"),F=i.getPropertyValue("padding-right"),A=e.clientWidth===0?"auto":e.clientWidth-L(b)-L(F),G=e.clientHeight===0?"auto":e.clientHeight-L(m)-L(f),B=a(e.id||"-"),qe=e.classList.toString()||"-",Y=a(qe);let P=`<div class="line meta-line">node: <b>${a(e.nodeName.toLowerCase())}</b><span class="meta-divider">•</span>id: ${B!=="-"?`<span class="copyable" data-copy="${B}" title="Click to copy id"><b>${B}</b></span>`:`<b>${B}</b>`}</div>`;if(P+=Y!=="-"?`<div class="line">classes: <span class="copyable" data-copy="${Y}" title="Click to copy classes"><b>${Y}</b></span></div>`:`<div class="line">classes: <b>${Y}</b></div>`,o.dom==="show"&&(P+=`<div class="section-block">
        <div class="section-header section-header-inline">
          <span>DOM:</span>
          <div class="line section-header-value">${t.reverse().join(" → ")}</div>
          ${T("dom","DOM")}
        </div>
      </div>`),o.font==="show"&&(P+=Re(xt(e))),o.hw==="show"&&(P+=`<div class="section-block">
      <div class="section-header">
        <span>Height / Width</span>
        ${T("hw","Height / Width")}
      </div>
      <div class="grid-hw">
        <div></div>
        <div>Client</div><div>Offset</div><div>Scroll</div>
        <div>Height:</div>
        <div><b>${e.clientHeight}</b></div>
        <div><b>${e.offsetHeight}</b></div>
        <div><b>${e.scrollHeight}</b></div>
        <div>Width:</div>
        <div><b>${e.clientWidth}</b></div>
        <div><b>${e.offsetWidth}</b></div>
        <div><b>${e.scrollWidth}</b></div>
      </div>
      <details class="cheatsheet">
        <summary>What's the difference?</summary>
        <table class="cs-table">
          <thead>
            <tr>
              <th>Property</th><th>Padding</th><th>Borders</th><th>Scrollbar</th><th>Overflow</th><th>-Margins</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>client</td><td>✓</td><td>–</td><td>–</td><td>–</td><td>✓</td></tr>
            <tr><td>offset</td><td>✓</td><td>✓</td><td>✓</td><td>–</td><td>✓</td></tr>
            <tr><td>scroll</td><td>✓</td><td>–</td><td>–</td><td>✓</td><td>✓</td></tr>
          </tbody>
        </table>
      </details>
      </div>`),o.layout==="show"){const Q=i.getPropertyValue("margin-top"),J=i.getPropertyValue("margin-right"),Z=i.getPropertyValue("margin-bottom"),De=i.getPropertyValue("margin-left"),Xe=i.getPropertyValue("border-top-width"),Ye=i.getPropertyValue("border-right-width"),Ue=i.getPropertyValue("border-bottom-width"),Ke=i.getPropertyValue("border-left-width"),Ae=i.getPropertyValue("border-top-left-radius"),Ge=i.getPropertyValue("border-top-right-radius"),Qe=i.getPropertyValue("border-bottom-left-radius"),Je=i.getPropertyValue("border-bottom-right-radius"),Ze=a($(Q)),et=a($(J)),tt=a($(Z)),nt=a($(De)),st=a($(Xe)),it=a($(Ye)),ot=a($(Ue)),at=a($(Ke)),lt=a($(m)),rt=a($(F)),ct=a($(f)),dt=a($(b)),pt=a(D(Ae)),mt=a(D(Ge)),ht=a(D(Qe)),ut=a(D(Je)),vt=a(q(String(A))),gt=a(q(String(G)));P+=`
<div class="section-block">
  <div class="section-header">
    <div class="layout-title">Layout</div>
    ${T("layout","Layout")}
  </div>
  <div class="layout-container">
    <div class="box">
      <div class="margin border">
        <div>${nt}</div>
        <div>
          <div class="tb-val">${Ze}</div>
          <div class="borders border">
            <div class="radius-side">
              <div style="transform: rotate(-40deg);">${pt}</div>
              <div class="borders-side">${at}</div>
              <div style="transform: rotate(-130deg);">${ht}</div>
            </div>
            <div class="borders-inner">
              <div class="tb-val">${st}</div>
              <div class="padding border">
                <div>${dt}</div>
                <div>
                  <div class="tb-val">${lt}</div>
                  <div class="size border">w:${vt} × h:${gt}</div>
                  <div class="tb-val">${ct}</div>
                </div>
                <div>${rt}</div>
              </div>
              <div class="tb-val">${ot}</div>
            </div>
            <div class="radius-side">
              <div style="transform: rotate(40deg);">${mt}</div>
              <div class="borders-side">${it}</div>
              <div style="transform: rotate(130deg);">${ut}</div>
            </div>
          </div>
          <div class="tb-val">${tt}</div>
        </div>
        <div>${et}</div>
      </div>
    </div>
  </div>
</div>`}o.computed==="show"&&(P+=Te(St(e))),P+='<div class="footer">Press <b>Ctrl</b> to toggle • <b>Esc</b> to quit • <a id="pesticide-options-inline" href="#">options</a></div>',P+='<div class="footer footer-cws">Enjoying it? <a href="https://chromewebstore.google.com/detail/pesticide-for-chrome-the/jeebpgmphhagpecfiophljpkhncoajcg/reviews" target="_blank" rel="noopener">Rate on Chrome Web Store ★</a></div>',z.innerHTML=P,Oe()},Ne=()=>{if(S){X(S);return}he()},_e=async()=>{const{[h]:e}=await chrome.storage.local.get(h),t=e?.[y],s=e?.[g],i=600,m=380,f=x(t?.width??i,280,Math.floor(n.innerWidth*.9)),b=x(t?.height??m,80,Math.floor(n.innerHeight*.9)),F=Math.max(0,n.innerWidth-f-20),A=Math.max(0,n.innerHeight-b-20),G=x(t?.x??F,0,Math.max(0,n.innerWidth-f)),B=x(t?.y??A,0,Math.max(0,n.innerHeight-b));c.style.width=`${f}px`,c.style.height=`${b}px`,c.style.left=`${G}px`,c.style.top=`${B}px`,W=s?.fontPanelOpen??!1,R=s?.computedPanelOpen??!1},je=async()=>{const{[h]:e}=await chrome.storage.local.get(h),t={...e||{}};t[y]={x:Math.round(L(c.style.left)),y:Math.round(L(c.style.top)),width:Math.round(c.getBoundingClientRect().width),height:Math.round(c.getBoundingClientRect().height)},await chrome.storage.local.set({[h]:t})},ue=async()=>{const{[h]:e}=await chrome.storage.local.get(h),t={...e||{}};t[g]={...t[g]||{},computedPanelOpen:R,fontPanelOpen:W},await chrome.storage.local.set({[h]:t})},ve=(e,t)=>{t==="sync"&&e.options&&"newValue"in e.options&&(o=Object.assign({},l,e.options.newValue||{}),H=o?.banner==="hide",pe(),K(),Ne())};chrome.storage.onChanged.addListener(ve);const ge=e=>{c.classList.toggle("is-dragging",e),c.style.pointerEvents=e?"none":"auto",O.style.cursor=e?"grabbing":"grab"},ye=e=>{!d||!e.target||e.composedPath().includes(d)||e.target instanceof HTMLElement&&(k||X(e.target))},fe=()=>{H=!H,K()},be=()=>{chrome.runtime.sendMessage({action:"remove-css"}),Se()},we=e=>{if(e.ctrlKey){fe();return}e.key==="Escape"&&be()},$e=e=>{const t=e.target?.closest("[data-hide-option]");if(t){e.preventDefault(),e.stopPropagation();const m=t.dataset.hideOption;m&&ze(m);return}const s=e.target?.closest("[data-copy]");if(!s)return;const i=s.dataset.copy??"";!i||i==="-"||(navigator.clipboard.writeText(i),s.classList.add("copied"),setTimeout(()=>s.classList.remove("copied"),1200))},xe=e=>{e.composedPath().includes(d)||H||o?.pin!=="hide"&&(e.preventDefault(),e.stopImmediatePropagation(),me(!k,"page"))},Ee=()=>Se(),Se=()=>{chrome.storage.onChanged.removeListener(ve),document.removeEventListener("mouseover",ye,!1),document.removeEventListener("click",xe,!0),z.removeEventListener("click",$e),n.removeEventListener("keydown",we,!1),n.removeEventListener("pointermove",Pe,!0),n.removeEventListener("pointerup",Ce,!0),n.removeEventListener("pesticide:cleanup",Ee),E.remove(),d?.remove()},Pe=e=>{if(_){const t=c.getBoundingClientRect(),s=x(e.clientX-te,0,Math.max(0,n.innerWidth-t.width)),i=x(e.clientY-ne,0,Math.max(0,n.innerHeight-t.height));c.style.left=`${s}px`,c.style.top=`${i}px`;return}if(C){const t=Math.floor(n.innerWidth*.9),s=Math.floor(n.innerHeight*.9);if(C==="right"||C==="corner"){const m=x(oe+(e.clientX-se),280,t);c.style.width=`${m}px`}if(C==="bottom"||C==="corner"){const m=x(ae+(e.clientY-ie),80,s);c.style.height=`${m}px`}const i=c.getBoundingClientRect();c.style.left=`${x(L(c.style.left),0,Math.max(0,n.innerWidth-i.width))}px`,c.style.top=`${x(L(c.style.top),0,Math.max(0,n.innerHeight-i.height))}px`}},Ce=e=>{const t=_||!!C;_=!1,C=null,ge(!1),I&&e&&I.hasPointerCapture(e.pointerId)&&I.releasePointerCapture(e.pointerId),I=null,t&&je()};O.addEventListener("pointerdown",e=>{if(e.button!==0||e.target?.closest(".toolbar"))return;O.setPointerCapture(e.pointerId),I=O;const s=c.getBoundingClientRect();_=!0,te=e.clientX-s.left,ne=e.clientY-s.top,ge(!0)}),p.querySelectorAll(".resize-handle").forEach(e=>{e.addEventListener("pointerdown",t=>{const s=t;if(s.button!==0)return;C=e.dataset.resize,se=s.clientX,ie=s.clientY;const i=c.getBoundingClientRect();oe=i.width,ae=i.height,e.setPointerCapture(s.pointerId),I=e,s.stopPropagation()})}),Me.addEventListener("click",()=>be()),He.addEventListener("click",()=>fe()),U.addEventListener("click",()=>me(!k,"toolbar")),Ie.addEventListener("click",()=>w()),n.addEventListener("pointermove",Pe,!0),n.addEventListener("pointerup",Ce,!0),document.addEventListener("mouseover",ye,!1),document.addEventListener("click",xe,!0),z.addEventListener("click",$e),n.addEventListener("keydown",we,!1),n.addEventListener("pesticide:cleanup",Ee),await _e(),K(),he()})(window);
