from matrix import *
import sys
palette,version=sys.argv[1:3];prefix='E-extra-'+palette+'-'+version;origin=enter(('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' homeRail '+version);reset_bridge()
if version=='V1':
 cmd('design:studio','Design Studio')
 for size in [100,200]:scale(size);snap(prefix+'-preview-'+str(size),'.rd-studio-page')
 scale(100);tap(label('Open design map'));tap(selector('button[data-section="wall_canvas"]'));tap(tb('Edit'))
 for size in [100,200]:scale(size);keyboard(prefix+'-field-'+str(size),selector('.dsx-prop[data-property="wallBackground"] .stc-hex input'),'.rd-studio-page')
 tap(label('Close Design Studio'))
else:
 tap(label('Open Verse menu'));tap(selector('button[data-section="design"]'))
 for size in [100,200]:scale(size);snap(prefix+'-legacy-held-'+str(size),'.rd-command-page')
 tap(label('Back to Verse menu'))
leave(prefix,origin)
