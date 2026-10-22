from phone import *
import phone,sys
from capture import snapshot
phone.ALLOW_LIVE=True
kind,target,name=sys.argv[1:4]
assert kind in ['label','text']
assert target in ['Open Verse menu','Exit Verse','Back','Close menu','Close Menu','Menu','Your Verse','About','Resources','Feed','Verse Hub','Back to Menu','Close','Back to Rora','Rora','Back to Verse','You & this Verse','Back to Verse menu']
tap(label(target) if kind=='label' else text(target));time.sleep(.5)
snapshot(name)
print(json.dumps(inspect()),flush=True)
