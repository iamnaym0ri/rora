from cp04flow import *
scenario('recipe=showcase_wall&page=reports');tap(row('Price list'));tap(text('Resolve report'));tap(text('Resolve report'))
tap(text('Remove resource'));tap(selector('textarea'));type_text('Keep this fixture content-action note');snapshot('decided-resource-note-keyboard');dismiss();tap(text('Confirm content change'));time.sleep(.3)
snapshot('decided-resource-note-result');v=receipts('decided-resource-note')
check('decided content change drops the offered note',"const p=window.__CP04_FIXTURE__.requests.filter(r=>r.method==='patch').at(-1);return !('resolution_note'in p.body)&&!document.body.innerText.includes('Keep this fixture content-action note')&&window.__CP04_FIXTURE__.data.reports.find(r=>r.id===7).resolution_note!=='Keep this fixture content-action note';")
tap(text('Restore resource'));snapshot('decided-resource-note-reentry');receipts('decided-resource-note-reentry')
