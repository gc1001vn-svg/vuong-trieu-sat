#!/usr/bin/env python3
"""
Headless Blender 4.0.2 generator for Vuong Trieu Sat 3D diorama units, structures, and terrain props.
Exports lightweight binary .glb files with ground-centered pivots (z = 0), clean low-poly silhouettes,
and named material slots ('PrimaryColor', 'AccentColor') so Three.js can tint player vs enemy factions
cleanly without duplicating geometry.

Run:
  blender -b --factory-startup --python scripts/blender/build_diorama_assets.py
"""
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

OUT_DIR = Path("/home/antigravity/vuong-trieu-sat/public/assets/models")
OUT_DIR.mkdir(parents=True, exist_ok=True)
PREVIEW_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/8e5ddbc5-b0be-4645-8fb0-7aa4e9741710/"
    "scratch/blender_models_preview.png"
)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)


def make_mat(name: str, rgba, metallic=0.0, roughness=0.55, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (rgba[0], rgba[1], rgba[2], 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission is not None and emission_strength > 0:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
            elif "Emission" in bsdf.inputs:
                bsdf.inputs["Emission"].default_value = (emission[0], emission[1], emission[2], 1.0)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def palette():
    return {
        "primary": make_mat("PrimaryColor", (0.16, 0.42, 0.88), metallic=0.2, roughness=0.45),
        "accent": make_mat("AccentColor", (0.94, 0.75, 0.22), metallic=0.72, roughness=0.28),
        "steel": make_mat("Steel", (0.72, 0.76, 0.82), metallic=0.88, roughness=0.26),
        "dark_iron": make_mat("DarkIron", (0.19, 0.21, 0.25), metallic=0.75, roughness=0.38),
        "skin": make_mat("Skin", (0.89, 0.71, 0.58), metallic=0.0, roughness=0.68),
        "wood": make_mat("Wood", (0.44, 0.27, 0.14), metallic=0.0, roughness=0.72),
        "stone": make_mat("Stone", (0.48, 0.50, 0.53), metallic=0.02, roughness=0.82),
        "dark_stone": make_mat("DarkStone", (0.28, 0.30, 0.34), metallic=0.05, roughness=0.85),
        "snow": make_mat("Snow", (0.92, 0.95, 0.99), metallic=0.0, roughness=0.55),
        "foliage": make_mat("Foliage", (0.14, 0.46, 0.21), metallic=0.0, roughness=0.76),
        "foliage_light": make_mat("FoliageLight", (0.23, 0.58, 0.26), metallic=0.0, roughness=0.72),
        "plinth": make_mat("Plinth", (0.20, 0.23, 0.29), metallic=0.25, roughness=0.55),
        "horse": make_mat("Horse", (0.36, 0.22, 0.13), metallic=0.0, roughness=0.62),
        "crystal": make_mat(
            "CrystalGlow",
            (0.18, 0.85, 0.98),
            metallic=0.1,
            roughness=0.18,
            emission=(0.15, 0.85, 1.0),
            emission_strength=2.2,
        ),
        "ember": make_mat(
            "EmberGlow",
            (0.98, 0.42, 0.08),
            metallic=0.0,
            roughness=0.4,
            emission=(1.0, 0.45, 0.08),
            emission_strength=2.6,
        ),
        "roof": make_mat("RoofTile", (0.58, 0.26, 0.18), metallic=0.0, roughness=0.72),
    }


def add_mesh_part(
    name: str,
    bm_builder,
    mat,
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    scale=(1, 1, 1),
    parent=None,
    smooth=False,
):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bm_builder(bm)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.location = loc
    obj.rotation_euler = rot
    obj.scale = scale
    if parent is not None:
        obj.parent = parent
    return obj


def bm_box(sx, sy, sz, bevel=0.0):
    def build(bm):
        res = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=res["verts"])
        if bevel > 0:
            bmesh.ops.bevel(
                bm,
                geom=list(bm.edges),
                offset=bevel,
                segments=1,
                affect="EDGES",
            )
    return build


def bm_cyl(radius_bottom, radius_top, height, segs=10):
    def build(bm):
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segs,
            radius1=radius_bottom,
            radius2=radius_top,
            depth=height,
        )
    return build


