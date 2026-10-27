from flow import *
scene('verse=reading-room-0')
open_command('edit archive','reader:edit-profile');snap('r2-current-values')
fill('#rd-identity-title','Daylight Rooms iPhone');fill('#rd-identity-desc','Isolated iPhone saved description.');snap('r2-identity-keyboard')
tap(text('Save identity'));snap('r2-save-result');receipts('r2-save-result')
brief()
