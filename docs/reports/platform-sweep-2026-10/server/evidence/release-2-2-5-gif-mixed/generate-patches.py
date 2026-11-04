from pathlib import Path
import json,hashlib
root=Path(__file__).resolve().parent
repo=root.parents[5]
rows=json.loads((root/'catalog.json').read_text())['result']['functions']['rows']
defs={r['signature']:r['definition'] for r in rows}
apply='media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)'
ready='media_safety_assessment_releasable_v1(media_admissions)'
patches=[(apply,"  codes := CASE WHEN jsonb_typeof(r -> 'suitability' -> 'reasonCodes') = 'array' THEN r -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END;", """  IF NOT public.media_safety_provider_result_valid_v1(a,r) THEN
    RETURN jsonb_build_object('outcome','stale','reason','provider_proof_unavailable','admissionId',a.id);
  END IF;
  codes := CASE WHEN jsonb_typeof(r -> 'suitability' -> 'reasonCodes') = 'array' THEN r -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END;"""),
(apply,"    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', released ->> 'outcome'),", """    IF released->>'outcome'='assessment_incomplete'
       AND NOT public.media_safety_provider_result_valid_v1(a,r) THEN
      -- Proof changed during this transaction: roll back the assessment and job,
      -- allowing the existing worker finalizer to retry instead of stranding it.
      RAISE EXCEPTION USING ERRCODE='RMS03', MESSAGE='provider_proof_unavailable';
    END IF;
    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', released ->> 'outcome'),"""),
(apply,'FOREACH cap IN ARRAY a.required_capabilities LOOP','FOREACH cap IN ARRAY public.media_safety_provider_required_v1(a,r) LOOP'),
(apply,'IF cardinality(a.required_capabilities) = 0 THEN','IF cardinality(public.media_safety_provider_required_v1(a,r)) = 0 THEN'),
(ready,"    AND cardinality(p_admission.required_capabilities) > 0", """    AND public.media_safety_provider_result_valid_v1(p_admission,p_admission.assessment)
    AND cardinality(public.media_safety_provider_required_v1(p_admission,p_admission.assessment)) > 0"""),
(ready,'unnest(p_admission.required_capabilities)','unnest(public.media_safety_provider_required_v1(p_admission,p_admission.assessment))')]
new=dict(defs)
for sig,a,b in patches:
 assert new[sig].count(a)==1,(sig,a)
 new[sig]=new[sig].replace(a,b)
md5=lambda s:hashlib.md5(s.encode()).hexdigest()
sigs=[apply,ready]
(root/'patches.json').write_text(json.dumps([dict(signature=s,before=a,after=b) for s,a,b in patches],indent=2)+'\n')
(root/'patched-functions.json').write_text(json.dumps([dict(signature=s,beforeMd5=md5(defs[s]),afterMd5=md5(new[s])) for s in sigs],indent=2)+'\n')
forward=[];reverse=[]
for sig in sigs:
 for out,src,dst,rev in [(forward,defs[sig],new[sig],False),(reverse,new[sig],defs[sig],True)]:
  code=f"DO $patch$ DECLARE d text:=pg_get_functiondef('public.{sig}'::regprocedure); BEGIN\n  IF md5(d)='{md5(dst)}' THEN RETURN; END IF;\n  IF md5(d)<>'{md5(src)}' THEN RAISE EXCEPTION 'W10 mixed function drift: {sig}'; END IF;\n"
  group=[(a,b) for s,a,b in patches if s==sig]
  for a,b in reversed(group) if rev else group:
   if rev:a,b=b,a
   code+=f'  d:=replace(d,$old${a}$old$,$new${b}$new$);\n'
  code+=f"  IF md5(d)<>'{md5(dst)}' THEN RAISE EXCEPTION 'W10 mixed patch mismatch'; END IF;\n  EXECUTE d; END $patch$;\n"
  out.append(code)
p=repo/'backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-04_33_provider_gif_mixed.sql'
p.write_text(p.read_text().split('-- BEGIN GENERATED PATCHES')[0]+'-- BEGIN GENERATED PATCHES\n'+'\n'.join(forward)+'COMMIT;\n')
rollback="""-- Roll worker back FIRST. Lock before reverting decision authority; preserve
-- every message, result, outbox and provider proof. No row mutation or DROP.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.media_admissions, public.moderation_media_jobs,
 public.media_upload_stages, public.provider_gif_clearances IN ACCESS EXCLUSIVE MODE;
"""+'\n'.join(reverse)+"""
CREATE OR REPLACE FUNCTION public.media_safety_provider_objects_v1(p_id uuid,p_revision text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$ SELECT '[]'::jsonb $$;
-- Retain unused helper signatures/ACL, so rollback loses no record or dependency.
COMMIT;
"""
p.with_name(p.stem+'.rollback.sql').write_text(rollback)
