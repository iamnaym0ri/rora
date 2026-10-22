from matrix import *
# Fresh screenshot and DOM title rectangle: inert title above the native activity sheet.
tap(selector('.sw-phone-title'));time.sleep(.5)
snap('E-public-share-cancelled','.sw-phone')
save('E-public-share-complete',read('const events=window.__b6ShareObservation.events;const input=window.__b6ShareInput;for(const t of ["pointerdown","pointerup","click"])document.removeEventListener(t,window.__b6ShareListener,true);delete window.__b6ShareListener;delete window.__b6ShareInput;window.__b6ShareObservation.restore();return {events,input,observerRemoved:true,fixture:!!window.__B6_DEVICE_FIXTURE__,legacyWrapper:!!window.__B6_LEGACY_PENDING_CORRECTION__,route:location.pathname+location.search,scale:getComputedStyle(document.documentElement).webkitTextSizeAdjust,zoom:visualViewport.scale};'))
for name in ['E-public-share-events-native.png','E-public-share-observed-native.png']:
 p=A/'private'/name
 save(name.removesuffix('.png')+'-private-receipt',{'path':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'privateSystemSuggestionsNotPublished':True})
