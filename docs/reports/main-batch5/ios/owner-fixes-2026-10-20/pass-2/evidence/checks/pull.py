"""One native pull on the profile: fresh screen/tree, fresh start-point check, sampler, swipe + frames, readback.
usage: pull.py STEM X Y1 Y2 MS [RECORD_SECONDS]   (run inside `iphone hold`)"""
import sys, json, subprocess, time
from pathlib import Path
stem, x, y1, y2, ms = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), sys.argv[5]
rec = sys.argv[6] if len(sys.argv) > 6 else '5'
I = '/Users/josh/.local/share/rora-ios-device/bin/iphone'; W = '/Users/josh/.cache/rora-ios-tooling/wi'
p = Path('/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-dec33f21-evidence/checks')
run = lambda c: json.loads(subprocess.check_output(c, text=True))
assert run([I, 'app-state'])['state'] == 4
run([I, 'screenshot', str(p / (stem + '-before.png'))]); run([I, 'source', '--out', str(p / (stem + '-tree.json'))])
chk = run([W, '''const e=document.elementFromPoint(%f,%f),root=document.querySelector('.main-profile-section');
return {path:location.pathname,el:e&&(e.tagName+'.'+String(e.className).slice(0,60)),inRoot:!!e&&root.contains(e),interactive:!!e&&!!e.closest('input,textarea,button,a,[role="dialog"],[role=button],[role=tab],.main-profile-comments-compact'),scrollTop:root.scrollTop,dialogs:document.querySelectorAll('[role=dialog]').length};''' % (x, y1)])
chk = chk.get('result', chk); (p / (stem + '-start.json')).write_text(json.dumps(chk, indent=2) + '\n')
assert chk['inRoot'] and not chk['interactive'] and chk['dialogs'] == 0, chk
s = run([W, (p / 'pull-sampler-start.js').read_text()]); s = s.get('result', s); assert s['installed'] and s['gridFound'], s
cap = subprocess.Popen([I, 'record', str(p / (stem + '-frames')), '--seconds', rec], stdout=open(p / (stem + '-record.json'), 'w'))
time.sleep(0.8)
sw = run([I, 'swipe', str(x), str(y1), str(x), str(y2), '--ms', ms, '--hold-ms', '80'])
assert cap.wait() == 0
tr = run([W, (p / 'pull-sampler-stop.js').read_text()]); tr = tr.get('result', tr)
(p / (stem + '-trace.json')).write_text(json.dumps({'start': chk, 'swipe': sw, **tr}, indent=1) + '\n')
f = tr['trace']['frames']; t = tr['trace']['touches']
print(json.dumps({'stem': stem, 'startScrollTop': chk['scrollTop'], 'frames': len(f), 'touches': len(t), 'cleaned': tr['cleaned'],
  'maxPull': max([float(x['pull'] or '0px'.rstrip('px')) if x['pull'] else 0 for x in f] or [0]) if False else sorted({x['pull'] for x in f}),
  'minScrollTop': min(x['st'] for x in f), 'maxScrollTop': max(x['st'] for x in f), 'spinSeen': any(x['spin'] for x in f),
  'notPrevented': sum(1 for e in t if e['type'] == 'touchmove' and not e.get('prevented')), 'moves': sum(1 for e in t if e['type'] == 'touchmove')}))
