from flow import *
for variant in ['image-read-failed','image-not-found','image-empty','image-awaiting-review','refused']:
 scene('family=cp05&page=appearance&variant='+variant);snap('s4-'+variant)
 if variant in ['image-read-failed','image-not-found']:
  check(variant+' unknown not empty',"return document.body.innerText.includes('Unavailable')&&!document.body.innerText.includes('Not set');")
  tap(text('Retry'));snap('s4-'+variant+'-retry1')
  if variant=='image-read-failed':tap(text('Retry'));snap('s4-'+variant+'-retry2')
  check(variant+' explicit retry restores current values',"return !document.body.innerText.includes('Unavailable')&&document.body.innerText.includes('Set');")
 receipts('s4-'+variant)
scene('family=cp05&page=lifecycle');brief()
