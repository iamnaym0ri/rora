"""W-10 mixed media: actual worker functions + decision/result modules, isolated I/O.
No images, providers, network or credentials. Database authority has its own PG proof.
"""
import ast
import copy
import os
import types
import unittest
from scan_parts_contract import worker_functions, admission, cap, HERE, ma, mp, mres

GIF = dict(objectId='11111111-1111-4111-8111-111111111111', sha256='a'*64,
           bucket='private', objectKey='provider', mime='image/gif', bytes=100, **{'class': 'image'})
IMAGE = {**GIF, 'objectId': '22222222-2222-4222-8222-222222222222', 'objectKey': 'ordinary', 'mime': 'image/png'}


def setup(objects, proven=None, outcome='pass', status='completed', kind='main_dm_message', failure=None):
    rec = {}
    ns = worker_functions(rec)
    ns['provider_gif_objects'] = lambda adm: (rec.setdefault('proof_reads', []).append(adm['id']) or proven or [], failure)
    def resolve(obj, *args, **kwargs):
        rec.setdefault('fetched', []).append(obj['objectKey'])
        return obj
    def assess(obj, **kwargs):
        rec.setdefault('classified', []).append(obj['objectKey'])
        cls = obj['class']
        capability = 'suitability.video' if cls == 'video' else 'suitability.image'
        result = cap(outcome,status)
        if status == 'failed': result['error']={'kind':'transient'}
        return {**{k: obj.get(k) for k in ('objectId','sha256','mime','bytes','class')},
                'required': [capability], 'capabilities': {capability: result}}
    ns['resolve_admission_object'] = resolve
    ns['media_assessment'] = types.SimpleNamespace(**{k: getattr(ma, k) for k in
        ('covered_by_parts', 'covered_object', 'decide_subject', 'legacy_action', 'MAX_ATTEMPTS',
         'apply_unchecked_rule')}, assess_object=assess)
    adm = {**admission(copy.deepcopy(objects)), 'subject_type': kind}
    return rec, ns, adm


