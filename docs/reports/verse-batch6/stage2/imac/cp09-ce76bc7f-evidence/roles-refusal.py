from flow import *
scene('family=cp04&recipe=channel_hub&variant=assignment-unknown');tap(row('Member persona'));tap(row('Change role'));tap(selector('select'));native_label('Helper');tap(text('Review change'));tap(text('Confirm change'));snap('h5-unknown-role-refused');receipts('h5-unknown-role-refused')
check('unknown role refused without member change',"return document.body.innerText.includes('no longer available')&&window.__CP04_FIXTURE__.data.members.find(m=>m.display_name==='Member persona').custom_role!=='helper';")
scene('family=cp04&recipe=channel_hub&variant=role-duplicate');tap(row('Roles'));tap(row('Helper'));tap(selector('input:not([type=checkbox])'));type_text(' duplicate');dismiss();tap(text('Save role'));snap('h5-duplicate-refused');receipts('h5-duplicate-refused')
