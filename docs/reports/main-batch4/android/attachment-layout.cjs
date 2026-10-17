async page => {
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const base='http://127.0.0.1:4195/output/playwright/main-batch4-attachments';
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4195'?route.continue():route.abort());
  await page.setViewportSize({width:320,height:568});
  await page.goto(base+'/index.html');await page.waitForFunction(()=>window.__attach?.pick);
  await page.evaluate(async base=>{
    document.documentElement.style.fontSize='24px';
    const bytes=await(await fetch(base+'/photo.png')).blob();
    window.__attach.pick([new File([bytes],'Original long image filename 1.png',{type:'image/png'}),new File([bytes],'Original long image filename 2.png',{type:'image/png'}),new File([bytes],'Original long image filename 3.png',{type:'image/png'})]);
  },base);
  await page.waitForFunction(()=>[...document.querySelectorAll('.main-chat-compose-preview img')].filter(i=>i.complete&&i.naturalWidth>0).length>=1);
  await page.locator('.main-chat-compose-files').evaluate(el=>{el.scrollLeft=el.scrollWidth;});
  await page.waitForFunction(()=>document.querySelectorAll('.main-chat-compose-preview img')[2]?.naturalWidth>0);
  const geometry=await page.evaluate(()=>{
    const list=document.querySelector('.main-chat-compose-files'),r=list.getBoundingClientRect(),b=list.querySelectorAll('.main-chat-compose-file-remove')[2].getBoundingClientRect();
    return {list:[r.left,r.right,r.height],lastRemove:[b.left,b.right,b.width,b.height],documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,files:window.__attach.snapshot().files.map(f=>f.name)};
  });
  assert(geometry.documentWidth<=geometry.viewport && geometry.lastRemove[0]>=geometry.list[0] && geometry.lastRemove[1]<=geometry.list[1]+1,'inner horizontal scrolling reaches last control without page overflow: '+JSON.stringify(geometry));
  assert(geometry.lastRemove[2]===44 && geometry.lastRemove[3]===44,'comfortable remove target');
  const engine=page.context().browser()?.browserType().name()||'browser';
  await page.screenshot({path:`C:/rw/main-b4/rora-frontend/output/playwright/main-batch4-attachments/${engine}-large-text.png`});
  await page.getByRole('button',{name:'Remove Original long image filename 3.png',exact:true}).click();
  await page.waitForFunction(()=>window.__attach.snapshot().files.length===2);
  return {browserOnly:true,largeText:true,geometry,lastRemoveUsable:true,noSend:await page.evaluate(()=>window.__attach.sends===0)};
}
