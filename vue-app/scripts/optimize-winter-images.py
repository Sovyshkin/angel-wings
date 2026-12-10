"""Create compact winter artwork, retaining original source files. Requires Pillow."""
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parents[1] / 'public/season/winter'
for source in sorted(root.glob('*.webp')):
    if '-compact' in source.stem:
        continue
    with Image.open(source) as image:
        # Preserve branch/header detail, but tiny crystals need far fewer pixels.
        limit = 160 if source.stem.startswith('snowflake-ice') else 1200 if 'platform' in source.stem else 640
        image.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        image.save(source.with_stem(source.stem + '-compact'), 'WEBP', quality=82, method=6)
