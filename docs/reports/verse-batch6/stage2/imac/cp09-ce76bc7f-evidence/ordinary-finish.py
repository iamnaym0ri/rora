from flow import *
phone.ALLOW_LIVE=True
v=read((E/'preservation.js').read_text());assert v['origin']=='capacitor://app.rorasocial.com' and v['account']==28 and v['meStatus']==200
assert v['path']=='/profile/iamnaym0ri' or v['path']=='/main/feed'
if v['path']!='/main/feed':tap(label('Feed'))
exec(compile((E/'preserve.py').read_text(),str(E/'preserve.py'),'exec'))
