from phone import *
# Fixture setup: suppress this one system picker default, then use native Attach
# to capture the real session generation. This is NOT native file-picking proof.
log({'fixturePickerDefaultSuppressedOnce':read("if(!window.__B6_DEVICE_FIXTURE__)throw Error('fixture only');document.querySelector('input[type=file]').addEventListener('click',e=>e.preventDefault(),{once:true});return true;")})
tap(label('Attach a file'))
r=read("if(!window.__B6_DEVICE_FIXTURE__)throw Error('fixture only');const e=document.querySelector('input[type=file]'),b=await (await fetch('/brand/default-avatar.png')).blob(),d=new DataTransfer();d.items.add(new File([b],'isolated-preview.png',{type:'image/png'}));e.files=d.files;e.dispatchEvent(new Event('change',{bubbles:true}));return {syntheticFile:true};");log({'fixtureFile':r});time.sleep(.8)
capture('hub-attachment-thumbnail-prepared');print(read("return {chips:[...document.querySelectorAll('.sbw-attach-chip')].map(e=>e.innerText),requests:window.__B6_DEVICE_FIXTURE__.requests.slice(-4)};"),flush=True)
tap(label('Remove isolated-preview.png'));capture('hub-attachment-removed')
