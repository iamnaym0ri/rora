"""V-1 six-point reviewer probe. Stdlib, synthetic bytes, fake HTTP/decoder/store.

argv: exported embed-worker directory, source SHA, current video proof helper file,
optional --setup-only (baseline sensitivity: no auth error may release).
Helper supplies transport plumbing only; case selection and expected outcomes here
are independent. Production adapter, assessment, result and policy come from argv[1].
Print complete evidence before returning nonzero for a review failure.
"""
import copy
import json
import logging
import sys
import types
from pathlib import Path

root, sha, helper = Path(sys.argv[1]).resolve(), sys.argv[2], Path(sys.argv[3]).resolve()
sys.path[:0] = [str(root), str(root / 'proofs')]
t = types.ModuleType('reviewer_video_fixture')
t.__file__ = str(root / 'proofs' / 'unchecked_video_contract.py')
exec(compile(helper.read_text(), t.__file__, 'exec'), t.__dict__)
logging.getLogger('embed_worker').setLevel(logging.CRITICAL)
rows = []
required = (t.mp.CAP_VIDEO, t.mp.CAP_KNOWN_VIDEO)
clear = {'status': 'completed', 'childSafety': 'no_match', 'reasonCodes': []}


def add(name, cap, expected, attempt=1, l1=clear, extra=None, mapping=None):
    layer = {} if l1 is None else {t.mp.CAP_KNOWN_VIDEO: copy.deepcopy(l1)}
    layer.update(copy.deepcopy(extra or {}))
    objects = [t.video_object(copy.deepcopy(cap), required, layer)]
    before = copy.deepcopy(objects[0]['capabilities'].get(t.mp.CAP_KNOWN_VIDEO))
    count, decision, built = t.decide(objects, t.policy_for(mapping or t.NOW, required), attempt)
    allowed = expected if isinstance(expected, list) else [expected]
    validation = t.mres.validate_result(built)
    unchanged = before == objects[0]['capabilities'].get(t.mp.CAP_KNOWN_VIDEO)
    rows.append({'case': name, 'attempt': attempt, 'expected': allowed,
                 'actual': decision['action'], 'matches': decision['action'] in allowed and unchanged and not validation,
                 'uncheckedConversions': count, 'layerOneUnchanged': unchanged,
                 'validationErrors': validation, 'beforeVideo': cap,
                 'afterVideo': objects[0]['capabilities'][t.mp.CAP_VIDEO], 'decision': decision})


# Documented google.rpc.Status inside an HTTP-200 completed operation/annotation.
# RPC 7 = permission denied (403 equivalent); RPC 16 = unauthenticated (401).
for location in ('operation', 'per-video'):
    for rpc in (7, 16):
        reply = t.done(op_error={'code': rpc}) if location == 'operation' else t.done(t.result_entry(error={'code': rpc}))
        cap, _ = t.screen_video([reply, reply])
        for attempt in (1, 3):
            add(f'{location}-rpc{rpc}', cap, ['retry', 'hold_review'] if attempt == 1 else 'hold_review', attempt)

