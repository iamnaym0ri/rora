from flow import *
tap(text('Resolve report'));tap(selector('textarea[aria-label="Report decision note"]'));type_text('Isolated moderator decision.');snap('r5-decision-keyboard')
tap("[...document.querySelectorAll('.ch-task-confirm button')].find(e=>e.textContent==='Resolve report')");snap('r5-resolved');receipts('r5-resolved')
tap(label('Back'));snap('r5-open-queue-after');tap(selector('select[aria-label="Report status"]'));native_label('Resolved');snap('r5-resolved-queue');receipts('r5-resolved-queue')
