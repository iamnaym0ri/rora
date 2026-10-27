from flow import *
scene('verse=gallery-homerail-whitecube-owner-v2')
open_command('statement','showcase:edit-statement');snap('s1-current-statement')
tap(selector('#sw-wall-statement'));type_text(' iPhone checked.');snap('s1-statement-keyboard')
tap(label('Save statement'));snap('s1-statement-saved');receipts('s1-statement-saved')
command('statement','showcase:edit-statement');snap('s1-statement-reopen');check('statement retained on reopen',"return document.querySelector('#sw-wall-statement').value.includes('iPhone checked.');")
tap(label('Close statement and keep draft'));snap('s1-back-panel')
command('works','showcase:open-works');snap('s2-works');brief()
