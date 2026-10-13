async (page) => page.evaluate(async () => {
  const {createFriendsScrollRestore: fixed}=await import('/src/main/feed/friendsScrollRestore.js');
  const {createFriendsScrollRestore: old}=await import('/output/playwright/fraction-review/r8ScrollRestore.js');
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const list=document.createElement('div'),child=document.createElement('div');
  list.style.cssText='position:fixed;top:0;left:0;width:349px;height:208px;overflow:auto;padding:0;border:0;scroll-behavior:auto';
  list.append(child);document.body.append(list);
  const geometry=[];
  try {
    for(const zoom of [1,1.25,1.5,2.8125])for(const height of [218.2,218.4,218.6]){
      list.style.zoom=String(zoom);child.style.height=height+'px';list.scrollTop=1000;
      geometry.push({zoom,height,accepted:list.scrollTop,integerRange:list.scrollHeight-list.clientHeight});
    }
    // Separately test the recorded Android snapshot through WebKit's real
    // scroll setter/readback. This does not claim WebKit generated that snapshot.
    const target=10.311111450195312;list.style.zoom='2.8125';child.style.height='218.4px';
    const range=list.scrollHeight-list.clientHeight;
    assert(range===10,'Expected measured ten-pixel range');list.scrollTop=0;
    assert(!old({scrollTop:target,current:()=>true}).restore(()=>list)&&list.scrollTop===0,'R8 strict guard did not reject recorded target');
    const controller=fixed({scrollTop:target,current:()=>true});
    assert(controller.restore(()=>list),'Successor failed WebKit readback');
    const actual=list.scrollTop;
    assert(actual>0&&Math.abs(actual-target)<=1,'Actual browser position is outside tolerance');
    list.scrollTop=4;const later=list.scrollTop;
    assert(controller.restore(()=>list)&&list.scrollTop===later,'Later user scroll was overwritten');
    const pending=fixed({scrollTop:target,current:()=>true});child.style.height='215px';list.scrollTop=0;
    assert(!pending.restore(()=>list)&&list.scrollTop===0,'Genuinely short layout consumed target');
    child.style.height='218.4px';list.remove();assert(!pending.restore(()=>list),'Detached node consumed target');document.body.append(list);
    assert(pending.restore(()=>list)&&list.scrollTop>0&&Math.abs(list.scrollTop-target)<=1,'Pending target lost after short/detached layout');
    list.style.zoom='1';child.style.height='208px';list.scrollTop=0;
    const small=fixed({scrollTop:0.75,current:()=>true});
    assert(!small.restore(()=>list)&&list.scrollTop===0,'Nonzero subpixel target completed at zero');
    child.style.height='212px';
    // If this WebKit truncates subpixel writes to zero, zero must remain pending.
    const smallDone=small.restore(()=>list),smallActual=list.scrollTop;
    assert(smallActual===0?!smallDone:smallDone&&Math.abs(smallActual-0.75)<=1,'Completion disagrees with actual subpixel readback');
    return {geometry,generatedFractionalOverflowCases:geometry.filter(c=>c.accepted>c.integerRange).length,recordedAndroidTarget:target,integerRange:range,r8Actual:0,successorActual:actual,laterUserScroll:later,shortAndDetachedRetained:true,small:{target:0.75,actual:smallActual,completed:smallDone},scrollAccessorsOverridden:false};
  } finally {list.remove();}
})
