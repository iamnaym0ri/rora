from phone import *
log({'activateForVoiceOver':run(I,'activate')});time.sleep(.8)
assert read('return location.pathname;')=='/settings'
tap("[...document.querySelectorAll('p')].find(e=>e.textContent.includes('Verse one-to-one direct messages'))")
shot('voiceover-settings-copy');run(I,'source','--out',str(E/'voiceover-settings-copy.json'))
# One native VoiceOver next-item flick. Fresh screenshot precedes the gesture.
shot('voiceover-before-next');d=read('return {w:innerWidth,h:innerHeight};')
log({'nativeVoiceOverNext':run(I,'swipe',str(d['w']*.4),str(d['h']*.5),str(d['w']*.65),str(d['h']*.5),'--ms','120')})
shot('voiceover-next-control');run(I,'source','--out',str(E/'voiceover-next-control.json'))
print('VoiceOver focus and next-element capture completed; no double tap or settings change')
