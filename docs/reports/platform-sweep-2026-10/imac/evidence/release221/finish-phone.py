from phone import *
tap(label('Return to previous page'));time.sleep(.5)
p=read('return location.pathname;')
if p!='/settings':
 print(json.dumps({'stop':'inspect navigation before next native input','path':p}));raise SystemExit(2)
tap(label('Back to settings'));tap(label('Back to Main'));time.sleep(.4)
tap(label('Feed'))
print(json.dumps({'at':read('return new Date().toISOString();'),'path':read('return location.pathname;')}))
