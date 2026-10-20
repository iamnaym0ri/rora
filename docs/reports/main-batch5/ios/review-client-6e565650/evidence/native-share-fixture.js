return (() => { document.getElementById('b5-physical-share-fixture')?.remove(); const panel=document.createElement('div');panel.id='b5-physical-share-fixture';panel.style='position:fixed;z-index:2147483647;inset:120px 25px auto;background:#000;color:white;padding:20px;border:2px solid white';panel.textContent='Isolated native share fixture — no server sends';window.__b5ShareTrace=[];const note=(stage,value)=>window.__b5ShareTrace.push({stage,value,at:performance.now()});
function trustedShareUrl(value) {
  if (typeof value !== 'string' || /[\s\\]/.test(value) || new TextEncoder().encode(value).length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['rorasocial.com', 'app.rorasocial.com'].includes(url.hostname)
      && !url.username && !url.password && !url.port && !url.hash ? url.href : null;
  } catch { return null; }
}

const SOCIAL_TARGETS = Object.freeze({
  instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/',
  x: 'https://x.com/intent/post', discord: 'https://discord.com/app',
});

// Injectable so copy/paint/open ordering and cancellation can be verified without
// a device, clipboard writes, or sending anything to another application.
async function performExternalShare(action, url, { platform, native, web, copied, paint }) {
  const link = trustedShareUrl(url);
  if (!link) throw new Error('Invalid Rora share link');
  const bridge = platform === 'web' ? web : native;
  if (action === 'copy') { await bridge.copyLink({ url: link }); copied('Copied'); return; }
  if (action === 'share') return bridge.share({ url: link });
  if (!Object.hasOwn(SOCIAL_TARGETS, action)) throw new Error('Invalid share target');
  try {
    await bridge.copyLink({ url: link });
    copied('Copied');
    await paint();
    let result = await bridge.openApp({ target: action, url: link });
    if (platform === 'android' && result?.needsCopy) {
      result = await bridge.openApp({ target: action, url: link, launchOnly: true });
    }
    // An absent native app should offer the system's available destinations.
    if (platform !== 'web' && ((result?.destination === 'web' && action !== 'x') || result?.opened === false)) return bridge.share({ url: link });
    return result;
  } catch (error) {
    if (platform === 'web' || error?.name === 'AbortError') throw error;
    return bridge.share({ url: link });
  }
}

const url='https://rorasocial.com/s/profile/rora';
for(const action of ['instagram','tiktok','discord','x','share']) {const b=document.createElement('button');b.textContent=action;b.style='display:block;margin:12px;width:250px;height:55px;background:#333;color:white';b.onclick=async()=>{window.__b5ShareTrace=[];try {const native={};for(const method of ['copyLink','openApp','share'])native[method]=async args=>{note(method+'-start',args);const result=await Capacitor.Plugins.RoraShare[method](args);note(method+'-resolved',result);return result;};const result=await performExternalShare(action,url,{platform:'ios',native,copied:message=>note('copied-callback',message),paint:()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{note('paint');resolve();})))});note('complete',result);}catch(e){note('error',{message:e.message,code:e.code});}};panel.append(b);}document.body.append(panel);return {buttons:[...panel.querySelectorAll('button')].map(b=>({action:b.textContent,rect:b.getBoundingClientRect().toJSON()}))};})()
