from fullflow import *
# Resume actual dirty guard after the retained refusal; no save is replayed.
tap(text('Discard unsaved changes'));time.sleep(.3);fullcapture('full-reader-identity-discard-return')
fullcheck('identity discard returns actual panel',"return !!document.querySelector('[data-role=command-panel-input]')&&!document.querySelector('#rd-identity-title');")
fullscene('night-margins');refusal_fixture()
fullcommand('edit curator','reader:edit-curator');fullcapture('full-reader-curator-open')
tap(selector('#rd-curator-name'));type_text(' IOS');fullcapture('full-reader-curator-typing')
tap(text('Save curator profile'));time.sleep(.3);fullcapture('full-reader-curator-refused');fullrequests('full-reader-curator-refused');brief()
