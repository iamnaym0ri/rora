# Deterministic guarded SQL delta from the exact captured definitions. No network.
from pathlib import Path
import json, hashlib
root=Path(__file__).resolve().parent
repo=root.parents[5]
base=json.loads((root/'catalog.json').read_text())['result']['functions']['rows']
defs={r['signature']:r['definition'] for r in base}
patches=json.loads((root/'patches.json').read_text())
new=dict(defs)
for p in patches:
    s=new[p['signature']]
    assert s.count(p['before'])==1, p['signature']
    new[p['signature']]=s.replace(p['before'],p['after'])
sigs=list(dict.fromkeys(p['signature'] for p in patches))
md5=lambda s:hashlib.md5(s.encode()).hexdigest()
(root/'patched-functions.json').write_text(json.dumps([{'signature':s,'beforeMd5':md5(defs[s]),'afterMd5':md5(new[s])} for s in sigs],indent=2)+'\n')
forward=[];reverse=[]
for s in sigs:
    for out,src,dst,rev in [(forward,defs[s],new[s],False),(reverse,new[s],defs[s],True)]:
        code=f"DO $patch$\nDECLARE d text := pg_get_functiondef('public.{s}'::regprocedure);\nBEGIN\n  IF md5(d) = '{md5(dst)}' THEN RETURN; END IF;\n  IF md5(d) <> '{md5(src)}' THEN RAISE EXCEPTION 'W10 function drift: {s}'; END IF;\n"
        group=[p for p in patches if p['signature']==s]
        for p in reversed(group) if rev else group:
            a,b=(p['after'],p['before']) if rev else (p['before'],p['after'])
            code+=f"  d := replace(d, $old${a}$old$, $new${b}$new$);\n"
        code+=f"  IF md5(d) <> '{md5(dst)}' THEN RAISE EXCEPTION 'W10 patch mismatch'; END IF;\n  EXECUTE d;\nEND $patch$;\n"
        out.append(code)
sql=repo/'backend-logic/scripts/sql'
p=sql/'PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.sql'
s=p.read_text().split('-- BEGIN GENERATED PATCHES')[0]
p.write_text(s+'-- BEGIN GENERATED PATCHES\n'+'\n'.join(forward)+'\nCOMMIT;\n')
rollback='''-- Roll API back before this authority rollback. Keep every delivered message,
-- provenance row, admission, event and outbox. New admissions use normal L2.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.main_messages, public.dm_messages, public.media_admissions,
  public.media_upload_stages, public.provider_gif_clearances IN ACCESS EXCLUSIVE MODE;
'''
rollback+='\n'.join(reverse)+'''
-- Retain the helper signature for safe old API calls, with eligibility disabled.
CREATE OR REPLACE FUNCTION public.media_safety_provider_gif_only_v1(a public.media_admissions)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $provider$ SELECT false $provider$;
COMMIT;
'''
(sql/'PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.rollback.sql').write_text(rollback)
