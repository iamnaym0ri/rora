from flow import *
tap(text('Restricted channels'));snap('h2-restricted-fresh');receipts('h2-restricted-fresh')
check('same modified channel in restricted fresh read',"return window.__CP09_FULL__.requests.some(r=>r.path.endsWith('/channels/restricted')&&r.response?.channels?.some(c=>c.id===2010&&c.read_policy==='mod')); ")
tap(label('Back to Command Panel'));page('overview');snap('h3-overview-waiting');brief()
