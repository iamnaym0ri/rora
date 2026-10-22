from matrix import *
import sys
for palette, name in [('foundry', 'Kiln Assembly'), ('porcelain', 'Open Bench')]:
 prefix='D-inline-'+palette
 if palette=='foundry' and '--resume' in sys.argv:
  rows=[json.loads(x) for x in (E/'native-events.jsonl').read_text().splitlines()]
  t=[x['target'] for x in rows if name in x.get('locate','') and x.get('target',{}).get('ok') and x['target'].get('path')=='/main/verses'][-1]
  origin={'path':t['path'],'scroll':t['scrollTop']}
 else:origin=enter(name)
 save(prefix+'-origin',origin);reset_bridge()
 if read("return document.querySelector('.ch-phone')?.dataset.phoneView;")=='floor':tap(selector('.ch-phone-channel'))
 save(prefix+'-button-audit',read('return [...document.querySelectorAll(".ch-phone button")].map(e=>({label:e.getAttribute("aria-label"),innerText:e.innerText,textContent:e.textContent,closedDetails:!!e.closest("details:not([open])"),ariaHidden:!!e.closest("[aria-hidden=true]"),rect:e.getBoundingClientRect().toJSON()}));'))
 for size in [100,200]:
  if (E/(prefix+'-'+str(size)+'-check.json')).exists():continue
  scale(size)
  tap(selector('[data-message-id="11111111-1111-4111-8111-000000000147"] .sbw-msg-meta'),False)
  if not read('return document.querySelector(\'[data-message-id="11111111-1111-4111-8111-000000000147"]\').classList.contains("is-selected");'):
   tap(selector('[data-message-id="11111111-1111-4111-8111-000000000147"] .sbw-msg-meta'))
  tap(selector('[data-message-id="11111111-1111-4111-8111-000000000147"] summary[aria-label="Message actions"]'))
  tap('[...document.querySelectorAll("[role=menuitem]")].find(e=>e.innerText==="Edit message"&&e.getBoundingClientRect().height&&e.closest("details")?.open)')
  keyboard(prefix+'-'+str(size),selector('input[aria-label="Edit message"]'),'.ch-phone')
  snap(prefix+'-controls-'+str(size),'.ch-phone')
  tap(label('Cancel edit'))
 leave(prefix,origin)
