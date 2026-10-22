from phone import *
import phone,sys
from capture import snapshot
phone.ALLOW_LIVE=True
prefix,target=sys.argv[1:3]
assert prefix in ['reader','showcase'] and target in ['Exit Verse to Rora','Exit Verse']
tap(label(target));time.sleep(.5)
v=snapshot(prefix+'-return');a=json.loads((E/(prefix+'-origin.json')).read_text())
assert v['path']==a['path'] and v['scroll']==a['scroll']
