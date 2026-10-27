from cp04flow import *
scenario('recipe=reader')
tap(label('Refresh members'));tap(selector('input[type=search]'));type_text('Member persona');dismiss()
tap(row('Member persona'));snapshot('member-detail')
swipe_area('document.querySelector(".cp-prototype")','right',edge=True)
check('edge Back preserves roster search',"return document.querySelector('input[type=search]')?.value==='Member persona';")
snapshot('roster-query-return');tap(row('Member persona'))
# Confirmation and no-write cancellation, followed by the explicit synthetic action.
for action,wire in [('Timeout','mute'),('End timeout','unmute'),('Ban','ban'),('Unban','unban'),('Remove member','kick')]:
 tap(row(action))
 if wire=='mute':
  tap(selector('textarea'));type_text('Fixture timeout note');snapshot('timeout-note-keyboard')
 tap(text('Review change'));snapshot('member-'+wire+'-confirmation')
 before=read("return window.__CP04_FIXTURE__.requests.filter(r=>r.method==='post').length;")
 tap(text('Keep editing'))
 check('cancel '+wire+' sends no write',"return window.__CP04_FIXTURE__.requests.filter(r=>r.method==='post').length==="+str(before)+';')
 tap(text('Review change'));tap(text('Confirm change'));time.sleep(.3)
 check(wire+' sends once and fresh-reads',"return window.__CP04_FIXTURE__.requests.filter(r=>r.method==='post').length==="+str(before+1)+" && window.__CP04_FIXTURE__.requests.filter(r=>r.method==='post').at(-1).body.action==="+json.dumps(wire)+';')
 snapshot('member-'+wire+'-result')
 receipts('member-'+wire)
 if wire=='kick':break
scenario('recipe=showcase_wall')
tap(row('Member persona'));tap(row('Add private note'));tap(selector('textarea'));type_text('iPhone fixture note')
snapshot('owner-note-keyboard');tap(text('Save owner note'))
tap(row('Member history'));snapshot('owner-history')
check('owner note has filtered fresh history',"return document.body.innerText.includes('iPhone fixture note') && window.__CP04_FIXTURE__.requests.some(r=>r.url.endsWith('/audit/events')&&r.params.subaccount_id===9703);")
back();swipe_area('document.querySelector(".cp-prototype")','right',edge=True);snapshot('member-history-back-roster');receipts('member-history')
