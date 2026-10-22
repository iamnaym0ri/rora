from walk import *
# Resume after read-only Inspector failure, no repeated installation or entry.
capture('iphone-night-100-insights')
tap('night-resume-back',label('Back to Verse menu'))
for size,pages in [(100,['resources','moderation']),(200,['recipe','insights','resources','moderation'])]:
 scale(size)
 for page in pages:
  n=f'iphone-night-{size}-{page}';tap(n+'-enter',section(page));capture(n)
  if page=='resources':swipe(n+'-cards');capture(n+'-cards')
  tap(n+'-back',label('Back to Verse menu'))
tap('night-editor-section',section('recipe'))
tap('night-edit-identity',"[...document.querySelectorAll('button')].find(e=>e.innerText.startsWith('Edit archive identity'))")
capture('iphone-night-200-editor')
log({'action':'native-dismiss','result':call(I,'dismiss-keyboard')});time.sleep(.3)
tap('night-close-editor',label('Close Edit archive identity'))
scale(100)
tap('night-index-return',label('Back to Verse menu'))
tap('night-exit',label('Exit Verse'))
print('SWEEP-COMPLETE night',flush=True)
