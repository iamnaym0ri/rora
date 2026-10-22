from phone import *
import phone
from capture import snapshot
phone.ALLOW_LIVE=True
snapshot('installed-main')
if read('return location.pathname;').startswith('/profile/'):tap(label('Feed'))
assert read('return location.pathname;')=='/main/feed'
snapshot('installed-feed')
tap(label('Verse Hub'));time.sleep(.5)
snapshot('hub')
print(json.dumps(inspect()))
