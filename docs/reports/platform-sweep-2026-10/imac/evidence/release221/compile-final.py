import collections,hashlib,json,pathlib
E=pathlib.Path(__file__).resolve().parent
A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-release221/private')
def get(n):return json.loads((E/n).read_text())
def put(n,d):(E/n).write_text(json.dumps(d,indent=2)+'\n')
a=get('preinstall-preservation.json');z=get('final-preservation.json')
aRows={v['key']:v for v in a['rows']};zRows={v['key']:v for v in z['rows']}
assert set(aRows)-set(zRows)=={'draft:aesthetic:1:1:new'} and not set(zRows)-set(aRows)
assert all(aRows[k]==zRows[k] for k in zRows) and a['push']==z['push']
assert z['account']==28 and z['meStatus']==200 and z['durable']['matchesWorking'] and z['path']=='/main/feed' and z['dialogs']==0
p=get('preservation-comparison.json');p.update({'finalAt':z['at'],'allFiveRemainingRowsExactAtFinal':True,'finalHash':z['journalHash'],'returnToFeed':True,'finalDialogs':0,'ownerRetry':'retry cleanup in same turn; fresh pre-retry state recorded'})
put('preservation-comparison.json',p)
raw=E/'native-events.jsonl';private=A/'native-events-after-owner-retry.jsonl'
if raw.exists():raw.rename(private)
parts=[A/'native-events.jsonl',private];events=[json.loads(s) for p in parts for s in p.read_text().splitlines()]
put('native-input-receipt.json',{'method':'Native WebDriverAgent; Inspector file/route setup and geometry separately labelled','rawPrivateLogs':[{'path':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in parts],'eventCounts':dict(collections.Counter(k for v in events for k in v if k!='at')),'initialPrompt':'stopped; no cleanup input at initial prompt','ownerRetry':'explicit user retry cleanup; one native final Remove, no upload/install repeat','privateScreens':[{'at':v['at'],'path':v['privateFreshScreen'],'sha256':v['sha256']} for v in events if 'privateFreshScreen' in v]})
network=[json.loads(s) for s in (E/'network.jsonl').read_text().splitlines()]
creates=[v for v in network if v.get('path')=='/verses/aesthetic/posts/create' and v.get('phase')=='sent']
deletes=[v for v in network if v.get('path')=='/verses/aesthetic/posts/3494' and v.get('method')=='DELETE']
assert len(creates)==1 and len([v for v in deletes if v.get('phase')=='sent'])==1
response=next(v for v in deletes if v.get('status')==200)
proof=get('removal-proof.json');assert proof['detailStatus']==404 and proof['idMatches']==proof['captionMatches']==0
r=get('receipt.json');r.update({'state':'installed; scoped smoke complete','dependencySatisfied':True,'finalPreservationAt':z['at'],'finalPath':z['path'],'finalJournalHash':z['journalHash'],'finalAllFiveRemainingRowsExact':True,'finalPushHashesExact':True})
r['post'].update({'removed':True,'reversal':'one native Remove; DELETE200, canonical GET404 and own list absence','deleteResponseHostAt':response['at'],'absenceProofDeviceAt':proof['at']})
r['limits']=[s for s in r['limits'] if 'R3C-4' not in s]
r['limits'].append('R3C-4 and applicable current/upcoming notices checked; existing favouriteVerses rejection banner persists unchanged')
r['stop']={'resolved':True,'ownerInput':'retry cleanup','freshRetryAt':get('cleanup-retry-preservation.json')['at'],'noPromptDismissalNeededAtRetry':True,'wdaStopped':True,'forwardsStopped':True}
r['checks']={'R3C-4':'native Settings Privacy copy observed','currentNotices':[v['id'] for v in get('current-policy-notices.json')['sections']],'upcomingNotices':get('upcoming-notices.json')['interimIds'],'upcomingNotInEffect':get('upcoming-notices.json')['notInEffect'],'consentSubmitted':False}
put('receipt.json',r)
u=get('upcoming-notices.json');u['noAcknowledgementPhrasePresent']=u.pop('consentRequired',False);put('upcoming-notices.json',u)
print(json.dumps({'state':r['state'],'creates':len(creates),'delete200At':response['at'],'fiveRowsExact':True,'finalAt':z['at'],'path':z['path']}))
