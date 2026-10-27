from flow import *
check('original OS size restored in app',"return getComputedStyle(document.documentElement).webkitTextSizeAdjust==='100%';")
check('channel creation no autofocus',"return !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&visualViewport.height===innerHeight;")
tap(selector('input[aria-label="Name"]'));type_text('iPhone channel');snap('h1-create-keyboard')
tap(text('Save'),False);snap('h1-create-save-above-keyboard');tap(text('Save'));snap('h1-created');receipts('h1-created');brief()
