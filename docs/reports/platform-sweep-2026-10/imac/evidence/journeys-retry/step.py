import sys,json,pathlib
from phone import read,tap,label,text,selector,inspect,run,I
mode=sys.argv[1]
if mode=='inspect':
 v=inspect(); print(json.dumps(v))
elif mode=='tap-label':print(json.dumps(tap(label(sys.argv[2]))))
elif mode=='tap-text':print(json.dumps(tap(text(sys.argv[2]))))
elif mode=='tap-selector':print(json.dumps(tap(selector(sys.argv[2]))))
elif mode=='read':print(json.dumps(read(pathlib.Path(sys.argv[2]).read_text())))
elif mode=='capture':print(json.dumps(run(I,'screenshot',str(pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-journeys-retry/private')/sys.argv[2]))))
else:raise ValueError('unknown safe step')
