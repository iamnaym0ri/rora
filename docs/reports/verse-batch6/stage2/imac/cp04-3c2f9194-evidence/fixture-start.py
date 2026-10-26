from cp04flow import *
assert read("return location.origin==='capacitor://b6-reader-fixture.local' && !!window.__CP04_FIXTURE__;")
snapshot('fixture-roster')
print(json.dumps(read("return {fixture:!!window.__CP04_FIXTURE__,origin:location.origin,requests:window.__CP04_FIXTURE__.requests,roleNames:window.__CP04_FIXTURE__.data.roles.map(r=>r.label)};")))
