from matrix import *
save('E-public-share-event-setup',read('window.__b6ShareInput=[];window.__b6ShareListener=e=>window.__b6ShareInput.push({type:e.type,trusted:e.isTrusted,target:e.target.closest("button")?.getAttribute("aria-label"),at:new Date().toISOString()});for(const t of ["pointerdown","pointerup","click"])document.addEventListener(t,window.__b6ShareListener,true);return {observeOnly:true};'))
tap(label('Share work'));time.sleep(.5)
save('E-public-share-events',read('return {input:window.__b6ShareInput,share:window.__b6ShareObservation.events,text:document.body.innerText};'))
run(I,'screenshot',str(A/'private/E-public-share-events-native.png'))
