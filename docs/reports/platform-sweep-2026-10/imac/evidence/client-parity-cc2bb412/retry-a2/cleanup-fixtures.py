from phone import *
result=read("document.querySelector('#ps-phone-fixture')?.remove();delete window.__PS_PAYLOAD__;document.querySelector('#root').inert=false;return {path:location.pathname,fixture:!!document.querySelector('#ps-phone-fixture'),rootInert:document.querySelector('#root').inert,dialogs:document.querySelectorAll('[role=dialog]').length};")
(E/'fixture-cleanup.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result));print(json.dumps(inspect()))
