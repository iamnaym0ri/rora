from phone import *
import phone
from capture import snapshot
phone.ALLOW_LIVE=True
assert read('return location.pathname;')=='/verse/aesthetics'
tap(label('Search the Aesthetic verse'));time.sleep(.3)
tap(selector('input[aria-label="Search aesthetics"]'));time.sleep(.3)
snapshot('search-focused')
run(I,'screenshot',str(A/'private'/'pre-done-search.png'))
dismiss()
v=snapshot('search-dismissed')
assert v['shell']['keyboardOpen']=='false' and v['bar']['hidden']=='false'
tap(label('Close search'))
v=snapshot('search-closed');assert v['bar']['hidden']=='false'
# Next-tab reachability is a native touch; no Verse exit/re-entry intervenes.
tap(selector('button[data-tab="feed"]'));time.sleep(.3)
v=snapshot('next-tab');assert v['shell']['activeTab']=='feed'
tap(label('Compose'));time.sleep(.3)
v=snapshot('compose-reachable');assert v['shell']['composerOpen']=='true'
