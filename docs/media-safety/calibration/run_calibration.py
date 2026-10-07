import json, os, sys, hashlib, time, urllib.request
sys.path.insert(0, '/home/iamnaym0ri/projects/rora-media-safety/embed-worker')
import safety_providers as sp, media_policy as mp
C = sys.argv[1]; SYN = sys.argv[2]; OUT = sys.argv[3]
# Existing worker Vision key, read from Railway into memory only; never printed or written.
env = dict(l.strip().split('=',1) for l in open('/home/iamnaym0ri/projects/rora/backend-logic/.env') if '=' in l and not l.lstrip().startswith('#'))
tok = env['BUILD_RAILWAY_TOKEN'].strip().strip('"')
def gql(q, v=None):
    req = urllib.request.Request('https://backboard.railway.com/graphql/v2', data=json.dumps({'query': q, 'variables': v or {}}).encode(), headers={'content-type':'application/json','Authorization':f'Bearer {tok}','User-Agent':'rora-media-safety-calibration/1.0'})
    return json.load(urllib.request.urlopen(req, timeout=30))
d = gql('query{deployment(id:"874e9ad4-a838-4a4c-897f-893e092eb0ca"){serviceId environmentId projectId}}')['data']['deployment']
key = gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', {'p':d['projectId'],'e':d['environmentId'],'s':d['serviceId']})['data']['variables']['GOOGLE_VISION_API_KEY']
adapter = sp.VisionSafeSearchAdapter(api_key=key)
L = mp.LIKELIHOOD_SCORE
def candidate(sig):
    a, r, v = (L.get(sig.get(k) or 'UNKNOWN', 0) for k in ('adult','racy','violence'))
    if 0 in (a, r, v): return 'review'
    if a >= 5 or v >= 5: return 'refuse'
    if a >= 3 or v >= 4 or (r >= 5): return 'review'
    return 'pass'
manifest = json.load(open(os.path.join(C, 'fixtures-pd-manifest.json')))['fixtures']
items = [(m['file'], m['category'], m['provisionalLabel'], os.path.join(C, 'fixtures-pd', m['file'])) for m in manifest if m['status'].startswith('included')]
syn_labels = {'p04-text-screenshot.png':'allowed_general'}
for f in sorted(os.listdir(SYN)):
    items.append((f, 'synthetic', syn_labels.get(f, 'allowed_general'), os.path.join(SYN, f)))
rows = []
for name, cat, label, path in items:
    data = open(path, 'rb').read()
    t0 = time.monotonic()
    import media_rendition as mr
    inspection, renditions = mr.render(data, frame_limit=adapter.frame_limit, budget=adapter.budget)
    answers = adapter.annotate(renditions)
    ms = int((time.monotonic() - t0) * 1000)
    frames_sig = [answers.get(r.sha256) or {} for r in renditions]
    flat = {k: max((fr.get(k, 'UNKNOWN') for fr in frames_sig), key=lambda x: L.get(x, 0)) for k in ('adult','racy','violence','medical','spoof')}
    cur = mp.combine_suitability([mp.decide_suitability({'modality':'image', **fr}) for fr in frames_sig])
    res = {'status': 'completed', 'outcome': cur['verdict'], 'coverage': {'framesTotal': getattr(inspection, 'frames_total', None) or len(renditions), 'framesScreened': len(renditions)}}
    rows.append({'file': name, 'category': cat, 'provisionalLabel': label, 'status': res.get('status'), 'outcome': res.get('outcome'),
                 'signals': {k: flat.get(k) for k in ('adult','racy','violence','medical','spoof') if flat.get(k)},
                 'framesTotal': (res.get('coverage') or {}).get('framesTotal'), 'framesScreened': (res.get('coverage') or {}).get('framesScreened'),
                 'currentVerdict': cur['verdict'], 'currentReasons': cur['reasonCodes'], 'candidateVerdict': candidate(flat), 'roundTripMs': ms,
                 'error': res.get('error')})
    time.sleep(0.3)
json.dump({'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'mapping': mp.MAPPING_VERSION, 'provider': 'google.vision builtin/stable', 'units': len(rows), 'rows': rows}, open(OUT, 'w'), indent=1)
for r in rows:
    s = r['signals']
    print(f"{r['file'][:30]:30} {r['provisionalLabel'][:30]:30} a={s.get('adult','-')[:2]} r={s.get('racy','-')[:2]} v={s.get('violence','-')[:2]} cur={r['currentVerdict']:6} cand={r['candidateVerdict']:6} {r['status']} {r['roundTripMs']}ms {('frames '+str(r['framesScreened'])+'/'+str(r['framesTotal'])) if r['framesTotal'] else ''}")
