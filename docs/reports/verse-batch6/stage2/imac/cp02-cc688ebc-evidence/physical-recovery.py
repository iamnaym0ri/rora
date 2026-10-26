from cpflow import *
native_option('recovery');tap(selector('.cp-review-controls summary'));v=capture('production-room-reentry');p=saveproof('production-room-reentry')
assert len(p['operations'])==1 and p['operations'][0]['value']['operationId']==json.loads((E/'production-room-pending-requests.json').read_text())['operations'][0]['value']['operationId']
assert any(c['text']=='Create room' and c['disabled'] for c in v['controls'])
tap(text('Check status'));capture('production-room-confirmed');p=saveproof('production-room-final')
r=[x for x in p['requests']if x['url']=='/verses/71/rooms'];assert [x['method']for x in r]==['post','get'] and not p['operations'] and not p['blocked']
setup('recipe=hub&page=recovery&variant=submitting');capture('production-leftover-submitting');tap(text('Check status'));capture('production-leftover-recovered');p=saveproof('production-leftover-final');assert not p['operations'] and not p['blocked'] and len([x for x in p['requests']if x['method']!='get'])==0
setup('recipe=showcase&tier=moderator&variant=conflict&page=report');capture('report-summary-before');tap(text('Resolve report'));v=capture('report-conflict-summary');assert 'Their note: Spoke to them.' in v['body'] and 'Member persona' in v['body']
tap(text('Return to Reports'));tap(selector('[data-target="reports"]'));tap(selector('[data-target="report-1"]'));v=capture('report-conflict-reentry');p=saveproof('report-conflict-final');assert 'Their note: Spoke to them.' in v['body'] and 'Member persona' in v['body'] and len([x for x in p['requests']if x['method']=='patch'])==1
setup('recipe=reader&page=reportRecovery');tap(selector('select[aria-label="Recovery example"]'));shot('report-recovery-picker');run(I,'source','--out',str(E/'report-recovery-picker-ax.json'))
