from flow import *
print(json.dumps(read("return {body:document.querySelector('.v-command-panel-content')?.innerText,buttons:[...document.querySelectorAll('.v-command-panel-root button, .v-command-panel-content button')].map(e=>({text:e.innerText,label:e.getAttribute('aria-label')}))};")),flush=True)
