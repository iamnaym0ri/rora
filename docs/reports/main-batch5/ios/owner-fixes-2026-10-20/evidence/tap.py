"""One native tap on a freshly resolved, safe target (incident #531 rule).

Before every tap: recapture the screen and accessibility tree, re-resolve the target in the live DOM
(unique match on selector + exact label), check it is enabled, not inert, inside the safe band, and
that the tap point and a margin around it hit only the target. Coordinates are never reused.
Never accepts social/action controls. Run inside `iphone hold`.

usage: tap.py SELECTOR EXPECTED_LABEL STEM [--record SECONDS] [--nth N]
"""
import sys, json, subprocess, re, time
from pathlib import Path

args = sys.argv[1:]
selector, expected, stem = args[0], args[1], args[2]
record = float(args[args.index('--record') + 1]) if '--record' in args else 0
nth = int(args[args.index('--nth') + 1]) if '--nth' in args else None
ctx = args[args.index('--ctx') + 1] if '--ctx' in args else None
min_y = float(args[args.index('--min-y') + 1]) if '--min-y' in args else 96
assert min_y >= 50, 'never tap the status bar'
I = '/Users/josh/.local/share/rora-ios-device/bin/iphone'
W = '/Users/josh/.cache/rora-ios-tooling/wi'
p = Path('/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-ceadd08d-evidence/checks')
p.mkdir(exist_ok=True)
FORBIDDEN = re.compile(r'\b(call|video|send|join|request|follow|unfollow|like|unlike|favourite|favorite|report|block|delete|share|inbox|message|messages|dm|edit|remove|leave|logout|log out|switch)\b', re.I)


def run(cmd):
    return json.loads(subprocess.check_output(cmd, text=True))


assert not FORBIDDEN.search(expected), ('forbidden label', expected)
state = run([I, 'app-state'])
assert state['state'] == 4, state
run([I, 'screenshot', str(p / (stem + '-before.png'))])
run([I, 'source', '--out', str(p / (stem + '-tree.json'))])
js = '''const selector=SELECTOR, expected=EXPECTED, nth=NTH;
const label=e=>(e.getAttribute('aria-label')||e.innerText||'').trim();
const matches=[...document.querySelectorAll(selector)].filter(e=>label(e)===expected).filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;});
const candidates=nth===null?matches:matches.slice(nth,nth+1);
if(candidates.length!==1)throw Error('Expected unique target, got '+candidates.length);
const e=candidates[0],r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;
const m=Math.max(2,Math.min(10,r.width/2-3,r.height/2-3));
const probes=[[x,y],[x-m,y],[x+m,y],[x,y-m],[x,y+m]].map(([px,py])=>{const h=document.elementFromPoint(px,py);return {px,py,inside:!!h&&e.contains(h)};});
const own=(e.getAttribute('aria-label')||'')+' '+(e.innerText||'');
let card=e;while(card&&!card.querySelector('.main-profile-verse-title-overlay h3'))card=card.parentElement;const context=card?card.querySelector('.main-profile-verse-title-overlay h3').textContent.trim():null;
return {at:new Date().toISOString(),path:location.pathname,context,x,y,label:expected,ownText:own.trim().slice(0,120),tag:e.tagName,role:e.getAttribute('role'),
 cls:String(e.className).slice(0,120),expanded:e.getAttribute('aria-expanded'),disabled:!!e.disabled||e.getAttribute('aria-disabled')==='true',
 inert:!!e.closest('[inert]'),probes,allInside:probes.every(q=>q.inside),rect:r.toJSON(),viewport:{width:innerWidth,height:innerHeight},dialogs:document.querySelectorAll('[role=dialog]').length};'''
js = js.replace('SELECTOR', json.dumps(selector)).replace('EXPECTED', json.dumps(expected)).replace('NTH', json.dumps(nth))
t = run([W, js])
t = t.get('result', t)
(p / (stem + '-target.json')).write_text(json.dumps(t, indent=2) + '\n')
assert not FORBIDDEN.search(re.sub(r'\d+ comments?|comments?', '', t['ownText'])), ('forbidden element text', t['ownText'])
assert ctx is None or t['context'] == ctx, ('wrong card', t['context'], ctx)
assert t['allInside'] and not t['disabled'] and not t['inert'], t
assert 0 < t['x'] < t['viewport']['width'] and min_y < t['y'] < t['viewport']['height'] - 12, t
cap = None
if record:
    cap = subprocess.Popen([I, 'record', str(p / (stem + '-frames')), '--seconds', str(record)], stdout=open(p / (stem + '-record.json'), 'w'))
    time.sleep(0.6)
res = run([I, 'tap', str(t['x']), str(t['y'])])
(p / (stem + '-touch.json')).write_text(json.dumps(res, indent=2) + '\n')
if cap:
    assert cap.wait() == 0
print(json.dumps({'stem': stem, 'label': expected, 'x': round(t['x'], 1), 'y': round(t['y'], 1), 'path': t['path'], 'expanded': t['expanded'], 'context': t['context']}))
