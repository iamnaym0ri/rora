(() => ({route:location.pathname, viewport:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio},
  buttons:[...document.querySelectorAll('button')].filter(n=>{const r=n.getBoundingClientRect();return r.width&&r.height&&r.top<innerHeight&&r.bottom>0}).map(n=>({label:n.getAttribute('aria-label'),title:n.title,cls:n.className,text:/tab/.test(n.className)?n.textContent:null})),
  cards:[...document.querySelectorAll('.main-recipe-card')].map(n=>({cls:n.className,comments:n.querySelector('button[title="Open comments"],button[title="Open discussion"]')?.getAttribute('aria-label')})),
  tapHighlight:getComputedStyle(document.querySelector('button[aria-label="Feed"]')).webkitTapHighlightColor,
  platform:document.documentElement.dataset, inert:document.querySelectorAll('[inert]').length
}))()