def bm_sphere(radius, segs=10, rings=7):
    def build(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    return build


def bm_ico(radius, subdiv=1):
    def build(bm):
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    return build


def make_root(name: str):
    empty = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(empty)
    return empty


def add_plinth(root, mats, radius=0.39, height=0.06):
    # Dark obsidian-slate base with a thin metallic gold bevel rim around the outer edge
    add_mesh_part("PlinthBase", bm_cyl(radius, radius * 0.94, height, 20), mats["plinth"], loc=(0, 0, height / 2), parent=root)
    add_mesh_part("PlinthRim", bm_cyl(radius * 0.99, radius * 0.99, 0.018, 20), mats["accent"], loc=(0, 0, 0.015), parent=root)


def add_humanoid_core(root, mats, chest_mat, leg_mat, head_scale=1.0, bulky=1.0, z_off=0.07):
    # Boots & greaves
    add_mesh_part("LegL", bm_cyl(0.068 * bulky, 0.056 * bulky, 0.28, 10), leg_mat, loc=(-0.10 * bulky, 0, z_off + 0.14), parent=root)
    add_mesh_part("LegR", bm_cyl(0.068 * bulky, 0.056 * bulky, 0.28, 10), leg_mat, loc=(0.10 * bulky, 0, z_off + 0.14), parent=root)
    # Waist belt & skirt plates
    add_mesh_part("Waist", bm_cyl(0.17 * bulky, 0.15 * bulky, 0.12, 10), mats["dark_iron"], loc=(0, 0, z_off + 0.28), parent=root)
    # Tapered chestplate
    add_mesh_part("Torso", bm_cyl(0.145 * bulky, 0.185 * bulky, 0.30, 10), chest_mat, loc=(0, 0, z_off + 0.45), scale=(1.15, 0.85, 1.0), parent=root)
    # Chest trim
    add_mesh_part("ChestTrim", bm_box(0.10 * bulky, 0.24 * bulky, 0.22, bevel=0.01), mats["accent"], loc=(0, 0.02, z_off + 0.46), parent=root)
    # Pauldrons & Arms
    add_mesh_part("PauldronL", bm_sphere(0.092 * bulky, 10, 7), mats["steel"], loc=(-0.21 * bulky, 0, z_off + 0.56), parent=root, smooth=True)
    add_mesh_part("PauldronR", bm_sphere(0.092 * bulky, 10, 7), mats["steel"], loc=(0.21 * bulky, 0, z_off + 0.56), parent=root, smooth=True)
    add_mesh_part("ArmL", bm_cyl(0.052 * bulky, 0.044 * bulky, 0.22, 8), chest_mat, loc=(-0.23 * bulky, 0.06, z_off + 0.43), rot=(-0.45, 0.15, 0), parent=root)
    add_mesh_part("ArmR", bm_cyl(0.052 * bulky, 0.044 * bulky, 0.22, 8), chest_mat, loc=(0.23 * bulky, 0.06, z_off + 0.43), rot=(-0.45, -0.15, 0), parent=root)
    # Head
    add_mesh_part("Head", bm_sphere(0.115 * head_scale, 12, 8), mats["skin"], loc=(0, 0.01, z_off + 0.72), parent=root, smooth=True)


def build_commander(mats):
    root = make_root("Unit_Commander")
    add_plinth(root, mats, 0.42, 0.07)
    add_humanoid_core(root, mats, mats["primary"], mats["dark_iron"], head_scale=1.05, bulky=1.18, z_off=0.08)
    # Greathelm & Crown facing +Y
    add_mesh_part("Helm", bm_cyl(0.13, 0.11, 0.16, 12), mats["steel"], loc=(0, 0.01, 0.84), parent=root)
    add_mesh_part("Visor", bm_box(0.15, 0.08, 0.045, bevel=0.008), mats["dark_iron"], loc=(0, 0.10, 0.83), parent=root)
    add_mesh_part("Crown", bm_cyl(0.132, 0.155, 0.065, 8), mats["accent"], loc=(0, 0.01, 0.93), parent=root)
    add_mesh_part("Plume", bm_box(0.055, 0.24, 0.11, bevel=0.018), mats["primary"], loc=(0, -0.05, 1.00), rot=(0.28, 0, 0), parent=root)
    # Flowing Cape behind (-Y)
    add_mesh_part("Cape", bm_box(0.36, 0.04, 0.50, bevel=0.012), mats["primary"], loc=(0, -0.16, 0.42), rot=(-0.22, 0, 0), parent=root)
    # Greatsword Weapon Pivot (+X, pointing +Y/+Z)
    weapon = make_root("Weapon")
    weapon.parent = root
    weapon.location = (0.28, 0.10, 0.52)
    add_mesh_part("Blade", bm_box(0.055, 0.024, 0.66, bevel=0.008), mats["steel"], loc=(0, 0.14, 0.26), rot=(0.35, 0, 0), parent=weapon)
    add_mesh_part("Guard", bm_box(0.20, 0.045, 0.038, bevel=0.008), mats["accent"], loc=(0, 0.03, -0.02), rot=(0.35, 0, 0), parent=weapon)
    # Royal Shield forward-left (-X, +Y)
    add_mesh_part("Shield", bm_box(0.28, 0.05, 0.38, bevel=0.02), mats["primary"], loc=(-0.28, 0.15, 0.49), rot=(0, 0, -0.45), parent=root)
    add_mesh_part("ShieldBoss", bm_sphere(0.065, 10, 7), mats["accent"], loc=(-0.30, 0.18, 0.49), parent=root, smooth=True)
    return root


def build_swordsman(mats):
    root = make_root("Unit_Swordsman")
    add_plinth(root, mats, 0.37, 0.06)
    add_humanoid_core(root, mats, mats["primary"], mats["dark_iron"], head_scale=1.0, bulky=1.04, z_off=0.07)
    add_mesh_part("Helm", bm_cyl(0.125, 0.095, 0.17, 12), mats["steel"], loc=(0, 0.01, 0.81), parent=root)
    add_mesh_part("Visor", bm_box(0.16, 0.09, 0.045, bevel=0.01), mats["dark_iron"], loc=(0, 0.09, 0.80), parent=root)
    weapon = make_root("Weapon")
    weapon.parent = root
    weapon.location = (0.24, 0.09, 0.48)
    add_mesh_part("SwordBlade", bm_box(0.045, 0.02, 0.46, bevel=0.006), mats["steel"], loc=(0, 0.12, 0.18), rot=(0.45, 0, 0), parent=weapon)
    add_mesh_part("Hilt", bm_box(0.14, 0.038, 0.032), mats["accent"], loc=(0, 0.03, -0.01), rot=(0.45, 0, 0), parent=weapon)
    add_mesh_part("KiteShield", bm_box(0.25, 0.045, 0.34, bevel=0.018), mats["primary"], loc=(-0.24, 0.15, 0.46), rot=(0, 0, -0.50), parent=root)
    add_mesh_part("ShieldTrim", bm_box(0.07, 0.055, 0.25), mats["accent"], loc=(-0.25, 0.17, 0.46), rot=(0, 0, -0.50), parent=root)
    return root


def build_spearman(mats):
    root = make_root("Unit_Spearman")
    add_plinth(root, mats, 0.37, 0.06)
    add_humanoid_core(root, mats, mats["primary"], mats["dark_iron"], head_scale=0.95, bulky=0.96, z_off=0.07)
    add_mesh_part("PikeHelm", bm_cyl(0.13, 0.045, 0.21, 12), mats["steel"], loc=(0, 0.01, 0.83), parent=root)
    add_mesh_part("Crest", bm_box(0.04, 0.16, 0.10, bevel=0.012), mats["primary"], loc=(0, -0.02, 0.94), parent=root)
    weapon = make_root("Weapon")
    weapon.parent = root
    weapon.location = (0.22, 0.08, 0.48)
    weapon.rotation_euler = (0.24, 0, 0)
    add_mesh_part("Pole", bm_cyl(0.022, 0.022, 0.96, 8), mats["wood"], loc=(0, 0, 0.24), parent=weapon)
    add_mesh_part("Spearhead", bm_cyl(0.048, 0.005, 0.24, 4), mats["steel"], loc=(0, 0, 0.80), parent=weapon)
    add_mesh_part("Buckler", bm_cyl(0.15, 0.15, 0.04, 14), mats["accent"], loc=(-0.23, 0.13, 0.46), rot=(math.pi / 2, 0, -0.45), parent=root)
    return root


def build_archer(mats):
    root = make_root("Unit_Archer")
    add_plinth(root, mats, 0.37, 0.06)
    add_humanoid_core(root, mats, mats["primary"], mats["wood"], head_scale=0.95, bulky=0.88, z_off=0.07)
    add_mesh_part("Hood", bm_cyl(0.135, 0.055, 0.19, 12), mats["primary"], loc=(0, -0.01, 0.82), rot=(-0.18, 0, 0), parent=root)
    add_mesh_part("Quiver", bm_cyl(0.055, 0.045, 0.32, 8), mats["wood"], loc=(-0.10, -0.14, 0.56), rot=(-0.22, 0.28, 0), parent=root)
    # True arched recurve bow out in front (+Y)
    weapon = make_root("Weapon")
    weapon.parent = root
    weapon.location = (0.18, 0.16, 0.50)
    add_mesh_part("BowGrip", bm_cyl(0.024, 0.024, 0.16, 8), mats["wood"], loc=(0, 0.08, 0.0), parent=weapon)
    add_mesh_part("BowUpper", bm_cyl(0.020, 0.012, 0.24, 8), mats["wood"], loc=(0, 0.02, 0.16), rot=(-0.55, 0, 0), parent=weapon)
    add_mesh_part("BowLower", bm_cyl(0.012, 0.020, 0.24, 8), mats["wood"], loc=(0, 0.02, -0.16), rot=(0.55, 0, 0), parent=weapon)
    add_mesh_part("BowString", bm_cyl(0.005, 0.005, 0.46, 6), mats["steel"], loc=(0, -0.04, 0.0), parent=weapon)
    add_mesh_part("Arrow", bm_cyl(0.012, 0.012, 0.44, 6), mats["accent"], loc=(0, 0.12, 0.02), rot=(math.pi / 2, 0, 0), parent=weapon)
    return root


def build_cavalry(mats):
    root = make_root("Unit_Cavalry")
    add_plinth(root, mats, 0.42, 0.06)
    # Sculpted Warhorse facing +Y
    add_mesh_part("HorseBarrel", bm_cyl(0.14, 0.14, 0.52, 12), mats["horse"], loc=(0, 0, 0.36), rot=(math.pi / 2, 0, 0), parent=root)
    add_mesh_part("HorseChest", bm_sphere(0.145, 10, 7), mats["horse"], loc=(0, 0.22, 0.37), parent=root, smooth=True)
    add_mesh_part("HorseRump", bm_sphere(0.145, 10, 7), mats["horse"], loc=(0, -0.22, 0.36), parent=root, smooth=True)
    add_mesh_part("Barding", bm_box(0.30, 0.42, 0.18, bevel=0.03), mats["primary"], loc=(0, 0.01, 0.40), parent=root)
    add_mesh_part("HorseTail", bm_cyl(0.045, 0.015, 0.28, 7), mats["dark_iron"], loc=(0, -0.36, 0.30), rot=(-0.45, 0, 0), parent=root)
    for lx in (-0.09, 0.09):
        for ly in (-0.19, 0.19):
            add_mesh_part(f"HLeg_{lx}_{ly}", bm_cyl(0.036, 0.026, 0.26, 8), mats["horse"], loc=(lx, ly, 0.18), parent=root)
    add_mesh_part("HorseNeck", bm_cyl(0.09, 0.065, 0.28, 10), mats["horse"], loc=(0, 0.28, 0.52), rot=(-0.50, 0, 0), parent=root)
    add_mesh_part("HorseMuzzle", bm_cyl(0.068, 0.038, 0.24, 10), mats["steel"], loc=(0, 0.42, 0.60), rot=(1.15, 0, 0), parent=root)
    # Armored Knight Rider
    add_mesh_part("RiderTorso", bm_cyl(0.12, 0.15, 0.28, 10), mats["primary"], loc=(0, -0.02, 0.62), parent=root)
    add_mesh_part("RiderHead", bm_cyl(0.10, 0.085, 0.15, 10), mats["steel"], loc=(0, -0.01, 0.82), parent=root)
    add_mesh_part("RiderPlume", bm_box(0.04, 0.18, 0.08, bevel=0.015), mats["accent"], loc=(0, -0.05, 0.92), rot=(0.25, 0, 0), parent=root)
    weapon = make_root("Weapon")
    weapon.parent = root
    weapon.location = (0.20, 0.08, 0.60)
    add_mesh_part("LanceShaft", bm_cyl(0.024, 0.008, 0.96, 8), mats["accent"], loc=(0, 0.30, 0.10), rot=(1.22, 0, 0), parent=weapon)
    return root


def build_mage(mats):
    root = make_root("Unit_Mage")
    add_plinth(root, mats, 0.38, 0.07)
    # Robe skirt + torso
    add_mesh_part("Robe", bm_cyl(0.20, 0.12, 0.48, 12), mats["primary"], loc=(0, 0, 0.32), parent=root)
    add_mesh_part("Mantle", bm_cyl(0.19, 0.11, 0.16, 12), mats["accent"], loc=(0, 0, 0.56), parent=root)
    add_mesh_part("Head", bm_sphere(0.10, 10, 7), mats["skin"], loc=(0, 0, 0.72), parent=root, smooth=True)
    # Pointed wizard/arcane hat
    add_mesh_part("HatBrim", bm_cyl(0.20, 0.18, 0.03, 14), mats["primary"], loc=(0, -0.01, 0.79), parent=root)
    add_mesh_part("HatCone", bm_cyl(0.12, 0.01, 0.26, 10), mats["primary"], loc=(0, -0.02, 0.92), rot=(0.12, 0, 0), parent=root)
    # Staff + floating glow orb
    weapon = make_root("Weapon")
    weapon.parent = root
    weapon.location = (0.22, 0.08, 0.45)
    add_mesh_part("Staff", bm_cyl(0.022, 0.022, 0.76, 8), mats["wood"], loc=(0, 0, 0.06), parent=weapon)
    add_mesh_part("Glow", bm_ico(0.085, 1), mats["crystal"], loc=(0, 0, 0.49), parent=weapon)
    return root


def build_catapult(mats):
    root = make_root("Unit_Catapult")
    add_plinth(root, mats, 0.43, 0.06)
    # Chassis & beams
    add_mesh_part("FrameL", bm_box(0.08, 0.62, 0.09, bevel=0.01), mats["wood"], loc=(-0.18, 0, 0.18), parent=root)
    add_mesh_part("FrameR", bm_box(0.08, 0.62, 0.09, bevel=0.01), mats["wood"], loc=(0.18, 0, 0.18), parent=root)
    add_mesh_part("CrossBeam", bm_box(0.44, 0.12, 0.12, bevel=0.01), mats["primary"], loc=(0, 0.12, 0.25), parent=root)
    add_mesh_part("AFrameL", bm_box(0.07, 0.10, 0.34, bevel=0.01), mats["wood"], loc=(-0.18, 0.12, 0.38), parent=root)
    add_mesh_part("AFrameR", bm_box(0.07, 0.10, 0.34, bevel=0.01), mats["wood"], loc=(0.18, 0.12, 0.38), parent=root)
    add_mesh_part("TopBar", bm_box(0.44, 0.08, 0.08, bevel=0.01), mats["accent"], loc=(0, 0.12, 0.54), parent=root)
    for wx in (-0.25, 0.25):
        for wy in (-0.20, 0.20):
            add_mesh_part(f"Wheel_{wx}_{wy}", bm_cyl(0.11, 0.11, 0.06, 12), mats["dark_iron"], loc=(wx, wy, 0.17), rot=(0, math.pi / 2, 0), parent=root)
    # Throwing Arm pivot
    weapon = make_root("Weapon")
    weapon.parent = root
    weapon.location = (0, 0.08, 0.28)
    add_mesh_part("Arm", bm_box(0.07, 0.52, 0.06, bevel=0.01), mats["wood"], loc=(0, -0.18, 0.14), rot=(-0.48, 0, 0), parent=weapon)
    add_mesh_part("Cup", bm_cyl(0.11, 0.08, 0.08, 10), mats["steel"], loc=(0, -0.40, 0.26), rot=(-0.48, 0, 0), parent=weapon)
    add_mesh_part("Boulder", bm_ico(0.10, 1), mats["ember"], loc=(0, -0.40, 0.34), parent=weapon)
    return root


def build_citadel(mats):
    root = make_root("Prop_Citadel")
    add_mesh_part("Base", bm_box(0.84, 0.84, 0.14, bevel=0.02), mats["dark_stone"], loc=(0, 0, 0.07), parent=root)
    add_mesh_part("Keep", bm_box(0.54, 0.54, 0.52, bevel=0.02), mats["stone"], loc=(0, 0, 0.40), parent=root)
    add_mesh_part("RoofKeep", bm_cyl(0.32, 0.03, 0.30, 4), mats["primary"], loc=(0, 0, 0.80), rot=(0, 0, math.pi / 4), parent=root)
    for cx in (-0.29, 0.29):
        for cy in (-0.29, 0.29):
            add_mesh_part(f"Tower_{cx}_{cy}", bm_cyl(0.12, 0.11, 0.58, 8), mats["stone"], loc=(cx, cy, 0.38), parent=root)
            add_mesh_part(f"Turret_{cx}_{cy}", bm_cyl(0.14, 0.02, 0.20, 8), mats["primary"], loc=(cx, cy, 0.77), parent=root)
    add_mesh_part("Gate", bm_box(0.20, 0.06, 0.24, bevel=0.01), mats["wood"], loc=(0, 0.28, 0.26), parent=root)
    add_mesh_part("Banner", bm_box(0.04, 0.18, 0.12), mats["accent"], loc=(0, 0, 1.02), parent=root)
    return root


def build_barracks(mats):
    root = make_root("Prop_Barracks")
    add_mesh_part("Base", bm_box(0.76, 0.76, 0.10, bevel=0.015), mats["dark_stone"], loc=(0, 0, 0.05), parent=root)
    add_mesh_part("Hall", bm_box(0.60, 0.48, 0.34, bevel=0.02), mats["stone"], loc=(0, -0.02, 0.27), parent=root)
    add_mesh_part("Roof", bm_box(0.66, 0.54, 0.18, bevel=0.04), mats["primary"], loc=(0, -0.02, 0.52), parent=root)
    add_mesh_part("Door", bm_box(0.18, 0.05, 0.22), mats["wood"], loc=(0, 0.23, 0.21), parent=root)
    add_mesh_part("ShieldSign", bm_cyl(0.09, 0.09, 0.04, 8), mats["accent"], loc=(0, 0.25, 0.40), rot=(math.pi / 2, 0, 0), parent=root)
    return root


def build_village(mats):
    root = make_root("Prop_Village")
    add_mesh_part("Base", bm_cyl(0.40, 0.42, 0.08, 12), mats["dark_stone"], loc=(0, 0, 0.04), parent=root)
    add_mesh_part("House1", bm_box(0.36, 0.32, 0.24, bevel=0.015), mats["stone"], loc=(-0.10, 0.04, 0.20), parent=root)
    add_mesh_part("Roof1", bm_cyl(0.27, 0.04, 0.22, 4), mats["primary"], loc=(-0.10, 0.04, 0.42), rot=(0, 0, math.pi / 4), parent=root)
    add_mesh_part("House2", bm_box(0.24, 0.22, 0.18, bevel=0.01), mats["wood"], loc=(0.18, -0.10, 0.17), parent=root)
    add_mesh_part("Roof2", bm_cyl(0.19, 0.03, 0.16, 4), mats["roof"], loc=(0.18, -0.10, 0.33), rot=(0, 0, math.pi / 4), parent=root)
    return root


def build_watchtower(mats):
    root = make_root("Prop_Watchtower")
    add_mesh_part("Base", bm_cyl(0.30, 0.24, 0.12, 8), mats["dark_stone"], loc=(0, 0, 0.06), parent=root)
    add_mesh_part("Shaft", bm_cyl(0.20, 0.17, 0.62, 8), mats["stone"], loc=(0, 0, 0.43), parent=root)
    add_mesh_part("Parapet", bm_box(0.46, 0.46, 0.14, bevel=0.015), mats["wood"], loc=(0, 0, 0.80), parent=root)
    add_mesh_part("Brazier", bm_ico(0.11, 1), mats["ember"], loc=(0, 0, 0.94), parent=root)
    return root


def build_field_forge(mats):
    root = make_root("Prop_FieldForge")
    add_mesh_part("Base", bm_box(0.68, 0.68, 0.09, bevel=0.015), mats["dark_stone"], loc=(0, 0, 0.045), parent=root)
    add_mesh_part("Furnace", bm_cyl(0.24, 0.16, 0.42, 8), mats["stone"], loc=(-0.10, -0.10, 0.29), parent=root)
    add_mesh_part("Coals", bm_sphere(0.14, 8, 6), mats["ember"], loc=(-0.05, 0.04, 0.22), parent=root, smooth=True)
    add_mesh_part("Anvil", bm_box(0.22, 0.12, 0.14, bevel=0.01), mats["steel"], loc=(0.16, 0.10, 0.16), parent=root)
    return root


def build_barricade(mats):
    root = make_root("Prop_Barricade")
    add_mesh_part("LogBase", bm_box(0.76, 0.22, 0.10, bevel=0.015), mats["wood"], loc=(0, 0, 0.05), parent=root)
    for i, sx in enumerate((-0.26, -0.13, 0.0, 0.13, 0.26)):
        tilt = 0.28 if i % 2 == 0 else -0.22
        add_mesh_part(f"Stake_{i}", bm_cyl(0.05, 0.012, 0.42, 6), mats["wood"], loc=(sx, 0, 0.24), rot=(tilt, 0, 0), parent=root)
    add_mesh_part("IronBand", bm_box(0.72, 0.16, 0.05), mats["dark_iron"], loc=(0, 0, 0.22), parent=root)
    return root


def build_stone_wall(mats):
    root = make_root("Prop_StoneWall")
    add_mesh_part("WallMain", bm_box(0.84, 0.34, 0.46, bevel=0.02), mats["stone"], loc=(0, 0, 0.23), parent=root)
    for x in (-0.28, 0.0, 0.28):
        add_mesh_part(f"Merlon_{x}", bm_box(0.16, 0.34, 0.14, bevel=0.01), mats["dark_stone"], loc=(x, 0, 0.52), parent=root)
    add_mesh_part("Rune", bm_box(0.14, 0.36, 0.18, bevel=0.01), mats["crystal"], loc=(0, 0, 0.24), parent=root)
    return root


def build_crystal_shrine(mats):
    root = make_root("Prop_CrystalShrine")
    add_mesh_part("Pedestal", bm_cyl(0.34, 0.26, 0.16, 8), mats["dark_stone"], loc=(0, 0, 0.08), parent=root)
    add_mesh_part("MainCrystal", bm_cyl(0.14, 0.02, 0.62, 6), mats["crystal"], loc=(0, 0, 0.46), parent=root)
    add_mesh_part("SideCrystal1", bm_cyl(0.08, 0.01, 0.36, 6), mats["crystal"], loc=(-0.14, 0.08, 0.28), rot=(0.2, -0.35, 0), parent=root)
    add_mesh_part("SideCrystal2", bm_cyl(0.07, 0.01, 0.30, 6), mats["crystal"], loc=(0.14, -0.06, 0.25), rot=(-0.2, 0.35, 0), parent=root)
    return root


def build_supply_chest(mats):
    root = make_root("Prop_SupplyChest")
    add_mesh_part("ChestBody", bm_box(0.46, 0.32, 0.24, bevel=0.015), mats["wood"], loc=(0, 0, 0.12), parent=root)
    add_mesh_part("ChestLid", bm_cyl(0.16, 0.16, 0.46, 8), mats["wood"], loc=(0, 0, 0.24), rot=(0, math.pi / 2, 0), parent=root)
    add_mesh_part("GoldTrim", bm_box(0.48, 0.34, 0.06, bevel=0.01), mats["accent"], loc=(0, 0, 0.23), parent=root)
    add_mesh_part("Glow", bm_ico(0.10, 1), mats["crystal"], loc=(0, 0, 0.42), parent=root)
    return root


def build_forest(mats):
    root = make_root("Prop_Forest")
    trees = [(-0.18, -0.14, 0.85), (0.18, -0.08, 1.0), (-0.02, 0.18, 1.15)]
    for idx, (tx, ty, sc) in enumerate(trees):
        add_mesh_part(f"Trunk_{idx}", bm_cyl(0.05 * sc, 0.035 * sc, 0.26 * sc, 7), mats["wood"], loc=(tx, ty, 0.13 * sc), parent=root)
        add_mesh_part(f"Cone1_{idx}", bm_cyl(0.22 * sc, 0.04 * sc, 0.34 * sc, 8), mats["foliage"], loc=(tx, ty, 0.34 * sc), parent=root)
        add_mesh_part(f"Cone2_{idx}", bm_cyl(0.17 * sc, 0.02 * sc, 0.28 * sc, 8), mats["foliage_light"], loc=(tx, ty, 0.50 * sc), parent=root)
    return root


def build_mountain(mats):
    root = make_root("Prop_Mountain")
    add_mesh_part("PeakMain", bm_cyl(0.45, 0.05, 0.72, 6), mats["dark_stone"], loc=(0, 0, 0.36), parent=root)
    add_mesh_part("SnowCap", bm_cyl(0.21, 0.04, 0.26, 6), mats["snow"], loc=(0, 0, 0.62), parent=root)
    add_mesh_part("SidePeak", bm_cyl(0.28, 0.04, 0.42, 6), mats["stone"], loc=(-0.20, 0.14, 0.21), parent=root)
    return root


def build_hill(mats):
    root = make_root("Prop_Hill")
    add_mesh_part("Mound1", bm_cyl(0.44, 0.34, 0.20, 9), mats["foliage"], loc=(0, 0, 0.10), parent=root)
    add_mesh_part("Mound2", bm_cyl(0.30, 0.20, 0.14, 8), mats["stone"], loc=(0.06, -0.04, 0.24), parent=root)
    return root


BUILDERS = {
    "unit_commander": build_commander,
    "unit_swordsman": build_swordsman,
    "unit_spearman": build_spearman,
    "unit_archer": build_archer,
    "unit_cavalry": build_cavalry,
    "unit_mage": build_mage,
    "unit_catapult": build_catapult,
    "prop_citadel": build_citadel,
    "prop_barracks": build_barracks,
    "prop_village": build_village,
    "prop_watchtower": build_watchtower,
    "prop_field_forge": build_field_forge,
    "prop_barricade": build_barricade,
    "prop_stone_wall": build_stone_wall,
    "prop_crystal_shrine": build_crystal_shrine,
    "prop_supply_chest": build_supply_chest,
    "prop_forest": build_forest,
    "prop_mountain": build_mountain,
    "prop_hill": build_hill,
}


def export_glb(root, path: Path) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for child in root.children_recursive:
        child.select_set(True)
    bpy.context.view_layer.objects.active = root

    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_yup=True,
    )


