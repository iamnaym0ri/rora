from flow import *
tap(row('Member persona'));snap('os-member-detail');back_task()
tap(row('Roles'));tap(row('Helper'));snap('os-role-editor')
tap(selector('.cp-task-page input:not([type=checkbox])'));type_text(' OS');snap('os-role-field-keyboard')
tap(text('Save role'),False);snap('os-role-save-keyboard');run(I,'source','--out',str(E/'os-role-accessibility.json'));dismiss()
scene('verse=reading-room-0&tier=mod');tap(label('Open Verse menu'));page('moderation');tap(row('Another Lay'));tap(text('Resolve report'));tap(selector('textarea[aria-label="Report decision note"]'));snap('os-report-decision-keyboard');dismiss()
scene('verse=reading-room-0');tap(label('Open Verse menu'));page('resources');snap('os-resource-list');brief()
