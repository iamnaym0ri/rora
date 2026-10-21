from walk import *
# Fresh screenshot and Inspector showed the previous native swipe completed
# (Resources scrollTop1093) despite its command return error. Do not repeat it.
log({'action':'resume-observed-completed-swipe','scrollTop':1093,'status':'WDA ready; fixture Resources visible; no restart or reinstall'})
capture('iphone-night-200-resources-cards')
tap('night-resource-final-back',label('Back to Verse menu'))
tap('iphone-night-200-moderation-enter',section('moderation'));capture('iphone-night-200-moderation')
tap('night-moderation-final-back',label('Back to Verse menu'))
tap('night-editor-section',section('recipe'))
tap('night-edit-identity',"[...document.querySelectorAll('button')].find(e=>e.innerText.startsWith('Edit archive identity'))")
capture('iphone-night-200-editor')
log({'action':'native-dismiss','result':call(I,'dismiss-keyboard')});time.sleep(.3)
tap('night-close-editor',label('Close Edit archive identity'))
scale(100)
tap('night-index-return',label('Back to Verse menu'))
tap('night-exit',label('Exit Verse'))
print('SWEEP-COMPLETE night',flush=True)