def render_preview_sheet() -> None:
    clear_scene()
    mats = palette()

    names = [
        "unit_commander",
        "unit_swordsman",
        "unit_spearman",
        "unit_archer",
        "unit_cavalry",
        "unit_mage",
        "unit_catapult",
        "prop_citadel",
        "prop_watchtower",
        "prop_field_forge",
        "prop_crystal_shrine",
        "prop_mountain",
    ]

    cols = 4
    spacing = 1.45
    for idx, name in enumerate(names):
        r = idx // cols
        c = idx % cols
        obj = BUILDERS[name](mats)
        obj.location = ((c - (cols - 1) / 2) * spacing, ((len(names) // cols - 1) / 2 - r) * spacing, 0)

    # Studio lighting + camera
    world = bpy.data.worlds.new("PreviewWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.06, 0.08, 0.13, 1.0)
        bg.inputs[1].default_value = 1.0

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.2
    sun = bpy.data.objects.new("Sun", sun_data)
    bpy.context.scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(48), math.radians(15), math.radians(38))

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 6.8
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (4.8, -5.2, 5.2)
    direction = Vector((0, 0, 0.35)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.filepath = str(PREVIEW_PATH)
    bpy.ops.render.render(write_still=True)
    print(f"[blender] Preview rendered to {PREVIEW_PATH}")


def main() -> None:
    total_kb = 0
    for name, builder in BUILDERS.items():
        clear_scene()
        mats = palette()
        root = builder(mats)
        out_path = OUT_DIR / f"{name}.glb"
        export_glb(root, out_path)
        kb = round(out_path.stat().st_size / 1024, 1)
        total_kb += kb
        print(f"[blender] Exported {out_path.name} ({kb} KB)")
    print(f"[blender] Total GLB footprint: {total_kb:.1f} KB across {len(BUILDERS)} models")
    render_preview_sheet()


if __name__ == "__main__":
    main()
