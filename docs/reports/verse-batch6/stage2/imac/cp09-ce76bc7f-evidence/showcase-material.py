from flow import *
check('feature string identity correction',"return window.__CP09_FULL__.requests.find(r=>r.path.endsWith('/8102/feature'))?.response.demotedIds.map(String).includes('8101');")
tap(label('Back'));tap(label('Back to Command Panel'));snap('s2-return-panel');receipts('s2-return-panel')
command('material','showcase:add-material');snap('s3-add-material');brief()
