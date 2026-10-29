from phone import *
tap(label('Back to Command Panel'))
tap(selector('input[placeholder="Search commands"]'))
assert read('return document.activeElement?.placeholder==="Search commands"&&document.activeElement.value.length===0;')
run(I,'screenshot',str(A/'private/cp-search-before-type.png'));run(I,'type','statement')
for _ in range(10):
 if read('return document.activeElement?.value==="statement";'):break
 time.sleep(.2)
v=read((A/'private/cp-safe.js').read_text());(E/'cp-search-results.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
