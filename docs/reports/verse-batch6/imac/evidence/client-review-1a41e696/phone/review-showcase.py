from matrix import *
import sys
from pathlib import Path
palette=sys.argv[1];prefix='F-showcase-'+palette;origin=json.loads((E/(prefix+'-origin.json')).read_text()) if '--resume' in sys.argv else enter(('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' cabinet V2');reset_bridge();save(prefix+'-origin',origin)
contrastSource=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-f-1a41e/rora-frontend/tests/fixtures/verse-b6-contrast.mjs').read_text().replace('export function','function')
def contrast(name,expr):
 v=read(contrastSource+';return commandTextContrast('+expr+');');save(name,v);assert not [r for r in v['failures'] if not r['disabled']];return v

if '--resume-edit' not in sys.argv:tap(selector('.sw-phone-piece'))
for size in [100,200]:
 scale(size)
 if not (size==100 and '--resume-edit' in sys.argv):
  scale(size);snap(prefix+'-work-'+str(size),'.sw-phone');contrast(prefix+'-record-'+str(size),"document.querySelector('.sw-lbl.steel')")
  contrast(prefix+'-discussion-contrast-'+str(size),'document.querySelector("textarea[aria-label=\\"Add to the discussion\\"]")')
  keyboard(prefix+'-discussion-'+str(size),selector('textarea[aria-label="Add to the discussion"]'),'.sw-phone')
  tap(label('Reply'));contrast(prefix+'-reply-contrast-'+str(size),'document.querySelector("textarea[aria-label=\\"Write a reply\\"]")');keyboard(prefix+'-reply-'+str(size),selector('textarea[aria-label="Write a reply"]'),'.sw-phone');tap(label('Cancel reply'))
 tap(label('Edit'));expr=selector('[data-role=showcase-discussion] textarea:not([aria-label="Add to the discussion"])')
 keyboard(prefix+'-edit-'+str(size),expr,'.sw-phone');snap(prefix+'-edit-dismissed-'+str(size),'.sw-phone')
 # The real fixture text is retained. Browser case separately proves empty-edit placeholder.
 save(prefix+'-edit-placeholder-style-'+str(size),read('const e='+expr+';const p=getComputedStyle(e,"::placeholder");return {color:p.color,fill:p.webkitTextFillColor,opacity:p.opacity,deskbarPosition:getComputedStyle(document.querySelector(".sc-deskbar")).position};'))
 tap(label('Cancel edit'))
scale(100);cmd('showcase:new-work','Add a new work');tap(tb('Advanced details'))
for size in [100,200]:
 scale(size);snap(prefix+'-editor-'+str(size),'.sw-compose');v=contrast(prefix+'-eleven-placeholders-'+str(size),'document.querySelector(".sw-compose")');assert len([r for r in v['rows'] if r['placeholder']])==11
 # Changed CSS is ink only. Representative short/long/last-field focus regression.
 for field in ['sw-compose-title','sw-compose-statement','sw-compose-credits']:keyboard(prefix+'-'+field+'-'+str(size),'document.getElementById('+json.dumps(field)+')','.sw-phone')
tap(label('Close editor and keep draft'));scale(100)
cmd('showcase:edit-statement','Edit wall statement')
for size in [100,200]:scale(size);keyboard(prefix+'-statement-'+str(size),selector('#sw-wall-statement'),'.sw-phone')
tap(label('Close statement and keep draft'));scale(100)
leave(prefix,origin)
