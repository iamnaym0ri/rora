from phone import *
import sys

def save(name, value):
 (E/(name+'.json')).write_text(json.dumps(value,indent=2)+'\n')
 return value

def state(name):
 d=inspect();d.update(read("return {tier:document.querySelector('[data-role=command-panel]')?.dataset.tier||null,section:document.querySelector('[data-role=command-panel-section-content]')?.dataset.section||null,dialogs:[...document.querySelectorAll('[role=dialog]')].map(e=>({text:e.textContent?.trim(),rect:e.getBoundingClientRect().toJSON()})),probe:window.__parityOptout?.events||null};"))
 return save(name,d)

def edge(name):
 run(I,'screenshot',str(A/'private'/(name+'-before.png')))
 before=inspect();assert not read("return document.querySelectorAll('[role=dialog]').length;")
 assert run(I,'app-state')['state']==4
 active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10))['value']['bundleId'];assert active=='com.rorasocial.app'
 log({'edgeBefore':before,'nativeSwipe':run(I,'swipe','2','445','280','445','--ms','350')})
 time.sleep(.4);return state(name)

stage=sys.argv[1]
if stage=='hub':
 p=json.loads((E/'installed-preservation.json').read_text());assert p['account']==28 and p['durable']['matchesWorking'] and len(p['rows'])==5
 tap(label('Verse Hub'));time.sleep(.5)
 print(json.dumps(state('hub')))
elif stage=='optout-enter':
 save('probe-installed',read((E/'optout-response-probe.js').read_text()))
 tap("document.querySelector('[aria-label=\"Open details for Quiet Machines\"]').closest('article').querySelector('.main-verses-mobile-enter')")
 time.sleep(.7);print(json.dumps(state('optout-root')))
elif stage=='optout-menu':
 tap(label('Open Verse menu'));time.sleep(.4)
 d=state('optout-menu');shot('01-optout-menu');print(json.dumps(d))
elif stage=='optout-overview':
 tap(text('Overview'));time.sleep(.3);print(json.dumps(state('optout-overview')))
elif stage=='optout-settings':
 tap(text('Settings'));time.sleep(.3)
 d=state('optout-settings');shot('02-optout-settings');print(json.dumps(d))
elif stage=='leave-confirm':
 assert read("return document.querySelectorAll('[role=dialog]').length;")==0
 tap("[...document.querySelectorAll('button')].find(e=>e.textContent.trim().startsWith('Leave this VerseDeactivate')&&!e.closest('[inert]'))")
 d=state('leave-confirmation');shot('03-leave-confirmation');print(json.dumps(d))
elif stage=='close-panel':
 tap(label('Close Command Panel'));time.sleep(.3);print(json.dumps(state('ordinary-root')))
elif stage=='cancel-dialog':
 print(json.dumps(state('confirmation-before-cancel')))
 tap(text('Cancel'));time.sleep(.3)
 print(json.dumps(state('confirmation-cancelled')))
elif stage=='edge':
 print(json.dumps(edge(sys.argv[2])))
elif stage=='restore':
 save('probe-restored',read("window.__parityOptout?.restore();return {probeGone:!window.__parityOptout};"))
 # Ordinary reload discards only temporary response/render state, preserving storage.
 read("location.reload();return true;")
 print('Probe restored; ordinary reload requested')
elif stage=='ordinary-menu':
 tap(label('Open Verse menu'));time.sleep(.3);d=state('ordinary-menu');shot('05-ordinary-menu');print(json.dumps(d))
elif stage=='ordinary-settings':
 tap(text('Settings'));time.sleep(.3);d=state('ordinary-settings');shot('06-ordinary-settings');print(json.dumps(d))
elif stage=='inspect':print(json.dumps(state(sys.argv[2])))
else:raise Exception('Unrecognized stage')
