from flow import *

for size in [100,200]:
 scenario('recipe=channel_hub&page=recipe')
 scale(size);snapshot('hub-list-'+str(size))
 check('Hub list no keyboard '+str(size),"return !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&visualViewport.height===innerHeight;")
 tap(row('#general'));snapshot('hub-form-'+str(size))
 check('Hub form no autofocus '+str(size),"return !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&visualViewport.height===innerHeight;")
 tap(field('Channel name'));type_text('XYZ');snapshot('hub-channel-typing-'+str(size))
 check('Hub focused field visible '+str(size),"const r=document.activeElement.getBoundingClientRect();return document.activeElement.tagName==='INPUT'&&r.top>=44&&r.bottom<=innerHeight-(parseFloat(document.querySelector('main').style.getPropertyValue('--mobile-keyboard-inset'))||0);")
 tap(text('Save'),False);snapshot('hub-save-above-keyboard-'+str(size))
 check('Hub Save visible while keyboard open '+str(size),"const s=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Save').getBoundingClientRect();const h=parseFloat(document.querySelector('main').style.getPropertyValue('--mobile-keyboard-inset'))||0;return h>200&&s.bottom<=innerHeight-h+1&&document.activeElement.tagName==='INPUT';")
 tap(text('Save'));time.sleep(.3);snapshot('hub-saved-'+str(size));receipts('hub-saved-'+str(size))
 check('Hub one write fresh read '+str(size),"const p=window.__CP0607_FIXTURE__;return p.requests.filter(r=>r.method==='patch').length===1&&p.requests.some(r=>r.freshRooms?.[0]?.channels?.[0]?.name==='generalXYZ');")
 dismiss();tap(label('Back to Command Panel'));snapshot('hub-saved-list-'+str(size))
 check('Hub saved Back clean '+str(size),"return !![...document.querySelectorAll('.cp-task-row-label')].find(e=>e.textContent.trim()==='#generalXYZ')&&!document.querySelector('[role=dialog]');")

scenario('recipe=channel_hub&page=recipe')
tap(row('Reading room'));tap(field('Room name'));type_text(' updated');snapshot('hub-room-typing')
tap(text('Save'));time.sleep(.2);dismiss();tap(label('Back to Command Panel'));snapshot('hub-room-return');receipts('hub-room-return')
check('room name persisted in fixture',"const p=window.__CP0607_FIXTURE__;return p.requests.some(r=>r.method==='patch'&&r.url.endsWith('/rooms/10')&&r.body.name==='Reading room updated')&&document.body.innerText.includes('Reading room updated');")

for recipe,action in [('reader','Edit archive identity'),('reader','Edit curator profile'),('showcase_wall','Edit wall statement')]:
 scenario('recipe='+recipe+'&page=recipe')
 # This is the supplied return-hook placeholder, never an editor write proof.
 tap('[...document.querySelectorAll("button.cp-task-row")].find(e=>e.querySelector(".cp-task-row-label")?.textContent.trim()==='+json.dumps(action)+')')
 snapshot(recipe+'-'+action.replace(' ','-')+'-hook')
 tap(text('Back to panel'));snapshot(recipe+'-'+action.replace(' ','-')+'-return');receipts(recipe+'-'+action.replace(' ','-')+'-return')
scenario('recipe=showcase_wall&page=recipe')
tap(row('Add a material'));snapshot('showcase-add-material')
check('material reaches existing resource entry',"return document.body.innerText.includes('Add link')&&!!document.querySelector('[data-role=resource-title-input]');")
