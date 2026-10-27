from flow import *
pre=read("return window.__CP09_FULL__.data.variants.find(v=>v.id===9700||v.slug==='gallery-homerail-whitecube-owner-v2').responses['/verses/enter/gallery-homerail-whitecube-owner-v2'].data.subAcc;");(E/'s5-persona-before.json').write_text(json.dumps(pre,indent=2))
tap(text('Leave White Cube homeRail V2'));snap('s5-leave-receipt');receipts('s5-leave-receipt');tap(text('Return to your Verses'));snap('s5-main');receipts('s5-main');brief()
