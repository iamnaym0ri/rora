from fullflow import *
def nextcommand(query,id):
 tap(label('Close Command Panel'));fullcommand(query,id)
nextcommand('new work','showcase:new-work');fullcapture('full-showcase-new-work')
fullcheck('real new work composer reached without automatic keyboard',"return !!document.querySelector('[aria-label=\"Publish work\"]')&&visualViewport.height===innerHeight;")
tap(label('Close editor and keep draft'));fullcapture('full-showcase-new-work-return')
fullcheck('new work close returns panel',"return !!document.querySelector('[data-role=command-panel-input]');")
nextcommand('series','showcase:open-sets');fullcapture('full-showcase-series')
fullcheck('series frame has panel Back label',"return !!document.querySelector('.sw-phone-chrome [aria-label=\"Back to Command Panel\"]');")
tap(selector('.sw-phone-chrome [aria-label="Back to Command Panel"]'));fullcapture('full-showcase-series-return')
fullcheck('series Back returns panel',"return !!document.querySelector('[data-role=command-panel-input]');")
nextcommand('works','showcase:open-works');fullcapture('full-showcase-works')
fullcheck('works frame has panel Back label',"return !!document.querySelector('.sw-phone-chrome [aria-label=\"Back to Command Panel\"]');")
brief()
