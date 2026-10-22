from pathlib import Path
import html,json,hashlib
E=Path(__file__).resolve().parent
pairs=[('Porcelain profile,200%','F-profile-porcelain-read-200.png','F-profile-porcelain-read-200.png'),('Foundry profile,200%','F-profile-foundry-read-200.png','F-profile-foundry-read-200.png'),('White Cube Cabinet edit,200%','F-showcase-whiteCube-edit-200-keyboard.png','F-showcase-whiteCube-edit-200-keyboard.png'),('Moss Atelier work field,200%','F-showcase-mossAtelier-sw-compose-statement-200-keyboard.png','F-showcase-mossAtelier-sw-compose-statement-200-keyboard.png'),('Menu Setup,200%','F-menu-whiteCube-setup-200.png','F-setup-whiteCube-setup-200.png'),('Menu Members','F-menu-mossAtelier-members-100.png','F-menu-mossAtelier-members-100.png'),('Corrected unbound held media,200%','F-unbound-whiteCube-held-200.png','F-legacy-whiteCube-held-200.png'),('Corrected unbound Moss,200%','F-unbound-mossAtelier-home-200.png','F-legacy-mossAtelier-home-200.png')]
parts=['<!doctype html><meta charset="utf-8"><title>B6 final candidate delta review</title><style>body{font:16px system-ui;background:#eff0f2;color:#16181a;margin:24px}section{margin:32px 0}.pair{display:flex;gap:20px;flex-wrap:wrap}figure{margin:0;width:min(43vw,360px)}img{width:100%;height:auto;border:1px solid #666}code{overflow-wrap:anywhere}p{max-width:90ch}</style><h1>Final candidate: changed surfaces</h1><p>Exact client1a41e696, iPhone compositionb55c637f + native1a00. Android originals are copied unchanged. Native inputs and screenshots; isolated fixture data. CSS200% is not an OS setting. Unchanged layout/Studio/Main passes carry from#718/#702. No owner implementation acceptance or release delivery.</p>']
rows=[]
for title,ios,android in pairs:
 parts.append('<section><h2>'+html.escape(title)+'</h2><div class="pair">')
 for label,folder,name in [('iPhone11','phone',ios),('GalaxyA16','android-selected',android)]:
  p=E/folder/name;assert p.exists(),p
  parts.append('<figure><figcaption>'+label+'</figcaption><img loading="lazy" src="'+folder+'/'+name+'"></figure>');rows.append({'path':folder+'/'+name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
 parts.append('</div></section>')
parts.append('<p>Native live Aesthetic/legacy evidence and all limitations are in the linked <a href="../../client-review-1a41e696.md">review report</a>. Real account screenshots remain private.</p>')
(E/'review-board.html').write_text(''.join(parts));(E/'board-manifest.json').write_text(json.dumps(rows,indent=2))
