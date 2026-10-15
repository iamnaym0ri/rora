from pathlib import Path
import datetime
import hashlib
import json
import sqlite3
import sys

root, output = map(Path, sys.argv[1:3])
matches = []
for path in root.rglob('localstorage.sqlite3'):
    connection = sqlite3.connect('file:' + str(path) + '?mode=ro', uri=True)
    rows = connection.execute('SELECT key,value FROM ItemTable').fetchall()
    connection.close()
    values = {key: value.decode('utf-16-le') if isinstance(value, bytes) else value for key, value in rows}
    if 'rora.recovery.v1' in values:
        matches.append(values)
assert len(matches) == 1, 'Expected one recovery origin; missing inspection is not zero pending'
values = matches[0]
raw = values['rora.recovery.v1']
journal = json.loads(raw)
assert isinstance(journal.get('rows'), list)
records = []
for path in root.rglob('IndexedDB.sqlite3'):
    connection = sqlite3.connect('file:' + str(path) + '?mode=ro', uri=True)
    records.extend(value for value, in connection.execute('SELECT value FROM Records').fetchall())
    connection.close()
assert len(records) == 1, 'Unexpected durable record count; inspect explicitly'
assert isinstance(records[0], bytes) and raw.encode() in records[0], 'Durable record does not contain exact working journal'

def summarize(row):
    value = row.get('value')
    obj = value if isinstance(value, dict) else {}
    text = value if isinstance(value, str) else obj.get('text', '')
    return {'key': row.get('key'), 'account': row.get('account'), 'type': row.get('type'),
            'state': obj.get('state'), 'valueType': type(value).__name__,
            'valueSha256': hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest(),
            'textChars': len(text) if isinstance(text, str) else None,
            'files': len(obj.get('files', [])) if isinstance(obj.get('files', []), list) else None}

result = {'recordedAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
          'copiedFiles': sum(path.is_file() for path in root.rglob('*')), 'recoveryOrigins': len(matches),
          'durableRecords': len(records), 'durableSerializedRecordContainsExactWorkingJournal': True,
          'hashes': {key: hashlib.sha256(values.get(key, '').encode()).hexdigest() for key in
                     ['rora.recovery.v1', 'rora.push.binding.v1', 'rora.push.taps.v1', 'rora.push.installation.v1', 'rora.push.notificationOwner.v1']},
          'rows': [summarize(row) for row in journal['rows']],
          'pendingActions': sum(row.get('type') == 'action' for row in journal['rows']),
          'pendingMutations': sum(row.get('type') == 'mutation' for row in journal['rows']),
          'unknownTypes': sorted(set(row.get('type') for row in journal['rows']) - {'draft','action','mutation'}),
          'limit': 'Copied SQLite evidence; live readonly transaction separately required. Raw storage remains private.'}
output.write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({'report': str(output), 'pendingActions': result['pendingActions'], 'draftRows': sum(row['type'] == 'draft' for row in result['rows']), 'accounts': sorted(set(str(row['account']) for row in result['rows']))}))
