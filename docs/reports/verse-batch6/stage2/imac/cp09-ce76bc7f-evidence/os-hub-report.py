from flow import *
scene('verse=foundry-switchboard');tap(label('Open Verse menu'));page('recipe');tap(row('#general'));snap('os-hub-channel-entry')
field='[...document.querySelectorAll("label")].find(e=>e.textContent.trim()==="Channel name")?.querySelector("input")'
tap(field);type_text(' OS');snap('os-hub-channel-keyboard');tap(text('Save'),False);snap('os-hub-channel-save');dismiss()
scene('verse=reading-room-0&tier=member');tap(label('Open Verse menu'));page('about');snap('os-about');tap(label('Back to Command Panel'));command('report','reader:report-archive');snap('os-reader-report-entry')
tap(selector('[data-role="report-details"]'));type_text('Isolated OS text check.');snap('os-reader-report-keyboard')
check('report title/close below safe top',"const r=document.querySelector('.v-sheet-head')?.getBoundingClientRect();const c=document.querySelector('.v-sheet-close')?.getBoundingClientRect();return c?.top>=44&&c?.bottom<=visualViewport.height;")
tap(selector('[data-role="report-submit"]'),False);snap('os-reader-report-send-keyboard');run(I,'source','--out',str(E/'os-reader-report-accessibility.json'))
dismiss();tap(selector('[data-role="report-submit"]'));snap('r6-report-sent');receipts('r6-report-sent')
tap(text('Close'));snap('r6-report-return')
