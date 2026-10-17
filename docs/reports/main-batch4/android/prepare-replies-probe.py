"""C-3.2/C-4.3 isolated real component fixtures; no production adapter."""
from pathlib import Path
import runpy, shutil

here = Path(__file__).resolve().parent
runpy.run_path(str(here / 'prepare-native-comments-probe.py'))
frontend = here.parents[3] / 'rora-frontend'
source = frontend / 'output/playwright/main-batch4-comments'
out = frontend / 'output/playwright/main-batch4-replies'
out.mkdir(parents=True, exist_ok=True)
(out / 'empty-env').mkdir(exist_ok=True)
for f in ['vite.config.mjs', 'chromium.config.json', 'webkit.config.json']:
    shutil.copyfile(source / f, out / f)
branch = r"""if (/discussion\/\d+\/replies$/.test(path) && config.method === 'get') {
    const parentId = path.split('/').at(-2);
    const answer = structuredClone(state.replyAnswers?.[config.params?.cursor] || { ok: true, parentId, replies: [], repliesComplete: true, repliesNextCursor: null });
    if (state.holdReplies) await new Promise(resolve => { state.releaseReplies = resolve; });
    state.replyReturns = (state.replyReturns || 0) + 1;
    status = answer.status || 200; data = answer;
  } else if (path.endsWith('/feed/share/recipients')) {"""
for name, script in [('sheet', 'fixture.jsx'), ('native', 'native-fixture.jsx')]:
    s = (source / script).read_text(encoding='utf-8')
    s = s.replace("if (path.endsWith('/feed/share/recipients')) {", branch)
    s = s.replace("const roots = state.rows.filter", "const readRows = config.params?.cursor ? (state.earlierRows || []) : state.rows;\n      const roots = readRows.filter")
    s = s.replace('replies: state.rows.filter', 'replies: readRows.filter')
    s = s.replace('threads: roots, interactions:', 'threads: roots, nextCursor: config.params?.cursor ? null : (state.rootCursor || null), interactions:')
    s = s.replace(', nextCursor: state.nextCursor || null', '')
    (out / f'{name}.jsx').write_text(s, encoding='utf-8', newline='\n')
    (out / f'{name}.html').write_text((source/'index.html').read_text(encoding='utf-8').replace('fixture.jsx',f'{name}.jsx'),encoding='utf-8')

s = (source / 'fixture.jsx').read_text(encoding='utf-8')
s = s.replace("import MainCommentsSheet from", "import FeedSection from '../../../src/main/sections/FeedSection.jsx';\nimport MainCommentsSheet from")
s = s.replace("if (path.endsWith('/feed/share/recipients')) {", """if (path.endsWith('/feed/joined-verses')) {
    const before = config.params?.before;
    if (state.feedFailure) { status = state.feedFailure; data = { message: 'Fixture Feed failure' }; }
    else data = before === 'candidate-page-2' ? { packets: [], hasMore: true, nextCursor: 'candidate-page-3' }
      : before === 'candidate-page-3' ? { packets: [], hasMore: false, nextCursor: null }
      : { packets: [], hasMore: true, nextCursor: 'candidate-page-2' };
  } else if (path.endsWith('/feed/share/recipients')) {""")
s = s.replace('<MainCommentsSheet open={open} packet={packet} onClose={() => setOpen(false)} />', '<FeedSection />')
(out / 'feed.jsx').write_text(s, encoding='utf-8', newline='\n')
(out / 'feed.html').write_text((source/'index.html').read_text(encoding='utf-8').replace('fixture.jsx','feed.jsx'),encoding='utf-8')
print(out)
