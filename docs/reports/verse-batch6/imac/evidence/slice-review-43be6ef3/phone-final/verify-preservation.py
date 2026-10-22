from pathlib import Path
import json,datetime
E=Path(__file__).resolve().parent;A=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-e-review-artifacts/private')
b=json.loads((A/'preinstall.json').read_text());a=json.loads((A/'after.json').read_text())
checks={
 'account28Authenticated':a['account']==b['account']==28 and a['meStatus']==200,
 'countsUnchanged':a['counts']==b['counts']=={'drafts':26,'actions':3,'mutations':0},
 'wholeJournalUnchanged':a['journalHash']==b['journalHash'],
 'allRowsUnchanged':a['rows']==b['rows'],
 'durableUnchanged':a['durable']==b['durable'] and a['durable']['matchesWorking'],
 'pushUnchanged':a['push']==b['push'],
 'ordinaryOrigin':a['origin']=='capacitor://app.rorasocial.com',
 'safeFeed':a['path']=='/main/feed' and a['dialogs']==0,
 'keyboardDismissed':a['viewport']['height']==a['viewport']['vvHeight'] and a['viewport']['offsetTop']==0,
}
r={'at':a['at'],'beforeAt':b['at'],'checks':checks,'pass':all(checks.values()),'account':a['account'],'counts':a['counts'],'journalSha256':a['journalHash'],'retainedRows':len(a['rows']),'workingEqualsDurable':a['durable']['matchesWorking'],'path':a['path'],'origin':a['origin'],'viewport':a['viewport'],'privateInputsRetainedOutsideGit':True}
(E/'preservation-receipt.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2));assert r['pass']
