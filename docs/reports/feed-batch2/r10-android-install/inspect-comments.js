(() => ({
  comments:[...document.querySelectorAll('button')].filter(n=>/comment|discussion/i.test(n.getAttribute('aria-label')||n.title||'')).map(n=>({label:n.getAttribute('aria-label'),title:n.title,cls:n.className,rect:n.getBoundingClientRect().toJSON()})),
  bundles:[...document.querySelectorAll('.main-feed-bundle')].map(n=>({cls:n.className,cards:n.querySelector('.main-feed-bundle-grid')?.children.length})),
  fields:[...document.querySelectorAll('.main-feed-section [role=dialog]')].length
}))()
