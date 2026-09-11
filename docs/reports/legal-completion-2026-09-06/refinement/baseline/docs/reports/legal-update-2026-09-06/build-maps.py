"""Trace the complete draft back to the existing recon, without new data access."""
from pathlib import Path
import json, re, hashlib

OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
INV=ROOT/'docs/reports/privacy-tos-recon-2026-09-06/rora-data-processing-inventory.json'
inventory=json.loads(INV.read_text())
flows={f['id']:f for f in inventory['processing_flows']}
evidence={e['id']:e for e in json.loads((OUT/'baseline/evidence-checkpoint.json').read_text())}
COMPLETION=ROOT/'docs/reports/legal-completion-2026-09-06'
completion_findings=json.loads((COMPLETION/'finding-dispositions.json').read_text())
completion_evidence=json.loads((COMPLETION/'evidence-checkpoint.json').read_text())
evidence.update(completion_evidence)
docs={k:json.loads((OUT/f'drafts/{k}.json').read_text()) for k in ['privacy','terms']}
blocks=[{**b,'document':key,'section':s['code'],'anchor':s['id']} for key,d in docs.items() for s in d['sections'] for b in s['blocks']]

def save(name,value):
    (OUT/name).write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n')

sentences=[]
for b in blocks:
    ids=sorted({eid for fid in b['flowIds'] for eid in flows[fid]['evidence_ids']} | {eid for f in completion_findings if f['id'] in b['findingIds'] for eid in f['completionEvidenceIds']})
    refs=[dict(id=eid,path=evidence[eid]['path'],line=evidence[eid].get('line'),
               reconSha256=evidence[eid].get('recon_sha256'),baselineSha256=evidence[eid]['current_sha256'],
               environment=evidence[eid]['environment'],strength=evidence[eid]['evidence_strength']) for eid in ids]
    for i,text in enumerate(re.split(r'(?<=[.!?])\s+(?=[A-Z])',b['text']),1):
        sentences.append({**b,'sentenceId':f'{b["id"]}.s{i}','text':text,'evidenceIds':[ref['id'] for ref in refs],
          'evidenceScope':'Flow/finding-level evidence supports factual context, with current source hashes and separate tests/limits. It is not independent proof of each legal proposition or of deployment.',
          'releaseQualification':'Completion candidate only. See each completion finding for current tests, containment and release dependencies. Recon evidence is historical; no new production closure is inferred.'})
save('sentence-evidence-map.json',dict(evidenceCatalog=evidence,sentences=sentences))
fields={}
for b in blocks:
    for token in re.findall(r'\{\{([^}]+)\}\}',b['text']):
        item=fields.setdefault(token,dict(field=token,paragraphs=[],decisionIds=[],state='Unresolved; cannot yet support the proposed claim'))
        item['paragraphs'].append(b['id']);item['decisionIds']=sorted(set(item['decisionIds']+b['decisionIds']))
save('unresolved-fields.json',list(fields.values()))

coverage=[]
for fid,flow in flows.items():
    related=[b for b in blocks if fid in b['flowIds']]
    coverage.append(dict(flowId=fid,name=flow['name'],privacySections=sorted({b['section'] for b in related if b['document']=='privacy'},key=lambda s:int(s[1:])),
      termsSections=sorted({b['section'] for b in related if b['document']=='terms'},key=lambda s:int(s[1:])),
      paragraphIds=[b['id'] for b in related],findingIds=[f['id'] for f in inventory['findings'] if fid in f['processing_flow_ids']],
      environment=flow['environment'],implementationState=flow['implementation_state'],evidenceIds=flow['evidence_ids'],
      inventoryLocator=f'processing_flows[id={fid}]',remainingLimits=flow.get('remaining_copies_or_limits'),
      completionFindings=[{k:f[k] for k in ['id','completionDisposition','implementedChange','completionEvidenceIds','verification','remainingAction']} for f in completion_findings if fid in f['processing_flow_ids']],
      downstreamInventoryIds={k:flow.get(k,[]) for k in ['data_element_ids','storage_container_ids','recipient_ids','retention_rule_ids','user_control_ids']}))
assert len(coverage)==32 and all(c['privacySections'] and c['termsSections'] for c in coverage)
save('flow-coverage.json',coverage)
lines=['# All 32 processing flows', '', 'Complete disclosure mapping to the original inventory. Environment, evidence, container/element/recipient/control/retention IDs and paragraph links are preserved in `flow-coverage.json`. A draft mapping is not proof that its supporting remediation is deployed.', '', '| Flow | Privacy | Terms | Findings |', '|---|---|---|---|']
for c in coverage:
    def links(key,doc): return ', '.join(f'[{x}](drafts/{doc}.md#{x.lower()})' for x in c[key])
    lines.append(f'| {c["flowId"]} — {c["name"]} | {links("privacySections","privacy")} | {links("termsSections","terms")} | {", ".join(c["findingIds"]) or "—"} |')
(OUT/'flow-coverage.md').write_text('\n'.join(lines)+'\n')

