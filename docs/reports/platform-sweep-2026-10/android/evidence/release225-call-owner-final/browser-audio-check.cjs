async page => {
  const checks = [], errors = [], external = [];
  const check = (name, pass, detail) => { checks.push({ name, pass, detail }); if (!pass) throw new Error(name + ': ' + JSON.stringify(detail)); };
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/brand/default-avatar.png') return route.fulfill({path:'C:/rw/main-b4/rora-frontend/public/brand/default-avatar.png',contentType:'image/png'});
    if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
    if (url.hostname !== '127.0.0.1') { external.push(url.origin); return route.abort(); }
    return route.continue();
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:5245/call-audio-check.html');
  await page.getByRole('button',{name:'Start audio probe',exact:true}).click();
  const gains = async (name, values) => {
    await page.waitForFunction(expected => window.__callAudioProbe?.read().every((p,i)=>p.elements === 1 && Math.abs(p.webAudioGain - expected[i]) < .002), values);
    const tracks = await page.evaluate(()=>window.__callAudioProbe.read());
    check(name, tracks.every((p,i)=> Math.abs(p.volume-values[i])<.00001 && p.elementMuted === true), tracks);
  };
  await gains('Default master and participant levels affect SDK gains', [.5625,.5625]);
  await page.getByRole('button',{name:'Alex',exact:true}).click({force:true});
  await page.getByRole('slider',{name:'Volume for Alex',exact:true}).fill('50');
  await gains('Own volume controls both remote tracks', [.375,.375]);
  await page.getByRole('button',{name:'Close call profile',exact:true}).click();
  await page.getByRole('button',{name:'David',exact:true}).click({force:true});
  await page.getByRole('slider',{name:'Volume for David',exact:true}).fill('40');
  await gains('Peer volume changes only selected remote track', [.2,.375]);
  await page.getByRole('button',{name:'Mute user',exact:true}).click();
  await gains('Local peer mute isolates selected remote track', [0,.375]);
  await page.getByRole('button',{name:'Unmute user',exact:true}).click();
  await gains('Unmute restores selected peer level', [.2,.375]);
  await page.screenshot({path:'C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-call-owner-final/audio-peer.png'});
  await page.getByRole('button',{name:'Close call profile',exact:true}).click();
  await page.getByRole('button',{name:'Deafen',exact:true}).click();
  await gains('Deafen silences every track', [0,0]);
  await page.getByRole('button',{name:'Undeafen',exact:true}).click();
  await gains('Undeafen restores scoped levels', [.2,.375]);
  await page.getByRole('button',{name:'Back, keep call open',exact:true}).click();
  await gains('Minimized call retains per-person and master volume', [.2,.375]);
  await page.getByRole('button',{name:'Restore audio check',exact:true}).click();
  await gains('Restored call retains levels', [.2,.375]);
  check('No page errors or external requests',errors.length===0 && external.length===0,{errors,external});
  return {checks,errors,external};
}
