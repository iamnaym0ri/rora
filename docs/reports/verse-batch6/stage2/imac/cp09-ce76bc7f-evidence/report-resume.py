from flow import *
native_label('resolved');snap('r5-resolved-queue');receipts('r5-resolved-queue')
tap("[...document.querySelectorAll('button.cp-task-row')].find(e=>e.textContent.includes('Another Lay'))");snap('r5-fresh-decision-note');receipts('r5-fresh-decision-note')
