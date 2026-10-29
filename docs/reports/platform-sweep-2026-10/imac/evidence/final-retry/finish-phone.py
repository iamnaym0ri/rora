from phone import *
tap(label('Back to Command Panel'));tap(label('Exit Verse'));tap(label('Feed'))
print(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'path':read('return location.pathname;')}))
