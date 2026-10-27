from cp04flow import *
check('owner note has filtered fresh history',"return document.body.innerText.includes('iPhone fixture note') && window.__CP04_FIXTURE__.requests.some(r=>r.url?.endsWith('/audit/events')&&r.params.subaccount_id===9703);")
snapshot('owner-history-verified');receipts('member-history')
back();swipe_area('document.querySelector(".cp-prototype")','right',edge=True);snapshot('member-history-back-roster')
check('history nested Back reaches roster',"return document.querySelector('.cp-task-heading h2').textContent==='Members';")
