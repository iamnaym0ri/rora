from flow import *
scene('family=cp0607&page=about&tier=member&recipe=reader');snap('retry-about-reader-member')
assert read("return document.body.innerText.includes('Comment on Reader works');")
scene('family=cp05');snap('retry-resource-normal');brief()
