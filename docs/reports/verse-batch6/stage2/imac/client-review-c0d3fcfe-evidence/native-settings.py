from phone import *
import sys
cmd=sys.argv[1]
if cmd=='open':
 log({'authorizedOSSetting':'normal-range text size only','nativeActivate':run(I,'activate','com.apple.Preferences')})
 run(I,'screenshot',str(A/'private/settings-current.png'))
 run(I,'source','--out',str(A/'private/settings-tree.json'))
 print('Settings inspected in private artifact',flush=True)
else:
 run(I,'screenshot',str(A/'private/settings-before-tap.png'))
 run(I,'source','--out',str(A/'private/settings-before-tap.json'))
 active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')
 assert active=='com.apple.Preferences',active
 log({'OSNativeFreshTarget':run(I,'find','--predicate',"type == 'XCUIElementTypeButton' AND label == "+json.dumps(cmd))})
 log({'OSNativeTap':run(I,'tap-element','--predicate',"type == 'XCUIElementTypeButton' AND label == "+json.dumps(cmd))})
 run(I,'screenshot',str(A/'private/settings-current.png'))
 run(I,'source','--out',str(A/'private/settings-tree.json'))
 print('Settings target '+cmd,flush=True)
