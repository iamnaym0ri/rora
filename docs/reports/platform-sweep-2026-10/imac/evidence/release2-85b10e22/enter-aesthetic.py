from phone import *
assert read('return location.pathname;')=='/main/verses'
tap("document.querySelector('[aria-label=\"Open details for Aesthetic Verse\"]').closest('article').querySelector('.main-verses-mobile-enter')")
print(json.dumps(inspect()))
