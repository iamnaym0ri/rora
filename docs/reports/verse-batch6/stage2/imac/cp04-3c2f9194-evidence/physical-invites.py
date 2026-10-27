from cp04flow import *
# Continue the freshly inspected isolated Hub form; no real invite transport.
check('invite fixture form still current',"return location.origin==='capacitor://b6-reader-fixture.local'&&document.querySelector('.cp-task-heading h2').textContent==='Invite members';")
tap(selector('input[aria-label="Expires in (days)"]'));snapshot('invite-field-keyboard');dismiss();tap(text('Create invite'));time.sleep(.3)
snapshot('invite-created');check('invite create exact POST and fixture row',"return window.__CP04_FIXTURE__.requests.filter(r=>r.method==='post'&&r.url.endsWith('/invites')).length===1&&window.__CP04_FIXTURE__.data.invites.some(r=>r.id===1002);");receipts('invite-created')
# Separate list fixture. Navigation setup is not proof of the full panel host Back.
scenario('recipe=channel_hub&page=invites');tap(row('Active invite links'));snapshot('invite-list');brief()
