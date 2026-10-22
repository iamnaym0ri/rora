from matrix import *
assert read("return location.origin==='capacitor://b6-reader-fixture.local'&&location.pathname.startsWith('/showcase/')&&!!window.__B6_DEVICE_FIXTURE__;")
save('E-public-share-observer-setup',read('const original=navigator.share;window.__b6ShareObservation={events:[],restore(){navigator.share=original;delete window.__b6ShareObservation;}};navigator.share=async function(data){window.__b6ShareObservation.events.push({phase:"called",at:new Date().toISOString(),data,userActivation:navigator.userActivation?.isActive});try{const result=await original.call(navigator,data);window.__b6ShareObservation.events.push({phase:"resolved",at:new Date().toISOString()});return result;}catch(e){window.__b6ShareObservation.events.push({phase:"rejected",name:e.name,message:e.message,at:new Date().toISOString()});throw e;}};return {observeOnly:true,originalNativeImplementationRetained:true};'))
tap(label('Share work'));time.sleep(.7)
run(I,'screenshot',str(A/'private/E-public-share-observed-native.png'))
save('E-public-share-observation',read('return {events:window.__b6ShareObservation.events,text:document.body.innerText,fixture:!!window.__B6_DEVICE_FIXTURE__};'))
run(I,'source','--out',str(A/'private/E-public-share-observed-tree.json'))
