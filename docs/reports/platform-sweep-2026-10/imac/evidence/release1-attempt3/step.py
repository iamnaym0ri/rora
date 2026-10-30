import sys,json
from phone import *
mode=sys.argv[1]
if mode=='inspect':print(json.dumps(inspect()))
elif mode=='label':tap(label(sys.argv[2]));print(json.dumps(inspect()))
elif mode=='text':tap(text(sys.argv[2]));print(json.dumps(inspect()))
elif mode=='capture':print(json.dumps(run(I,'screenshot',str(A/'private'/sys.argv[2]))))
