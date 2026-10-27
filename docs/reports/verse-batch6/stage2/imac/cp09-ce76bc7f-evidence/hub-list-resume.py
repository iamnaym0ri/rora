from flow import *
# Fresh screenshot exposed a native service-notice WebView after the newly-created
# synthetic setup-task completion POST (unsupported predecessor503). Close it; never Try again/resend.
native_label('Close');snap('h1-service-notice-closed');tap(label('Back to Command Panel'));snap('h1-listproof-back');receipts('h1-listproof-back')
check('created channel fresh rooms and visible Back list',"return document.body.innerText.includes('#iPhone list proof')&&window.__CP09_FULL__.requests.filter(r=>r.path.endsWith('/rooms')&&r.method==='get').at(-1).response.rooms.some(r=>r.channels.some(c=>c.name==='iPhone list proof'));")
