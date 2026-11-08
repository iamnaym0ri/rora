"""Offline review boundaries for sourcea40fa619. No provider/network/real imagery.
Run: python3 -I <this file> <exact exported embed-worker directory>.
"""
import sys, json, hashlib, logging
from pathlib import Path
root=Path(sys.argv[1]).resolve()
sys.path[:0]=[str(root),str(root/'proofs')]
import media_policy as mp
import media_assessment as ma
import media_rendition as mr
import safety_providers as sp
import unchecked_image_contract as fixtures
logging.getLogger('embed_worker').setLevel(logging.CRITICAL)
original=mr.render
data=b'benign reviewer stand-in, not an encoded image'
sha=hashlib.sha256(data).hexdigest()
def render_two(*args,**kwargs):
    return mr.ImageInspection('GIF',2,8,8),[mr.Rendition(0,b'benign frame one',8,8),mr.Rendition(1,b'benign frame two',8,8)]
class Transport:
    def __init__(self,entries):self.entries=entries;self.calls=0
    def post(self,url,data=None,**kwargs):
        self.calls+=1
        n=len(json.loads(data)['requests'])
        chunk=self.entries[:n];self.entries=self.entries[n:]
        return fixtures.Response(200,{'responses':chunk})
def run(entries,dimension='adult',mapping=mp.MAPPING_VERSION,batch=16):
    transport=Transport(list(entries))
    adapter=sp.VisionSafeSearchAdapter('fixture',transport=transport,max_batch=batch)
    try:
        cap=adapter.screen(data,sha256=sha,owner=28,store=None,mapping_version=mapping)
        obj=fixtures.image_object(cap)
        policy=fixtures.policy_for(mapping)
        count=ma.apply_unchecked_rule([obj],policy=policy,attempt=3,max_attempts=3)
        decision=ma.decide_subject([obj],attempt=3,max_attempts=3)
        return {'action':decision['action'],'reasons':decision['reasonCodes'],'uncheckedConversions':count,
                'providerCalls':transport.calls,'capability':obj['capabilities'][mp.CAP_IMAGE]}
    except Exception as error:
        return {'exception':type(error).__name__,'message':str(error),'providerCalls':transport.calls}
rows=[]
try:
    mr.render=render_two
    for dimension in ['adult','violence']:
        refused={'safeSearchAnnotation':{**fixtures.CLEAN,dimension:'VERY_LIKELY'}}
        clean={'safeSearchAnnotation':fixtures.CLEAN}
        for err in [{'error':{'code':3}},{'error':{'code':13}}]:
            for order in ['refusal-first','error-first']:
                entries=[refused,err] if order=='refusal-first' else [err,refused]
                for batch in [16,1]:
                    # In this control we require the refusing answer to have actually been returned.
                    if batch == 1 and order == 'error-first':
                        continue
                    actual=run(entries,dimension,batch=batch)
                    rows.append({'boundary':'certain-refusal-survives-other-frame-error','dimension':dimension,
                                 'rpcError':err['error']['code'],'order':order,'maxBatch':batch,
                                 'expected':'refuse','observed':actual})
        for name,entries,mapping,expected in [
            ('certain+clean',[refused,clean],mp.MAPPING_VERSION,'refuse'),
            ('certain+missing',[refused,{}],mp.MAPPING_VERSION,'refuse'),
            ('earlier-mapping-error',[refused,{'error':{'code':3}}],mp.MAPPING_VERSION_CERTAIN_ONLY,'hold_review')]:
            actual=run(entries,dimension,mapping=mapping)
            assert actual.get('action')==expected,(name,actual)
            rows.append({'boundary':'control','case':name,'dimension':dimension,'expected':expected,'observed':actual})
    mr.render=fixtures.fake_render
    for err in ['malformed', ['malformed'], {'code':[]}]:
        actual=run([{'error':err}])
        rows.append({'boundary':'malformed-error-uses-unchecked-rule','shape':type(err).__name__,
                     'expected':'release with unchecked marker','observed':actual})
finally:mr.render=original
print(json.dumps({'source':'a40fa6192e36c2e03e80941b73edf30e86c68802',
                  'proof':'real adapter/assessment, decoder and HTTP stubbed; no actual image or network',
                  'cases':rows},indent=2))
assert len([x for x in rows if x['boundary']=='certain-refusal-survives-other-frame-error' and x['observed'].get('action')=='refuse'])==12
assert all(x['observed'].get('action')=='release' and x['observed']['capability'].get('unchecked') for x in rows if x['boundary']=='malformed-error-uses-unchecked-rule')
