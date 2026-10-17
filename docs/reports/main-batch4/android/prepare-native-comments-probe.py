"""Extend the isolated comments fixture with the real native recipe views."""
from pathlib import Path
import runpy

here = Path(__file__).resolve().parent
runpy.run_path(str(here / 'prepare-comments-probe.py'))
root = here.parents[3]
out = root / 'rora-frontend/output/playwright/main-batch4-comments'
s = (out / 'fixture.jsx').read_text(encoding='utf-8')
s = s.replace("import MainCommentsSheet from '../../../src/main/feed/MainCommentsSheet.jsx';", """import { AuthContext } from '../../../src/authContext.js';
import ReaderView from '../../../src/blocks/features/reader/ReaderView.jsx';
import ShowcaseDiscussion from '../../../src/blocks/features/showcase/ShowcaseDiscussion.jsx';""")
s = s.replace("const packet = state.packetOverride ||", "const packet = state.packetOverride ||")
s = s.replace("state.close = () => setOpen(false);", "state.close = () => setOpen(false); state.switchWork = id => { state.workId = id; setOpen(false); }; state.child = () => setShare(true);")
s = s.replace('<MemoryRouter><MainContext.Provider value={{ user }}>', '<MemoryRouter><AuthContext.Provider value={{ user }}><MainContext.Provider value={{ user }}>')
s = s.replace('</MainContext.Provider></MemoryRouter>', '</MainContext.Provider></AuthContext.Provider></MemoryRouter>')
s = s.replace('<MainCommentsSheet open={open} packet={packet} onClose={() => setOpen(false)} />', '''{open ? <div className={recipe === 'reader' ? 'rd' : 'sw'}>
      <button id="leave-work" onClick={() => setOpen(false)}>Leave work</button>
      {recipe === 'reader' ? <ReaderView work={{ id: state.workId || 'work-1', title: 'Fixture work', body: 'Fixture body', discussionEnabled: true }}
        discussion={{ verseId: packet.verse.verseId, recipeKey: recipe, workId: state.workId || 'work-1' }} onOpenProfile={() => setShare(true)} />
        : <ShowcaseDiscussion coordinate={{ verseId: packet.verse.verseId, recipeKey: recipe, workId: state.workId || 'work-1' }} />}
    </div> : null}''')
s = s.replace("capabilities: { canComment: true, canReply: true }", "capabilities: state.capabilities || { canComment: true, canReply: true }, nextCursor: state.nextCursor || null")
s = s.replace("if (state.hold)", "if (state.hold)")
s = s.replace("} else if (config.method === 'patch')", r"""} else if (/actions\/main_comment\//.test(path)) {
    const id = path.split('/').at(-1);
    if (state.committed[id]) data = { state: 'committed', committed: true, result: state.committed[id] };
    else { status = 404; data = { code: 'operation_not_found' }; }
  } else if (config.method === 'delete' && /discussion\//.test(path)) {
    const id = path.split('/').at(-1);
    if (state.deleteMode === 'unknown') throw Object.assign(Error('Fixture deletion response lost'), { config, code: 'ERR_NETWORK' });
    state.rows = state.rows.filter(row => row.id !== id && row.parentId !== id);
    data = { deleted: true, commentId: id };
  } else if (config.method === 'patch')""")
s = s.replace("state.rows.push(row); data = { comment: row, interaction: row };", """state.rows.push(row); data = { comment: row, interaction: row };
    state.committed[body.operationId] = { interaction: { ...row, postId: state.workId || 'work-1' } };
    if (state.postMode === 'lost') {
      throw Object.assign(Error('Fixture create response lost'), { config, code: 'ERR_NETWORK' });
    }""")
(out / 'native-fixture.jsx').write_text(s, encoding='utf-8')
(out / 'native.html').write_text((out / 'index.html').read_text(encoding='utf-8').replace('fixture.jsx', 'native-fixture.jsx'), encoding='utf-8')
