from matrix import *
import sys
palette=sys.argv[1];prefix='E-chooser-'+palette
origin=enter(('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' homeRail V2');reset_bridge();save(prefix+'-origin',origin)
cmd('showcase:new-work','Add a new work');scale(200);snap(prefix+'-before','.sw-phone')
save(prefix+'-before-file',read('const e=document.getElementById("sw-compose-file");return {files:e.files.length,value:e.value,fixture:!!window.__B6_DEVICE_FIXTURE__};'))
tap(selector('label[for="sw-compose-file"]'));time.sleep(.4)
native=A/'private'/(prefix+'-native.png');tree=A/'private'/(prefix+'-native-tree.json')
run(I,'screenshot',str(native));run(I,'source','--out',str(tree))
save(prefix+'-native',{'screenshot':str(native),'sha256':hashlib.sha256(native.read_bytes()).hexdigest(),'nativeTree':str(tree),'treeSha256':hashlib.sha256(tree.read_bytes()).hexdigest(),'privateSystemContentNotPublished':True})
print('Native chooser open. Inspect current native capture/tree; cancel without choosing a file.',flush=True)
