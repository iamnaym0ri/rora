"""Copy the selected owner-fixes evidence into the report folder; hash every local file in manifest.json.
Screenshots are re-encoded as JPEG (quality 85); accessibility trees, raw frame folders, the home-screen
captures and the signed ZIP stay local (listed with their hashes, published=false)."""
import hashlib, json, shutil
from pathlib import Path
from PIL import Image

src = Path(__file__).resolve().parent
dest = Path('/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-ceadd08d/docs/reports/main-batch5/ios/owner-fixes-2026-10-20/pass-2/evidence')
dest.mkdir(parents=True, exist_ok=True)
sha = lambda f: hashlib.sha256(f.read_bytes()).hexdigest()

# Screens and frames: (source, published name).
images = {
    'before.png': 'before-feed.jpg', 'installed.png': 'installed-profile.jpg', 'final-feed.png': 'final-feed.jpg',
    'checks/1-friends-activity.png': '1-friends-activity.jpg', 'checks/1-dots-crop.png': '1-dots-crop.jpg',
    'checks/2-profile-verse-cards.png': '2-profile-verse-cards.jpg', 'checks/3-card-tap-sheet.png': '3-card-tap-sheet.jpg',
    'checks/4-pull-long-strip.png': '4-pull-long-strip.jpg', 'checks/4a-long-pull-frames:21': '4-pull-1-dragging.jpg',
    'checks/4a-long-pull-frames:30': '4-pull-2-refreshing.jpg', 'checks/4a-long-pull-frames:43': '4-pull-3-done.jpg',
    'checks/4-profile-bottom.png': '4-profile-bottom.jpg',
    'checks/5-comments-first-open.png': '5-comments-A-open.jpg', 'checks/5-comments-second-open.png': '5-comments-B-open.jpg', 'checks/5-anchor-strip.png': '5-anchor-strip.jpg',
    'checks/6-loading-name-crop.png': '6-loading-aesthetic-crop.jpg', 'checks/6-loading-name-frame.jpg': '6-loading-aesthetic-frame.jpg',
    'checks/6-loading-cast-and-weld-crop.png': '6-loading-cast-and-weld-crop.jpg', 'checks/6-inside-cast-and-weld.png': '6-inside-cast-and-weld.jpg',
    'checks/7-switch-strip.png': '7-switch-strip.jpg', 'checks/7-hub-real-heroes.png': '7-hub-real-heroes.jpg',
}
published_src = set()
for s, name in images.items():
    if ':' in s:
        d, i = s.rsplit(':', 1); f = sorted((src / d).iterdir())[int(i)]
    else:
        f = src / s
    Image.open(f).convert('RGB').save(dest / name, 'JPEG', quality=85, optimize=True)
    published_src.add(f.resolve())

import re
NAV = re.compile(r'^(4g-fling-(?!15-)\d+|5-up-\d+|5[a-z]{1,2}-(scroll|stream|root)[\w-]*|5-0-profile-top)-')
skip_json = ('-tree.json', '-source.json', 'usbmux.json', '2-cards-survey.json', 'survey-profile.json')
text_ext = {'.json', '.js', '.py', '.sh', '.log'}
for f in sorted(src.rglob('*')):
    if not f.is_file() or 'frames' in f.parent.name or f.name in ('manifest.json', 'xcode-build.log', 'build-run.log'):
        continue
    if f.suffix in text_ext and not f.name.endswith(skip_json) and not NAV.match(f.name):
        rel = f.relative_to(src); out = dest / rel; out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, out); published_src.add(f.resolve())
log = src / 'xcode-build.log'
(dest / 'xcode-build-tail.log').write_text('\n'.join(log.read_text().splitlines()[-60:]) + '\n')
manifest = []
for f in sorted(src.rglob('*')):
    if f.is_file():
        manifest.append({'file': str(f.relative_to(src)), 'bytes': f.stat().st_size, 'sha256': sha(f), 'published': f.resolve() in published_src})
zipf = src / 'Rora-B5-owner-fixes-dec33f21.app.zip'
(dest / 'manifest.json').write_text(json.dumps({'localEvidence': str(src), 'zip': {'file': zipf.name, 'sha256': sha(zipf), 'bytes': zipf.stat().st_size, 'published': False}, 'files': manifest}, indent=1) + '\n')
pub = [m for m in manifest if m['published']]
print('published', len(pub), 'of', len(manifest), 'local files;', sum(p.stat().st_size for p in dest.rglob('*') if p.is_file()) // 1024, 'KiB in report folder')
