from phone import *
import sys
s=sys.argv[1] if len(sys.argv)>1 else "return {text:document.body.innerText,errors:window.__psErrors,denied:window.__psDenied};"
print(json.dumps(read("const f=document.querySelector('#ps-phone-fixture');if(!f?.contentWindow?.__PS_PHONE_FIXTURE__)throw Error('isolated fixture required');return f.contentWindow.eval("+json.dumps('(async()=>{'+s+'})()')+");")))
