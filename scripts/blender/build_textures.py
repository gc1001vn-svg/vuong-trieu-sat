#!/usr/bin/env python3
"""
Convert AI-generated shadowless albedo images into lightweight 512x512 WebP albedo
and matching tangent-space normal maps for Three.js PBR terrain & diorama slabs.
"""
import math
from pathlib import Path
from PIL import Image, ImageFilter

ART_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/8e5ddbc5-b0be-4645-8fb0-7aa4e9741710"
)
OUT_DIR = Path("/home/antigravity/vuong-trieu-sat/public/assets/textures")
OUT_DIR.mkdir(parents=True, exist_ok=True)

SOURCES = {
    "grass": ("tex_grass_albedo_1797321631818.jpg", 2.4),
    "cobble": ("tex_cobble_albedo_1797321630631.jpg", 3.6),
    "cliff": ("tex_cliff_albedo_1797321645714.jpg", 4.2),
    "water": ("tex_water_albedo_1797321632832.jpg", 1.5),
}


def compute_normal_map(img: Image.Image, strength: float) -> Image.Image:
    gray = img.convert("L").filter(ImageFilter.GaussianBlur(radius=0.8))
    w, h = gray.size
    src = gray.tobytes()
    out = bytearray(w * h * 3)

    for y in range(h):
        ym = (y - 1) % h
        yp = (y + 1) % h
        row = y * w
        row_m = ym * w
        row_p = yp * w
        for x in range(w):
            xm = (x - 1) % w
            xp = (x + 1) % w
            dx = ((src[row + xp] - src[row + xm]) / 510.0) * strength
            dy = ((src[row_p + x] - src[row_m + x]) / 510.0) * strength
            nx = -dx
            ny = -dy
            nz = 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            idx = (row + x) * 3
            out[idx] = max(0, min(255, int((nx * inv * 0.5 + 0.5) * 255)))
            out[idx + 1] = max(0, min(255, int((ny * inv * 0.5 + 0.5) * 255)))
            out[idx + 2] = max(0, min(255, int((nz * inv * 0.5 + 0.5) * 255)))
    return Image.frombytes("RGB", (w, h), bytes(out))


def main() -> None:
    for name, (filename, strength) in SOURCES.items():
        src = ART_DIR / filename
        img = Image.open(src).convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
        albedo_path = OUT_DIR / f"{name}_albedo.webp"
        normal_path = OUT_DIR / f"{name}_normal.webp"
        img.save(albedo_path, "WEBP", quality=82, method=6)
        normal = compute_normal_map(img, strength)
        normal.save(normal_path, "WEBP", quality=84, method=6)
        print(
            f"[textures] {name}: albedo={albedo_path.stat().st_size // 1024}KB "
            f"normal={normal_path.stat().st_size // 1024}KB"
        )


if __name__ == "__main__":
    main()
