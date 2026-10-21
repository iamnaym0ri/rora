from phone import *
for size in [100,200]:
 scale(100)
 if not read("return !!document.querySelector('[data-testid=verse-generate]');"):tap(text('Create'))
 scale(size);shot('Creator-'+str(size))
 v=read((E/'creator-contrast.js').read_text())
 (E/('Creator-'+str(size)+'.json')).write_text(json.dumps(v,indent=2));print({'creator':size,'ratios':[r['ratio'] for r in v['contrastRows'] if r['placeholder'] or 'vg-hint' in r['class']]},flush=True)
 scale(100);tap(selector('.vg-back[aria-label="Back"]'))
