"""Read-only product checkpoint plus portable artifact validation."""
import json,re,hashlib,datetime,subprocess
from pathlib import Path
ROOT=Path.cwd();OUT=Path(__file__).resolve().parent
load=lambda p:json.loads(p.read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
start=load(OUT/'checkpoint-start.json')
changed=[];missing=[]
for rel,h in start['file_sha256'].items():
 p=ROOT/rel
 if not p.exists():missing.append(rel)
 elif sha(p)!=h:changed.append({'path':rel,'start_sha256':h,'end_sha256':sha(p)})
status=subprocess.check_output(['git','status','--porcelain','-uall'],text=True).splitlines()
new_status=[s for s in status if s not in start['git_status_porcelain'] and 'docs/reports/privacy-tos-recon-2026-09-06' not in s]
end={'observed_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'branch':subprocess.check_output(['git','branch','--show-current'],text=True).strip(),'head':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'baseline_material_files_checked':len(start['file_sha256']),'changed_baseline_material_files':changed,'missing_baseline_material_files':missing,'new_or_changed_status_outside_audit':new_status,'git_status_porcelain':status,'audit_write_boundary':'All assistant-created/edited files are within docs/reports/privacy-tos-recon-2026-09-06; no product/legal/runtime/schema/deployment mutation performed.','interpretation':'Hashes cover recorded material files; complete status supplements new paths. Tracked generated outputs were never built or rewritten.'}
(OUT/'checkpoint-end.json').write_text(json.dumps(end,indent=2)+'\n')
packet=load(OUT/'rora-data-processing-inventory.json')
collections=['systems','storage_containers','data_elements','processing_flows','recipients','browser_storage','retention_rules','user_controls','legal_documents_and_acceptance','findings','evidence','coverage_and_gaps','policy_claim_matrix','policy_omissions','public_representations','owner_questions']
ids={};errors=[]
for c in collections:
 for row in packet[c]:
  rid=row['id']
  if rid in ids:errors.append('duplicate_id:'+rid)
  ids[rid]=c
refkeys={'system_id','storage_container_id','processing_flow_ids','recipient_id','recipient_ids','conditional_flow_recipient_ids','retention_rule_ids','user_control_ids','storage_container_ids','data_element_ids','source_payload_catalog_refs','evidence_ids','browser_storage_id','document_id'}
refcount=0
def walk(x):
 global refcount
 if isinstance(x,dict):
  for k,v in x.items():
   if k in refkeys:
    values=v if isinstance(v,list) else [v]
    for value in values:
     if value is not None:
      refcount+=1
      if value not in ids:errors.append('missing_ref:'+str(value))
   else:walk(v)
 elif isinstance(x,list):
  for v in x:walk(v)
walk(packet)
for doc in packet['legal_documents_and_acceptance']:
 for claim in doc.get('claims',[]):
  if claim not in ids:errors.append('missing_claim_ref:'+claim)
for e in packet['evidence']:
 p=ROOT/e['path']
 if not p.exists():errors.append('missing_evidence:'+e['path'])
 elif sha(p)!=e['sha256']:errors.append('stale_evidence_hash:'+e['path'])
 elif e['line']>len(p.read_text(errors='replace').splitlines()):errors.append('invalid_evidence_line:'+e['path'])
linkcount=0
for name in ['rora-privacy-tos-recon.md','rora-legal-update-handoff.md']:
 for link in re.findall(r'\]\(([^)]+)\)',(OUT/name).read_text()):
  if link.startswith(('http:','https:','#')):continue
  target=(OUT/link.split('#')[0]).resolve();linkcount+=1
  if not target.exists() and target.name!='packet-verification.json':errors.append('broken_link:'+link)
parsed=[]
for p in OUT.glob('*.json'):
 try:load(p);parsed.append(p.name)
 except Exception:errors.append('invalid_json:'+p.name)
# Any historical personal-domain contact must be redacted. Only synthetic example.test values allowed.
personal_emails=[];jwt=[];hidden_paths=[]
for p in OUT.iterdir():
 if p.is_file() and p.suffix in ('.json','.md','.txt','.mjs','.py'):
  s=p.read_text(errors='replace')
  if re.search(r'[\w.+-]+@(?:gmail|outlook|hotmail|yahoo)\.com',s,re.I):personal_emails.append(p.name)
  if re.search(r'\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b',s):jwt.append(p.name)
  if re.search(r'https?://[^\s"\']+/p/[a-zA-Z0-9_-]{12,}',s):hidden_paths.append(p.name)
if personal_emails or jwt or hidden_paths:errors.append('portable_redaction_check_failed')
credentials=load(OUT/'credential-redaction-check.json')
if not credentials['passed']:errors.append('known_credential_value_scan_failed')
result={'credential_redaction_check':credentials,'observed_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'passed':not errors,'errors':sorted(set(errors)),'valid_json_files':parsed,'unique_ids':len(ids),'cross_references_checked':refcount,'local_markdown_links_checked':linkcount,'schema_columns_covered':sum(d['id'].startswith('DE-db-') for d in packet['data_elements']),'source_shapes_covered':sum(d['id'].startswith('DE-shape-') for d in packet['data_elements']),'flow_count':len(packet['processing_flows']),'finding_count':len(packet['findings']),'redaction_scan':{'personal_email_file_hits':personal_emails,'jwt_file_hits':jwt,'hidden_admin_url_file_hits':hidden_paths},'checkpoint':{'baseline_files_checked':len(start['file_sha256']),'changed_material_files':changed,'missing_material_files':missing,'new_status_outside_audit':new_status},'scope_limit':'No product tests/production business actions/paid AI calls/deletion/backup restore performed; static/synthetic/read-only checks only.'}
(OUT/'packet-verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({k:v for k,v in result.items() if k not in ['valid_json_files']}))
if errors:raise SystemExit(1)
