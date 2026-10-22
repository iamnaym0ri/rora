from matrix import *
assert read("return location.pathname.startsWith('/showcase/');")
scale(100);tap(selector('.sw-phone-piece'));time.sleep(.4)
for size in [100,200]:
 scale(size);v=snap('E-public-work-'+str(size),'.sw-phone')
 assert not exists(selector('[data-role=showcase-discussion]'))
 assert not exists(label('Manage work'))
scale(100);tap(label('Share work'));time.sleep(.5)
native=A/'private/E-public-work-share-native.png';tree=A/'private/E-public-work-share-native-tree.json'
run(I,'screenshot',str(native));run(I,'source','--out',str(tree))
save('E-public-work-share-native',{'screenshot':str(native),'sha256':hashlib.sha256(native.read_bytes()).hexdigest(),'nativeTree':str(tree),'treeSha256':hashlib.sha256(tree.read_bytes()).hexdigest(),'privateSystemSuggestionsNotPublished':True})
save('E-public-work-share-proof',read('return {route:location.pathname+location.search,fixture:window.__B6_DEVICE_FIXTURE__};'))
