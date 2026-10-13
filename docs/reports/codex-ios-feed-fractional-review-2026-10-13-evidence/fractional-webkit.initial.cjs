async (page) => page.evaluate(async () => {
  const {createFriendsScrollRestore: fixed} = await import('/src/main/feed/friendsScrollRestore.js');
  const {createFriendsScrollRestore: old} = await import('/output/playwright/fraction-review/r8ScrollRestore.js');
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const list=document.createElement('div'),child=document.createElement('div');
  list.style.cssText='position:fixed;top:0;left:0;width:349px;height:208px;overflow:auto;padding:0;border:0;scroll-behavior:auto';
  list.append(child);document.body.append(list);
  const cases=[];
  try {
    // Use the engine's actual accepted scroll position. Chromium's exact
    // 10.311111 value is not assumed to be WebKit's quantization rule.
    for(const zoom of [1,1.25,1.5,2.8125])for(const height of [218.2,218.4,218.6]){
      list.style.zoom=String(zoom);child.style.height=height+'px';
      list.scrollTop=1000;
      const target=list.scrollTop,range=list.scrollHeight-list.clientHeight;
      list.scrollTop=0;
      const before=old({scrollTop:target,current:()=>true}).restore(()=>list),beforeActual=list.scrollTop;
      list.scrollTop=0;
      const controller=fixed({scrollTop:target,current:()=>true});
      const after=controller.restore(()=>list),actual=list.scrollTop;
      assert(after&&Math.abs(actual-target)<0.0001,'Exact accepted position failed: '+JSON.stringify({zoom,height,target,range,after,actual}));
      if(target>range){assert(!before&&beforeActual===0,'R8 did not reject rounding-overflow fixture');}
      list.scrollTop=4;const later=list.scrollTop;
      assert(controller.restore(()=>list)&&list.scrollTop===later,'Completed restoration overwrote later user position');
      cases.push({zoom,height,target,range,before,beforeActual,after,actual,later});
    }
    const fractional=cases.filter(c=>c.target>c.range);
    assert(fractional.length>0,'No real WebKit layout reproduced a fractional target above its integer range');
    const c=fractional[0];list.style.zoom=String(c.zoom);child.style.height=c.height+'px';list.scrollTop=0;
    const target=c.target,requested=Math.min(target+0.2,c.range+1);
    const clamped=fixed({scrollTop:requested,current:()=>true});
    assert(clamped.restore(()=>list),'Feasible rounded/clamped result did not complete');
    const clampedActual=list.scrollTop;
    assert(clampedActual>0&&Math.abs(clampedActual-requested)<=1,'Actual rounded result out of tolerance');
    const pending=fixed({scrollTop:target,current:()=>true});
    child.style.height='215px';list.scrollTop=0;
    assert(!pending.restore(()=>list)&&list.scrollTop===0,'Insufficient layout consumed target');
    child.style.height=c.height+'px';list.remove();
    assert(!pending.restore(()=>list),'Detached node consumed target');
    document.body.append(list);
    assert(pending.restore(()=>list)&&Math.abs(list.scrollTop-target)<0.0001,'Pending target lost after insufficient/detached layout');
    list.style.zoom='1';child.style.height='208px';list.scrollTop=0;
    const small=fixed({scrollTop:0.75,current:()=>true});
    assert(!small.restore(()=>list)&&list.scrollTop===0,'Nonzero subpixel target completed at zero');
    child.style.height='212px';
    assert(small.restore(()=>list)&&list.scrollTop>0&&Math.abs(list.scrollTop-0.75)<=1,'Small target failed after real range expanded');
    return {cases,fractionalCases:fractional.length,clamped:{requested,actual:clampedActual},insufficientAndDetachedRetained:true,subpixelZeroRejected:true,smallRestored:list.scrollTop,scrollAccessorsOverridden:false};
  } finally {list.remove();}
});
