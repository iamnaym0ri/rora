// Read-only geometry of the specific navigation/control surfaces under test.
// Excludes message bodies, inbox rows, account labels and input values.
export async function controls(d, selector) {
  return d.ev(`(()=>{
    const view={width:innerWidth,height:innerHeight,scale:document.documentElement.getAttribute('data-rora-text-scale')};
    const rows=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(x=>x.checkVisibility()).map(x=>{
      const r=x.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
      const range=document.createRange();range.selectNodeContents(x);const t=range.getBoundingClientRect();
      return {label:x.getAttribute('aria-label')||x.innerText.trim(),role:x.getAttribute('role')||x.tagName,
        rect:{x:r.x,y:r.y,width:r.width,height:r.height},textRect:{x:t.x,y:t.y,width:t.width,height:t.height},
        withinViewport:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
        centerReachable:x.contains(document.elementFromPoint(cx,cy)),disabled:x.disabled||false};
    });return {view,rows};
  })()`);
}
