"""Generate responsive hero assets. Requires Pillow; run from any directory."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
for source in sorted((root / 'public/hero-assets').glob('neon-lab*.webp')):
    if '-responsive-' in source.stem or not any(kind in source.stem for kind in ('molecule', 'sphere', 'bubbles', 'podium')):
        continue
    with Image.open(source) as image:
        for width in (128, 256, 512, 768, 1024):
            if width > image.width:
                continue
            height = round(image.height * width / image.width)
            image.resize((width, height), Image.Resampling.LANCZOS).save(
                source.with_name(f'{source.stem}-responsive-{width}.webp'),
                'WEBP', quality=82, method=6,
            )