oldmap={
'privacy':{'overview':'P1','information-we-collect':'P2 P3 P4','how-we-use-information':'P5 P7 P11','how-we-share-information':'P6 P8','third-party-content-and-embedded-media':'P4 P6 P8','cookies-and-similar-technologies':'P9','data-retention':'P10','your-choices-and-rights':'P11','security':'P12','children-s-privacy':'P2 P13','changes-to-this-policy':'P14','contact':'P1 P11 P14'},
'terms':{'acceptance-of-terms':'T1 T21','eligibility':'T2','accounts-and-security':'T3','user-content':'T4 T5 T6 T7 T8 T16','community-rules-and-prohibited-conduct':'T9 T10 T11 T12 T13','messaging-calls-and-real-time-features':'T4 T14','third-party-services':'T7 T14','privacy':'T1','beta-disclaimer':'T15','termination':'T16 T17','disclaimers':'T19','limitation-of-liability':'T19 T20','changes-to-these-terms':'T21','contact':'T1 T11 T12 T13 T20'}}
changes=[]
for old in inventory['policy_claim_matrix']:
    key='privacy' if 'privacy' in old['document_id'] else 'terms'
    sections=oldmap[key].get(old['section'],'').split()
    if not sections:
        sections=sorted({b['section'] for b in blocks if b['document']==key and set(b['flowIds']) & set(old['processing_flow_ids'])},key=lambda s:int(s[1:]))
    if not sections: sections=['P1','P14'] if key=='privacy' else ['T1','T21']
    changes.append(dict(oldClaimId=old['id'],oldDocument=old['document_id'],oldSection=old['section'],oldText=old['text'],
      reconDisposition=old['status'],reconActualPractice=old['actual_practice'],newSections=sections,
      mappingMethod='Named old section' if old['section'] in oldmap[key] else 'Flow-based mapping for extraction without section metadata; retain original text for review',
      newParagraphIds=[b['id'] for b in blocks if b['document']==key and b['section'] in sections],oldEvidenceIds=old['evidence_ids']))
assert len(changes)==127
save('old-to-new-claims.json',changes)
lines=['# Old-to-new change map','','All 127 reconciled source/observed claims are individually carried in `old-to-new-claims.json`, including their original text, actual-practice finding and new paragraph IDs. Duplicate source/observed claims stay separate; no assertion that the source wording was deployed.','','| Earlier section | Proposed sections |','|---|---|']
for key,items in oldmap.items():
    for section,new in items.items(): lines.append(f'| {key}: {section} | {new} |')
lines+=['','Material changes include actual AI workflows/inferences and provider conditions; internally linked personas; owner/staff separation; publication/audience/file differences; actual learning and deletion limits; pre-account/DOB handling; 22 browser-storage families; nonuser rights and safety intake; a bounded proposed content license; fuller community standards; proportionate enforcement/review; copyright and intimate-image processes; continuity/backer decisions; reviewed liability/disputes; and actual shown-version assent requirements.','',
'Completion T19 recommends no fixed consumer cap and a limited greater-of-$100-or-12-months-payments cap for wholly business use, subject to nonwaivable protections. The earlier blanket cap and prior no-fixed-cap draft are both compared in the completion owner-decisions report. T6 applies the narrow purpose/audience license and administrative handover decision; T9 applies the owner-confirmed MVP explicit-content restriction. These candidates are not activated on canonical routes.']
(OUT/'old-to-new.md').write_text('\n'.join(lines)+'\n')

storage=[]
for b in inventory['browser_storage']:
    bid=b['id']
    if bid in ['BS-session','BS-xsrf','BS-priv']:
        classification='Security/session candidate for necessary-purpose treatment; verify actual attributes, market and ancillary use.'
    elif bid in ['BS-impression','BS-mainsearch','BS-tracker','BS-versesearch','BS-likes']:
        classification='Activity/search/personalization purpose; assess consent, exception/objection and server linkage individually. Not blanket necessary.'
    elif bid in ['BS-registersession','BS-registerlocal','BS-oauthsession','BS-oauthlocal','BS-oauthintent']:
        classification='Register/OAuth completion drafts now remain in tab memory; legacy session/local draft keys are removed without migrating secrets. OAuth redirect intent has a separate purpose/expiry. Useful does not establish a legal exception.'
    else:
        classification='Requested interface/preference or resume state candidate; verify specific user request, duration and any secondary tracking purpose.'
    storage.append({**b,'proposedClassification':classification,'legalClassificationState':'Unresolved; cannot yet support the proposed claim','ownerDecision':'OWNER-2026-09-06; purpose/applicability review remains separate','privacySection':'P9'})
save('browser-storage-review.json',storage)
save('retention-review.json',[{**r,'publicationState':'Historical recon interval preserved. Completion scheduler covers named auth/session/AI rows; other jobs and separately held copies have distinct verification. See completion release plan.','ownerDecision':'OWNER-2026-09-06; see completion release-plan retention table','privacySection':'P10'} for r in inventory['retention_rules']])
save('recipient-review.json',[{**r,'contractConfirmation':'Unresolved; cannot yet support the proposed claim','requiredMetadata':['actual contracting entity/service','enabled feature and environment','data/purpose','legal role','countries/subprocessors','DPA/transfer safeguards','training/retention/deletion configuration','source rights where relevant','accountable reviewer and date'],'ownerDecision':'OWNER-2026-09-06; actual contracts/configuration require release evidence','privacySection':'P8'} for r in inventory['recipients']])

findings=[{**f,'draftParagraphIds':[b['id'] for b in blocks if f['id'] in b['findingIds']]} for f in completion_findings]
save('finding-coverage.json',findings)
save('coverage-verification.json',dict(flows=len(coverage),oldClaims=len(changes),paragraphs=len(blocks),sentences=len(sentences),findings=len(findings),browserFamilies=len(storage),retentionRules=len(inventory['retention_rules']),recipients=len(inventory['recipients']),unresolvedFields=len(fields),
    inventorySha256=hashlib.sha256(INV.read_bytes()).hexdigest(),statesUsed=sorted({b['state'] for b in blocks}),
    conclusion='Structural coverage complete. This check proves linkage/completeness, not legal correctness, deployment or operational closure.'))
print('Mapped',len(coverage),'flows,',len(changes),'old claims,',len(sentences),'sentences,',len(findings),'findings and',len(fields),'unresolved fields.')
