from flow import *
brief()
page('moderation');tap(selector('[data-command-id="reader:report-archive"]'));snap('os-reader-report-entry')
tap(selector('[data-role="report-details"]'));type_text('Isolated OS text check.');snap('os-reader-report-keyboard')
check('report close below safe top',"const c=document.querySelector('.v-sheet-close')?.getBoundingClientRect();return c?.top>=44&&c?.bottom<=visualViewport.height;")
tap(selector('[data-role="report-submit"]'),False);snap('os-reader-report-send-keyboard');run(I,'source','--out',str(E/'os-reader-report-accessibility.json'))
dismiss();tap(selector('[data-role="report-submit"]'));snap('r6-report-sent');receipts('r6-report-sent');tap(text('Close'));snap('r6-report-return')
