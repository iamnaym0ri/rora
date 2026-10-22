from phone import *
for value in [100,200]:
 scale(100);tap(text('Create'));scale(value);capture(f'Creator-{value}-form')
 for name,sel in [('name','[data-testid="verse-generate"] .vg-row input'),('description','[data-testid="verse-generate"] textarea')]:
  tap(selector(sel));time.sleep(.6);capture(f'Creator-{value}-{name}-keyboard');dismiss()
 scale(100);tap(selector('.vg-back[aria-label="Back"]'));capture(f'Creator-{value}-returned')
