from flow import *
tap(selector('[data-role="resource-row"]'));snap('os-resource-detail');tap(label('Edit resource'));snap('os-resource-editor')
field='[...document.querySelectorAll("label")].find(e=>e.textContent.trim()==="Title")?.querySelector("input")'
tap(field);type_text(' OS');snap('os-resource-field-keyboard');tap(label('Save resource'),False);snap('os-resource-save-keyboard');dismiss()
