from phone import *
probe=(E/'modal-probe.js').read_text()
assert read("return document.querySelector('[role=dialog] h3')?.textContent;")=='Schedule account deletion?'
def capture(n):
 d=read(probe);(E/(n+'.json')).write_text(json.dumps(d,indent=2)+'\n');shot(n);print(json.dumps(d),flush=True)
capture('03-dialog-largest')
tap(selector('[role=dialog] textarea'))
assert read("return document.activeElement?.tagName;")=='TEXTAREA'
capture('04-keyboard-largest')
# No typing is needed to measure reveal/keyboard and no account submit occurs.
