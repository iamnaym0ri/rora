from flow import *
tap(label('Approve request 799'));snap('h3-approve-confirm');tap(text('Approve access'));snap('h3-grant-fresh');receipts('h3-grant-fresh')
tap(label('Withdraw channel access for Lamplighter'));snap('h3-withdraw-confirm');tap(selector('[aria-label="Confirm channel access change"] button:not([aria-label])'));snap('h3-withdraw-fresh');receipts('h3-withdraw-fresh')
check('withdraw fresh agrees while request stays history',"const r=window.__CP09_FULL__.requests.filter(r=>r.path.endsWith('/recipeState')&&r.method==='get').at(-1)?.response;const s=r.recipe_state||r;return s.access_requests.some(x=>x.id===799&&x.status==='approved')&&s.channel_grants.length===0;")
scene('family=cp04&recipe=channel_hub&tier=mod');tap(row('Member persona'));tap(row('Timeout'));snap('h4-timeout-entry');brief()
