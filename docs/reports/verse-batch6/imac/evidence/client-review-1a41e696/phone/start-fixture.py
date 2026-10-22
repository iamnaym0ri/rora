from phone import *
assert read('return location.origin;')=='capacitor://b6-reader-fixture.local'
if read('return location.pathname;')!='/main/verses':tap(label('Verses'))
print(json.dumps({'route':read('return location.pathname;')}))
