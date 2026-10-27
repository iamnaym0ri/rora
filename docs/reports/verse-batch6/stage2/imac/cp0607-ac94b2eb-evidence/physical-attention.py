from flow import *
for tier in ['owner','mod']:
 scenario('recipe=reader&tier='+tier)
 if read("return !![...document.querySelectorAll('.cp-task-row-label')].find(e=>e.textContent==='Reports needing you');"):
  tap(row('Reports needing you'));snapshot('attention-reports-'+tier);receipts('attention-reports-'+tier)
  check(tier+' reports destination',"return window.__CP0607_FIXTURE__.requests.some(r=>r.url?.endsWith('/moderation/reports'));")
  tap(label('Back to Command Panel'));snapshot('attention-reports-'+tier+'-back')
scenario('recipe=channel_hub')
if read("return !![...document.querySelectorAll('.cp-task-row-label')].find(e=>e.textContent==='Channel requests waiting');"):
 tap(row('Channel requests waiting'));snapshot('attention-channel-access');receipts('attention-channel-access')
for variant in ['fine','outage']:
 scenario('page=diagnostics&variant='+variant);snapshot('health-'+variant);receipts('health-'+variant)
