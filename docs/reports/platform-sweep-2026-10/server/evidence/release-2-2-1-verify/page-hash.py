# Hash the static paragraphs of each interim section in a served /privacy page, and the catalog's own paragraphs.
import hashlib, html, json, re, sys
cat = json.load(open('catalog.json'))['interimNotices']
out = {}
for f in sys.argv[1:]:
    page = open(f, encoding='utf-8').read()
    for nid, n in cat.items():
        m = re.search(r'<section[^>]*id="%s"[^>]*>(.*?)</section>' % re.escape(nid), page, re.S)
        if not m:
            out[f"{f}:{nid}"] = 'absent'; continue
        paras = [html.unescape(re.sub(r'<[^>]+>', '', p)).strip() for p in re.findall(r'<p[^>]*>(.*?)</p>', m.group(1), re.S)]
        h = hashlib.sha256("\n\n".join(paras).encode()).hexdigest()
        out[f"{f}:{nid}"] = {'paragraphs': len(paras), 'sha256': h, 'matchesCatalog': h == n['sha256']}
for nid, n in cat.items():
    out[f"catalog:{nid}"] = {'recomputed': hashlib.sha256("\n\n".join(n['paragraphs']).encode()).hexdigest() == n['sha256'], 'sha256': n['sha256'], 'appliesTo': n['appliesTo']}
print(json.dumps(out, indent=1))
