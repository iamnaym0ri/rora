from flow import *
scene('verse=reading-room-0');tap(label('Open Verse menu'))
for key in ['overview','insights','diagnostics','logs','setup']:
 page(key);snap('os-'+key)
 check('OS native text retained '+key,"return getComputedStyle(document.documentElement).webkitTextSizeAdjust==='112%';")
 tap(label('Back to Command Panel'))
page('members');snap('os-members-roster');brief()
