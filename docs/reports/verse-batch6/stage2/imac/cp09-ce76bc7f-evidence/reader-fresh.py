from flow import *
enter('Daylight Rooms');snap('r2-r4-fresh-runtime')
open_command('feature','reader:feature-work');tap(text('A place for thought 2'));tap(label('Work options'));snap('r4-fresh-feature-visible');receipts('r2-r4-fresh')
check('fresh work remains featured',"return !![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Remove from Featured');")
