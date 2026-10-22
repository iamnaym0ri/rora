from matrix import *
import sys
palette=sys.argv[1];prefix='E-chooser-'+palette
origin=json.loads((E/(prefix+'-origin.json')).read_text())
# The native chooser must already have been cancelled using a fresh native target.
assert read('return location.pathname.includes("gallery-homerail")&&!!document.querySelector(".sw-compose");')
snap(prefix+'-cancelled','.sw-phone')
after=read('const e=document.getElementById("sw-compose-file");return {files:e.files.length,value:e.value,fixture:!!window.__B6_DEVICE_FIXTURE__};')
save(prefix+'-after-file',after);assert after==json.loads((E/(prefix+'-before-file.json')).read_text())
tap(label('Close editor and keep draft'));leave(prefix,origin)