if '--setup-only' not in sys.argv:
    for http in (401, 403):
        for location in ('submit', 'poll'):
            cap, _ = t.screen_video(**{('submits' if location == 'submit' else 'polls'): [t.Response(http, {})]})
            for attempt in (1, 3):
                add(f'{location}-http{http}', cap, 'retry' if attempt == 1 else 'hold_review', attempt)
    unconfigured, _ = t.screen_video(configured=False)
    for attempt in (1, 3):
        add('no-credentials', unconfigured, 'retry' if attempt == 1 else 'hold_review', attempt)
    for name, kwargs in [('own-limit', {'data': b'x' * 2048}), ('own-store', {'store': None})]:
        cap, _ = t.screen_video(**kwargs)
        add(name, cap, 'hold_review' if name == 'own-limit' else 'retry')
        add(name, cap, 'hold_review', 3)
    for name, data, digest, resolve in [
        ('own-unreadable', None, t.SHA_V, None),
        ('own-digest', t.CLIP, '0' * 64, None),
        ('own-resolve', t.CLIP, t.SHA_V, {'kind': 'transient', 'code': 'fixture_read_failed'}),
    ]:
        assessed = t.ma.assess_object({'objectId': 'v1', 'class': 'video', 'mime': 'video/mp4',
                                      'data': data, 'sha256': digest, 'resolveError': resolve},
                                     policy=t.policy_for(required=required), owner=28, store=None,
                                     provider_set=types.SimpleNamespace())
        for attempt in (1, 3):
            add(name, assessed['capabilities'][t.mp.CAP_VIDEO],
                'retry' if attempt == 1 and name != 'own-digest' else 'hold_review', attempt,
                assessed['capabilities'][t.mp.CAP_KNOWN_VIDEO])
    for label, failure in [('http503', t.Response(503, {})), ('transport', ConnectionError('fixture'))]:
        cap, _ = t.screen_video(submits=[failure])
        add(label, cap, 'retry')
        add(label, cap, 'release', 3)
    noframes, _ = t.screen_video([t.done(t.result_entry(()))])
    add('empty-frames-after-clear-layer-one', noframes, 'release')
    add('old-mapping-holds', noframes, 'hold_review', 3, mapping=t.CERTAIN)
    add('launch-mapping-holds', noframes, 'hold_review', 3, mapping=t.LAUNCH)
    for name, state, expected in [
        ('pending', {'status': 'pending', 'retryAfterSeconds': 5}, 'retry'),
        ('failed', {'status': 'failed', 'error': {'kind': 'transient'}}, 'hold_review'),
        ('unconfigured', {'status': 'unavailable_required', 'error': {'kind': 'config'}}, 'hold_review'),
        ('missing', None, 'hold_review'),
        ('match', {'status': 'completed', 'childSafety': 'match', 'reasonCodes': ['csam_match']}, 'refuse'),
        ('suspicion', {'status': 'completed', 'childSafety': 'suspicion', 'reasonCodes': ['csam_uncertain']}, 'hold_review'),
    ]:
        add('layer-one-' + name, noframes, expected, 3, state)
    certain = t.result_entry(t.with_level(4, 'VERY_LIKELY'), error={'code': 7})
    for name, replies in [
        ('refusal-beside-permission-error', [t.done(certain)]),
        ('refusal-in-extra-answer', [t.done(t.result_entry(), certain)]),
        ('refusal-first-extra-answer', [t.done(certain, t.result_entry())]),
        ('refusal-in-incomplete-coverage', [t.done(t.result_entry(('VERY_LIKELY',), segment_end='0s'))]),
    ]:
        cap, session = t.screen_video(replies)
        assert session.posted == 1
        add(name, cap, 'refuse')
        add(name + '-layer-one-pending', cap, 'refuse', l1={'status': 'pending'})
    vi, _ = t.screen_video([t.done(t.result_entry())])
    sampler = t.SamplerKeepsReturnedAnswers()
    sampler.setUp()
    try:
        for dim in ('adult', 'violence'):
            refused = t.answer(**{dim: 'VERY_LIKELY'})
            for name, replies, batch in [
                ('same-entry-error', [[{**refused, 'error': {'code': 7}}, t.answer()]], 16),
                ('short-answer', [t.Response(200, {'responses': [refused]})], 16),
                ('extra-answer', [t.Response(200, {'responses': [t.answer(), refused, t.answer()]})], 16),
                ('per-image-error-first-batch', [[{'error': {'code': 7}}], [refused]], 1),
                ('failed-last-batch', [[refused], t.Response(503, {})], 1),
            ]:
                sampled = sampler.sampler(*replies, batch=batch)
                add('sampler-' + dim + '-' + name, vi, 'refuse', extra={t.mp.CAP_VIDEO_FRAMES: sampled})
    finally:
        sampler.tearDown()

print(json.dumps({'source': sha, 'proof': 'source/fixture; fake HTTP, decoder, store; no actual media or network',
                  'cases': rows, 'total': len(rows), 'matched': sum(r['matches'] for r in rows)}, indent=2))
sys.exit(0 if all(r['matches'] for r in rows) else 1)
