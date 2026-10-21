from pathlib import Path
import html
E=Path(__file__).resolve().parent
sections={
'Native iPhone: distinct homes and two configured Verses':[f'{layout}-{scheme}-floor-100.png' for layout in ['switchboard','stage_forward_rail','community_map'] for scheme in ['foundry','porcelain']],
'Acceptance findings: enlarged composer and light Close glyph':['switchboard-foundry-conversation-200.png','switchboard-porcelain-conversation-200.png','switchboard-porcelain-gif-search-100-keyboard.png','community_map-porcelain-gif-search-shared-input-200.png'],
'Reader Preview correction on iPhone':[f'{version}-{palette}-{scale}-preview.png' for version in ['V1','V2'] for palette in ['night','daylight'] for scale in [100,200]],
'Owner-approved Q12 on iPhone':['Creator-100.png','Creator-200.png'],
'Profile, native iPhone':[f'profile-{palette}-{part}.png' for palette in ['foundry','porcelain'] for part in ['view-100','view-200','identity-100','about-100-field0-keyboard','about-200-field0-keyboard','profile-100-field1-keyboard']],
'Independent isolated profile fixture (desktop WebKit, not phone proof)':['I-profile-foundry-edit.png','I-profile-porcelain-edit.png'],
'Android supplied captures (contact sheets, not new observations)':['android-floor-100-board.jpg','android-conversation-200-board.jpg','android-gif-search-200-keyboard-board.jpg','android-studio-preview-200-board.jpg']}
body=''
for title,names in sections.items():
 figures=''.join('<figure><a href="'+n+'"><img loading="lazy" src="'+n+'"></a><figcaption>'+html.escape(n)+'</figcaption></figure>' for n in names if (E/n).exists())
 if figures:body+='<section><h2>'+html.escape(title)+'</h2><div class="grid">'+figures+'</div></section>'
(E/'review-board.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>445447c0 independent review</title><style>body{font:16px system-ui;background:#eee;color:#161616;margin:24px}h1{max-width:60ch}p{max-width:80ch;line-height:1.5}.grid{display:flex;gap:20px;flex-wrap:wrap;align-items:start}figure{margin:0;width:300px}img{width:100%;height:auto}figcaption{overflow-wrap:anywhere;font:12px monospace;padding:8px 0}section{margin:40px 0}</style><h1>Combined Reader correction and Channel Hub review</h1><p>Exact client445447c0 + iOS native1a00; composition53a5b800. Native iPhone captures use isolated synthetic content and CSS100/200% text sizing, not changed OS settings. Android sheets are derived from the supplied exact-source evidence. Desktop WebKit is separately labeled. This board illustrates the report; it is not owner acceptance.</p>'''+body+'</html>')
