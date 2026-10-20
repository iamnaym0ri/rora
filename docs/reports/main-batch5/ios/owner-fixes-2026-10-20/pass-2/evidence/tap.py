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
sw = [float(v) for v in args[args.index('--then-swipe') + 1:args.index('--then-swipe') + 6]] if '--then-swipe' in args else None
I = '/Users/josh/.local/share/rora-ios-device/bin/iphone'
W = '/Users/josh/.cache/rora-ios-tooling/wi'
p = Path('/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-dec33f21-evidence/checks')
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
const SW=SWIPE;const swipeStart=SW?(h=>({el:h&&(h.tagName+'.'+String(h.className).slice(0,50)),interactive:!h||!!h.closest('input,textarea,button,a,[role=button],[role=tab],[role=dialog]')}))(document.elementFromPoint(SW[0],SW[1])):null;
let card=e;while(card&&!card.querySelector('.main-profile-verse-title-overlay h3'))card=card.parentElement;const context=card?card.querySelector('.main-profile-verse-title-overlay h3').textContent.trim():null;
return {at:new Date().toISOString(),path:location.pathname,context,swipeStart,x,y,label:expected,ownText:own.trim().slice(0,120),tag:e.tagName,role:e.getAttribute('role'),
 cls:String(e.className).slice(0,120),expanded:e.getAttribute('aria-expanded'),disabled:!!e.disabled||e.getAttribute('aria-disabled')==='true',
 inert:!!e.closest('[inert]'),probes,allInside:probes.every(q=>q.inside),rect:r.toJSON(),viewport:{width:innerWidth,height:innerHeight},dialogs:document.querySelectorAll('[role=dialog]').length};'''
js = js.replace('SELECTOR', json.dumps(selector)).replace('EXPECTED', json.dumps(expected)).replace('NTH', json.dumps(nth)).replace('SWIPE', json.dumps(sw))
t = run([W, js])
t = t.get('result', t)
(p / (stem + '-target.json')).write_text(json.dumps(t, indent=2) + '\n')
assert not FORBIDDEN.search(re.sub(r'\d+ comments?|comments?', '', t['ownText'])), ('forbidden element text', t['ownText'])
assert ctx is None or t['context'] == ctx, ('wrong card', t['context'], ctx)
assert sw is None or not t['swipeStart']['interactive'], ('unsafe swipe start', t['swipeStart'])
assert t['allInside'] and not t['disabled'] and not t['inert'], t
assert 0 < t['x'] < t['viewport']['width'] and min_y < t['y'] < t['viewport']['height'] - 12, t
cap = None
if record:
    cap = subprocess.Popen([I, 'record', str(p / (stem + '-frames')), '--seconds', str(record)], stdout=open(p / (stem + '-record.json'), 'w'))
    time.sleep(0.6)
if sw:
    # Two separate W3C chains (tap, then swipe) posted back-to-back from this process: one merged chain made WDA
    # fuse the tap into the drag, and separate CLI calls are ~1.6 s apart.
    import urllib.request
    sid = open('/Users/josh/.local/state/rora-ios-device/session').read().strip()
    def chain(acts):
        body = json.dumps({'actions': [{'type': 'pointer', 'id': 'finger1', 'parameters': {'pointerType': 'touch'}, 'actions': acts}]}).encode()
        rq = urllib.request.Request('http://127.0.0.1:8100/session/%s/actions' % sid, data=body, method='POST', headers={'Content-Type': 'application/json'})
        t0 = time.time()
        with urllib.request.urlopen(rq, timeout=30) as resp: resp.read()
        return round((time.time() - t0) * 1000)
    # Two W3C chains (tap, then swipe) posted back-to-back. Measured on 2026-10-20: WDA returns from the tap after
    # ~0.7 s, so the swipe starts ~0.87 s after the tap. A two-pointer chain starts finger 2 within ~4 ms whatever the
    # pauses (WebKit then drops the click), and the legacy /wda/touch/perform API is gone (404) in WDA 16.15.
    def chain(acts):
        body = json.dumps({'actions': [{'type': 'pointer', 'id': 'finger1', 'parameters': {'pointerType': 'touch'}, 'actions': acts}]}).encode()
        rq = urllib.request.Request('http://127.0.0.1:8100/session/%s/actions' % sid, data=body, method='POST', headers={'Content-Type': 'application/json'})
        t0 = time.time()
        with urllib.request.urlopen(rq, timeout=30) as resp: resp.read()
        return round((time.time() - t0) * 1000)
    tapMs = chain([{'type': 'pointerMove', 'duration': 0, 'x': t['x'], 'y': t['y']}, {'type': 'pointerDown', 'button': 0}, {'type': 'pause', 'duration': 60}, {'type': 'pointerUp', 'button': 0}])
    swMs = chain([{'type': 'pointerMove', 'duration': 0, 'x': sw[0], 'y': sw[1]}, {'type': 'pointerDown', 'button': 0}, {'type': 'pause', 'duration': 20},
                  {'type': 'pointerMove', 'duration': int(sw[4]), 'x': sw[2], 'y': sw[3]}, {'type': 'pointerUp', 'button': 0}])
    res = {'ok': True, 'tap': [t['x'], t['y']], 'tapCallMs': tapMs, 'swipe': sw, 'swipeCallMs': swMs, 'method': 'native: WebDriverAgent W3C actions (two chains)'}
else:
    res = run([I, 'tap', str(t['x']), str(t['y'])])
(p / (stem + '-touch.json')).write_text(json.dumps(res, indent=2) + '\n')
if cap:
    assert cap.wait() == 0
print(json.dumps({'stem': stem, 'label': expected, 'x': round(t['x'], 1), 'y': round(t['y'], 1), 'path': t['path'], 'expanded': t['expanded'], 'context': t['context']}))
