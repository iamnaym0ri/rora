"""Add independent row/xmin assertions in a scratch copy of the exact proof."""
from pathlib import Path

root = Path(__file__).resolve().parents[6]
target = root / '.b6-builds/server review 000327ca/backend-logic/tests'
source = (target / 'verseB6S2CommandPanelWritesPgProof.mjs').read_text()

def replace(old, new):
    global source
    assert source.count(old) == 1, old
    source = source.replace(old, new)

replace('  const requester = U.HELPER;', '''  const requester = U.HELPER;
  // Read the complete persisted rows and MVCC version, not just counts.
  const imacPersistedState = async () => {
    const result = {};
    for (const table of ['verse_channel_access_requests', 'verse_chat_channel_grants',
        'verse_audit_events', 'verse_moderation_reports', 'verse_moderation_actions']) {
      result[table] = (await client.query(`SELECT row_to_json(t) AS row, t.xmin::text AS xmin FROM ${table} t ORDER BY id`)).rows;
    }
    return JSON.stringify(result);
  };''')
replace('  const askedTwice = await call(', '  const imacBeforeDuplicateRequest = await imacPersistedState();\n  const askedTwice = await call(')
replace('  const resolveAccess = verseService.resolveVerseChannelAccessRequestHandler;', '''  check("IMAC-X2 duplicate request preserves all five tables and xmin", await imacPersistedState() === imacBeforeDuplicateRequest);
  const resolveAccess = verseService.resolveVerseChannelAccessRequestHandler;''')
replace('  const approvedAgain = await call(', '  const imacBeforeApprovalRepeat = await imacPersistedState();\n  const approvedAgain = await call(')
replace('  const readGrant = verseService.readVerseChannelGrantHandler;', '''  check("IMAC-X5 repeated approval preserves all five tables and xmin", await imacPersistedState() === imacBeforeApprovalRepeat);
  const readGrant = verseService.readVerseChannelGrantHandler;''')
replace('  const declined = await call(', '''  const imacBeforeModDecline = await imacPersistedState();
  mark = log.length;
  const imacModDecline = await call(resolveAccess, { user: U.MOD, params: xParams({ requestId: String(reAsked.body?.request?.id) }), body: { status: 'denied' } });
  check("IMAC-X10 moderator decline is 403, no write, full state/xmin unchanged", imacModDecline.status === 403
    && writesIn(mark).length === 0 && await imacPersistedState() === imacBeforeModDecline);
  const declined = await call(''')
replace('    const filedVerseAgain = await call(', '    const imacBeforeDuplicateReport = await imacPersistedState();\n    const filedVerseAgain = await call(')
replace('    const outsider = await call(fileReport,', '''    check(`IMAC-V2 ${recipeKey} duplicate report preserves all five tables and xmin`, await imacPersistedState() === imacBeforeDuplicateReport);
    const outsider = await call(fileReport,''')
(target / 'imac-repeat-proof.mjs').write_text(source)
print('Prepared five independent checks; product, fixture and original test files unchanged.')
