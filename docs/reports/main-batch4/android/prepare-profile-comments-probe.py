"""Materialize the real Profile Verse card with isolated publication contracts."""
from pathlib import Path
import runpy

here = Path(__file__).resolve().parent
runpy.run_path(str(here / 'prepare-comments-probe.py'))
out = here.parents[3] / 'rora-frontend/output/playwright/main-batch4-comments'
s = (out / 'fixture.jsx').read_text(encoding='utf-8')
s = s.replace("import MainCommentsSheet from '../../../src/main/feed/MainCommentsSheet.jsx';", "import { VerseLibraryCard } from '../../../src/main/profileLibrary/ProfileVerseLibrary.jsx';")
s = s.replace("if (path.endsWith('/feed/share/recipients'))", """if (/^\\/rora\\/main\\/profile\\/verses\\/88\\/comments(?:\\/[^/]+)?$/.test(path)) {
    const id = path.split('/').at(-1);
    if (config.method === 'get') {
      if (state.failure) { status = state.failure; data = { error: state.failure === 404 ? 'Verse not found' : 'Could not load Verse comments' }; }
      else data = { comments: state.rows.slice(0, 160) };
    } else if (config.method === 'patch') {
      const row = state.rows.find(row => String(row.id) === id);
      if (state.patchMode === 'unknown') throw Object.assign(Error('Fixture uncertain edit'), { config, code: 'ERR_NETWORK' });
      Object.assign(row, { body: body.body, editedAt: new Date().toISOString() });
      data = { comment: row };
    } else if (config.method === 'delete') {
      state.rows = state.rows.filter(row => String(row.id) !== id && String(row.parentCommentId) !== id);
      data = { deleted: true, commentId: id };
    } else if (config.method === 'post') {
      if (state.postMode === 'hold') await new Promise(resolve => { state.releasePost = resolve; });
      if (state.postMode === 'forbidden') { status = 403; data = { error: 'Fixture access refused' }; }
      else {
        const row = { id: 1000 + state.rows.length, verseId: 88, userId: 90001, username: 'fixture', displayName: 'Main account', body: body.body, parentCommentId: body.parentCommentId || null, createdAt: new Date().toISOString() };
        state.rows.push(row); status = state.postMode === 'wrong-status' ? 200 : 201; data = { comment: row };
        if (state.postMode === 'wrong-actor') data = { comment: { ...row, userId: 90002 } };
        if (state.postMode === 'wrong-id') data = { comment: { ...row, id: 'unknown' } };
        if (state.postMode === 'lost') throw Object.assign(Error('Fixture create response lost'), { config, code: 'ERR_NETWORK' });
        if (state.postMode === 'mismatch') data = { comment: { ...row, verseId: 89 } };
      }
    }
  } else if (path.endsWith('/feed/share/recipients'))""")
s = s.replace("const packet = state.packetOverride ||", "const packet = state.packetOverride ||")
s = s.replace("state.close = () => setOpen(false);", "state.close = () => setOpen(false); state.child = () => setShare(true);")
s = s.replace('<MainContext.Provider value={{ user }}>', '<MainContext.Provider value={{ user, openProfileForUser: () => setShare(true), openProfileByUsername: () => setShare(true) }}>')
s = s.replace('<MainCommentsSheet open={open} packet={packet} onClose={() => setOpen(false)} />', '''<div id="profile-scroll" style={{ height: '700px', overflowY: 'auto' }}><div style={{ height: '80px' }} />{open ? <VerseLibraryCard
      verse={{ verseId: 88, name: 'Fixture Library', recipeKey: 'reader', slug: 'fixture', visibility: 'public', stats: { commentCount: state.rows.length } }}
      owner={{ userId: 90002, username: 'other', name: 'Owner' }} viewer={user} onPreview={() => {}} onShareTarget={() => setShare(true)} /> : null}<div style={{ height: '500px' }} /></div>''')
(out / 'profile-fixture.jsx').write_text(s, encoding='utf-8', newline='\n')
(out / 'profile.html').write_text((out / 'index.html').read_text(encoding='utf-8').replace('fixture.jsx', 'profile-fixture.jsx'), encoding='utf-8', newline='\n')
