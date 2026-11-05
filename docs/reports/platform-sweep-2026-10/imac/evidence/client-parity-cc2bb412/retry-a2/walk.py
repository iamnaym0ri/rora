from phone import *
import sys
def summary():
 d=inspect();d['buttons']=[v for v in d['buttons'] if 0<=v['rect']['x']<414 and 0<=v['rect']['y']<896];return d
mode=sys.argv[1]
if mode=='inspect': print(json.dumps(summary()))
elif mode=='label': tap(label(sys.argv[2])); print(json.dumps(summary()))
elif mode=='text': tap(text(sys.argv[2])); print(json.dumps(summary()))
elif mode=='selector': tap(selector(sys.argv[2])); print(json.dumps(summary()))
elif mode=='shot': shot(sys.argv[2])
