from walk import *
palette=sys.argv[1];name='Night Margins' if palette=='night' else 'Daylight Letters';scale(100)
entry="""(()=>{let e=LABEL;while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()""".replace('LABEL',label('Open details for '+name))
if '--menu' not in sys.argv:
 tap(palette+'-enter',entry);time.sleep(.6)
 clock="[...document.querySelectorAll('button')].find(e=>e.textContent==='Advance fixture time 28 minutes')"
 if read('return !!('+clock+');'):tap(palette+'-clear-fixture-clock',clock)
 tap(palette+'-menu',label('Open Verse menu'))
for size in ([200] if '--large' in sys.argv else [100,200]):
 scale(size)
 for page in ['insights','moderation']:
  n=f'iphone-{palette}-{size}-{page}'
  if '--menu' in sys.argv and size==100 and page=='insights':continue
  tap(n+'-enter',section(page));capture(n)
  tap(n+'-back',label('Back to Verse menu'))
 n=f'iphone-{palette}-{size}-states'
 tap(n+'-open',"document.querySelector('[data-b6-state-launcher]')");capture(n)
 for step in range(12):
  d=read("const e=document.querySelector('[data-b6-state-samples]');return {top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight,rect:e.getBoundingClientRect().toJSON(),vv:visualViewport.height};")
  if d['top']+d['height']>=d['total']-2:break
  state_swipe(n+'-scroll-'+str(step),d);shot(n+'-scroll-'+str(step));log({'action':'native-state-scroll-capture','name':n+'-scroll-'+str(step),'colorRolesFrom':n+'.json'})
 tap(n+'-close',"[...document.querySelectorAll('button')].find(e=>e.textContent==='Close state samples')")
scale(100)
tap(palette+'-exit',label('Exit Verse'))
print('COLOR-SWEEP-COMPLETE '+palette,flush=True)
