from flow import *
tap(text('Cancel'));receipts('archive-cancel');check('archive Cancel does not write',"return !window.__CP05_FIXTURE__.requests.some(r=>r.method==='post'&&r.url?.endsWith('/archive'));")
