from phone import *
run(I,'activate')
for n in range(5):
 shot('voiceover-policy-'+str(n));run(I,'source','--out',str(E/('voiceover-policy-'+str(n)+'.json')))
 if n<4:log({'nativeVoiceOverNext':run(I,'swipe','200','410','300','410','--ms','120')})
print('VoiceOver enabled: four native next-element swipes, no activation')
