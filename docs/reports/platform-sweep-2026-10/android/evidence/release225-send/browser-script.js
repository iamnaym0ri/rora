async (page) => {
  const results = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  for (const surface of ['hub','main','look','native','legacy']) {
    await page.goto('http://127.0.0.1:5191/tests/fixtures/sweep225-send.html?surface='+surface);
    await page.getByRole('navigation', {name:'Fixture state'}).waitFor();
    const states = surface === 'look' ? ['pending','confirmed'] : ['pending','confirmed','failed','unknown'];
    for (const state of states) {
      await page.getByRole('button', { name: state, exact:true }).click();
      const value = await page.locator('[data-testid="surface"]').evaluate(root => ({
        text: root.innerText,
        textOpacity: [...root.querySelectorAll('.sbw-outgoing .sbw-msg-text,.main-chat-row-body>.main-chat-text')].map(n=>getComputedStyle(n).opacity),
        mediaOpacity: [...root.querySelectorAll('.sbw-outgoing-media,.main-chat-media')].map(n=>getComputedStyle(n).opacity),
        progress: root.querySelectorAll('[role="progressbar"],.spin,.main-upload-progress,.sbw-stage-pending').length,
        actions: [...root.querySelectorAll('.rora-message-delivery button')].map(n=>({text:n.textContent,height:n.getBoundingClientRect().height,width:n.getBoundingClientRect().width})),
        inside: !!root.querySelector('.sbw-stage-scroll .sbw-outgoing'),
      }));
      if (value.text.includes('No messages yet.') && surface==='hub') throw Error('empty history overlaps outgoing row');
      if (value.progress) throw Error(surface+state+' shows progress');
      if (['pending','confirmed'].includes(state) && /Sending|Uploading|Verifying|placing in|review|Checking/i.test(value.text)) throw Error(surface+state+' status notice');
      if (state === 'pending' && surface !== 'legacy' && value.textOpacity.some(v=>Number(v)>=1)) throw Error(surface+' text not dim');
      if (state === 'confirmed' && value.textOpacity.some(v=>Number(v)!==1)) throw Error(surface+' confirmed text not normal');
      if (state === 'pending' && ['hub','main','look','native'].includes(surface) && value.mediaOpacity.some(v=>Number(v)>=1)) throw Error(surface+' media not dim');
      if (state === 'confirmed' && value.mediaOpacity.some(v=>Number(v)!==1)) throw Error(surface+' confirmed media not normal');
      if (value.actions.some(a=>a.height<48 || a.width<48)) throw Error(surface+' small action');
      if (state === 'failed') {
        await page.getByRole('button',{name:'Not sent · Tap to try again',exact:true}).click();
      }
      if (state === 'unknown') {
        await page.getByRole('button',{name:'Delivery not confirmed · Check delivery',exact:true}).click();
      }
      results.push({surface,state,...value});
    }
    if (surface !== 'look') {
      const calls = await page.evaluate(()=>window.fixtureCalls);
      if (calls.send!==0 || calls.retry!==1 || calls.check!==1) throw Error(surface+' wrong actions '+JSON.stringify(calls));
    }
    if (surface === 'native') {
      await page.getByRole('button',{name:'removed',exact:true}).click();
      const removal=await page.locator('[data-testid="surface"]').evaluate(root=>({media:root.querySelectorAll('.main-chat-media img,.main-chat-media video').length,text:root.innerText}));
      if(removal.media || !removal.text.includes('removed')) throw Error('removed native preview leaked');
      results.push({surface,state:'removed',...removal});
    }
  }
  if(errors.length) throw Error(JSON.stringify(errors));
  return {results, errors};
}