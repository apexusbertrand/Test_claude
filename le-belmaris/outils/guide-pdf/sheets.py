import pymupdf, sys
from PIL import Image
for f, tag in [('Welcome-guide-Le-Belmaris.pdf', 'en'), ('Welkomstgids-Le-Belmaris.pdf', 'nl'), ('Willkommensmappe-Le-Belmaris.pdf', 'de')]:
    d = pymupdf.open(f); ims = []
    for i, p in enumerate(d):
        fn = f'v_{tag}_{i+1:02d}.png'; p.get_pixmap(dpi=40).save(fn); ims.append(Image.open(fn))
    w, h = ims[0].size; cols = 5; rows = (len(ims) + cols - 1) // cols
    sh = Image.new('RGB', (cols*(w+8)+8, rows*(h+8)+8), (120,120,120))
    for k, im in enumerate(ims): sh.paste(im, (8+(k%cols)*(w+8), 8+(k//cols)*(h+8)))
    sh.save(f'sheet_{tag}.png'); print(tag, d.page_count, sh.size, d.get_toc()[3:7])
