from flow import *
scene('verse=foundry-switchboard&scale=200')
tap(label('Open Verse menu'));page('recipe');snap('hub200-list');brief()

row=lambda s:'[...document.querySelectorAll("button.cp-task-row")].find(e=>e.querySelector(".cp-task-row-label")?.textContent.trim()==='+json.dumps(s)+')'
field=lambda s:'[...document.querySelectorAll("label")].find(e=>e.textContent.trim()==='+json.dumps(s)+')?.querySelector("input,textarea")'
tap(row('#general'));snap('hub200-entry')
check('heading and channel target present at entry without keyboard',"const h=document.querySelector('.cp-task-page-title');return visualViewport.height===innerHeight&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&document.body.innerText.includes('Channel name');")
tap(field('Channel name'));type_text(' IOS');snap('hub200-field')
tap(text('Save'),False);snap('hub200-save-above-keyboard')
check('Save above keyboard',"const e=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Save');const r=e.getBoundingClientRect();return r.top>=44&&r.bottom<=visualViewport.height&&visualViewport.height<innerHeight&&scrollY===0;")
tap(text('Save'));snap('hub200-saved');receipts('hub200-saved')
if read("return visualViewport.height<innerHeight;"):dismiss()
tap(label('Back to Command Panel'));snap('hub200-return')
