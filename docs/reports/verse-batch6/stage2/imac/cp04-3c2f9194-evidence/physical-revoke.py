from cp04flow import *
tap(text('Revoke link'));shot('invite-revoke-native-confirmation')
# Web Inspector pauses while JS confirm is open. Use current native accessibility.
print(json.dumps(run(I,'find','--label','Cancel')),flush=True)
log({'nativeCancelInviteConfirmation':run(I,'tap-element','--label','Cancel')});time.sleep(.3)
check('revoke cancel sends no DELETE',"return !window.__CP04_FIXTURE__.requests.some(r=>r.method==='delete');")
tap(text('Revoke link'));shot('invite-revoke-native-confirmation-again')
print(json.dumps(run(I,'find','--label','OK')),flush=True)
log({'nativeConfirmInviteRevoke':run(I,'tap-element','--label','OK')});time.sleep(.4)
snapshot('invite-revoked');receipts('invite-revoked')
check('confirmed revoke sends one DELETE and reloads',"const q=window.__CP04_FIXTURE__.requests;return q.filter(r=>r.method==='delete').length===1&&q.at(-1).method==='get'&&q.at(-1).url.endsWith('/invites')&&!document.body.innerText.includes('Revoke link');")
