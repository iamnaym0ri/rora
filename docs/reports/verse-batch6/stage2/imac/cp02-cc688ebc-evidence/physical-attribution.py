from cpflow import *
samples=json.loads((A.parent/'cp02-round-cc688ebc/rora-frontend/tests/fixtures/verse-cp-s2-16/report-recovery.json').read_text())['cases']
results=[]
for i,sample in enumerate(samples):
 if i>0:tap(selector('select[aria-label="Recovery example"]'))
 native_option(sample['name']);tap(text('Load recovery example'));time.sleep(.5)
 v=capture('attribution-'+str(i));p=rows()
 expected='The report’s current decision is confirmed.' if sample['confirmed'] else sample['message']+' Your note has been kept.'
 assert expected in v['body'] and not p['operations'] and not p['blocked']
 assert len([x for x in p['requests']if x['method']!='get'])==0
 results.append({'sample':sample,'expected':expected,'requests':p['requests'],'operations':p['operations']})
(E/'attribution-results.json').write_text(json.dumps(results,indent=2));saveproof('attribution-final')
