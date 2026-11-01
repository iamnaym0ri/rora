from flow import *
phone.ALLOW_LIVE=True
run(I,'screenshot',str(A/'private/ordinary-launch.png'))
v=read((E/'preservation.js').read_text())
(E/'ordinary-first-read.json').write_text(json.dumps(v,indent=2))
assert v['origin']=='capacitor://app.rorasocial.com' and v['account']==28 and v['meStatus']==200
if v['path']!='/main/feed':
 assert v['path'].startswith('/main/')
 tap(label('Feed'))
exec(compile((E/'preserve.py').read_text(),str(E/'preserve.py'),'exec'))
