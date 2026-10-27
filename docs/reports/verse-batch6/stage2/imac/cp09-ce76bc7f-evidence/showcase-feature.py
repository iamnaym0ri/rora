from flow import *
tap(text('Feature work'));snap('s2-featured');receipts('s2-featured');check('one featured previous demoted',"const r=window.__CP09_FULL__.requests.find(r=>r.path.endsWith('/8102/feature'));return r?.response.demotedIds.includes(8101)&&r.response.work.showcase.featured;")
tap(label('Manage work'));tap(text('Edit work'));tap(selector('#sw-compose-series'));type_text(' iPhone');snap('s2-series-keyboard');tap(label('Save changes'),False);snap('s2-save-reachable');tap(label('Save changes'));snap('s2-series-saved');receipts('s2-series-saved');brief()
