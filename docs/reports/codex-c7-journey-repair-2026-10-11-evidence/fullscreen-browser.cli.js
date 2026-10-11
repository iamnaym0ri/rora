async(page)=>{
  const setup=await page.evaluate(async()=>{
    const {createFullscreenBackDismiss}=await import('/src/platform/fullscreenBack.js');
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
    canvas.getContext('2d').fillRect(0,0,160,90);
    const video=document.createElement('video');video.muted=true;video.controls=true;
    video.srcObject=canvas.captureStream(1);video.style.cssText='width:160px;height:90px';
    const box=document.createElement('div');box.style.cssText='position:fixed;inset:0;background:white;z-index:2147483647';
    const button=document.createElement('button');button.textContent='Enter isolated fullscreen';
    button.onclick=()=>video.requestFullscreen();box.append(video,button);document.body.append(box);
    await video.play();
    window.__fullscreenProbe={box,video,exit:createFullscreenBackDismiss(document),route:location.href};
    return {enabled:document.fullscreenEnabled,route:location.href};
  });
  await page.getByRole('button',{name:'Enter isolated fullscreen',exact:true}).click();
  await page.waitForFunction(()=>document.fullscreenElement?.tagName==='VIDEO');
  const entered=await page.evaluate(()=>({element:document.fullscreenElement.tagName,width:document.fullscreenElement.getBoundingClientRect().width}));
  const consumed=await page.evaluate(()=>window.__fullscreenProbe.exit());
  await page.waitForFunction(()=>!document.fullscreenElement);
  const after=await page.evaluate(()=>({fullscreen:!!document.fullscreenElement,routeUnchanged:location.href===window.__fullscreenProbe.route,nextBackConsumed:window.__fullscreenProbe.exit()}));
  await page.getByRole('button',{name:'Enter isolated fullscreen',exact:true}).click();
  await page.waitForFunction(()=>!!document.fullscreenElement);
  await page.evaluate(()=>document.exitFullscreen());
  const manual=await page.evaluate(()=>({fullscreen:!!document.fullscreenElement,nextBackConsumed:window.__fullscreenProbe.exit()}));
  await page.evaluate(()=>{const p=window.__fullscreenProbe;p.video.srcObject.getTracks().forEach(t=>t.stop());p.box.remove();delete window.__fullscreenProbe});
  return {setup,entered,consumed,after,manual,pass:consumed&&!after.fullscreen&&after.routeUnchanged&&!after.nextBackConsumed&&!manual.fullscreen&&!manual.nextBackConsumed,
    limit:'Desktop Chromium actual video Fullscreen API plus production helper; Android hardware Back wiring is covered separately. Synthetic canvas stream; no phone or media server.'};
}
