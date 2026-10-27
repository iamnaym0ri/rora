from flow import *
tap(selector('input[type=number]'));type_text('\b\b');type_text('30');check('30 minute draft',"return document.querySelector('input[type=number]').value==='30';")
dismiss();tap(text('Review change'));snap('h4-timeout-consequence');tap(text('Confirm change'));snap('h4-timeout-fresh');receipts('h4-timeout-fresh')
tap(row('End timeout'));tap(text('Review change'));snap('h4-end-consequence');tap(text('Confirm change'));snap('h4-ended-fresh');receipts('h4-ended-fresh')
back_task();tap(row('Mod persona'));snap('h4-peer-denied');check('peer controls absent',"return ![...document.querySelectorAll('button.cp-task-row')].some(e=>['Timeout','Remove member','Ban','Change role'].includes(e.querySelector('.cp-task-row-label')?.textContent));")
scene('family=cp04&recipe=channel_hub');tap(row('Member persona'));tap(row('Change role'));tap(selector('select'));native_label('Helper');snap('h5-role-selected');tap(text('Review change'));snap('h5-role-consequence');tap(text('Confirm change'));snap('h5-assigned-fresh');receipts('h5-assigned-fresh')
back_task();tap(row('Member persona'));snap('h5-member-reopen');back_task();tap(row('Roles'));tap(row('Helper'));snap('h5-grouped-permissions')
