"""Side-by-side strip of selected frames with index labels. usage: strip.py OUT.png W FRAME... (FRAME may be dir:index)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
out, w, items = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
imgs = []
for it in items:
    if ':' in it:
        d, i = it.rsplit(':', 1); f = sorted(Path(d).iterdir())[int(i)]; lab = i
    else:
        f = Path(it); lab = f.stem[-12:]
    im = Image.open(f).convert('RGB'); im = im.resize((w, int(im.height * w / im.width)))
    ImageDraw.Draw(im).rectangle([0, 0, 70, 26], fill=(255, 255, 0)); ImageDraw.Draw(im).text((6, 6), str(lab), fill=(0, 0, 0))
    imgs.append(im)
H = max(i.height for i in imgs); strip = Image.new('RGB', (sum(i.width for i in imgs) + 6 * (len(imgs) - 1), H), (255, 255, 255))
x = 0
for i in imgs: strip.paste(i, (x, 0)); x += i.width + 6
strip.save(out); print(out, strip.size)
