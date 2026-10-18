"""Native WDA two-finger spread; run inside iphone hold. No JS input."""
import json
import pathlib
import sys
import urllib.request

sid = pathlib.Path.home().joinpath('.local/state/rora-ios-device/session').read_text().strip()
cx, cy = map(int, sys.argv[1:3])
actions = []
for name, sign in [('left', -1), ('right', 1)]:
    actions.append({'type': 'pointer', 'id': name, 'parameters': {'pointerType': 'touch'}, 'actions': [
        {'type': 'pointerMove', 'duration': 0, 'x': cx + sign * 38, 'y': cy},
        {'type': 'pointerDown', 'button': 0},
        {'type': 'pause', 'duration': 150},
        {'type': 'pointerMove', 'duration': 900, 'x': cx + sign * 140, 'y': cy - 40},
        {'type': 'pause', 'duration': 500},
        {'type': 'pointerUp', 'button': 0},
    ]})
request = urllib.request.Request('http://127.0.0.1:8100/session/' + sid + '/actions',
                                 data=json.dumps({'actions': actions}).encode(),
                                 headers={'Content-Type': 'application/json'}, method='POST')
with urllib.request.urlopen(request, timeout=30) as response:
    result = json.load(response)
print(json.dumps({'method': 'native WDA simultaneous two-pointer actions', 'center': [cx, cy], 'result': result}))
