"""Phone text floor: every font-size under 12px becomes max(var(--min-text), Npx).

--min-text is 0px by default (desktop unchanged) and 12px on phones; drawn mock-ups that are images to assistive
technology ([aria-hidden], [role=img]) set it back to 0px.
"""
import re
import sys

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
pattern = re.compile(r'font-size:\s*((?:[0-9]|1[01])(?:\.[0-9]+)?px)(\s*!important)?;')
count = 0


def sub(m):
    global count
    count += 1
    return 'font-size: max(var(--min-text), %s)%s;' % (m.group(1), m.group(2) or '')


s = pattern.sub(sub, s)
open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('rewritten', count)
