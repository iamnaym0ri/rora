from fullflow import *
fullcapture('full-showcase-statement-resume')
fullcheck('composer uses generic nested Back by source; editor present',"return !!document.querySelector('#sw-wall-statement')&&!!document.querySelector('[aria-label=Back]');")
tap(selector('#sw-wall-statement'));type_text(' IOS');fullcapture('full-showcase-statement-typing')
tap(label('Save statement'));time.sleep(.2);fullcapture('full-showcase-statement-refused');fullrequests('full-showcase-statement-refused')
fullcheck('statement refusal retains editable draft no uncertain retry',"const e=document.querySelector('#sw-wall-statement');return e.value.includes('IOS')&&!e.disabled&&!!document.querySelector('[aria-label=\"Save statement\"]')&&!document.querySelector('[aria-label=\"Check and retry statement\"]');")
tap(label('Close statement and keep draft'));fullcapture('full-showcase-statement-return')
fullcheck('statement close returns real panel',"return !!document.querySelector('[data-role=command-panel-input]')&&!document.querySelector('#sw-wall-statement');")
brief()
