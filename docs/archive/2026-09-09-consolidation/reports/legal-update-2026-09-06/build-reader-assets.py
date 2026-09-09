"""Generate immutable captured notices and development-only proposed text."""
from pathlib import Path
import hashlib, html, json, re

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent
FRONT = ROOT/'rora-frontend/src/pages/legal'
RECON = ROOT/'docs/reports/privacy-tos-recon-2026-09-06'
archive = []
for key, file, date in [('terms', 'TermsOfService.jsx', '2026-03-12'), ('privacy', 'PrivacyPolicy.jsx', '2026-09-05')]:
    source = (OUT/'baseline/rora-frontend/src/pages'/file).read_text()
    sections=[]
    for sid,title,body in re.findall(r'id: "([^"]+)",\s*title: "([^"]+)",\s*body: \(<>(.*?)</>\)',source,re.S):
        paragraphs=[]
        for p in re.findall(r'<(?:p|li)>(.*?)</(?:p|li)>',body,re.S):
            paragraphs.append(re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]*>','',p))).strip())
        sections.append(dict(id=sid,title=title,paragraphs=paragraphs))
    assert len(sections)==(14 if key=='terms' else 12)
    archive.append(dict(id=f'{key}-{date}-source',title='Terms of Service' if key=='terms' else 'Privacy Policy',
        label=f'{key.title()} — source snapshot dated {date}',declaredDate=date,
        provenance='Working-tree text captured September 6, 2026. This snapshot does not establish publication or individual acceptance.',
        sha256=hashlib.sha256(source.encode()).hexdigest(),source=f'baseline/rora-frontend/src/pages/{file}',sections=sections))
    raw=(RECON/f'production-{key}.txt').read_text()
    chunks=re.split(r'^\d+\. (.+)\n',raw,flags=re.M)
    sections=[dict(id=f'archive-{i//2+1}',title=chunks[i],paragraphs=[p.strip() for p in chunks[i+1].split('\n\n') if p.strip()]) for i in range(1,len(chunks),2)]
    assert len(sections)==(14 if key=='terms' else 12)
    archive.append(dict(id=f'{key}-2026-03-12-observed',title='Terms of Service' if key=='terms' else 'Privacy Policy',
        label=f'{key.title()} — observed notice dated 2026-03-12',declaredDate='2026-03-12',
        provenance='Public page text observed September 6, 2026 during recon. It identifies an observed page, not a complete publication interval or proof of individual acceptance.',
        sha256=hashlib.sha256(raw.encode()).hexdigest(),source=f'../privacy-tos-recon-2026-09-06/production-{key}.txt',sections=sections))
(FRONT/'archive').mkdir(exist_ok=True)
(FRONT/'archive/notices.json').write_text(json.dumps(archive,indent=2,ensure_ascii=False)+'\n')
(FRONT/'review').mkdir(exist_ok=True)
drafts={k:json.loads((OUT/f'drafts/{k}.json').read_text()) for k in ['privacy','terms']}
(FRONT/'review/drafts.json').write_text(json.dumps(drafts,indent=2,ensure_ascii=False)+'\n')
(OUT/'baseline/archive-manifest.json').write_text(json.dumps([{k:v for k,v in d.items() if k!='sections'} for d in archive],indent=2)+'\n')
print('Generated four provenance-labelled archives and two development-only drafts.')
