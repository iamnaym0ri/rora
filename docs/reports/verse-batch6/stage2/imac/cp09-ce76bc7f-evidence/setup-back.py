from flow import *
tap(label('Back'));snap('r1-back-to-setup')
check('Back returns Setup step',"return !!document.querySelector('[aria-label=\"Refresh setup\"]')&&document.body.innerText.includes('Add first reference');")
receipts('r1-back-to-setup')
