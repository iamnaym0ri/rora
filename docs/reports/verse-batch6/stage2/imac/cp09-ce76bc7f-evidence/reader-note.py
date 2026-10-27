from flow import *
scene('verse=reading-room-0&variant=note-refused')
open_command('edit archive','reader:edit-profile');snap('r3-notes-current')
brief()
tap(selector('textarea[aria-label="Note 2"]'));type_text(' refused fixture');snap('r3-note-typed')
tap(text('Save identity'));snap('r3-note-refused');receipts('r3-note-refused')
check('Note2 named and kept',"return document.body.innerText.includes('Note 2 was not accepted')&&document.body.innerText.includes('No notes were saved')&&document.querySelector('textarea[aria-label=\"Note 2\"]').value.includes('refused fixture');")
