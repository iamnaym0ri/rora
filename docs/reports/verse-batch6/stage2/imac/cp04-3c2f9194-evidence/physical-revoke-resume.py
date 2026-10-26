from cp04flow import *
# Existing fixture confirmation is still open. No replay of the row action.
shot('invite-revoke-fresh-resume');found=run(I,'find','--label','Ok');assert len(found['elements'])==1
assert run(I,'app-state')['state']==4
log({'nativeConfirmInviteRevoke':run(I,'tap-element','--label','Ok')});time.sleep(.4)
snapshot('invite-revoked');receipts('invite-revoked')
check('confirmed revoke sends one DELETE and reloads',"const q=window.__CP04_FIXTURE__.requests;return q.filter(r=>r.method==='delete').length===1&&q.at(-1).method==='get'&&q.at(-1).url.endsWith('/invites')&&!document.body.innerText.includes('Revoke link');")
