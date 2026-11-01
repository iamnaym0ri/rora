from phone import *
for step in ['Display & Text Size','Accessibility','VoiceOver, Off']:
 subprocess.run(['python3',str(E/'os-nav.py'),step],check=True)
