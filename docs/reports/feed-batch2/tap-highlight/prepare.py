from pathlib import Path
import json

here = Path(__file__).resolve().parent
root = here.parents[3]
source = root / 'rora-frontend/src'
probe = (here / 'probe.cjs').read_text(encoding='utf-8')
css = (source / 'index.css').read_text(encoding='utf-8') + '\n' + (source / 'main/feed/feedBatch.css').read_text(encoding='utf-8')
probe = probe.replace('__CSS__', json.dumps(css)).replace('__BRIDGE__', json.dumps((source / 'platform/NativePlatformBridge.jsx').read_text(encoding='utf-8')))
(root / 'rora-frontend/output/playwright/feed-batch2/tap-highlight.cjs').write_bytes(probe.encode('utf-8'))
