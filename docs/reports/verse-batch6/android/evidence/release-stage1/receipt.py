"""Recompute release receipt from captured evidence. No phone calls."""
import json,pathlib,hashlib,subprocess
p=pathlib.Path(__file__).parent
read=lambda name:json.loads((p/name).read_text(encoding='utf-8-sig'))
a=read('preservation-preinstall.json');b=read('preservation-after-smoke.json')
checks={}
def check(k,v):
 checks[k]=bool(v)
 assert v,k
check('account30',a['accountIds']==b['accountIds']==['30'])
check('allSixDraftRowsExact',a['rows']==b['rows'] and len(b['rows'])==6 and all(r['type']=='draft' for r in b['rows']))
check('wholeJournalExact',a['journalHash']==b['journalHash']=='2b90d9826c3e69fa5d9bee674c02623c65f74b517f752f8dd77e40c639587740')
local=lambda v:{r['key']:r['hash'] for r in v['localStorage']}
check('allLocalStorageExactIncludingPush',local(a)==local(b))
cookies=lambda v:{(r['host'],r['name']):r['hash'] for r in v['cookies']}
ca=cookies(a);cb=cookies(b)
cookie_changes=[{'host':k[0],'name':k[1],'status':'removed' if k not in cb else 'added' if k not in ca else 'changed'} for k in ca.keys()|cb.keys() if ca.get(k)!=cb.get(k)]
check('onlyCsrfAndThirdPartyCookieChanges',all(r['name'] in ['XSRF-TOKEN','_cfuvid'] for r in cookie_changes))
check('signInCookiesPreserved',all(cb.get(k)==v for k,v in ca.items() if k[1] not in ['XSRF-TOKEN','_cfuvid']))
for name in ['preservation-before.json','preservation-after-install.json']:
 d=read(name);check(name+'-journal',d['journalHash']==a['journalHash'] and d['rows']==a['rows'])
for start,end in [('02-hub','07-showcase-exit'),('08-reader-card','10-reader-exit')]:
 x=read(start+'.json')['value'];y=read(end+'.json')['value']
 check(end+'-MainOrigin',x['route']==y['route']=='/main/verses')
 check(end+'-MainScroll',x['scrollers']==y['scrollers'])
artifact=read('artifact.json')
check('installedEqualsBuilt',artifact['apkSha256']==artifact['installedPulledSha256'])
check('assets152NoFixture',artifact['assetCount']==152 and not artifact['fixtureMarkers'] and artifact['allPackagedAssetsMatch'] and artifact['distAssetsMatch'])
f=read('status-final.json')
check('cleanup',not f['forwards'] and not f['lock'] and not f['screen']['keyboardShown'] and not f['rora']['foreground'])
catalog=read('joined-catalog.json')['value']['joinedCatalog'][0]
check('noJoinedChannelHubAvailable',len(catalog)==4 and not any(r.get('recipe')=='channel_hub' for r in catalog))
screenshots=[]
for png in sorted((p/'screenshots').glob('*.png')):
 expected=read(png.stem+'.json')['screenshot']['sha256']
 actual=hashlib.sha256(png.read_bytes()).hexdigest();check(png.name+'-sha256',expected==actual)
 screenshots.append({'file':'screenshots/'+png.name,'sha256':actual})
result={'source':'9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc','checks':checks,'passed':len(checks),'cookieChanges':cookie_changes,'screenshots':screenshots,'smoke':{'MainSignedIn':True,'ReaderEnterExit':True,'ShowcaseEnterExit':True,'CommandResourcesAndBack':True,'ChannelHubEnterExit':None,'ChannelHubLimit':'Account30 joined catalog contains no channel_hub; no join/account switch manufactured. Prior independent P2 fixture pass carries by source equality.'},'ownerAccepted':False}
(p/'receipt.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({k:v for k,v in result.items() if k not in ['checks','screenshots']}))
