from phone import *
tap(label('Close post'));time.sleep(.7)
p=read('return location.pathname;')
assert p=='/verse/aesthetics/feed',p
tap(label('Exit Aesthetic verse'));time.sleep(.7)
d=inspect();d['buttons']=[v for v in d['buttons'] if 0<=v['rect']['x']<414 and 0<=v['rect']['y']<896];print(json.dumps(d))
