from phone import *
import phone
from capture import snapshot
phone.ALLOW_LIVE=True
tap(label('Back to Verse menu'))
tap(label('Back to Verse'))
v=snapshot('channel-hub-arrival')
assert v['root']['dataset']['phoneLayout'] in ['switchboard','stage_forward_rail','community_map']
tap(label('Open Verse menu'))
tap(label('Exit Verse'));time.sleep(.5)
v=snapshot('channel-hub-return')
a=json.loads((E/'channel-hub-origin.json').read_text())
assert v['path']==a['path'] and v['scroll']==a['scroll']
