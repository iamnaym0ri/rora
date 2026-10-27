from flow import *
scene('verse=reading-room-0&variant=curator-refused')
open_command('edit curator','reader:edit-curator');snap('curator-open')
tap(selector('#rd-curator-name'));type_text(' IOS');snap('curator-typing')
tap(text('Save curator profile'));time.sleep(.3);snap('curator-mixed-result');receipts('curator-mixed-result')
brief()
