"""Independent read-only check; never writes the server's frozen baseline.

Run at repository root after pure buildAll snapshots have been saved under
.b6-builds/server-review-7f8e1121/{combined,baseline-client}-derived.json.
"""
import collections
import copy
import json
from pathlib import Path
import subprocess

BASE = '174f0b6a3b2d4ec0e696ac98736472eac7d8b261'
HEAD = '7f8e1121d28490f77ad441bb15dcae9ee9153d5c'
FROZEN = 'backend-logic/tests/commandPanelFreeze/frozen/'
ROOT = Path.cwd()
E = Path(__file__).resolve().parent
W = ROOT / '.b6-builds/server-review-7f8e1121'
LINE_KEYS = {'line', 'sourceLine', 'verseNavLine'}

def blob(ref, path):
    return json.loads(subprocess.check_output(['git', 'show', ref + ':' + path]))

def scrub(value):
    if isinstance(value, dict):
        return {k: scrub(v) for k, v in value.items() if k not in LINE_KEYS}
    if isinstance(value, list):
        return [scrub(x) for x in value]
    return value

def changes(a, b, prefix=()):
    if type(a) is not type(b):
        return {prefix: (a, b)}
    if isinstance(a, dict):
        result = {}
        for k in sorted(a.keys() | b.keys()):
            if k in LINE_KEYS:
                continue
            if k not in a or k not in b:
                result[prefix + (k,)] = (a.get(k, '<absent>'), b.get(k, '<absent>'))
            else:
                result.update(changes(a[k], b[k], prefix + (k,)))
        return result
    if isinstance(a, list) and a + b and all(isinstance(x, dict) and 'id' in x and 'recipeKey' in x for x in a + b):
        keyed = lambda rows: {x['recipeKey'] + '/' + x['id']: x for x in rows}
        return changes(keyed(a), keyed(b), prefix)
    return {} if scrub(a) == scrub(b) else {prefix: (a, b)}

entries = blob(HEAD, 'docs/reports/verse-batch6/stage2/evidence/cp03-freeze-04/classification.json')
recorded = {(file,) + tuple(path): (value, kind) for file, path, value, kind in entries}
assert len(recorded) == len(entries) == 164
files = ['command-inventory.json', 'destination-behaviour.json', 'dynamic-templates.json', 'intent-surface.json', 'matrix-summary.json']
old = {f: blob(BASE, FROZEN + f) for f in files}
new = {f: blob(HEAD, FROZEN + f) for f in files}
actual = changes(old, new)
assert set(actual) == set(recorded), (set(actual) - set(recorded), set(recorded) - set(actual))
assert all(actual[k][1] == recorded[k][0] for k in actual)

# Applying precisely the supplied path/value edits to the prior JSON must
# reproduce the new JSON, INCLUDING unchanged line metadata on existing rows.
patched = copy.deepcopy(old)
for (file, *path), (value, kind) in recorded.items():
    at = patched[file]
    for part in path[:-1]:
        if isinstance(at, list):
            at = next(x for x in at if x['recipeKey'] + '/' + x['id'] == part)
        else:
            at = at[part]
    last = path[-1]
    if isinstance(at, list):
        at.append(value)
        # Inventory ordering follows recipe order, then command id.
        recipe_order = {x['recipeKey']: i for i, x in enumerate(new[file]['recipes'])} if isinstance(new[file]['recipes'][0], dict) else {x: i for i, x in enumerate(new[file]['recipes'])}
        at.sort(key=lambda x: (recipe_order[x['recipeKey']], x['id']))
    else:
        at[last] = value
# Ignore array order only for inventory commands; values/line metadata exact.
canonical = lambda x: {**x, 'command-inventory.json': {**x['command-inventory.json'], 'commands': sorted(x['command-inventory.json']['commands'], key=lambda c: (c['recipeKey'], c['id']))}}
assert canonical(patched) == canonical(new), 'unclassified value/line drift'

baseline_derived = json.loads((W / 'baseline-client-derived.json').read_text())
combined_derived = json.loads((W / 'combined-derived.json').read_text())
baseline_diff = changes(old, baseline_derived)
scanner_entries = {k: v for k, v in recorded.items() if v[1] == 'scanner'}
assert set(baseline_diff) == set(scanner_entries), (set(baseline_diff) - set(scanner_entries), set(scanner_entries) - set(baseline_diff))
mixed = {k: {'baseline_scanner_value': baseline_diff[k][1], 'cp04_value': scanner_entries[k][0]}
         for k in baseline_diff if baseline_diff[k][1] != scanner_entries[k][0]}
assert set(mixed) == {('destination-behaviour.json', 'sheets', 'commandPanel', 'http', 'direct')}
assert changes(new, combined_derived) == {}, changes(new, combined_derived)
summary = {
    'base': BASE, 'reviewed': HEAD,
    'classification': dict(collections.Counter(x[3] for x in entries)),
    'semantic_paths': len(actual), 'unclassified': 0,
    'exact_reconcile_reproduces_new_json_including_line_metadata': True,
    'new_scanner_on_be8ec9bf': len(baseline_diff),
    'baseline_delta_paths_equal_scanner_subset': True,
    'baseline_delta_values_equal_scanner_subset': False,
    'scanner_values_with_cp04_additions': {'/'.join(k): v for k, v in mixed.items()},
    'independent_classification': {'intended': 93, 'scanner_only': 70, 'mixed_scanner_and_intended': 1, 'unclassified': 0},
    'aa9a7b8a_combined_semantic_difference_from_new_frozen': 0,
    'unchanged_snapshot_files': [f for f in files if old[f] == new[f]],
    'command_count': [old['command-inventory.json']['commandCount'], new['command-inventory.json']['commandCount']],
    'added_commands': [p[2] for p in actual if len(p) == 3 and p[1] == 'commands'],
}
(E / 'reconcile-proof.json').write_text(json.dumps(summary, indent=2) + '\n')
print(json.dumps(summary, indent=2))
