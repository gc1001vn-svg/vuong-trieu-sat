#!/usr/bin/env python3
"""Slice, matte-clean, bottom-center align, and export Style-3 3D miniature WebP sprites."""

from collections import deque
from pathlib import Path
from PIL import Image

ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8e5ddbc5-b0be-4645-8fb0-7aa4e9741710"
)
REPO_DIR = Path("/home/antigravity/vuong-trieu-sat")
SPRITES_OUT = REPO_DIR / "public" / "assets" / "sprites"
PORTRAITS_OUT = REPO_DIR / "public" / "assets" / "portraits"
ICONS_OUT = REPO_DIR / "public" / "icons"

SHEETS = {
    "sheet_blue_1_1797293905261.jpg": [
        "unit_player_commander",
        "unit_player_swordsman",
        "unit_player_spearman",
        "unit_player_archer",
    ],
    "sheet_blue_2_1797293927997.jpg": [
        "unit_player_cavalry",
        "unit_player_mage",
        "unit_player_catapult",
        "building_citadel_player",
    ],
    "sheet_red_1_1797293927504.jpg": [
        "unit_enemy_commander",
        "unit_enemy_swordsman",
        "unit_enemy_spearman",
        "unit_enemy_archer",
    ],
    "sheet_red_2_1797293928435.jpg": [
        "unit_enemy_cavalry",
        "unit_enemy_mage",
        "unit_enemy_catapult",
        "building_citadel_enemy",
    ],
    "sheet_env_1_1797293955150.jpg": [
        "terrain_forest",
        "terrain_hill",
        "terrain_mountain",
        "building_crystal_shrine",
    ],
    "sheet_buildings_1_1797293956073.jpg": [
        "building_village",
        "building_fortified_village",
        "building_barracks",
        "building_war_fortress",
    ],
    "sheet_structures_1_1797293958387.jpg": [
        "structure_barricade",
        "structure_watchtower",
        "structure_field_forge",
        "structure_stone_wall",
    ],
}


def remove_studio_backdrop(cell: Image.Image) -> Image.Image:
    """Flood-fill studio neutral grey background from cell edges without touching interior lights."""
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample corners to estimate studio background color
    samples = [px[2, 2], px[w - 3, 2], px[2, h - 3], px[w - 3, h - 3]]
    bg_r = sum(s[0] for s in samples) / 4.0
    bg_g = sum(s[1] for s in samples) / 4.0
    bg_b = sum(s[2] for s in samples) / 4.0

    def is_bg(r: int, g: int, b: int) -> bool:
        dr = abs(r - bg_r)
        dg = abs(g - bg_g)
        db = abs(b - bg_b)
        max_c = max(r, g, b)
        min_c = min(r, g, b)
        sat = max_c - min_c
        return (dr + dg + db) <= 44 and sat <= 24

    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            visited[idx] = 1
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b):
                bg_mask[idx] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                visited[idx] = 1
                r, g, b, _ = px[x, y]
                if is_bg(r, g, b):
                    bg_mask[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    visited[nidx] = 1
                    r, g, b, _ = px[nx, ny]
                    if is_bg(r, g, b):
                        bg_mask[nidx] = 1
                        q.append((nx, ny))

    # Apply transparent alpha + clean 1px anti-halo fringe near dark outlines
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg_mask[idx]:
                px[x, y] = (0, 0, 0, 0)
            else:
                # Check if touching background pixel for gentle feathering/decontamination
                adj_bg = False
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and bg_mask[ny * w + nx]:
                        adj_bg = True
                        break
                if adj_bg:
                    r, g, b, _ = px[x, y]
                    dist = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)
                    if dist < 85 and max(r, g, b) - min(r, g, b) < 28:
                        # Semi-transparent anti-aliased edge pixel darkened slightly to avoid white halo
                        alpha = max(60, min(230, int((dist / 85.0) * 255)))
                        px[x, y] = (max(0, int(r * 0.65)), max(0, int(g * 0.65)), max(0, int(b * 0.65)), alpha)

    return rgba


def normalize_sprite(rgba: Image.Image, target_size: int = 160, bottom_pad: int = 8) -> Image.Image:
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    max_w = target_size - 12
    max_h = target_size - bottom_pad - 6
    scale = min(max_w / cw, max_h / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    dx = (target_size - nw) // 2
    dy = target_size - bottom_pad - nh
    canvas.paste(resized, (dx, dy), resized)
    return canvas


def main() -> None:
    SPRITES_OUT.mkdir(parents=True, exist_ok=True)
    PORTRAITS_OUT.mkdir(parents=True, exist_ok=True)
    ICONS_OUT.mkdir(parents=True, exist_ok=True)

    for filename, names in SHEETS.items():
        img = Image.open(ARTIFACT_DIR / filename)
        w, h = img.size
        hw, hh = w // 2, h // 2
        quadrants = [
            (0, 0, hw, hh),
            (hw, 0, w, hh),
            (0, hh, hw, h),
            (hw, hh, w, h),
        ]
        for box, name in zip(quadrants, names):
            cell = img.crop(box)
            cleaned = remove_studio_backdrop(cell)
            norm = normalize_sprite(cleaned, 160, bottom_pad=8)
            out_path = SPRITES_OUT / f"{name}.webp"
            norm.save(out_path, "WEBP", quality=88, method=6)
            print(f"Saved {out_path.name} ({out_path.stat().st_size} bytes)")

    # Portraits (256x256 WebP)
    for src_name, dst_name in [
        ("portrait_player_1797293961008.jpg", "portrait_player.webp"),
        ("portrait_enemy_1797293967722.jpg", "portrait_enemy.webp"),
    ]:
        p_img = Image.open(ARTIFACT_DIR / src_name).convert("RGB").resize((256, 256), Image.Resampling.LANCZOS)
        p_out = PORTRAITS_OUT / dst_name
        p_img.save(p_out, "WEBP", quality=88, method=6)
        print(f"Saved {p_out.name} ({p_out.stat().st_size} bytes)")

    # Hero banner from approved Style-3 mockup (768px wide WebP)
    banner_src = Image.open(ARTIFACT_DIR / "style_c_3d_miniature_diorama_1797260878417.jpg").convert("RGB")
    bw, bh = banner_src.size
    target_w = 720
    target_h = round(bh * (target_w / bw))
    banner_out = REPO_DIR / "public" / "assets" / "hero_banner.webp"
    banner_src.resize((target_w, target_h), Image.Resampling.LANCZOS).save(banner_out, "WEBP", quality=82, method=6)
    print(f"Saved hero_banner.webp ({banner_out.stat().st_size} bytes)")

    # iOS & PWA PNG Icons (180, 192, 512)
    icon_src = Image.open(ARTIFACT_DIR / "app_icon_src_1797293963244.jpg").convert("RGBA")
    for sz in (180, 192, 512):
        ic_out = ICONS_OUT / f"icon-{sz}.png"
        icon_src.resize((sz, sz), Image.Resampling.LANCZOS).save(ic_out, "PNG", optimize=True)
        print(f"Saved {ic_out.name} ({ic_out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