class Mixed(unittest.TestCase):
    def test_only_proven_exact_object_skips_fetch_and_classification_same_digest_control(self):
        for kind in ('main_dm_message', 'verse_dm_message'):
            for mode in (True, False):
                rec, ns, adm = setup([GIF, IMAGE], [GIF], kind=kind)
                out = ns['screen_admission']((7, 1, {}), adm, function_mode=mode)
                self.assertEqual(out['action'], 'pass')
                self.assertEqual(rec['fetched'], ['ordinary'])
                self.assertEqual(rec['classified'], ['ordinary'])
                result = rec['applied']
                self.assertEqual(mres.validate_result(result), [])
                self.assertIs(result['objects'][0]['providerGifL1'], True)
                self.assertEqual(result['objects'][0]['capabilities'], {})
                self.assertNotIn('providerGifL1', result['objects'][1])
                self.assertEqual(out['scanned'], 1)

    def test_ordinary_refuse_review_pending_and_failure_still_decide(self):
        for verdict, status, action in [('refuse','completed','refuse'), ('review','completed','hold_review'),
                                       ('pass','pending','retry'), ('pass','failed','retry')]:
            rec, ns, adm = setup([GIF, IMAGE], [GIF], outcome=verdict, status=status)
            out = ns['screen_admission']((7,1,{}), adm, function_mode=False)
            result = out['mediaSafety']
            self.assertEqual(result['decision']['action'], action)
            self.assertEqual(rec['classified'], ['ordinary'])
            if action == 'retry': self.assertNotIn('applied', rec)

    def test_video_requirements_remain_without_fabricated_image_capability(self):
        video = {**IMAGE, 'mime': 'video/mp4', 'class': 'video'}
        rec, ns, adm = setup([GIF, video], [GIF])
        result = ns['screen_admission']((7,1,{}), adm)['mediaSafety']
        self.assertEqual(result['policy']['required'], ['suitability.video'])
        self.assertNotIn('suitability.image', result['capabilities'])
        self.assertEqual(mres.validate_result(result), [])

    def test_provider_flag_and_same_bytes_are_not_proof(self):
        forged = {**IMAGE, 'providerGifL1': True, 'provider': 'giphy'}
        rec, ns, adm = setup([GIF, forged], [])
        ns['screen_admission']((7,1,{}), adm)
        self.assertEqual(rec['classified'], ['provider','ordinary'])
        self.assertTrue(all('providerGifL1' not in obj for obj in rec['applied']['objects']))

    def test_non_dm_scope_unchanged_and_already_released_never_reads_proof(self):
        rec, ns, adm = setup([GIF, IMAGE], [GIF], kind='verse_resource')
        ns['screen_admission']((7,1,{}), adm)
        self.assertNotIn('proof_reads',rec)
        self.assertEqual(rec['classified'], ['provider','ordinary'])
        rec, ns, adm = setup([GIF, IMAGE], [GIF]); adm['state']='released'
        self.assertEqual(ns['screen_admission']((7,1,{}),adm)['action'],'skipped')
        self.assertEqual(rec,{})

    def test_proof_read_failure_retries_before_any_fetch_classification_or_apply(self):
        rec, ns, adm = setup([GIF, IMAGE], failure='provider_proof_unavailable')
        self.assertEqual(ns['screen_admission']((7,1,{}),adm),
                         {'action':'retry','reason':'provider_proof_unavailable'})
        self.assertEqual(set(rec), {'proof_reads'})

    def test_parts_remain_assessed_and_parent_coverage_retained(self):
        parent = dict(objectId=None, sha256='c'*64, mime='application/pdf', bytes=1000,
                      coveredByParts=1, **{'class':'pdf'})
        part = {**IMAGE, 'partOf': parent['sha256'], 'partKey':'ordinary'}
        rec, ns, adm = setup([GIF,parent,part],[GIF])
        out=ns['screen_admission']((7,1,{}),adm)
        self.assertEqual(out['action'],'pass')
        self.assertEqual(rec['classified'],['ordinary'])
        self.assertEqual(mres.validate_result(rec['applied']),[])

    def test_provider_only_does_not_manufacture_ordinary_pass(self):
        rec,ns,adm=setup([GIF],[GIF])
        out=ns['screen_admission']((7,1,{}),adm)
        self.assertNotEqual(out['mediaSafety']['decision']['action'],'release')
        self.assertEqual(rec['applied']['capabilities'],{})

    def test_result_validator_rejects_false_or_capability_carrying_exemption(self):
        rec,ns,adm=setup([GIF,IMAGE],[GIF]);ns['screen_admission']((7,1,{}),adm)
        for patch in [{'providerGifL1':False},{'capabilities':{'suitability.image':cap()}},{'partOf':'b'*64}]:
            result=copy.deepcopy(rec['applied']);result['objects'][0].update(patch)
            self.assertIn('objects[0].providerGifL1',mres.validate_result(result))


class Reader(unittest.TestCase):
    def test_actual_reader_binds_id_revision_and_fails_closed_for_malformed_or_unavailable(self):
        with open(os.path.join(HERE,'rora_embed_worker.py')) as handle:
            tree=ast.parse(handle.read())
        node=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='provider_gif_objects')
        from typing import Any,Dict,List,Optional,Tuple
        for payload,expected in [([GIF],None),([],None),([IMAGE],'provider_proof_invalid'),
                                 (None,'provider_proof_invalid'),('bad','provider_proof_invalid')]:
            calls=[]
            class Cursor:
                def __enter__(self): return self
                def __exit__(self,*args): pass
                def execute(self,sql,args): calls.append((sql,args))
                def fetchone(self): return (payload,)
                def cursor(self): return self
            ns=dict(Any=Any,Dict=Dict,List=List,Optional=Optional,Tuple=Tuple,_connect=lambda **kw:Cursor())
            exec(compile(ast.Module(body=[node],type_ignores=[]),'worker','exec'),ns)
            self.assertEqual(ns['provider_gif_objects']({'id':'id','revision':'revision','objects':[GIF]})[1],expected)
            self.assertEqual(calls[0][1],('id','revision'))
            def fail(**kw): raise RuntimeError('fixture')
            ns['_connect']=fail
            self.assertEqual(ns['provider_gif_objects']({}),([], 'provider_proof_unavailable'))

if __name__=='__main__': unittest.main()
