from flow import *
tap(label('Back to Command Panel'));page('recipe');tap(selector('[data-command-id="showcase:edit-statement"]'));snap('s1-statement-reopen');check('statement retained on reopen',"return document.querySelector('#sw-wall-statement').value.includes('iPhone checked.');")
tap(label('Close statement and keep draft'));snap('s1-back-panel');tap(selector('[data-command-id="showcase:open-works"]'));snap('s2-works');brief()
