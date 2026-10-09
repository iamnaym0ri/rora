"""Deploy one Railway service at an exact commit and wait for the result (prints no secrets)."""
import json, re, sys, time, urllib.request
SHA = "b4642c052118e47f296f9373b494e0deb673d1ae"
E = "85b92c97-449a-42ec-9919-0be2d81e43b8"
SERVICES = {"rora": "6c69ae7e-7a42-40a1-9cf7-45936d7e298c", "push dispatcher": "d1aadb19-79ef-4302-a31b-efa420cf9b0d"}
tok = re.search(r'^BUILD_RAILWAY_TOKEN=(.+)$', open('/home/iamnaym0ri/projects/rora/backend-logic/.env').read(), re.M).group(1).strip().strip('"\'')
def q(query, variables=None):
    req = urllib.request.Request('https://backboard.railway.com/graphql/v2', data=json.dumps({'query': query, 'variables': variables or {}}).encode(),
        headers={'Authorization': f'Bearer {tok}', 'Content-Type': 'application/json', 'User-Agent': 'rora-release/1.0'})
    body = json.load(urllib.request.urlopen(req, timeout=60))
    if body.get('errors'): raise SystemExit(f"GraphQL error: {body['errors'][0].get('message')}")
    return body['data']
name = sys.argv[1]; sid = SERVICES[name]
dep_id = q('mutation($s:String!,$e:String!,$c:String!){ serviceInstanceDeployV2(serviceId:$s, environmentId:$e, commitSha:$c) }', {'s': sid, 'e': E, 'c': SHA})['serviceInstanceDeployV2']
print(f"{time.strftime('%H:%M:%SZ', time.gmtime())} {name}: deployment {dep_id} created at {SHA[:10]}", flush=True)
last = None; t0 = time.time()
while time.time() - t0 < 1500:
    d = q('query($id:String!){ deployment(id:$id){ id status meta } }', {'id': dep_id})['deployment']
    if d['status'] != last:
        print(f"{time.strftime('%H:%M:%SZ', time.gmtime())} {name}: {d['status']} (commit {((d.get('meta') or {}).get('commitHash') or '')[:10]}, +{int(time.time()-t0)} s)", flush=True); last = d['status']
    if d['status'] in ('SUCCESS', 'SLEEPING', 'FAILED', 'CRASHED', 'REMOVED', 'SKIPPED'):
        break
    time.sleep(10)
print(json.dumps({"service": name, "deploymentId": dep_id, "status": last, "seconds": int(time.time()-t0)}))
sys.exit(0 if last in ('SUCCESS', 'SLEEPING') else 1)
