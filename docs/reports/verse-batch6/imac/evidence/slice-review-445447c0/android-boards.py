from PIL import Image,ImageDraw
from pathlib import Path
P=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-d-445447/docs/reports/verse-batch6/android/evidence/unit-d-complete');E=Path(__file__).resolve().parent
for state in ['floor-100','floor-200','conversation-200','gif-search-200-keyboard','studio-preview-200','access-200']:
 out=Image.new('RGB',(1152,1714),'#aaaaaa');draw=ImageDraw.Draw(out)
 for i,(layout,palette) in enumerate((l,p) for p in ['foundry','porcelain'] for l in ['switchboard','stage_forward_rail','community_map']):
  im=Image.open(P/(layout+'-'+palette+'-'+state+'.png')).convert('RGB');im.thumbnail((384,832));x=(i%3)*384;y=(i//3)*857;out.paste(im,(x,y+25));draw.text((x+4,y+5),layout+' / '+palette,fill='black')
 out.save(E/('android-'+state+'-board.jpg'),quality=85)
