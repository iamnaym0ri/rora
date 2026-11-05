"""Native navigation restricted to accessibility Settings; no account/network controls."""
from phone import *
import sys
cmd=sys.argv[1]
assert cmd in ['open','Display & Text Size','Accessibility','VoiceOver, Off','VoiceOver','Larger Text','Larger Text, Off','Settings','inspect']
if cmd=='open':log({'nativeActivateSettings':run(I,'activate','com.apple.Preferences')})
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.apple.Preferences'
run(I,'screenshot',str(A/'private/os-before.png'))
run(I,'source','--out',str(A/'private/os-before.json'))
if cmd not in ['open','inspect']:
 pred="type == 'XCUIElementTypeButton' AND label == "+json.dumps(cmd)
 found=run(I,'find','--predicate',pred)
 log({'OSFreshTarget':found})
 assert len(found['elements'])==1
 log({'OSNativeTap':run(I,'tap-element','--predicate',pred)})
run(I,'screenshot',str(A/'private/os-current.png'))
run(I,'source','--out',str(A/'private/os-current.json'))
print('Settings inspected: '+cmd)
