"""Crop a 2000x1125 DoorDash listing photo so DoorDash's logo (bottom right) is gone.

Keeps 86% of the frame, still 16:9, centred across and ending at 92% of the
height, just above the logo. The dish ends up a little larger in the frame.

    python3 scripts/crop-photo.py src/assets/photos/name.jpg [more.jpg ...]
"""
import sys
from PIL import Image

for path in sys.argv[1:]:
    im = Image.open(path)
    W, H = im.size
    w, h = round(W * 0.86), round(H * 0.86)
    bottom = round(H * 0.92)
    left = (W - w) // 2
    im.crop((left, bottom - h, left + w, bottom)).save(path, quality=90, progressive=True, optimize=True)
    print(f'{path}: {W}x{H} -> {w}x{h}')
