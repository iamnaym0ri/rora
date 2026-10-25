async (page) => {
  const result = [];
  for (const slug of ['night-margins', 'reading-room-0', 'broadsheet-0']) {
    await page.goto(`http://b6-reader-fixture.local:4186/?cp00=${slug}&work=9001`);
    await page.locator('.rd-phone-paper').waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const version of ['before', 'after']) {
      await page.evaluate(async version => {
        const style = [...document.querySelectorAll('style[data-vite-dev-id]')].find(s => s.dataset.viteDevId.endsWith('/src/verse-reader-phone.css'));
        window.cp00CurrentCss ||= style.textContent;
        style.textContent = version === 'before' ? await (await fetch('/__cp00_baseline?file=0')).text() : window.cp00CurrentCss;
      }, version);
      for (const scale of [100, 130, 200]) {
        await page.getByRole('button', {name:`Fixture ${scale}%`,exact:true}).click();
        await page.waitForFunction(scale => scale === 100 ? !document.documentElement.hasAttribute('data-rora-text-scale') : Number(document.documentElement.dataset.roraTextScale) === scale/100, scale);
        const metrics = await page.evaluate(() => {
          const rect = e => e && ({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height});
          const header=document.querySelector('.rd-chrome'), title=header.querySelector('.nm'), back=header.querySelector('.rd-phone-back');
          const range=document.createRange();range.selectNodeContents(title);
          const b=back.getBoundingClientRect();
          return {titleText:title.textContent,header:rect(header),title:rect(title),font:getComputedStyle(title).fontSize,fragments:[...range.getClientRects()].map(r=>({x:r.x,y:r.y,width:r.width,height:r.height})),back:rect(back),glyph:rect(back.querySelector('svg')),menu:rect(header.querySelector('.rd-phone-menu')),paper:rect(header.querySelector('.rd-phone-paper')),edgeHits:[3,45].map(x=>document.elementFromPoint(x,b.y+b.height/2)?.closest('button')===back),outer:document.documentElement.scrollWidth-innerWidth};
        });
        result.push({slug,version,scale,...metrics});
        await page.screenshot({path:`C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-parity-evidence/browser/${slug}-${version}-${scale}.png`});
      }
    }
  }
  return result;
}
