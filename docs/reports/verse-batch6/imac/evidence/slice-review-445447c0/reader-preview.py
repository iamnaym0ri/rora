from phone import *
import sys
version,palette=sys.argv[1:]
name=('Night Margins' if palette=='night' else 'Daylight Letters') if version=='V2' else ('Night ' if palette=='night' else 'Daylight ')+version
enter(name);reset_bridge();menu();command('Design Studio','design:studio')
for value in [100,200]:
 scale(value)
 for number in [-1,0,1,2]:
  n=f'{version}-{palette}-{value}-'+(['preview','frame','state','view'][number+1])
  if number>=0:tap('document.querySelectorAll(".dsx-tools .dsx-tool")['+str(number)+']')
  shot(n)
  v=read((E/'hub-geometry.js').read_text().replace('ROOT_SELECTOR',json.dumps('.rd-studio-page')))
  v['preview']=read("const root=document.querySelector('.rd-studio-page'),frame=root.getBoundingClientRect();return {rows:[...root.querySelectorAll('.dsx-truth,.dsx-scope,.dsx-tools .dsx-tool')].map(e=>{const r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);const t=range.getBoundingClientRect();return {text:e.textContent,rect:r.toJSON(),textRect:t.toJSON(),outside:r.left<frame.left-1||r.right>frame.right+1,textOutside:t.left<r.left-1||t.right>r.right+1,client:e.clientWidth,scroll:e.scrollWidth};}),popover:[...root.querySelectorAll('.dsx-tools .dsx-pop')].map(e=>e.getBoundingClientRect().toJSON())};")
  (E/(n+'.json')).write_text(json.dumps(v,indent=2));log({'capture':n,'outer':v['outer'],'preview':v['preview']});print(n,flush=True)
  if number>=0:tap('document.querySelectorAll(".dsx-tools .dsx-tool")['+str(number)+']')
 scale(100)
tap(label('Close Design Studio'))
if read("return !!document.querySelector('.rd-command-page');"):tap(label('Back to Verse'))
exit_verse()
