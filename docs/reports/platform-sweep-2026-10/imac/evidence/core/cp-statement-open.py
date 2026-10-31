from phone import *
tap('[...document.querySelectorAll("button")].find(e=>e.textContent.includes("Edit wall statement")&&!e.closest("[inert]"))')
v=read((A/'private/cp-safe.js').read_text());(E/'cp-statement-open.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
