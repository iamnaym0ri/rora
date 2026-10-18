async (page) => {
 await page.setViewportSize({width:384,height:832});
 await page.goto('http://127.0.0.1:5197/tests/fixtures/batch5-media-sections.html');
 await page.locator('#connector-scroll-fixture').waitFor();
 const cases=await page.locator('#connector-scroll-fixture .profile-activity-deck-slide').evaluateAll(cards=>cards.map(card=>({populated:card.dataset.populated,scrolling:[...card.querySelectorAll('*')].filter(e=>getComputedStyle(e).overflowY==='auto'&&e.scrollHeight>e.clientHeight).map(e=>e.className),inner:[...card.querySelectorAll('.profile-connector-empty-state,.profile-connector-activity-content')].map(e=>({overflow:getComputedStyle(e).overflowY,height:e.clientHeight,scrollHeight:e.scrollHeight}))})));
 for(const c of cases) if(c.scrolling.length!==1||c.scrolling[0]!=='profile-activity-card-content'||c.inner.some(e=>e.overflow!=='visible')) throw new Error(JSON.stringify(c));
 return {passed:true,cases};
}
