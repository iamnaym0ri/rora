from phone import *
assert read("return location.pathname==='/settings'&&!document.querySelector('[role=dialog]')&&!document.querySelector('#ps-phone-fixture');")
shot('21-settings-before-edge');before=inspect();assert any(b['label']=='Back to settings' for b in before['buttons'])
log({'ordinarySettingsEdge':run(I,'swipe','3','300','290','300','--ms','450')})
time.sleep(.4);after=inspect();shot('22-settings-after-edge');assert any(b['label']=='Back to Main' for b in after['buttons']);assert after['outer']==0
(E/'edge-page.json').write_text(json.dumps({'before':before,'after':after},indent=2)+'\n');print(json.dumps(after))
