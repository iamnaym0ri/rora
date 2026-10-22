"""Read-only audit of completed native captures; historical subfolders excluded."""
from pathlib import Path
import json, re, datetime
E = Path(__file__).resolve().parent

def rgba(s):
    if s.startswith('color(srgb '):
        a = [float(x) for x in re.findall(r'[-\d.]+', s[len('color(srgb '):])]
        return [x * 255 for x in a[:3]] + ([a[3]] if len(a) > 3 else [1.0])
    if not s.startswith(('rgb(', 'rgba(')):
        raise ValueError('Unmeasured color space: ' + s)
    a = [float(x) for x in re.findall(r'[-\d.]+', s)]
    return a[:3] + ([a[3]] if len(a) > 3 else [1.0])

def over(f, b):
    return [f[i] * f[3] + b[i] * (1 - f[3]) for i in range(3)]

def luminance(c):
    a = [v / 255 for v in c]
    a = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in a]
    return sum(v * k for v, k in zip(a, [.2126, .7152, .0722]))

def contrast(f, b):
    a, b = sorted([luminance(f), luminance(b)])
    return (b + .05) / (a + .05)

checks, returns, galleries, fields, small, unnamed, geometry = {}, {}, {}, {}, {}, {}, {}
captures = 0
for p in sorted(E.glob('*.json')):
    d = json.loads(p.read_text())
    if not isinstance(d, dict):
        continue
    if p.name.endswith('-check.json') and set(d) == {'contained', 'retained', 'dismissed'}:
        checks[p.name] = d
    if p.name.endswith('-return.json') and 'finish' in d:
        returns[p.name] = d
    if p.name.endswith('-gallery-return.json') and 'after' in d:
        galleries[p.name] = d
    if 'viewport' not in d or 'buttons' not in d or not p.with_suffix('.png').exists():
        continue
    captures += 1
    if d['outer'] != 0 or d['scale'] != 1 or d['viewport']['top'] != 0:
        geometry[p.name] = {k: d[k] for k in ['outer', 'scale', 'viewport']}
    for b in d['buttons']:
        r = b['rect']
        if b['disabled'] or b['inert'] or r['bottom'] <= 0 or r['top'] >= d['visible'] or r['right'] <= 0 or r['left'] >= 414:
            continue
        key = b['label'] or b['text'].strip()
        if r['width'] < 43.9 or r['height'] < 43.9:
            small.setdefault(key, {'examples': [], 'width': r['width'], 'height': r['height']})['examples'].append(p.name)
        if not key:
            unnamed.setdefault(p.name, []).append(b)
    for f in d.get('fieldStyles', []):
        if not f['placeholder'] or any(float(n['opacity']) == 0 for n in f['ancestors']):
            continue
        # Only calculate flat rendered backgrounds; image-backed fields need visual measurement.
        bg = [0, 0, 0]
        uncertain = False
        for n in reversed(f['ancestors']):
            c = rgba(n['background'])
            if c[3] == 1:
                uncertain = False
            if n['image'] != 'none':
                uncertain = True
            bg = over(c, bg)
        if uncertain:
            continue
        fg = rgba(f['placeholderColor']); fg[3] *= float(f['placeholderOpacity'])
        fg = over(fg, bg)
        key = (f['id'] or f['label'] or f['placeholder']) + '|' + str(bg) + '|' + str(fg)
        fields.setdefault(key, {'id': f['id'], 'label': f['label'], 'placeholder': f['placeholder'], 'background': bg, 'foreground': fg, 'ratio': contrast(fg, bg), 'examples': []})['examples'].append(p.name)

result = {
    'at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'source': '43be6ef3c6d98ee10ac11123b3d631e0105ab8c1',
    'capturesWithGeometry': captures, 'nativePngCount': len(list(E.glob('*.png'))),
    'keyboardCount': len(checks),
    'keyboardByRecipe': {prefix: sum(k.startswith(prefix + '-') for k in checks) for prefix in ['D', 'E']},
    'keyboardFailures': {k: v for k, v in checks.items() if not all(v.values())},
    'mainReturnCount': len(returns), 'mainReturnFailures': {k: v for k, v in returns.items() if not v['pass']},
    'galleryReturns': galleries,
    'galleryFailures': {k: v for k, v in galleries.items() if v['before'] != v['after']},
    'geometryExceptions': geometry,
    'smallTargetCandidates': small, 'unnamedCandidates': unnamed,
    'placeholderMeasurements': list(fields.values()),
    'placeholderFailures': [v for v in fields.values() if v['ratio'] < 4.5],
    'limits': ['CSS 100/200 percent, not OS Dynamic Type.', 'Counts exclude historical interrupted subfolders.', 'A geometry candidate requires inspection; this audit does not itself certify visual or native touch quality.']
}
(E / 'capture-audit.json').write_text(json.dumps(result, indent=2))
print(json.dumps({k: v for k, v in result.items() if k not in ['placeholderMeasurements', 'placeholderFailures', 'smallTargetCandidates', 'unnamedCandidates', 'galleryReturns']}, indent=2))
print('placeholder failures', len(result['placeholderFailures']), 'small targets', list(small), 'unnamed', len(unnamed))
