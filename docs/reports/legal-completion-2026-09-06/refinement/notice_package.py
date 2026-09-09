"""Static upcoming-policy notice; no application bundle, tracking or assent."""
from pathlib import Path
import hashlib, html, json, re

def write_notice_package(root, release, catalog, effective_date=None):
    evidence=root/'docs/reports/legal-release-execution-2026-09-07'
    approval=json.loads((evidence/'owner-approval-2026-09-08.json').read_text())
    notice=json.loads((evidence/'changes-notice.json').read_text())
    assert catalog['current']==notice['documents']
    for kind,identity in catalog['current'].items():
        doc=catalog['documents'][identity]
        assert hashlib.sha256(doc['contentText'].encode()).hexdigest()==doc['sha256']==notice['documentHashes'][kind]
    out=release/'notice-package';out.mkdir(exist_ok=True)
    escape=html.escape
    css='''html{color-scheme:dark;scroll-padding-top:8rem}*{box-sizing:border-box}body{margin:0;background:#000;color:#fff;font:16px/1.65 system-ui,sans-serif}header{position:sticky;top:0;background:#000;border-bottom:1px solid #444;padding:1rem 4vw;z-index:2}nav{display:flex;gap:clamp(.45rem,2vw,1rem);justify-content:center;flex-wrap:nowrap;white-space:nowrap}a{color:#fff;text-underline-offset:3px}a:focus-visible{outline:2px solid #fff;outline-offset:4px}main{max-width:90rem;margin:auto;padding:2rem 4vw}h1{font-size:clamp(1.6rem,4vw,2.5rem);line-height:1.2}.meta{overflow-wrap:anywhere;font-size:.85rem}section{padding:1rem 0;border-top:1px solid #444}.layout{display:grid;grid-template-columns:minmax(12rem,21rem) minmax(0,1fr);gap:3rem}.rail a{display:block;padding:.35rem 0}.prose{min-width:0}.skip{position:absolute;left:-9999px}.skip:focus{left:1rem;top:1rem;background:#000;z-index:3}footer{padding:2rem 4vw;border-top:1px solid #444;font-size:clamp(.65rem,2.5vw,.85rem)}footer p{overflow-wrap:anywhere}@media(max-width:900px){.layout{display:block}.rail{margin-bottom:2rem}header{padding:.75rem 4vw}nav{font-size:clamp(.7rem,2.7vw,.85rem)}}'''
    nav='<nav aria-label="Legal information"><a href="index.html">Changes</a><a href="terms.html">Terms</a><a href="privacy.html">Privacy</a><a href="/contact">Contact</a></nav>'
    def page(title,body):
        return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>'+escape(title)+' · Rora</title><link rel="stylesheet" href="notice.css"></head><body><a class="skip" href="#main">Skip to document</a><header>'+nav+'</header><main id="main">'+body+'</main><footer><nav aria-label="Current policies"><a href="/terms">Current Terms</a><a href="/privacy">Current Privacy</a><a href="/legal/history">History</a><a href="/">Rora</a></nav><p>© 2026 rorasocial · <a href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com</a></p></footer></body></html>\n'
    def document(title,sections,metadata):
        rail='<aside class="rail" aria-label="Document sections">'+''.join('<a href="#'+escape(s['id'],quote=True)+'">'+escape(s['title'])+'</a>' for s in sections)+'</aside>'
        prose=''.join('<section id="'+escape(s['id'],quote=True)+'"><h2>'+escape(s['title'])+'</h2>'+''.join('<p>'+escape(p)+'</p>' for p in s['paragraphs'])+'</section>' for s in sections)
        return page(title,'<h1>'+escape(title)+'</h1><p class="meta">'+escape(metadata)+'</p><div class="layout">'+rail+'<div class="prose">'+prose+'</div></div>')
    date_label=effective_date or 'not yet announced'
    for kind,identity in catalog['current'].items():
        doc=catalog['documents'][identity]
        wording='Owner-approved upcoming wording.' if doc['sha256']==approval['documentHashes'][kind] else 'Updated draft; the previous wording approval does not cover this revision.'
        metadata=f"{wording} Effective date: {date_label}. These documents are not activated by reading this page; current Terms remain selected until the announced change. Version {doc['version']}. Document {identity}. SHA-256 {doc['sha256']}."
        (out/f'{kind}.html').write_text(document(doc['content']['title'],doc['content']['sections'],metadata))
    body='<h1>'+escape(notice['subject'])+'</h1><p><strong>Upcoming changes. Effective date: '+escape(date_label)+'.</strong> Reading this notice does not record agreement.</p>'+''.join('<p>'+escape(p)+'</p>' for p in notice['paragraphs'])
    (out/'index.html').write_text(page(notice['subject'],body));(out/'notice.css').write_text(css+'\n')
    (out/'_headers').write_text('/*\n  Cache-Control: no-store\n  Content-Security-Policy: default-src \'none\'; style-src \'self\'; base-uri \'none\'; form-action \'none\'; frame-ancestors \'none\'\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n')
    metadata={'schema':1,'purpose':'Owner-authorized preparation; updated draft notice only, no runtime/assent/data-collection code','documents':catalog['current'],'documentHashes':notice['documentHashes'],'previousApprovalDate':approval['approvalDate'],'wordingStatus':notice['wordingStatus'],'effectiveDate':effective_date,'publicationAuthorized':False,'publishedAt':None,'deliveryReceipts':[],'hostingNote':'Apply the included headers in the actual host configuration; _headers is not automatically interpreted by every host. Current Terms/Privacy/app routes remain separate.','files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(out.iterdir()) if p.is_file() and p.name!='manifest.json'}}
    (out/'manifest.json').write_text(json.dumps(metadata,indent=2)+'\n')
    return metadata
