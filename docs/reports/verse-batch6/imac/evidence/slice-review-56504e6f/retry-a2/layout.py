from phone import *
import sys
layout,palette,value=sys.argv[1:];value=int(value);key=f'{layout}-{palette}-{value}'
name=('Night ' if palette=='night' else 'Daylight ')+('Rooms' if layout=='room' else 'Edition')
enter(name)
if read("return !![...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes');"):tap(text('Advance fixture time 28 minutes'))
scale(value);capture(key+'-home')
if layout=='room':
 tap("[...document.querySelectorAll('.rd-room-topics > button')].find(e=>e.textContent.includes('Essays'))")
 tap("document.querySelectorAll('.rd-work-open')[4]")
else:tap(label('Begin reading'))
capture(key+'-work')
tap(label('Focus'));capture(key+'-focus');tap(label('Close focus'))
tap(label('Discuss'));tap(selector('textarea[aria-label="Add to the discussion"]'));time.sleep(.6);capture(key+'-discussion-keyboard');dismiss();tap(selector('.rd-chrome .rd-phone-exit'));capture(key+'-returned')
if layout=='room':tap(selector('.rd-chrome .rd-phone-exit'))
else:
 # Reveal Also and catalogue by native swipes, using each current scroller rect.
 for part in ['.rd-edition-also','.rd-edition-catalogue']:
  for i in range(14):
   run(I,'screenshot',str(A/'private/fresh-scroll.png'))
   g=read("const e=document.querySelector("+json.dumps(part)+"),s=document.querySelector('.rd-reader-phone .rd-scroll');return {target:e.getBoundingClientRect().toJSON(),scroller:s.getBoundingClientRect().toJSON(),scroll:s.scrollTop};")
   if g['target']['top']<g['scroller']['bottom']-120 and g['target']['top']>=g['scroller']['top']:break
   if run(I,'app-state').get('state')!=4:raise Exception('Rora left foreground')
   down=g['target']['top']>g['scroller']['bottom']-120;x=g['scroller']['x']+g['scroller']['width']*.65;lo=g['scroller']['bottom']-60;hi=max(g['scroller']['top']+40,lo-200)
   log({'nativeScroll':run(I,'swipe',str(x),str(lo if down else hi),str(x),str(hi if down else lo),'--ms','300')});time.sleep(.2)
  capture(key+('-also' if 'also' in part else '-catalogue'))
exit_verse();capture(key+'-main')
