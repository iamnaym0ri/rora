"""Reuse affected comment probes with Main's real root-lock classes present."""
from pathlib import Path
import runpy
here = Path(__file__).resolve().parent
runpy.run_path(str(here / 'prepare-profile-comments-probe.py'))
runpy.run_path(str(here / 'prepare-native-comments-probe.py'))
out = here.parents[3] / 'rora-frontend/output/playwright/main-batch4-comments'
for path in out.glob('*.html'):
    text = path.read_text(encoding='utf-8')
    for tag in ['html', 'body']:
        text = text.replace('<'+tag+'>', '<'+tag+' class="main-shell-viewport-lock">')
    text = text.replace('<div id="root">', '<div id="root" class="main-shell-viewport-lock">')
    path.write_text(text, encoding='utf-8', newline='\n')
