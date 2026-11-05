from phone import *
tap(text('Settings'));tap(text('Account Lifecycle'));tap(text('Delete account'))
assert read("return document.querySelector('[role=dialog] h3')?.textContent;")=='Schedule account deletion?'
print('Final confirmation dialog open; no submission')
