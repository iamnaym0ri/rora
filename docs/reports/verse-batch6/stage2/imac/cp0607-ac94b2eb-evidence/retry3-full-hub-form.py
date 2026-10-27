from fullflow import *
row=lambda s:'[...document.querySelectorAll("button.cp-task-row")].find(e=>e.querySelector(".cp-task-row-label")?.textContent.trim()==='+json.dumps(s)+')'
field=lambda s:'[...document.querySelectorAll("label")].find(e=>e.textContent.trim()==='+json.dumps(s)+')?.querySelector("input,textarea")'
# Current actual full-host list, not the corrected small fixture.
fullcheck('full Hub list200 has no autofocus',"return !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&visualViewport.height===innerHeight;")
tap(row('#general'));fullcapture('full-hub-form-200')
fullcheck('full Hub form200 has no autofocus',"return !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&visualViewport.height===innerHeight;")
tap(field('Channel name'));type_text('IOS');fullcapture('full-hub-field-200')
fullcheck('full Hub field200 above keyboard',"const r=document.activeElement.getBoundingClientRect();return r.top>=44&&r.bottom<=visualViewport.height&&visualViewport.height<innerHeight&&scrollY===0;")
tap(text('Save'),False);fullcapture('full-hub-save-200')
fullcheck('full Hub Save200 above still-open keyboard',"const e=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Save');return e.getBoundingClientRect().bottom<=visualViewport.height&&visualViewport.height<innerHeight&&scrollY===0;")
tap(text('Save'));fullcapture('full-hub-saved-200')
r=read('return window.__CP0607_FULL_HUB__;');(E/'full-hub-saved-200-receipts.json').write_text(json.dumps(r,indent=2)+'\n')
fullcheck('full Hub one patch and fresh rooms',"const r=window.__CP0607_FULL_HUB__.requests;return r.filter(x=>x.method==='patch').length===1&&r.some(x=>x.freshRooms?.flatMap(y=>y.channels).some(c=>c.name==='generalIOS'));")
if read("return visualViewport.height<innerHeight;"):dismiss()
tap(label('Back to Command Panel'));fullcapture('full-hub-return-200')
fullcheck('full Hub Back saved value no dirty guard',"return document.body.innerText.includes('#generalIOS')&&!document.querySelector('[role=alertdialog]');")
# Native edge Back from nested list goes to panel index.
swipe_area('document.querySelector(".rd-command-page")','right',edge=True);fullcapture('full-hub-edge-index-200');brief()
