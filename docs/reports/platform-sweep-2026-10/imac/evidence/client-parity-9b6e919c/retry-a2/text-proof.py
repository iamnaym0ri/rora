from phone import *
d=read("return {path:location.pathname,outer:scrollY,width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,headings:[...document.querySelectorAll('h1,h2')].slice(0,6).map(e=>({text:e.textContent,rect:e.getBoundingClientRect().toJSON(),font:getComputedStyle(e).fontSize})),notice:[...document.querySelectorAll('section')].filter(e=>e.textContent.includes('Recovery copies kept away')).map(e=>({text:e.textContent.slice(0,1000),rect:e.getBoundingClientRect().toJSON()}))};")
(E/'upcoming-largest-text.json').write_text(json.dumps(d,indent=2)+'\n');shot('upcoming-largest-text');print(json.dumps(d))
tap(text('Back'));print(json.dumps(inspect()))
