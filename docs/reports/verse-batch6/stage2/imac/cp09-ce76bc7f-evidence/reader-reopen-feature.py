from flow import *
tap(selector('[data-command-id="reader:edit-profile"]'));snap('r2-reopen-values')
check('reopen retains saved identity',"return document.querySelector('#rd-identity-title').value==='Daylight Rooms iPhone'&&document.querySelector('#rd-identity-desc').value==='Isolated iPhone saved description.';")
tap(label('Close Edit archive identity'));snap('r2-back-panel')
command('feature','reader:open-works');snap('r4-works');brief()
