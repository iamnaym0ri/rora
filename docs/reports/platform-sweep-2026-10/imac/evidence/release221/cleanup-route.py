from phone import *
d=read("if(location.origin!=='capacitor://app.rorasocial.com')throw Error('origin');history.pushState({},'', '/verse/aesthetics/feed/item?postId=3494');window.dispatchEvent(new PopStateEvent('popstate'));return {at:new Date().toISOString(),path:location.pathname+location.search,setup:'same-origin exact owned post route; not native navigation evidence'};")
(E/'cleanup-route.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d))
