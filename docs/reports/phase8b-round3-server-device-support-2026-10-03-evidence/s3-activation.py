"""v2 activation for the approved cohort (28,30) on BOTH services, or its rollback.

  python3 s3-activation.py status            # read-only: cohort presence/value on rora + push dispatcher
  python3 s3-activation.py apply             # set RORA_PUSH_V2_COHORT=28,30 on both (Railway redeploys each)
  python3 s3-activation.py rollback          # delete the variable on both (Railway redeploys each)

Never widens the cohort, never touches another variable, never prints any other value.
"""
import sys, json, time
sys.path.insert(0, '.')  # rw.py: Railway GraphQL helper reading ~/.railway/config.json
from rw import gql

PROJ = '694d97d3-76cc-4fac-a1e0-1c376221b722'
ENV = '85b92c97-449a-42ec-9919-0be2d81e43b8'
SERVICES = {'rora': '6c69ae7e-7a42-40a1-9cf7-45936d7e298c', 'push dispatcher': 'd1aadb19-79ef-4302-a31b-efa420cf9b0d'}
NAME, APPROVED = 'RORA_PUSH_V2_COHORT', '28,30'


def cohort(sid):
    d = gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', {'p': PROJ, 'e': ENV, 's': sid})
    if 'errors' in d:
        raise SystemExit(f"variables query failed: {d['errors'][0].get('message')}")
    v = d['data']['variables']
    return v.get(NAME) if NAME in v else None


def latest(sid):
    q = '''query($p:String!,$e:String!,$s:String!){deployments(first:1,input:{projectId:$p,environmentId:$e,serviceId:$s}){edges{node{id status createdAt meta}}}}'''
    n = gql(q, {'p': PROJ, 'e': ENV, 's': sid})['data']['deployments']['edges'][0]['node']
    return {'id': n['id'][:8], 'status': n['status'], 'createdAt': n['createdAt'], 'sha': ((n.get('meta') or {}).get('commitHash') or '')[:12]}


def status():
    for name, sid in SERVICES.items():
        print(json.dumps({'service': name, 'cohort': cohort(sid), 'latest': latest(sid)}))


def mutate(kind):
    for name, sid in SERVICES.items():
        if kind == 'apply':
            q = 'mutation($i:VariableUpsertInput!){variableUpsert(input:$i)}'
            d = gql(q, {'i': {'projectId': PROJ, 'environmentId': ENV, 'serviceId': sid, 'name': NAME, 'value': APPROVED}})
        else:
            q = 'mutation($i:VariableDeleteInput!){variableDelete(input:$i)}'
            d = gql(q, {'i': {'projectId': PROJ, 'environmentId': ENV, 'serviceId': sid, 'name': NAME}})
        print(json.dumps({'service': name, 'action': kind, 'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'ok': 'errors' not in d, 'error': (d.get('errors') or [{}])[0].get('message')}))
    status()


if __name__ == '__main__':
    mode = (sys.argv[1:] or ['status'])[0]
    if mode == 'status':
        status()
    elif mode in ('apply', 'rollback'):
        mutate(mode)
    else:
        raise SystemExit('usage: status | apply | rollback')
