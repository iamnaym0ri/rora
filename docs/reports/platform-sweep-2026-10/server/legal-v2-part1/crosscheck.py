# Independent check (Python, separate from the JS builder): re-derive each document from its draft and compare.
import hashlib, json, re, sys
cat = json.load(open('wt/shared/legal/catalog.json', encoding='utf-8'))
rel = json.load(open('wt/shared/legal/release.json', encoding='utf-8'))
base = json.load(open('src/catalog-base.json', encoding='utf-8'))
ok = True
def check(cond, msg):
    global ok
    print(('PASS ' if cond else 'FAIL ') + msg); ok &= bool(cond)
for kind, draft in [('privacy', 'src-1b/draft-privacy-v2.md'), ('terms', 'src-1b/draft-terms-v2.md')]:
    doc = cat['documents'][cat['upcoming'][kind]]
    src = open(draft, encoding='utf-8').read().split('\n')
    secs, cur = [], None
    for line in src[1:]:
        m = re.fullmatch(r'## (.+) \{#([A-Za-z0-9_-]+)\}', line)
        if m: cur = {'id': m.group(2), 'title': m.group(1), 'paragraphs': []}; secs.append(cur); continue
        if cur is None or not line.strip(): continue
        cur['paragraphs'].append(('• ' + line[2:] if line.startswith('- ') else line).replace('**', ''))
    expect = {'title': {'privacy': 'Privacy Policy', 'terms': 'Terms of Service'}[kind], 'sections': secs}
    text = json.dumps(expect, ensure_ascii=False, separators=(',', ':'))
    digest = hashlib.sha256(text.encode('utf-8')).hexdigest()
    check(doc['content'] == expect, f'{kind}: content equals the draft re-derived independently ({len(secs)} sections, {sum(len(s["paragraphs"]) for s in secs)} paragraphs)')
    check(doc['contentText'] == text, f'{kind}: contentText equals Python compact JSON (ensure_ascii=False), i.e. build-legal-catalog.py form')
    check(doc['sha256'] == digest == hashlib.sha256(doc['contentText'].encode()).hexdigest(), f'{kind}: sha256 {digest}')
    check(doc['id'] == f"{kind}:{doc['version']}:{digest[:16]}" == cat['upcoming'][kind], f"{kind}: id {doc['id']} content-addressed and upcoming")
    check(doc['effectiveDate'] == '2026-12-02' == rel['effectiveDate'], f'{kind}: effectiveDate 2026-12-02 (doc and release)')
    check(rel['intendedSelection'][kind] == doc['id'] and rel['documentHashes'][kind] == digest, f'{kind}: release intendedSelection + documentHashes point at it')
    # every visible character of the draft body survives: draft body minus markup == catalog paragraphs joined
    body = [l for l in src[1:] if l.strip() and not l.startswith(('>', '---'))]
    stripped = ''.join(('• ' + l[2:] if l.startswith('- ') else l).replace('**', '') for l in body if not l.startswith('## '))
    check(stripped == ''.join(p for s in doc['content']['sections'] for p in s['paragraphs']), f'{kind}: no character added or lost beyond "- " -> "• " and "**"')
    check(not any(c in doc['contentText'] for c in '“”‘’'), f'{kind}: straight quotes kept (no typographic substitution)')
    bullets = sum(1 for l in body if l.startswith('- ')); marked = sum(1 for s_ in doc['content']['sections'] for p in s_['paragraphs'] if p.startswith('• '))
    check(bullets == marked, f'{kind}: every one of the {bullets} list items is its own paragraph starting with "• " ({marked})')
check(cat['current'] == base['current'], 'current unchanged')
check(all(cat['documents'][k] == v for k, v in base['documents'].items()), f"existing {len(base['documents'])} documents unchanged")
check(set(cat['documents']) - set(base['documents']) == set(cat['upcoming'].values()), 'exactly the two new documents added')
check(cat['interimNotices'] == base['interimNotices'], 'interimNotices unchanged')
check(rel['activationAllowed'] is False, 'activationAllowed false')
sys.exit(0 if ok else 1)
