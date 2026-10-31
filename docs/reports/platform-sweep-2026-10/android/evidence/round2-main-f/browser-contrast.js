async page => {
  await page.goto('about:blank');
  await page.goto('http://127.0.0.1:4195/tests/fixtures/platform-sweep-f.html');
  await page.locator('.main-thread-row').first().click();
  const samples = [];
  for (const theme of ['dark', 'light']) {
    await page.evaluate(theme => document.documentElement.setAttribute('data-rora-theme', theme), theme);
    for (const state of ['normal', 'hover', 'selected']) {
      await page.evaluate(state => {
        const row = document.querySelectorAll('.main-chat-row')[36];
        row.classList.toggle('is-selected', state === 'selected');
      }, state);
      const row = page.locator('.main-chat-row').nth(36);
      if (state === 'hover') await row.hover();
      else await page.getByRole('button', { name: 'Back to conversations' }).hover();
      await page.waitForTimeout(220);
      const sample = await row.locator('.main-chat-row-time').evaluate(node => {
        const rgba = s => { const n = s.match(/[\d.]+/g).map(Number); return [...n.slice(0,3), n[3] ?? 1]; };
        const over = (fg,bg) => fg.slice(0,3).map((v,i) => v*fg[3] + bg[i]*(1-fg[3])).concat(1);
        const luminance = rgb => rgb.slice(0,3).map(v => v/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
        const chain = [];
        for (let p=node;p;p=p.parentElement) {
          const css = getComputedStyle(p);
          if (css.backgroundImage !== 'none' || css.opacity !== '1') throw Error('Unsupported background/opacity in contrast sample');
          chain.push({ node: p.className || p.tagName, background: css.backgroundColor });
        }
        let bg = [255,255,255,1];
        for (const layer of [...chain].reverse()) bg = over(rgba(layer.background), bg);
        const foreground = getComputedStyle(node).color, fg = over(rgba(foreground),bg);
        const a = luminance(fg), b = luminance(bg);
        return { foreground, background: bg, ratio: (Math.max(a,b)+.05)/(Math.min(a,b)+.05), chain };
      });
      if (sample.ratio < 4.5) throw Error(`Timestamp contrast failed ${theme}/${state}: ${sample.ratio}`);
      samples.push({ theme, state, ...sample });
    }
  }
  await page.evaluate(() => document.documentElement.setAttribute('data-rora-theme','dark'));
  return { criterion: 'WCAG 2.2 AA SC 1.4.3', minimum: 4.5, samples };
}
