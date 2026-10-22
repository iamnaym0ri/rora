from phone import *
import sys
version,palette,value=sys.argv[1:];value=int(value)
name=('Night Margins' if palette=='night' else 'Daylight Letters') if version=='V2' else ('Night ' if palette=='night' else 'Daylight ')+version
key=f'{version}-{palette}-{value}'
enter(name);menu();command('Customize design' if version=='unbound' else 'Design Studio','reader:design' if version=='unbound' else 'design:studio');scale(value)
if version=='unbound':
 tap(text('Custom'));capture(key+'-editor');tap(selector('[data-role="design-accent"]'));time.sleep(.6);capture(key+'-keyboard');dismiss();capture(key+'-dismissed');tap(selector('.v-sheet-close'))
else:
 capture(key+'-preview')
 sections=['reader_shell','archive_identity','works','featured_work','topic_rail','curator_card','discussion','top_mast'] if version=='V2' and palette=='daylight' and value==100 else ['top_mast']
 for section in sections:
  tap(label('Open design map'));tap(selector('button[data-section="'+section+'"]'));tap(text('Edit'));capture(key+'-'+section)
  if section=='top_mast':
   tap(selector('.dsx-prop[data-property="mastBackground"] .stc-hex input'));time.sleep(.6);capture(key+'-keyboard');dismiss();capture(key+'-dismissed')
 tap(label('Close Design Studio'))
exit_verse();capture(key+'-returned')
