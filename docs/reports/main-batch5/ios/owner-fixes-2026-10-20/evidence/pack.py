"""Copy the selected owner-fixes evidence into the report folder; hash every local file in manifest.json.
Screenshots are re-encoded as JPEG (quality 85); accessibility trees, raw frame folders, the home-screen
captures and the signed ZIP stay local (listed with their hashes, published=false)."""
import hashlib, json, shutil
from pathlib import Path
from PIL import Image

src = Path(__file__).resolve().parent
dest = Path('/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-ceadd08d/docs/reports/main-batch5/ios/owner-fixes-2026-10-20/evidence')
dest.mkdir(parents=True, exist_ok=True)
sha = lambda f: hashlib.sha256(f.read_bytes()).hexdigest()

# Screens and frames: (source, published name).
images = {
    'before.png': 'before-splash.jpg', 'installed.png': 'installed-profile-deck.jpg', 'final-feed.png': 'final-feed.jpg',
    'checks/1-friends-activity.png': '1-friends-activity.jpg', 'checks/1-dots-crop.png': '1-dots-crop.jpg',
    'checks/2-profile-verse-cards.png': '2-profile-verse-cards.jpg',
    'checks/3-card-tap-sheet-aesthetic.png': '3-card-tap-sheet.jpg',
    'checks/4-pull-long-strip.png': '4-pull-long-strip.jpg',
    'checks/4a-long-pull-frames:20': '4-pull-1-dragging.jpg', 'checks/4a-long-pull-frames:30': '4-pull-2-refreshing.jpg',
    'checks/4a-long-pull-frames:45': '4-pull-3-done.jpg',
    'checks/5-comments-first-open.png': '5-comments-first-open.jpg', 'checks/5-comments-second-open.png': '5-comments-second-open.jpg',
    'checks/5-close-self-strip.png': '5-close-self-strip.jpg', 'checks/5-close-by-other-strip.png': '5-close-by-other-strip.jpg',
    'checks/6-preview-page.png': '6-preview-sparkles.jpg', 'checks/6-aesthetic-comments-title.png': '6-comments-title.jpg',
    'checks/6-enter-strip.png': '6-enter-strip.jpg', 'checks/6-loading-name-crop.png': '6-loading-name-crop.jpg',
    'checks/6-loading-name-frame.jpg': '6-loading-name-frame.jpg', 'checks/6-inside-aesthetic.png': '6-inside-aesthetic.jpg',
    'checks/7-switch-strip.png': '7-switch-strip.jpg', 'checks/7-hub-after-switch.png': '7-hub-real-heroes.jpg',
    'checks/7-hub-now.png': '7-timeout-dialog-1.jpg', 'checks/7-after-retry.png': '7-hub-failed-after-retry.jpg',
    'checks/7-hub-loaded.png': '7-hub-black-after-metadata-timeout.jpg', 'checks/9-dialog-on-hub.png': '9-timeout-dialog-2.jpg',
}
published_src = set()
for s, name in images.items():
    if ':' in s:
        d, i = s.rsplit(':', 1); f = sorted((src / d).iterdir())[int(i)]
    else:
        f = src / s
    Image.open(f).convert('RGB').save(dest / name, 'JPEG', quality=85, optimize=True)
    published_src.add(f.resolve())

skip_json = ('-tree.json', '-source.json', 'usbmux.json', '2-cards-survey.json', 'survey-profile.json')
text_ext = {'.json', '.js', '.py', '.sh', '.log'}
for f in sorted(src.rglob('*')):
    if not f.is_file() or 'frames' in f.parent.name or f.name in ('manifest.json', 'xcode-build.log', 'build-run.log'):
        continue
    if f.suffix in text_ext and not f.name.endswith(skip_json):
        rel = f.relative_to(src); out = dest / rel; out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, out); published_src.add(f.resolve())
log = src / 'xcode-build.log'
(dest / 'xcode-build-tail.log').write_text('\n'.join(log.read_text().splitlines()[-60:]) + '\n')
manifest = []
for f in sorted(src.rglob('*')):
    if f.is_file():
        manifest.append({'file': str(f.relative_to(src)), 'bytes': f.stat().st_size, 'sha256': sha(f), 'published': f.resolve() in published_src})
zipf = src / 'Rora-B5-owner-fixes-ceadd08d.app.zip'
(dest / 'manifest.json').write_text(json.dumps({'localEvidence': str(src), 'zip': {'file': zipf.name, 'sha256': sha(zipf), 'bytes': zipf.stat().st_size, 'published': False}, 'files': manifest}, indent=1) + '\n')
pub = [m for m in manifest if m['published']]
print('published', len(pub), 'of', len(manifest), 'local files;', sum(p.stat().st_size for p in dest.rglob('*') if p.is_file()) // 1024, 'KiB in report folder')
