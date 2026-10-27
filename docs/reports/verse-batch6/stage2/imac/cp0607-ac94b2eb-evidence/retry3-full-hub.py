from fullflow import *
fullcheck('curator error and typed draft retained',"return document.body.innerText.includes('Neither change could be confirmed.')&&document.querySelector('#rd-curator-name').value.endsWith(' IOS');")
tap(text('Cancel'));fullcapture('full-reader-curator-dirty-guard');tap(text('Discard unsaved changes'));fullcapture('full-reader-curator-return')
fullcheck('curator actual editor returns panel',"return !!document.querySelector('[data-role=command-panel-input]')&&!document.querySelector('#rd-curator-name');")
fullscene('foundry-switchboard');log({'fullHostHubMemorySetup':read((E/'retry3-hub-adapter.js').read_text())})
scale(200);tap(label('Open Verse menu'));tap(selector('button[data-section="recipe"]'));fullcapture('full-hub-list-200');brief()
