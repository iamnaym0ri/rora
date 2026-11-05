import importlib.util
from phone import *
spec=importlib.util.spec_from_file_location('fp',E/'fixture-phone.py');fp=importlib.util.module_from_spec(spec);spec.loader.exec_module(fp)
fp.ftap('[...document.querySelectorAll("p")].find(e=>e.textContent.startsWith("Who can start a new conversation"))')
shot('18-voiceover-dm-description');run(I,'source','--out',str(E/'18-voiceover-dm-description.json'))
shot('voiceover-before-next');log({'nativeVoiceOverNext':run(I,'swipe','200','410','300','410','--ms','120')});shot('19-voiceover-dm-selector');run(I,'source','--out',str(E/'19-voiceover-dm-selector.json'))
print('Description selected; next gesture to selector; no activation')
