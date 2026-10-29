import json,time
from phone import *
v=read("const e=document.querySelector('input[aria-label=\"Search users\"]');return {value:e?.value,focus:document.activeElement===e};");assert v['value']==''
tap(selector('input[aria-label="Search users"]'));run(I,'type','mr.jj')
time.sleep(.7)
print(json.dumps(inspect()))
run(I,'screenshot',str(A/'private/search-owner.png'))
