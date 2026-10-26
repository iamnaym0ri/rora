from cp05flow import *
def upload(title):
 tap(text('File'));tap(selector('[data-role=resource-title-input]'));type_text(title);dismiss();fixture_file();tap(text('Upload resource'));time.sleep(.3)
for variant in ['admission-failed','admission-state','admission-retry-failed']:
 scenario('recipe=showcase&variant='+variant);upload('Stored synthetic '+variant)
 snapshot(variant+'-first');receipts(variant+'-first')
 check(variant+' retained journal',"return window.__CP05_FIXTURE__.operations().length===1&&window.__CP05_FIXTURE__.requests.filter(r=>r.method==='post').length===1&&document.body.innerText.includes('stored and held');")
 tap(text('Check saved resource'));snapshot(variant+'-read');tap(text('Retry same addition'));snapshot(variant+'-retry');v=receipts(variant+'-retry')
 writes=[r for r in v['requests'] if r.get('method')=='post'];assert len(writes)==2 and writes[0]['operationId']==writes[1]['operationId'] and writes[0]['body']==writes[1]['body']
 check(variant+' status first',"const r=window.__CP05_FIXTURE__.requests;const p=r.map((v,i)=>v.method==='post'?i:-1).filter(i=>i>=0);return r.slice(p[0]+1,p[1]).filter(v=>v.method==='get'&&v.url.includes('/operations/')).length===2;")
 if variant=='admission-retry-failed':check('failed retry retains same operation',"return window.__CP05_FIXTURE__.operations().length===1&&document.body.innerText.includes('stored and held');")
 else:check('queued honest receipt',"return window.__CP05_FIXTURE__.operations().length===0&&document.body.innerText.includes('Being checked');")
for state in ['decided','withdrawn']:
 scenario('variant=admission-failed');upload('Held '+state);operation_wire(state);tap(text('Check saved resource'));snapshot('admission-'+state);receipts('admission-'+state)
 check(state+' never requeues',"return window.__CP05_FIXTURE__.requests.filter(r=>r.method==='post').length===1&&window.__CP05_FIXTURE__.operations().length===0;")
scenario('variant=admission-failed');upload('Saved upload text survives');before=receipts('stored-no-file-before-reentry');scenario('variant=admission-failed',reset=False);operation_wire();tap(text('Check saved resource'));snapshot('stored-no-file-read');tap(text('Open saved upload'));snapshot('stored-no-file-open');receipts('stored-no-file-open')
check('stored upload opened no resend',"return window.__CP05_FIXTURE__.operations().length===0&&window.__CP05_FIXTURE__.requests.filter(r=>r.method==='post').length===0&&document.querySelector('[data-role=resource-detail]')!==null;")
back();tap(text('Continue saved resource draft'));snapshot('stored-no-file-draft');check('stored text retained final handler',"return document.querySelector('[data-role=resource-title-input]').value==='Saved upload text survives'&&document.body.innerText.includes('Choose the file again');")
for variant in ['partial-read','placement-unknown','refused-read','missing-access']:
 scenario('recipe=hub&variant='+variant);tap(text('Text'));tap(selector('[data-role=resource-title-input]'));type_text('Retained note');tap(selector('[data-role=resource-body-input]'));type_text('Keep this synthetic text.');dismiss();tap(text('Create resource'));tap(text('Check saved resource'));snapshot(variant+'-settled');receipts(variant+'-settled');check(variant+' no resend',"return window.__CP05_FIXTURE__.requests.filter(r=>r.method==='post').length===1;")
 if variant=='refused-read':
  scenario('variant=refused-read',reset=False);tap(text('Continue saved resource draft'));snapshot('refused-draft-reopened');check('403 durable text reload',"return document.querySelector('[data-role=resource-body-input]').value==='Keep this synthetic text.'&&window.__CP05_FIXTURE__.operations().length===0;")
