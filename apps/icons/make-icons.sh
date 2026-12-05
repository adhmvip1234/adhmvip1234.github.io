#!/bin/sh
# Swap the site icon: replace site-icon-1024.png and site-icon-maskable-1024.png here, then run this.
cd "$(dirname "$0")" && python3 - <<'PY'
from PIL import Image
a=Image.open('site-icon-1024.png').convert('RGBA'); m=Image.open('site-icon-maskable-1024.png').convert('RGBA')
for s in (192,512): a.resize((s,s),Image.LANCZOS).save(f'icon-{s}.png',optimize=True)
for s in (192,512): m.resize((s,s),Image.LANCZOS).save(f'icon-maskable-{s}.png',optimize=True)
a.resize((180,180),Image.LANCZOS).save('apple-touch-icon.png',optimize=True)
a.resize((32,32),Image.LANCZOS).save('favicon-32.png',optimize=True)
PY
