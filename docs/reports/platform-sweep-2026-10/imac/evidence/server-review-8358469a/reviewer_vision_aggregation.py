"""Offline current-delta boundary probe; decoder and HTTP mocked, no image or network.
Run with the exact exported embed-worker directory as argv[1]. Prints outcomes then checks the reproduction.
"""
import sys, json, hashlib, logging
from pathlib import Path
root = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(root), str(root / 'proofs')]
import media_policy as mp
import media_assessment as ma
import media_rendition as mr
import safety_providers as sp
import unchecked_image_contract as f
logging.getLogger('embed_worker').setLevel(logging.CRITICAL)
old_render = mr.render
rows = []

def run(replies, *, batch=16, attempt=3, data=f.TWO_FRAMES):
    transport = f.Batches(*replies)
    adapter = sp.VisionSafeSearchAdapter('fixture', transport=transport, max_batch=batch)
    cap = adapter.screen(data, sha256=hashlib.sha256(data).hexdigest(), owner=28, store=None)
    obj = f.image_object(cap)
    count = ma.apply_unchecked_rule([obj], policy=f.policy_for(), attempt=attempt, max_attempts=3)
    decision = ma.decide_subject([obj], attempt=attempt, max_attempts=3)
    return {'action': decision['action'], 'reasons': decision['reasonCodes'], 'before': cap,
            'after': obj['capabilities'][mp.CAP_IMAGE], 'uncheckedConversions': count,
            'providerCalls': transport.calls}

def add(group, case, expected, replies, **kwargs):
    actual = run(replies, **kwargs)
    rows.append({'group': group, 'case': case, 'expected': expected, 'observed': actual})

try:
    mr.render = f.fake_render
    for dim in ['adult', 'violence']:
        refused = f.answer(**{dim: 'VERY_LIKELY'})
        for rpc in [3, 13]:
            add('770', dim + '+annotation-and-error-rpc' + str(rpc), 'refuse',
                [[{**refused, 'error': {'code': rpc}}]], data=f.IMAGE)
        for size, entries in [('short', [refused]), ('extra', [f.answer(), refused, f.answer()])]:
            add('770', dim + '+' + size + '-responses', 'refuse',
                [f.Response(200, {'responses': entries})])
        add('control', dim + '+clean', 'refuse', [[refused, f.answer()]])
    for label, failure in [('http401', f.Response(401, {})), ('http403', f.Response(403, {})),
                           ('http503', f.Response(503, {})), ('rpc13', [{'error': {'code': 13}}])]:
        for attempt in [1, 3]:
            expected = ('retry' if attempt == 1 else 'hold_review') if label in ['http401', 'http403'] else ('retry' if attempt == 1 else 'release')
            add('failure-order', 'rpc3-then-' + label + '-attempt' + str(attempt), expected,
                [[{'error': {'code': 3}}], failure], batch=1, attempt=attempt)
        expected = 'retry'
        add('control', label + '-alone-attempt1', expected, [failure], data=f.IMAGE, attempt=1)
        if label in ['http401', 'http403']:
            add('control', label + '-alone-attempt3', 'hold_review', [failure], data=f.IMAGE, attempt=3)
finally:
    mr.render = old_render
print(json.dumps({'source': '8358469a9bbcf08f45221cf8a60366a81a1c4657',
                  'proof': 'real adapter/assessment; decoder and HTTP mocked; no image or network',
                  'providerContract': 'https://docs.cloud.google.com/vision/docs/reference/rpc/google.cloud.vision.v1#annotateimageresponse',
                  'cases': rows}, indent=2))
assert len(rows) == 24
assert all(row['observed']['action'] == 'release' for row in rows if row['group'] in ['770', 'failure-order'])
assert all(row['observed']['action'] == row['expected'] for row in rows if row['group'] == 'control')

assert sum(row['observed']['action'] != row['expected'] for row in rows) == 14
