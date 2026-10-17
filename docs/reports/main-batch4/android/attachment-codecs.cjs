async page => {
  const base='http://127.0.0.1:4195/output/playwright/main-batch4-attachments';
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4195'?route.continue():route.abort());
  await page.goto(base+'/index.html');
  // Only the explicit localhost/blob reads below run. Compare without Playwright
  // interception, which can alter WebKit's media resource loading.
  await page.unrouteAll({behavior:'wait'});
  return page.evaluate(async base=>{
    const rows=[];
    for(const extension of ['mp4','webm']) for(const mode of ['http','blob']) {
      const video=document.createElement('video'); video.preload='auto';video.muted=true;video.playsInline=true;
      const source=mode==='blob'?URL.createObjectURL(await(await fetch(`${base}/clip.${extension}`)).blob()):`${base}/clip.${extension}`;
      const result=await new Promise(resolve=>{const timer=setTimeout(()=>resolve('timeout'),5000);const done=value=>{clearTimeout(timer);resolve(value);};video.onloadeddata=()=>done('loadeddata');video.onerror=()=>done('error');video.src=source;document.body.append(video);video.load();});
      rows.push({extension,mode,result,canPlay:video.canPlayType(`video/${extension}`),error:video.error?.code,message:video.error?.message,width:video.videoWidth,ready:video.readyState});
      video.removeAttribute('src');video.load();video.remove();if(mode==='blob')URL.revokeObjectURL(source);
    }
    return {plainVideoWithoutNewComponent:true,rows};
  },base);
}
