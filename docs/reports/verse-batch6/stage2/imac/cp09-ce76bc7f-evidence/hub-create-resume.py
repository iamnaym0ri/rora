from flow import *
tap(text('Create channel'),False);snap('h1-create-action-above-keyboard');tap(text('Create channel'));snap('h1-created');receipts('h1-created')
check('new channel listed',"return document.body.innerText.includes('iPhone channel');")
scene('verse=foundry-switchboard&variant=journey-proof');tap(label('Open Verse menu'));page('recipe');snap('h2-channel-list');brief()
