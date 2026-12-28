"""
Procedural 3D Room Reconstruction in Blender 5.3 (Refined v2)
Reconstructed from 11 reference photos.
Includes:
  - Architectural shell (4.00m x 3.55m x 2.88m), bookmatched veined marble floor
    & skirting, POP recessed false ceiling with dark wood center panel, glowing
    downlights & blue-LED ceiling fan, 2 dark wood doors, structural pillar,
    detailed Indian modular switchboards, wall doorstop.
  - Clean double bed (person & all bedding clutter removed, leaving clean bare
    mattress + ornate carved geometric dark-walnut headboard & box frame).
  - Computer desk setup (white frame desk, desk mat, monitor, dual white studio
    speakers with honeycomb 3D-printed riser, figurines, ice-blue mechanical
    keyboard, mouse, midnight MacBook, second laptop on riser + books, gamepad,
    dark teak wooden chair with honey seat, notched wooden picture frame, grey stool).
  - 3D printer station (folding wooden table, Bambu Lab A1 + AMS Lite with dual
    black spools & PTFE tubes, electric toothbrush, tools, two clear red-latch
    storage bins, vintage black-framed Roman-numeral wall clock).
  - Storage & East wall (SE corner corrugated boxes with tape & labels + RC
    helicopter & MacBook boxes + folded canvas tote bag, 5-tier charcoal metal
    shelving rack with items, pleated silver-grey window curtain, chestnut-brown
    steel almirah with key & patterned folded cloth on top).

Exports:
  - my_room.blend (with packed textures)
  - my_room.glb   (glTF 2.0 binary with embedded textures)
  - renders/*.png (multi-angle camera views + cutaway overview)
"""

import os
import math
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
RENDER_DIR = os.path.join(OUT_DIR, "renders")
os.makedirs(RENDER_DIR, exist_ok=True)

# ==============================================================================
# ROOM DIMENSIONS (meters, Z-up)
# X: 0.0 (West Wall: Desk & Door 1) -> 4.00 (East Wall: Almirah, Curtain, Rack, Pillar, Door 2)
# Y: 0.0 (South Wall: Clock, 3D Printer, Boxes) -> 3.55 (North Wall: Bed Headboard, Almirah)
# Z: 0.0 (Floor) -> 2.70 (POP Soffit) / 2.88 (Main Ceiling Tray)
# ==============================================================================
ROOM_W = 4.00
ROOM_D = 3.55
CEIL_SOFFIT_Z = 2.70
CEIL_TOP_Z = 2.88
WALL_T = 0.15


def srgb(r, g, b, a=1.0):
    """Convert intuitive sRGB [0..1] color to Blender linear RGB."""
    def to_lin(c):
        return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92
    return (to_lin(r), to_lin(g), to_lin(b), a)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


# ==============================================================================
# PROCEDURAL IMAGE TEXTURES (PACKED FOR BLEND & GLB)
# ==============================================================================

def create_image_from_rgba(name, rgba_float):
    """rgba_float: shape (H, W, 4), float32 in [0, 1] (sRGB image values), row 0 = bottom."""
    h, w, _ = rgba_float.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    img.pixels.foreach_set(rgba_float.astype(np.float32).ravel())
    img.pack()
    return img


def make_marble_texture():
    """White/grey Indian marble with prominent bookmatched diagonal grey veins & seams."""
    w, h = 1024, 1024
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x / w
    v = y / h

    # Mirror around center for authentic bookmatched V-chevron slab veining (Photos 6 & 7)
    um = np.abs(u - 0.5) * 2.0

    n1 = (
        np.sin((um * 6.5 + v * 5.0) * math.pi)
        + 0.50 * np.sin((um * 14.0 - v * 10.5 + 1.3) * math.pi)
        + 0.25 * np.sin((um * 27.0 + v * 21.0 + 2.1) * math.pi)
    )
    n2 = (
        np.sin((um * 4.0 + v * 6.0 + 0.75 * n1) * math.pi)
        + 0.40 * np.cos((um * 10.5 + v * 8.5 - 0.55 * n1) * math.pi)
    )

    diag = um * 1.45 - v * 1.15 + 0.14 * n1 + 0.06 * n2
    vein1 = np.exp(-((np.sin(diag * 5.8)) ** 2) * 14.0)
    vein2 = np.exp(-((np.sin(diag * 13.5 + 0.9)) ** 2) * 30.0) * 0.60
    cloud = np.clip(0.5 + 0.5 * np.sin((um * 3.0 + v * 2.2 + 0.45 * n1) * math.pi), 0, 1) * 0.26

    # Stronger cool-grey contrast matching the real floor
    darkness = np.clip(vein1 * 0.52 + vein2 * 0.32 + cloud, 0.0, 0.78)
    r = 0.85 - darkness * 0.56
    g = 0.86 - darkness * 0.53
    b = 0.84 - darkness * 0.50

    seam_x = (np.abs(((u * 4.0) % 1.0) - 0.5) > 0.494).astype(np.float32)
    seam_y = (np.abs(((v * 4.0) % 1.0) - 0.5) > 0.494).astype(np.float32)
    seam = np.maximum(seam_x, seam_y) * 0.20
    r = np.clip(r - seam, 0.05, 1.0)
    g = np.clip(g - seam, 0.05, 1.0)
    b = np.clip(b - seam, 0.05, 1.0)

    rgba = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    return create_image_from_rgba("tex_marble", rgba)


def make_wood_texture(name, base_rgb, dark_rgb, swirl=False, vertical=False):
    w, h = 512, 512
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x / w
    v = y / h
    if vertical:
        u, v = v, u

    if swirl:
        warp = 0.28 * np.sin(u * 12.0 * math.pi) * np.cos(v * 10.0 * math.pi)
        grain = 0.5 + 0.5 * np.sin((v * 26.0 + 4.8 * warp + 1.8 * np.sin(u * 6.0 * math.pi)) * math.pi)
        grain = grain ** 1.45
    else:
        warp = 0.06 * np.sin(u * 5.0 * math.pi + np.cos(v * 3.5 * math.pi))
        grain = (
            0.55 * (0.5 + 0.5 * np.sin((v * 36.0 + 4.5 * warp) * math.pi))
            + 0.30 * (0.5 + 0.5 * np.sin((v * 82.0 + 8.0 * warp + 1.1) * math.pi))
            + 0.15 * (0.5 + 0.5 * np.cos((u * 4.0 + v * 11.0) * math.pi))
        )

    rgba = np.ones((h, w, 4), dtype=np.float32)
    for c in range(3):
        rgba[:, :, c] = np.clip(dark_rgb[c] + (base_rgb[c] - dark_rgb[c]) * grain, 0.0, 1.0)
    return create_image_from_rgba(name, rgba)


def make_clock_face_texture():
    """Rich antique parchment vintage clock dial with bold black Roman markers."""
    size = 512
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cx = (xx - size / 2.0) / (size / 2.0)
    cy = (yy - size / 2.0) / (size / 2.0)
    r = np.sqrt(cx * cx + cy * cy)
    ang = np.arctan2(cy, cx)

    # Warm antique parchment with darker outer vignette
    parch = 0.80 - 0.18 * np.clip(r, 0, 1) ** 2
    noise = 0.025 * np.sin(cx * 31.0) * np.cos(cy * 27.0)
    col_r = np.clip(parch + noise, 0, 1)
    col_g = np.clip(parch * 0.92 + noise, 0, 1)
    col_b = np.clip(parch * 0.78 + noise, 0, 1)

    ink = np.zeros_like(r)
    ink = np.maximum(ink, ((r > 0.87) & (r < 0.93)).astype(np.float32))
    ink = np.maximum(ink, ((r > 0.58) & (r < 0.615)).astype(np.float32))
    ink = np.maximum(ink, (r < 0.06).astype(np.float32))

    # 60 minute ticks
    tick60 = np.abs(np.sin(ang * 30.0)) < 0.12
    ink = np.maximum(ink, (tick60 & (r > 0.82) & (r < 0.87)).astype(np.float32) * 0.85)

    # Bold black Roman-style hour blocks
    for i in range(12):
        a0 = i * (2.0 * math.pi / 12.0)
        da = np.abs(np.arctan2(np.sin(ang - a0), np.cos(ang - a0)))
        width = 0.062 if (i % 3 == 0) else 0.044
        bar = (da < width) & (r > 0.62) & (r < 0.82)
        if i % 3 != 0:
            bar = bar & ((da > 0.011) | (r > 0.78) | (r < 0.65))
        ink = np.maximum(ink, bar.astype(np.float32))

    top_text = (np.abs(cy - 0.28) < 0.022) & (np.abs(cx) < 0.26)
    bot_text = (np.abs(cy + 0.28) < 0.018) & (np.abs(cx) < 0.18)
    ink = np.maximum(ink, (top_text | bot_text).astype(np.float32) * 0.70)

    col_r = col_r * (1.0 - ink * 0.94) + 0.03 * ink
    col_g = col_g * (1.0 - ink * 0.94) + 0.03 * ink
    col_b = col_b * (1.0 - ink * 0.94) + 0.035 * ink

    rgba = np.stack([col_r, col_g, col_b, np.ones_like(r)], axis=-1)
    return create_image_from_rgba("tex_clock_face", rgba)


def make_monitor_wallpaper_texture():
    """Dark sleek wallpaper with diagonal bright cyan/amber light curve (Photos 9 & 10)."""
    w, h = 512, 288
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = yy / h

    r = np.full((h, w), 0.012, dtype=np.float32)
    g = np.full((h, w), 0.015, dtype=np.float32)
    b = np.full((h, w), 0.022, dtype=np.float32)

    u_clamped = np.clip(u - 0.18, 0.0, 1.0)
    y_curve = 1.0 - 1.35 * (u_clamped ** 1.65)
    dist = np.abs(v - y_curve)
    glow_core = np.exp(-(dist * dist) / (0.013 ** 2))
    glow_soft = np.exp(-(dist * dist) / (0.055 ** 2)) * 0.30

    r = np.clip(r + glow_core * (0.98 * v + 0.10 * (1 - v)) + glow_soft * 0.45 * v, 0, 1)
    g = np.clip(g + glow_core * (0.55 * v + 0.88 * (1 - v)) + glow_soft * 0.28, 0, 1)
    b = np.clip(b + glow_core * (0.10 * v + 0.98 * (1 - v)) + glow_soft * 0.32 * (1 - v), 0, 1)

    rgba = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    return create_image_from_rgba("tex_monitor_wallpaper", rgba)


def make_framed_art_texture():
    """Warm cultural/religious framed print for the small West-wall wooden frame."""
    w, h = 256, 256
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = yy / h
    in_art = (u > 0.10) & (u < 0.90) & (v > 0.10) & (v < 0.90)
    r = np.where(in_art, 0.52 + 0.22 * np.sin(u * 10.0) * np.cos(v * 8.0), 0.85)
    g = np.where(in_art, 0.22 + 0.18 * v + 0.12 * np.cos(u * 13.0), 0.80)
    b = np.where(in_art, 0.18 + 0.16 * (1 - v) + 0.12 * np.sin(v * 11.0), 0.72)
    dist = np.sqrt((u - 0.5) ** 2 + (v - 0.52) ** 2)
    gold = np.exp(-(dist / 0.17) ** 2)
    r = np.clip(r + gold * 0.42, 0, 1)
    g = np.clip(g + gold * 0.34, 0, 1)
    b = np.clip(b + gold * 0.14, 0, 1)
    rgba = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    return create_image_from_rgba("tex_framed_art", rgba)


def make_mattress_fabric_texture():
    """Clean subtle quilted warm-white/light-grey bare mattress fabric."""
    w, h = 512, 512
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = yy / h
    d1 = np.abs(np.sin((u + v) * 14.0 * math.pi))
    d2 = np.abs(np.sin((u - v) * 14.0 * math.pi))
    stitch = (1.0 - np.minimum(d1, d2)) ** 7 * 0.08
    weave = 0.015 * np.sin(u * 160.0) * np.sin(v * 160.0)
    r = np.clip(0.84 - stitch + weave, 0, 1)
    g = np.clip(0.83 - stitch + weave, 0, 1)
    b = np.clip(0.80 - stitch + weave, 0, 1)
    rgba = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    return create_image_from_rgba("tex_mattress_clean", rgba)


def make_cloth_pattern_texture():
    """Subtle maroon/beige patterned folded bedsheet resting on top of the almirah."""
    w, h = 256, 256
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = yy / h
    pat = (np.sin(u * 26.0 * math.pi) * np.sin(v * 26.0 * math.pi)) > 0.25
    stripe = (np.sin((u + v) * 18.0 * math.pi)) > 0.5
    r = np.where(pat, 0.34, np.where(stripe, 0.56, 0.68))
    g = np.where(pat, 0.16, np.where(stripe, 0.42, 0.58))
    b = np.where(pat, 0.16, np.where(stripe, 0.38, 0.52))
    rgba = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    return create_image_from_rgba("tex_cloth_top", rgba)


def make_cardboard_texture():
    """Kraft corrugated cardboard texture with subtle packing tape seam & printed block."""
    w, h = 512, 512
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = yy / h
    grain = 0.03 * np.sin(u * 140.0) + 0.02 * np.cos(v * 95.0)
    r = np.clip(0.56 + grain, 0, 1)
    g = np.clip(0.41 + grain * 0.8, 0, 1)
    b = np.clip(0.24 + grain * 0.6, 0, 1)
    # Packing tape strip near top
    tape = (v > 0.84) & (v < 0.94)
    r = np.where(tape, 0.64, r)
    g = np.where(tape, 0.50, g)
    b = np.where(tape, 0.30, b)
    # Small dark shipping print markings near center-left
    label = (u > 0.22) & (u < 0.46) & (v > 0.36) & (v < 0.58)
    lines = label & (((np.floor(v * 40) % 2) == 0) | (np.abs(u - 0.34) < 0.02))
    r = np.where(lines, 0.20, r)
    g = np.where(lines, 0.15, g)
    b = np.where(lines, 0.10, b)
    rgba = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    return create_image_from_rgba("tex_cardboard", rgba)


# ==============================================================================
# MATERIAL LIBRARY (CALIBRATED LINEAR RGB FOR NATURAL EXPOSURE)
# ==============================================================================

def create_pbr_mat(name, color=(0.5, 0.5, 0.5, 1.0), roughness=0.5, metallic=0.0,
                   emission=None, emission_strength=0.0, alpha=1.0, coat=0.0,
                   image=None, uv_scale=(1.0, 1.0)):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Alpha"].default_value = alpha
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat

    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if image is not None:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        tex_coord.location = (-550, 0)
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.location = (-380, 0)
        mapping.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
        tex_img = nt.nodes.new("ShaderNodeTexImage")
        tex_img.location = (-180, 0)
        tex_img.image = image
        nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex_img.inputs["Vector"])
        nt.links.new(tex_img.outputs["Color"], bsdf.inputs["Base Color"])
        if emission_strength > 0:
            nt.links.new(tex_img.outputs["Color"], bsdf.inputs["Emission Color"])

    return mat


def build_materials():
    img_marble = make_marble_texture()
    # Note: image textures in Blender default to sRGB color space, so sRGB RGB values here!
    img_dark_wood = make_wood_texture("tex_dark_wood", (0.24, 0.13, 0.08), (0.11, 0.055, 0.032))
    img_swirl_wood = make_wood_texture("tex_swirl_wood", (0.36, 0.17, 0.09), (0.12, 0.052, 0.026), swirl=True)
    img_ceil_wood = make_wood_texture("tex_ceil_wood", (0.24, 0.18, 0.15), (0.10, 0.075, 0.065))
    img_light_wood = make_wood_texture("tex_light_wood", (0.72, 0.54, 0.34), (0.54, 0.38, 0.21))
    img_chair_seat = make_wood_texture("tex_chair_seat", (0.64, 0.44, 0.14), (0.42, 0.26, 0.07))
    img_clock = make_clock_face_texture()
    img_wallpaper = make_monitor_wallpaper_texture()
    img_art = make_framed_art_texture()
    img_mattress = make_mattress_fabric_texture()
    img_cloth = make_cloth_pattern_texture()
    img_cardboard = make_cardboard_texture()

    mats = {
        # Architecture (warm Indian cream walls & white POP ceiling)
        "wall_cream": create_pbr_mat("Wall_Cream", srgb(0.84, 0.78, 0.66), roughness=0.70),
        "ceil_white": create_pbr_mat("Ceiling_White", srgb(0.92, 0.92, 0.93), roughness=0.60),
        "ceil_soffit": create_pbr_mat("Ceiling_Soffit", srgb(0.84, 0.79, 0.68), roughness=0.68),
        "ceil_wood": create_pbr_mat("Ceiling_DarkWood", roughness=0.42, image=img_ceil_wood, uv_scale=(2.0, 2.0)),
        "ceil_red_trim": create_pbr_mat("Ceiling_RedTrim", srgb(0.42, 0.08, 0.08), roughness=0.50),
        "marble": create_pbr_mat("Floor_Marble", roughness=0.18, coat=0.22, image=img_marble, uv_scale=(1.0, 1.0)),
        "skirting": create_pbr_mat("Skirting_Marble", roughness=0.24, coat=0.18, image=img_marble, uv_scale=(3.0, 0.25)),
        "door_brown": create_pbr_mat("Door_DarkBrown", roughness=0.52, image=img_dark_wood, uv_scale=(1.0, 2.0)),

        # Bed (deep rich walnut + subtle satin sheen + clean bare mattress)
        "bed_wood": create_pbr_mat("Bed_DarkWalnut", roughness=0.38, coat=0.08, image=img_dark_wood, uv_scale=(2.0, 2.0)),
        "bed_carved": create_pbr_mat("Bed_CarvedSwirl", roughness=0.40, coat=0.08, image=img_swirl_wood, uv_scale=(2.0, 1.5)),
        "bed_inset_dark": create_pbr_mat("Bed_InsetDark", srgb(0.08, 0.06, 0.05), roughness=0.68),
        "bed_inset_tri": create_pbr_mat("Bed_InsetTriangle", srgb(0.32, 0.24, 0.16), roughness=0.55),
        "bed_tri_trim": create_pbr_mat("Bed_TriTrim", srgb(0.50, 0.44, 0.38), roughness=0.40),
        "mattress_clean": create_pbr_mat("Mattress_Clean", roughness=0.86, image=img_mattress, uv_scale=(2.0, 2.0)),

        # Chair & Computer Desk
        "chair_wood": create_pbr_mat("Chair_DarkWood", srgb(0.30, 0.15, 0.07), roughness=0.38, coat=0.10),
        "chair_seat": create_pbr_mat("Chair_HoneySeat", roughness=0.30, coat=0.18, image=img_chair_seat),
        "desk_white": create_pbr_mat("Desk_White", srgb(0.90, 0.90, 0.91), roughness=0.38),
        "desk_mat": create_pbr_mat("Desk_GreyMat", srgb(0.30, 0.31, 0.33), roughness=0.88),
        "monitor_black": create_pbr_mat("Monitor_Black", srgb(0.08, 0.085, 0.095), roughness=0.42),
        "monitor_screen": create_pbr_mat("Monitor_Screen", roughness=0.18, image=img_wallpaper, emission=(1, 1, 1, 1), emission_strength=0.65),
        "macbook_navy": create_pbr_mat("MacBook_Midnight", srgb(0.11, 0.14, 0.19), roughness=0.30, metallic=0.65),
        "laptop_silver": create_pbr_mat("Laptop_Silver", srgb(0.82, 0.83, 0.85), roughness=0.28, metallic=0.75),
        "speaker_white": create_pbr_mat("Speaker_White", srgb(0.91, 0.91, 0.92), roughness=0.35),
        "speaker_cone": create_pbr_mat("Speaker_Cone", srgb(0.10, 0.10, 0.11), roughness=0.58),
        "keycap_blue": create_pbr_mat("Keycap_IceBlue", srgb(0.55, 0.78, 0.96), roughness=0.48),
        "keycap_white": create_pbr_mat("Keycap_White", srgb(0.92, 0.93, 0.94), roughness=0.45),
        "stool_grey": create_pbr_mat("Stool_GreyPlastic", srgb(0.36, 0.41, 0.46), roughness=0.45),

        # 3D Printer Station
        "table_wood": create_pbr_mat("Table_LightWood", roughness=0.42, image=img_light_wood, uv_scale=(1.5, 1.0)),
        "black_metal": create_pbr_mat("Black_Metal", srgb(0.10, 0.105, 0.115), roughness=0.42, metallic=0.65),
        "silver_metal": create_pbr_mat("Silver_Metal", srgb(0.78, 0.80, 0.82), roughness=0.25, metallic=0.88),
        "printer_alu": create_pbr_mat("Printer_Aluminum", srgb(0.58, 0.60, 0.63), roughness=0.32, metallic=0.75),
        "printer_white": create_pbr_mat("Printer_White", srgb(0.88, 0.89, 0.90), roughness=0.34),
        "printer_lcd": create_pbr_mat("Printer_LCD", srgb(0.45, 0.74, 0.98), roughness=0.18, emission=(0.40, 0.72, 1.0, 1.0), emission_strength=1.4),
        "spool_black": create_pbr_mat("Spool_BlackPlastic", srgb(0.08, 0.085, 0.095), roughness=0.38, metallic=0.15),
        "bin_clear": create_pbr_mat("Bin_FrostedPlastic", srgb(0.82, 0.85, 0.86), roughness=0.25, alpha=0.36),
        "bin_lid": create_pbr_mat("Bin_GreyLid", srgb(0.74, 0.76, 0.78), roughness=0.42),
        "red_plastic": create_pbr_mat("Red_Plastic", srgb(0.82, 0.12, 0.12), roughness=0.38),
        "clock_frame": create_pbr_mat("Clock_BlackFrame", srgb(0.09, 0.095, 0.105), roughness=0.35),
        "clock_face": create_pbr_mat("Clock_Face", roughness=0.48, image=img_clock),

        # Boxes, Rack, Curtain, Almirah
        "cardboard": create_pbr_mat("Cardboard_Brown", roughness=0.88, image=img_cardboard),
        "cardboard_dark": create_pbr_mat("Cardboard_Dark", srgb(0.50, 0.36, 0.21), roughness=0.88),
        "box_black": create_pbr_mat("Box_Black", srgb(0.11, 0.115, 0.125), roughness=0.45),
        "box_heli_window": create_pbr_mat("Box_HeliWindow", srgb(0.26, 0.28, 0.30), roughness=0.18, coat=0.5),
        "tote_cream": create_pbr_mat("Tote_CreamCanvas", srgb(0.82, 0.78, 0.68), roughness=0.92),
        "rack_grey": create_pbr_mat("Rack_CharcoalMetal", srgb(0.22, 0.23, 0.25), roughness=0.46, metallic=0.68),
        "curtain_silver": create_pbr_mat("Curtain_SilverGrey", srgb(0.46, 0.50, 0.55), roughness=0.74, metallic=0.08),
        "almirah_brown": create_pbr_mat("Almirah_SteelBrown", srgb(0.44, 0.29, 0.15), roughness=0.48, metallic=0.22),
        "cloth_top": create_pbr_mat("Cloth_PatternedTop", roughness=0.92, image=img_cloth, uv_scale=(2.0, 2.0)),

        # Ceiling Fan, Lights & Small Props
        "fan_body": create_pbr_mat("Fan_DarkGrey", srgb(0.14, 0.15, 0.17), roughness=0.34, metallic=0.60),
        "fan_led_blue": create_pbr_mat("Fan_BlueLED", srgb(0.15, 0.45, 1.0), roughness=0.1, emission=(0.10, 0.38, 1.0, 1.0), emission_strength=16.0),
        "light_emit": create_pbr_mat("Light_WarmWhite", (1.0, 0.98, 0.94, 1.0), roughness=0.1, emission=(1.0, 0.97, 0.92, 1.0), emission_strength=7.0),
        "cove_emit": create_pbr_mat("Light_Cove", (1.0, 0.97, 0.90, 1.0), roughness=0.2, emission=(1.0, 0.96, 0.88, 1.0), emission_strength=2.6),
        "switch_white": create_pbr_mat("Switchboard_White", srgb(0.92, 0.92, 0.92), roughness=0.32),
        "switch_groove": create_pbr_mat("Switch_Groove", srgb(0.55, 0.56, 0.58), roughness=0.50),
        "frame_wood": create_pbr_mat("Frame_Wood", srgb(0.42, 0.24, 0.12), roughness=0.40),
        "frame_art": create_pbr_mat("Frame_Art", roughness=0.48, image=img_art),
        "fig_orange": create_pbr_mat("Figurine_Orange", srgb(0.88, 0.34, 0.08), roughness=0.44),
        "fig_gold": create_pbr_mat("Figurine_GoldHair", srgb(0.96, 0.80, 0.18), roughness=0.34),
        "fig_skin": create_pbr_mat("Figurine_Skin", srgb(0.90, 0.70, 0.54), roughness=0.48),
        "strap_dark": create_pbr_mat("Door_HangingStrap", srgb(0.16, 0.20, 0.26), roughness=0.86),
        "book_blue": create_pbr_mat("Book_Blue", srgb(0.14, 0.30, 0.62), roughness=0.65),
        "book_red": create_pbr_mat("Book_Red", srgb(0.68, 0.14, 0.14), roughness=0.65),
    }
    return mats


# ==============================================================================
# MESH PRIMITIVE HELPERS
# ==============================================================================

def add_box(name, size, loc, col, mat, rot=(0, 0, 0), bevel=0.0, uv_box=True):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    if uv_box:
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    u = (co.x / max(size[0], 1e-4)) + 0.5
                    v = (co.y / max(size[1], 1e-4)) + 0.5
                elif ax >= ay and ax >= az:
                    u = (co.y / max(size[1], 1e-4)) + 0.5
                    v = (co.z / max(size[2], 1e-4)) + 0.5
                else:
                    u = (co.x / max(size[0], 1e-4)) + 0.5
                    v = (co.z / max(size[2], 1e-4)) + 0.5
                loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_box_bounds(name, x0, x1, y0, y1, z0, z1, col, mat, bevel=0.0):
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    cx, cy, cz = (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5
    return add_box(name, (sx, sy, sz), (cx, cy, cz), col, mat, bevel=bevel)


def add_cylinder(name, radius, depth, loc, col, mat, vertices=28, rot=(0, 0, 0), cap_uv=False):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=vertices,
        radius1=radius, radius2=radius, depth=depth,
    )
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        if cap_uv and abs(f.normal.z) > 0.8:
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x / (2.0 * radius) + 0.5, co.y / (2.0 * radius) + 0.5)
        else:
            for loop in f.loops:
                co = loop.vert.co
                ang = (math.atan2(co.y, co.x) / (2.0 * math.pi)) + 0.5
                v = (co.z / max(depth, 1e-4)) + 0.5
                loop[uv_layer].uv = (ang, v)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = abs(poly.normal.z) < 0.7
    return link_obj(obj, col)


def add_sphere(name, radius, loc, col, mat, scale=(1, 1, 1)):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=radius)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.scale = scale
    if mat is not None:
        obj.data.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return link_obj(obj, col)


def add_tube_curve(name, points, radius, col, mat):
    curve_data = bpy.data.curves.new(name + "_curve", type='CURVE')
    curve_data.dimensions = '3D'
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 4
    spline = curve_data.splines.new('NURBS')
    spline.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
    spline.use_endpoint_u = True
    obj = bpy.data.objects.new(name, curve_data)
    if mat is not None:
        obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_switchboard(name, wall, pos, w, h, col, mats, n_switches=4):
    """Indian modular white switchboard with crisp inner trim & individual switches."""
    t = 0.016
    if wall == 'W':
        x, y, z = 0.0, pos[0], pos[1]
        add_box_bounds(name + "_Plate", x, x + t, y - w / 2, y + w / 2, z - h / 2, z + h / 2, col, mats["switch_white"], bevel=0.003)
        add_box_bounds(name + "_Inner", x + t, x + t + 0.003, y - w * 0.42, y + w * 0.42, z - h * 0.40, z + h * 0.40, col, mats["switch_groove"])
        for i in range(n_switches):
            sy = y - w * 0.32 + i * (w * 0.64 / max(n_switches - 1, 1))
            add_box_bounds(f"{name}_Sw_{i}", x + t + 0.003, x + t + 0.009, sy - 0.011, sy + 0.011, z + 0.005, z + 0.036, col, mats["switch_white"], bevel=0.001)
    elif wall == 'S':
        x, y, z = pos[0], 0.0, pos[1]
        add_box_bounds(name + "_Plate", x - w / 2, x + w / 2, y, y + t, z - h / 2, z + h / 2, col, mats["switch_white"], bevel=0.003)
        add_box_bounds(name + "_Inner", x - w * 0.44, x + w * 0.44, y + t, y + t + 0.003, z - h * 0.40, z + h * 0.40, col, mats["switch_groove"])
        for i in range(n_switches):
            sx = x - w * 0.34 + i * (w * 0.68 / max(n_switches - 1, 1))
            add_box_bounds(f"{name}_Sw_{i}", sx - 0.012, sx + 0.012, y + t + 0.003, y + t + 0.009, z + 0.006, z + 0.038, col, mats["switch_white"], bevel=0.001)
        # 3-pin socket holes on lower row
        for sock_x in [x - 0.055, x + 0.045]:
            for dx, dz in [(0, 0.012), (-0.011, -0.006), (0.011, -0.006)]:
                add_cylinder(f"{name}_Pin_{sock_x:.2f}_{dx:.2f}", 0.0035, 0.005, (sock_x + dx, y + t + 0.004, z - 0.025 + dz), col, mats["monitor_black"], rot=(math.pi / 2, 0, 0))
    elif wall == 'E':
        x, y, z = ROOM_W, pos[0], pos[1]
        add_box_bounds(name + "_Plate", x - t, x, y - w / 2, y + w / 2, z - h / 2, z + h / 2, col, mats["switch_white"], bevel=0.003)
        add_box_bounds(name + "_Inner", x - t - 0.003, x - t, y - w * 0.42, y + w * 0.42, z - h * 0.40, z + h * 0.40, col, mats["switch_groove"])


# ==============================================================================
# 1. ARCHITECTURE: FLOOR, WALLS, SKIRTING, DOORS, FALSE CEILING, FAN
# ==============================================================================

def build_architecture(mats):
    col_arch = get_or_create_collection("01_Architecture")
    col_ceil = get_or_create_collection("01b_Ceiling_And_Fan", col_arch)
    col_cutaway_hide = get_or_create_collection("01c_FrontWalls_Cutaway", col_arch)

    # Marble floor
    add_box_bounds("Floor_Marble", 0.0, ROOM_W, 0.0, ROOM_D, -0.05, 0.0, col_arch, mats["marble"])

    # North Wall (Y = ROOM_D) & East Wall (X = ROOM_W) — always visible in cutaway
    add_box_bounds("Wall_North", -WALL_T, ROOM_W + WALL_T, ROOM_D, ROOM_D + WALL_T, 0.0, CEIL_TOP_Z + 0.05, col_arch, mats["wall_cream"])
    add_box_bounds("Wall_East_SouthSeg", ROOM_W, ROOM_W + WALL_T, 0.0, 0.08, 0.0, CEIL_TOP_Z + 0.05, col_arch, mats["wall_cream"])
    add_box_bounds("Wall_East_NorthSeg", ROOM_W, ROOM_W + WALL_T, 0.90, ROOM_D, 0.0, CEIL_TOP_Z + 0.05, col_arch, mats["wall_cream"])
    add_box_bounds("Wall_East_AboveDoor", ROOM_W, ROOM_W + WALL_T, 0.08, 0.90, 2.05, CEIL_TOP_Z + 0.05, col_arch, mats["wall_cream"])
    add_box_bounds("Pillar_East", ROOM_W - 0.15, ROOM_W, 0.90, 1.15, 0.0, CEIL_SOFFIT_Z, col_arch, mats["wall_cream"])

    # South Wall & West Wall + mounted fixtures (grouped cleanly for cutaway toggle!)
    add_box_bounds("Wall_South", -WALL_T, ROOM_W + WALL_T, -WALL_T, 0.0, 0.0, CEIL_TOP_Z + 0.05, col_cutaway_hide, mats["wall_cream"])
    add_box_bounds("Wall_West_SouthSeg", -WALL_T, 0.0, 0.0, 0.25, 0.0, CEIL_TOP_Z + 0.05, col_cutaway_hide, mats["wall_cream"])
    add_box_bounds("Wall_West_NorthSeg", -WALL_T, 0.0, 1.15, ROOM_D, 0.0, CEIL_TOP_Z + 0.05, col_cutaway_hide, mats["wall_cream"])
    add_box_bounds("Wall_West_AboveDoor", -WALL_T, 0.0, 0.25, 1.15, 2.05, CEIL_TOP_Z + 0.05, col_cutaway_hide, mats["wall_cream"])

    # Marble Baseboard / Skirting
    sk_h, sk_t = 0.10, 0.015
    add_box_bounds("Skirting_North", 0.0, ROOM_W, ROOM_D - sk_t, ROOM_D, 0.0, sk_h, col_arch, mats["skirting"])
    add_box_bounds("Skirting_East_N", ROOM_W - sk_t, ROOM_W, 1.15, ROOM_D, 0.0, sk_h, col_arch, mats["skirting"])
    add_box_bounds("Skirting_Pillar", ROOM_W - 0.15 - sk_t, ROOM_W, 0.90 - sk_t, 1.15 + sk_t, 0.0, sk_h, col_arch, mats["skirting"])
    add_box_bounds("Skirting_South", 0.0, ROOM_W, 0.0, sk_t, 0.0, sk_h, col_cutaway_hide, mats["skirting"])
    add_box_bounds("Skirting_West_S", 0.0, sk_t, 0.0, 0.25, 0.0, sk_h, col_cutaway_hide, mats["skirting"])
    add_box_bounds("Skirting_West_N", 0.0, sk_t, 1.15, ROOM_D, 0.0, sk_h, col_cutaway_hide, mats["skirting"])

    # --- Door 1 (Main Bedroom Door on West Wall, Y = 0.25..1.15) ---
    add_box_bounds("Door1_Panel", -0.10, -0.055, 0.255, 1.145, 0.005, 2.045, col_cutaway_hide, mats["door_brown"], bevel=0.003)
    add_box_bounds("Door1_Aldrop_Plate", -0.055, -0.042, 0.96, 1.12, 1.00, 1.04, col_cutaway_hide, mats["silver_metal"])
    add_cylinder("Door1_Aldrop_Bolt", 0.007, 0.18, (-0.036, 1.04, 1.02), col_cutaway_hide, mats["silver_metal"], rot=(math.pi / 2, 0, 0))
    add_cylinder("Door1_Handle", 0.008, 0.14, (-0.032, 1.09, 1.12), col_cutaway_hide, mats["silver_metal"])
    # Over-the-door 6-hook hanger + hanging dark strap (grouped in col_cutaway_hide so nothing floats in cutaway!)
    add_box_bounds("Door1_HookBar", -0.055, -0.040, 0.50, 0.92, 1.86, 1.88, col_cutaway_hide, mats["black_metal"])
    for hy in [0.54, 0.61, 0.68, 0.75, 0.82, 0.89]:
        add_cylinder(f"Door1_Hook_{hy:.2f}", 0.004, 0.045, (-0.030, hy, 1.84), col_cutaway_hide, mats["black_metal"])
    add_box_bounds("Door1_HookArmL", -0.058, -0.048, 0.56, 0.58, 1.87, 2.045, col_cutaway_hide, mats["black_metal"])
    add_box_bounds("Door1_HookArmR", -0.058, -0.048, 0.84, 0.86, 1.87, 2.045, col_cutaway_hide, mats["black_metal"])
    add_box_bounds("Door1_HangingStrap1", -0.048, -0.032, 0.535, 0.585, 0.72, 1.84, col_cutaway_hide, mats["strap_dark"], bevel=0.005)
    add_box_bounds("Door1_HangingStrap2", -0.042, -0.026, 0.555, 0.600, 0.86, 1.83, col_cutaway_hide, mats["strap_dark"], bevel=0.005)
    # Stainless steel curtain rod above Door 1
    add_cylinder("Door1_CurtainRod", 0.011, 1.18, (0.06, 0.70, 2.16), col_cutaway_hide, mats["silver_metal"], rot=(math.pi / 2, 0, 0))
    add_box_bounds("Door1_RodBracketS", 0.0, 0.065, 0.16, 0.18, 2.15, 2.17, col_cutaway_hide, mats["silver_metal"])
    add_box_bounds("Door1_RodBracketN", 0.0, 0.065, 1.22, 1.24, 2.15, 2.17, col_cutaway_hide, mats["silver_metal"])
    # Small doorstop on South wall
    add_cylinder("South_Doorstop_Base", 0.018, 0.015, (0.64, 0.008, 0.145), col_cutaway_hide, mats["silver_metal"], rot=(math.pi / 2, 0, 0))
    add_cylinder("South_Doorstop_Pin", 0.011, 0.055, (0.64, 0.035, 0.145), col_cutaway_hide, mats["black_metal"], rot=(math.pi / 2, 0, 0))

    # --- Door 2 (East Wall SE Corner, Y = 0.08..0.90) ---
    add_box_bounds("Door2_Panel", ROOM_W + 0.01, ROOM_W + 0.055, 0.085, 0.895, 0.005, 2.045, col_arch, mats["door_brown"], bevel=0.003)
    add_box_bounds("Door2_LatchPlate", ROOM_W - 0.005, ROOM_W + 0.012, 0.76, 0.88, 1.00, 1.04, col_arch, mats["silver_metal"])
    add_cylinder("Door2_LatchBolt", 0.007, 0.14, (ROOM_W - 0.012, 0.82, 1.02), col_arch, mats["silver_metal"], rot=(math.pi / 2, 0, 0))

    # --- Detailed Modular Switchboards & Wall Cap ---
    add_switchboard("Switchboard_West", 'W', (1.53, 1.34), 0.14, 0.16, col_cutaway_hide, mats, n_switches=4)
    add_switchboard("Switchboard_South", 'S', (1.67, 1.09), 0.23, 0.15, col_cutaway_hide, mats, n_switches=5)
    add_box_bounds("Printer_WallPlug", 1.59, 1.63, 0.018, 0.052, 1.045, 1.085, col_cutaway_hide, mats["black_metal"], bevel=0.003)
    add_switchboard("Switchboard_East", 'E', (1.59, 1.27), 0.14, 0.14, col_arch, mats, n_switches=3)
    add_cylinder("Wall_West_Cap", 0.042, 0.025, (0.012, 2.48, 2.34), col_cutaway_hide, mats["switch_white"], rot=(0, math.pi / 2, 0))

    # --- Recessed POP False Ceiling & Dark Wood Center Panel ---
    add_box_bounds("Ceiling_MainSlab", -WALL_T, ROOM_W + WALL_T, -WALL_T, ROOM_D + WALL_T, CEIL_TOP_Z, CEIL_TOP_Z + 0.08, col_ceil, mats["ceil_white"])
    sw = 0.48
    add_box_bounds("Ceiling_Soffit_N", 0.0, ROOM_W, ROOM_D - sw, ROOM_D, CEIL_SOFFIT_Z, CEIL_TOP_Z, col_ceil, mats["ceil_soffit"])
    add_box_bounds("Ceiling_Soffit_S", 0.0, ROOM_W, 0.0, sw, CEIL_SOFFIT_Z, CEIL_TOP_Z, col_ceil, mats["ceil_soffit"])
    add_box_bounds("Ceiling_Soffit_W", 0.0, sw, sw, ROOM_D - sw, CEIL_SOFFIT_Z, CEIL_TOP_Z, col_ceil, mats["ceil_soffit"])
    add_box_bounds("Ceiling_Soffit_E", ROOM_W - sw, ROOM_W, sw, ROOM_D - sw, CEIL_SOFFIT_Z, CEIL_TOP_Z, col_ceil, mats["ceil_soffit"])

    # Soft cove light strips
    add_box_bounds("Cove_Strip_N", sw, ROOM_W - sw, ROOM_D - sw - 0.012, ROOM_D - sw, CEIL_SOFFIT_Z + 0.01, CEIL_SOFFIT_Z + 0.035, col_ceil, mats["cove_emit"])
    add_box_bounds("Cove_Strip_S", sw, ROOM_W - sw, sw, sw + 0.012, CEIL_SOFFIT_Z + 0.01, CEIL_SOFFIT_Z + 0.035, col_ceil, mats["cove_emit"])
    add_box_bounds("Cove_Strip_W", sw, sw + 0.012, sw, ROOM_D - sw, CEIL_SOFFIT_Z + 0.01, CEIL_SOFFIT_Z + 0.035, col_ceil, mats["cove_emit"])
    add_box_bounds("Cove_Strip_E", ROOM_W - sw - 0.012, ROOM_W - sw, sw, ROOM_D - sw, CEIL_SOFFIT_Z + 0.01, CEIL_SOFFIT_Z + 0.035, col_ceil, mats["cove_emit"])

    for lx, ly in [(1.55, ROOM_D - 0.24), (3.10, ROOM_D - 0.24), (1.75, 0.24), (3.20, 0.24)]:
        add_cylinder(f"Soffit_SpotRim_{lx:.1f}_{ly:.1f}", 0.072, 0.008, (lx, ly, CEIL_SOFFIT_Z - 0.002), col_ceil, mats["ceil_white"])

    # Central Dark Wood-Grain Hollow Rectangular Panel (Photos 4, 10, 11)
    fx, fy = 2.02, 1.82
    pw, pd, pt = 1.48, 1.12, 0.045
    bw = 0.26
    z_top, z_bot = CEIL_TOP_Z, CEIL_TOP_Z - pt
    add_box_bounds("CeilWood_N", fx - pw / 2, fx + pw / 2, fy + pd / 2 - bw, fy + pd / 2, z_bot, z_top, col_ceil, mats["ceil_wood"])
    add_box_bounds("CeilWood_S", fx - pw / 2, fx + pw / 2, fy - pd / 2, fy - pd / 2 + bw, z_bot, z_top, col_ceil, mats["ceil_wood"])
    add_box_bounds("CeilWood_W", fx - pw / 2, fx - pw / 2 + bw, fy - pd / 2 + bw, fy + pd / 2 - bw, z_bot, z_top, col_ceil, mats["ceil_wood"])
    add_box_bounds("CeilWood_E", fx + pw / 2 - bw, fx + pw / 2, fy - pd / 2 + bw, fy + pd / 2 - bw, z_bot, z_top, col_ceil, mats["ceil_wood"])
    add_box_bounds("CeilWood_InnerTrimN", fx - pw / 2 + bw, fx + pw / 2 - bw, fy + pd / 2 - bw - 0.012, fy + pd / 2 - bw, z_bot + 0.005, z_top, col_ceil, mats["ceil_red_trim"])
    add_box_bounds("CeilWood_InnerTrimS", fx - pw / 2 + bw, fx + pw / 2 - bw, fy - pd / 2 + bw, fy - pd / 2 + bw + 0.012, z_bot + 0.005, z_top, col_ceil, mats["ceil_red_trim"])
    add_box_bounds("CeilWood_CenterBar", fx - 0.16, fx + 0.16, fy - pd / 2 + bw, fy + pd / 2 - bw, z_bot, z_top, col_ceil, mats["ceil_wood"])

    for lx, ly in [(1.10, 1.35), (1.10, 2.38), (2.92, 1.82)]:
        add_cylinder(f"Tray_LED_{lx:.1f}_{ly:.1f}", 0.085, 0.010, (lx, ly, CEIL_TOP_Z - 0.005), col_ceil, mats["light_emit"])

    # --- Modern Dark BLDC Ceiling Fan with Glowing Blue LED Center ---
    add_cylinder("Fan_Canopy", 0.065, 0.055, (fx, fy, z_bot - 0.025), col_ceil, mats["fan_body"])
    add_cylinder("Fan_Downrod", 0.015, 0.28, (fx, fy, z_bot - 0.16), col_ceil, mats["fan_body"])
    fan_z = z_bot - 0.30
    add_cylinder("Fan_MotorTop", 0.085, 0.045, (fx, fy, fan_z + 0.03), col_ceil, mats["fan_body"])
    add_cylinder("Fan_MotorBody", 0.115, 0.055, (fx, fy, fan_z), col_ceil, mats["fan_body"])
    add_cylinder("Fan_BlueLED", 0.036, 0.008, (fx, fy, fan_z - 0.029), col_ceil, mats["fan_led_blue"])
    for i in range(3):
        ang = math.radians(i * 120.0 + 25.0)
        bx = fx + math.cos(ang) * 0.36
        by = fy + math.sin(ang) * 0.36
        add_box(
            f"Fan_Blade_{i+1}", (0.54, 0.125, 0.008), (bx, by, fan_z + 0.005),
            col_ceil, mats["fan_body"], rot=(math.radians(8.0), 0.0, ang), bevel=0.003,
        )


# ==============================================================================
# 2. CLEAN DOUBLE BED (NO PERSON, NO BLANKETS/PILLOWS/CLUTTER)
# ==============================================================================

def build_clean_bed(mats):
    col = get_or_create_collection("02_Bed_Clean")

    bx0, bx1 = 1.25, 3.01
    by_foot = 1.40
    by_head_front = 3.36
    by_head_back = 3.54
    bcx = (bx0 + bx1) * 0.5  # 2.13

    for px in [bx0 + 0.05, bx1 - 0.05]:
        for py in [by_foot + 0.05, by_head_front - 0.05]:
            add_box(f"Bed_Foot_{px:.2f}_{py:.2f}", (0.08, 0.08, 0.04), (px, py, 0.02), col, mats["bed_wood"])

    add_box_bounds("Bed_BoxBase", bx0 + 0.02, bx1 - 0.02, by_foot + 0.04, by_head_front, 0.04, 0.34, col, mats["bed_wood"], bevel=0.006)
    add_box_bounds("Bed_Rail_Left", bx0, bx0 + 0.04, by_foot, by_head_front, 0.04, 0.38, col, mats["bed_wood"], bevel=0.005)
    add_box_bounds("Bed_Rail_Right", bx1 - 0.04, bx1, by_foot, by_head_front, 0.04, 0.38, col, mats["bed_wood"], bevel=0.005)

    add_box_bounds("Bed_Footboard", bx0, bx1, by_foot, by_foot + 0.05, 0.04, 0.48, col, mats["bed_wood"], bevel=0.006)
    add_box_bounds("Bed_FootPost_L", bx0 - 0.005, bx0 + 0.06, by_foot - 0.005, by_foot + 0.06, 0.04, 0.53, col, mats["bed_carved"], bevel=0.006)
    add_box_bounds("Bed_FootPost_R", bx1 - 0.06, bx1 + 0.005, by_foot - 0.005, by_foot + 0.06, 0.04, 0.53, col, mats["bed_carved"], bevel=0.006)

    # Lower headboard storage box & top ledge
    add_box_bounds("Bed_HeadLowerBox", bx0 - 0.02, bx1 + 0.02, by_head_front, by_head_back, 0.04, 0.57, col, mats["bed_wood"], bevel=0.006)
    add_box_bounds("Bed_HeadShelfLedge", bx0 - 0.03, bx1 + 0.03, by_head_front - 0.02, by_head_back, 0.56, 0.59, col, mats["bed_wood"], bevel=0.005)

    add_box_bounds("Bed_DrawerFront_L", bx0 + 0.03, bx0 + 0.34, by_head_front - 0.015, by_head_front + 0.005, 0.40, 0.54, col, mats["bed_carved"], bevel=0.004)
    add_box_bounds("Bed_DrawerFront_R", bx1 - 0.34, bx1 - 0.03, by_head_front - 0.015, by_head_front + 0.005, 0.40, 0.54, col, mats["bed_carved"], bevel=0.004)
    add_cylinder("Bed_DrawerHandle_L", 0.006, 0.11, (bx0 + 0.185, by_head_front - 0.024, 0.49), col, mats["silver_metal"], rot=(0, math.pi / 2, 0))
    add_cylinder("Bed_DrawerHandle_R", 0.006, 0.11, (bx1 - 0.185, by_head_front - 0.024, 0.49), col, mats["silver_metal"], rot=(0, math.pi / 2, 0))

    # Ornate flared-top headboard slab (matching Photo 1 & 9 flared corners!)
    hb_y0, hb_y1 = 3.45, 3.54
    hb_mesh = bpy.data.meshes.new("Bed_Headboard_Main_mesh")
    bm = bmesh.new()
    # Front face trapezoid (wider at top)
    p0 = bm.verts.new((bx0 - 0.02, hb_y0, 0.58))
    p1 = bm.verts.new((bx1 + 0.02, hb_y0, 0.58))
    p2 = bm.verts.new((bx1 + 0.06, hb_y0, 1.22))
    p3 = bm.verts.new((bx0 - 0.06, hb_y0, 1.22))
    f = bm.faces.new((p0, p1, p2, p3))
    ret = bmesh.ops.extrude_face_region(bm, geom=[f])
    verts_ext = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=verts_ext, vec=(0, hb_y1 - hb_y0, 0))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.010, segments=2, affect='EDGES', clamp_overlap=True)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            loop[uv_layer].uv = ((co.x - bx0) / (bx1 - bx0), (co.z - 0.58) / 0.64)
    bm.to_mesh(hb_mesh)
    bm.free()
    hb_obj = bpy.data.objects.new("Bed_Headboard_Main", hb_mesh)
    hb_obj.data.materials.append(mats["bed_carved"])
    link_obj(hb_obj, col)

    add_box_bounds("Bed_Headboard_Crown", bx0 - 0.07, bx1 + 0.07, hb_y0 - 0.018, hb_y1, 1.19, 1.24, col, mats["bed_wood"], bevel=0.008)

    # Inner dark recessed frame
    add_box_bounds("Bed_Head_InnerFrame", bx0 + 0.16, bx1 - 0.16, hb_y0 - 0.018, hb_y0 + 0.01, 0.68, 1.11, col, mats["bed_wood"], bevel=0.005)
    add_box_bounds("Bed_Head_RecessBack", bx0 + 0.20, bx1 - 0.20, hb_y0 - 0.012, hb_y0 + 0.005, 0.71, 1.07, col, mats["bed_inset_dark"])

    # Central inverted triangle accent with lighter bevel border + dark textured core (Photo 1)
    def make_tri(name, half_w, z_top, z_bot, y_front, thick, mat):
        m = bpy.data.meshes.new(name + "_mesh")
        bm = bmesh.new()
        v1 = bm.verts.new((bcx - half_w, y_front, z_top))
        v2 = bm.verts.new((bcx + half_w, y_front, z_top))
        v3 = bm.verts.new((bcx, y_front, z_bot))
        f = bm.faces.new((v1, v2, v3))
        ret = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)], vec=(0, thick, 0))
        bm.to_mesh(m)
        bm.free()
        o = bpy.data.objects.new(name, m)
        o.data.materials.append(mat)
        return link_obj(o, col)

    make_tri("Bed_Head_TriOuter", 0.22, 1.06, 0.72, hb_y0 - 0.022, 0.020, mats["bed_wood"])
    make_tri("Bed_Head_TriSilverRim", 0.18, 1.04, 0.75, hb_y0 - 0.026, 0.014, mats["bed_tri_trim"])
    make_tri("Bed_Head_TriCore", 0.145, 1.02, 0.785, hb_y0 - 0.030, 0.010, mats["bed_inset_tri"])

    # Left & Right lattice grids
    for side_name, gx0, gx1 in [("L", bx0 + 0.22, bcx - 0.24), ("R", bcx + 0.24, bx1 - 0.22)]:
        for gz in [0.79, 0.89, 0.99]:
            add_box_bounds(f"Bed_GridH_{side_name}_{gz:.2f}", gx0, gx1, hb_y0 - 0.022, hb_y0 - 0.008, gz - 0.012, gz + 0.012, col, mats["bed_carved"])
        for i in range(4):
            gx = gx0 + (gx1 - gx0) * (i + 0.5) / 4
            add_box_bounds(f"Bed_GridV_{side_name}_{i}", gx - 0.012, gx + 0.012, hb_y0 - 0.022, hb_y0 - 0.008, 0.72, 1.06, col, mats["bed_carved"])

    # Clean Bare Mattress (NOTHING on top!)
    add_box_bounds(
        "Bed_Mattress_Clean",
        bx0 + 0.04, bx1 - 0.04,
        by_foot + 0.05, by_head_front - 0.01,
        0.34, 0.50,
        col, mats["mattress_clean"], bevel=0.028,
    )


# ==============================================================================
# 3. COMPUTER DESK, CHAIR, PERIPHERALS, PICTURE FRAME, GREY STOOL
# ==============================================================================

def build_computer_desk_area(mats):
    col = get_or_create_collection("03_Computer_Desk_Setup")
    col_cutaway_hide = get_or_create_collection("01c_FrontWalls_Cutaway")

    dx0, dx1 = 0.02, 0.62
    dy0, dy1 = 1.98, 3.48
    dh = 0.75
    leg = 0.036

    add_box_bounds("Desk_Tabletop", dx0, dx1, dy0, dy1, dh - 0.025, dh, col, mats["desk_white"], bevel=0.004)
    for lx in [dx0 + 0.02, dx1 - 0.02 - leg]:
        for ly in [dy0 + 0.02, dy1 - 0.02 - leg]:
            add_box_bounds(f"Desk_Leg_{lx:.2f}_{ly:.2f}", lx, lx + leg, ly, ly + leg, 0.0, dh - 0.025, col, mats["desk_white"], bevel=0.002)
    add_box_bounds("Desk_Apron_Front", dx1 - 0.05, dx1 - 0.02, dy0 + 0.05, dy1 - 0.05, dh - 0.06, dh - 0.025, col, mats["desk_white"])
    add_box_bounds("Desk_Apron_Back", dx0 + 0.02, dx0 + 0.05, dy0 + 0.05, dy1 - 0.05, dh - 0.06, dh - 0.025, col, mats["desk_white"])
    add_box_bounds("Desk_Apron_S", dx0 + 0.05, dx1 - 0.05, dy0 + 0.02, dy0 + 0.05, dh - 0.06, dh - 0.025, col, mats["desk_white"])
    add_box_bounds("Desk_Apron_N", dx0 + 0.05, dx1 - 0.05, dy1 - 0.05, dy1 - 0.02, dh - 0.06, dh - 0.025, col, mats["desk_white"])

    add_box_bounds("Desk_Mat", dx0 + 0.04, dx1 - 0.04, dy0 + 0.24, dy1 - 0.05, dh, dh + 0.004, col, mats["desk_mat"], bevel=0.001)
    top_z = dh + 0.004

    # Monitor
    my = 2.66
    add_box_bounds("Monitor_RiserTop", 0.08, 0.28, my - 0.24, my + 0.18, top_z + 0.075, top_z + 0.09, col, mats["desk_white"], bevel=0.002)
    add_box_bounds("Monitor_RiserLegL", 0.09, 0.27, my - 0.23, my - 0.21, top_z, top_z + 0.075, col, mats["desk_white"])
    add_box_bounds("Monitor_RiserLegR", 0.09, 0.27, my + 0.15, my + 0.17, top_z, top_z + 0.075, col, mats["desk_white"])
    add_box_bounds("Monitor_Base", 0.12, 0.24, my - 0.10, my + 0.10, top_z + 0.09, top_z + 0.105, col, mats["monitor_black"], bevel=0.003)
    add_box_bounds("Monitor_Neck", 0.13, 0.165, my - 0.025, my + 0.025, top_z + 0.105, top_z + 0.26, col, mats["monitor_black"])
    add_box_bounds("Monitor_Chassis", 0.16, 0.195, my - 0.28, my + 0.28, top_z + 0.13, top_z + 0.46, col, mats["monitor_black"], bevel=0.005)
    add_box_bounds("Monitor_ScreenFace", 0.195, 0.198, my - 0.27, my + 0.27, top_z + 0.142, top_z + 0.45, col, mats["monitor_screen"])
    add_cylinder("Monitor_RearRing", 0.075, 0.012, (0.156, my, top_z + 0.295), col, mats["red_plastic"], rot=(0, math.pi / 2, 0))

    # Left White Studio Speaker on Honeycomb Riser
    sy_l = 2.13
    add_box_bounds("Speaker_L_Riser", 0.06, 0.24, sy_l - 0.09, sy_l + 0.09, dh, dh + 0.10, col, mats["speaker_white"], bevel=0.004)
    for row in range(3):
        for col_i in range(5):
            hx = 0.082 + col_i * 0.032 + (row % 2) * 0.014
            hz = dh + 0.022 + row * 0.028
            add_cylinder(f"HexVent_{row}_{col_i}", 0.010, 0.008, (hx, sy_l - 0.091, hz), col, mats["monitor_black"], vertices=6, rot=(math.pi / 2, 0, 0))
    sp_z0 = dh + 0.10
    add_box_bounds("Speaker_L_Box", 0.07, 0.23, sy_l - 0.078, sy_l + 0.078, sp_z0, sp_z0 + 0.23, col, mats["speaker_white"], bevel=0.004)
    add_cylinder("Speaker_L_Woofer", 0.048, 0.012, (0.232, sy_l, sp_z0 + 0.075), col, mats["speaker_cone"], rot=(0, math.pi / 2, 0))
    add_cylinder("Speaker_L_Tweeter", 0.022, 0.010, (0.232, sy_l, sp_z0 + 0.175), col, mats["speaker_cone"], rot=(0, math.pi / 2, 0))
    add_box_bounds("Figurine_Chibi_Base", 0.12, 0.17, sy_l - 0.025, sy_l + 0.025, sp_z0 + 0.23, sp_z0 + 0.238, col, mats["red_plastic"])
    add_cylinder("Figurine_Chibi_Body", 0.015, 0.035, (0.145, sy_l, sp_z0 + 0.256), col, mats["monitor_black"])
    add_sphere("Figurine_Chibi_Head", 0.024, (0.145, sy_l, sp_z0 + 0.292), col, mats["fig_gold"])

    # Right White Studio Speaker + Goku Figure
    sy_r = 3.35
    add_box_bounds("Speaker_R_Box", 0.07, 0.23, sy_r - 0.078, sy_r + 0.078, top_z, top_z + 0.23, col, mats["speaker_white"], bevel=0.004)
    add_cylinder("Speaker_R_Woofer", 0.048, 0.012, (0.232, sy_r, top_z + 0.075), col, mats["speaker_cone"], rot=(0, math.pi / 2, 0))
    add_cylinder("Speaker_R_Tweeter", 0.022, 0.010, (0.232, sy_r, top_z + 0.175), col, mats["speaker_cone"], rot=(0, math.pi / 2, 0))
    gz = top_z + 0.23
    add_cylinder("Goku_Base", 0.038, 0.008, (0.15, sy_r, gz + 0.004), col, mats["monitor_black"])
    add_cylinder("Goku_LegL", 0.012, 0.065, (0.15, sy_r - 0.018, gz + 0.040), col, mats["fig_orange"], rot=(math.radians(15), 0, 0))
    add_cylinder("Goku_LegR", 0.012, 0.065, (0.15, sy_r + 0.018, gz + 0.040), col, mats["fig_orange"], rot=(math.radians(-15), 0, 0))
    add_box("Goku_Torso", (0.028, 0.038, 0.052), (0.15, sy_r, gz + 0.095), col, mats["fig_orange"], bevel=0.005)
    add_sphere("Goku_Head", 0.017, (0.15, sy_r, gz + 0.135), col, mats["fig_skin"])
    add_sphere("Goku_Hair", 0.024, (0.148, sy_r, gz + 0.152), col, mats["fig_gold"], scale=(0.9, 1.0, 1.35))

    # Ice-Blue Mechanical Keyboard
    ky = 2.66
    add_box("Keyboard_Case", (0.135, 0.325, 0.024), (0.37, ky, top_z + 0.012), col, mats["keycap_white"], rot=(0, math.radians(5), 0), bevel=0.004)
    add_box("Keyboard_KeysCenter", (0.095, 0.235, 0.014), (0.372, ky - 0.01, top_z + 0.026), col, mats["keycap_blue"], rot=(0, math.radians(5), 0), bevel=0.002)
    add_box("Keyboard_KeysBorder", (0.115, 0.055, 0.014), (0.372, ky + 0.125, top_z + 0.026), col, mats["keycap_white"], rot=(0, math.radians(5), 0), bevel=0.002)

    # White Wireless Mouse & Magnetic Charger Stand
    add_sphere("Desk_Mouse", 0.032, (0.37, 2.94, top_z + 0.014), col, mats["keycap_white"], scale=(1.55, 0.95, 0.55))
    add_cylinder("Desk_PhoneStand_Base", 0.032, 0.008, (0.28, 2.88, top_z + 0.004), col, mats["keycap_white"])
    add_cylinder("Desk_PhoneStand_Stem", 0.006, 0.055, (0.28, 2.88, top_z + 0.032), col, mats["keycap_white"])
    add_cylinder("Desk_PhoneStand_Pad", 0.026, 0.010, (0.28, 2.88, top_z + 0.068), col, mats["keycap_white"], rot=(0, math.radians(70), 0))

    # Midnight MacBook (partially open clamshell angled on front-left edge, matching Photos 2 & 3!)
    mb_x, mb_y = 0.46, 2.22
    mb_rot = math.radians(-30)
    add_box("MacBook_Base", (0.22, 0.31, 0.010), (mb_x, mb_y, top_z + 0.005), col, mats["macbook_navy"], rot=(0, 0, mb_rot), bevel=0.002)
    # Hinge on +X edge, lid lifted slightly ~28 deg toward user/bed
    hinge_off_x = math.cos(mb_rot) * 0.10
    hinge_off_y = math.sin(mb_rot) * 0.10
    add_box(
        "MacBook_Lid", (0.218, 0.308, 0.006),
        (mb_x + hinge_off_x * 0.08, mb_y + hinge_off_y * 0.08, top_z + 0.056),
        col, mats["macbook_navy"], rot=(0, math.radians(26), mb_rot), bevel=0.002,
    )

    # Second Laptop on Riser + Books + Controller + Organizer
    ry = 3.12
    add_box_bounds("RightRiser_Top", 0.14, 0.34, ry - 0.14, ry + 0.14, top_z + 0.08, top_z + 0.095, col, mats["table_wood"], bevel=0.002)
    add_box_bounds("RightRiser_LegS", 0.15, 0.33, ry - 0.135, ry - 0.115, top_z, top_z + 0.08, col, mats["black_metal"])
    add_box_bounds("RightRiser_LegN", 0.15, 0.33, ry + 0.115, ry + 0.135, top_z, top_z + 0.08, col, mats["black_metal"])
    add_box_bounds("Desk_Book_Red", 0.16, 0.32, ry - 0.09, ry + 0.08, top_z, top_z + 0.022, col, mats["book_red"])
    add_box_bounds("Desk_Book_Blue", 0.16, 0.31, ry - 0.08, ry + 0.07, top_z + 0.022, top_z + 0.044, col, mats["book_blue"])
    add_box_bounds("Laptop2_Base", 0.14, 0.35, ry - 0.15, ry + 0.15, top_z + 0.095, top_z + 0.112, col, mats["laptop_silver"], bevel=0.003)
    add_box("Laptop2_Lid", (0.20, 0.295, 0.007), (0.145, ry, top_z + 0.20), col, mats["laptop_silver"], rot=(0, math.radians(80), 0), bevel=0.002)
    add_box("Desk_Gamepad", (0.10, 0.15, 0.032), (0.43, 3.18, top_z + 0.016), col, mats["rack_grey"], rot=(0, 0, math.radians(15)), bevel=0.010)
    add_box_bounds("Desk_Organizer", 0.40, 0.56, 3.30, 3.46, top_z, top_z + 0.08, col, mats["box_black"], bevel=0.003)

    # Wooden Study Chair
    cx, cy = 0.78, 2.58
    ch_rot = math.radians(8.0)
    seat_z = 0.45
    sw, sd = 0.42, 0.43

    def chair_part(name, size, local_pos, mat, local_rot=(0, 0, 0), bevel=0.004):
        p = Vector(local_pos)
        p.rotate(Euler((0, 0, ch_rot), 'XYZ'))
        world_pos = (cx + p.x, cy + p.y, p.z)
        world_rot = (local_rot[0], local_rot[1], local_rot[2] + ch_rot)
        return add_box(name, size, world_pos, col, mat, rot=world_rot, bevel=bevel)

    chair_part("Chair_Seat", (sd, sw, 0.028), (0.0, 0.0, seat_z), mats["chair_seat"], bevel=0.005)
    chair_part("Chair_Rail_F", (0.03, sw - 0.04, 0.045), (-sd / 2 + 0.03, 0, seat_z - 0.035), mats["chair_wood"])
    chair_part("Chair_Rail_B", (0.03, sw - 0.04, 0.045), (sd / 2 - 0.03, 0, seat_z - 0.035), mats["chair_wood"])
    chair_part("Chair_Rail_L", (sd - 0.04, 0.03, 0.045), (0, -sw / 2 + 0.03, seat_z - 0.035), mats["chair_wood"])
    chair_part("Chair_Rail_R", (sd - 0.04, 0.03, 0.045), (0, sw / 2 - 0.03, seat_z - 0.035), mats["chair_wood"])
    chair_part("Chair_Leg_FL", (0.036, 0.036, seat_z - 0.01), (-sd / 2 + 0.03, -sw / 2 + 0.03, (seat_z - 0.01) / 2), mats["chair_wood"])
    chair_part("Chair_Leg_FR", (0.036, 0.036, seat_z - 0.01), (-sd / 2 + 0.03, sw / 2 - 0.03, (seat_z - 0.01) / 2), mats["chair_wood"])
    chair_part("Chair_Post_BL", (0.038, 0.036, 0.82), (sd / 2 - 0.02, -sw / 2 + 0.03, 0.41), mats["chair_wood"], local_rot=(0, math.radians(5), 0))
    chair_part("Chair_Post_BR", (0.038, 0.036, 0.82), (sd / 2 - 0.02, sw / 2 - 0.03, 0.41), mats["chair_wood"], local_rot=(0, math.radians(5), 0))
    chair_part("Chair_Stretcher_L", (sd - 0.06, 0.026, 0.032), (0, -sw / 2 + 0.03, 0.16), mats["chair_wood"])
    chair_part("Chair_Stretcher_R", (sd - 0.06, 0.026, 0.032), (0, sw / 2 - 0.03, 0.16), mats["chair_wood"])
    chair_part("Chair_Stretcher_B", (0.026, sw - 0.06, 0.032), (sd / 2 - 0.02, 0, 0.18), mats["chair_wood"])
    chair_part("Chair_BackMid", (0.020, sw - 0.04, 0.055), (sd / 2 + 0.005, 0, 0.60), mats["chair_wood"], local_rot=(0, math.radians(5), 0))
    chair_part("Chair_BackTop", (0.024, sw + 0.02, 0.115), (sd / 2 + 0.018, 0, 0.77), mats["chair_wood"], local_rot=(0, math.radians(6), 0), bevel=0.006)

    # Interlocking Wooden Framed Picture on West Wall (NO Z-fighting: vertical bars stepped slightly forward!)
    fy, fz = 2.08, 1.66
    fw, fh = 0.28, 0.24
    add_box_bounds("WallFrame_Top", 0.0, 0.022, fy - fw / 2 - 0.024, fy + fw / 2 + 0.024, fz + fh / 2 - 0.015, fz + fh / 2 + 0.012, col_cutaway_hide, mats["frame_wood"], bevel=0.003)
    add_box_bounds("WallFrame_Bot", 0.0, 0.022, fy - fw / 2 - 0.024, fy + fw / 2 + 0.024, fz - fh / 2 - 0.012, fz - fh / 2 + 0.015, col_cutaway_hide, mats["frame_wood"], bevel=0.003)
    add_box_bounds("WallFrame_Left", 0.003, 0.027, fy - fw / 2 - 0.012, fy - fw / 2 + 0.015, fz - fh / 2 - 0.024, fz + fh / 2 + 0.024, col_cutaway_hide, mats["frame_wood"], bevel=0.003)
    add_box_bounds("WallFrame_Right", 0.003, 0.027, fy + fw / 2 - 0.015, fy + fw / 2 + 0.012, fz - fh / 2 - 0.024, fz + fh / 2 + 0.024, col_cutaway_hide, mats["frame_wood"], bevel=0.003)
    add_box_bounds("WallFrame_Art", 0.006, 0.015, fy - fw / 2 + 0.012, fy + fw / 2 - 0.012, fz - fh / 2 + 0.012, fz + fh / 2 - 0.012, col_cutaway_hide, mats["frame_art"])

    # Grey Molded Plastic Stool
    st_x, st_y = 0.25, 1.56
    st_h = 0.44
    add_box("Stool_Top", (0.28, 0.28, 0.032), (st_x, st_y, st_h - 0.016), col, mats["stool_grey"], bevel=0.012)
    for sx_s in [-1, 1]:
        for sy_s in [-1, 1]:
            add_box(
                f"Stool_Leg_{sx_s}_{sy_s}", (0.042, 0.042, st_h - 0.02),
                (st_x + sx_s * 0.135, st_y + sy_s * 0.135, (st_h - 0.02) / 2),
                col, mats["stool_grey"], rot=(sy_s * math.radians(7.0), -sx_s * math.radians(7.0), 0), bevel=0.006,
            )
    add_box("Stool_Bar1", (0.26, 0.022, 0.030), (st_x, st_y + 0.145, 0.14), col, mats["stool_grey"])
    add_box("Stool_Bar2", (0.26, 0.022, 0.030), (st_x, st_y - 0.145, 0.14), col, mats["stool_grey"])
    add_box("Stool_Bar3", (0.022, 0.26, 0.030), (st_x + 0.145, st_y, 0.14), col, mats["stool_grey"])
    add_box("Stool_Bar4", (0.022, 0.26, 0.030), (st_x - 0.145, st_y, 0.14), col, mats["stool_grey"])


# ==============================================================================
# 4. 3D PRINTER STATION (BAMBU LAB A1 + AMS LITE, FOLDING TABLE, BINS, CLOCK)
# ==============================================================================

def build_3d_printer_station(mats):
    col = get_or_create_collection("04_3D_Printer_Station")
    col_cutaway_hide = get_or_create_collection("01c_FrontWalls_Cutaway")

    tx0, tx1 = 1.78, 2.62
    ty0, ty1 = 0.03, 0.55
    tcx, tcy = (tx0 + tx1) * 0.5, (ty0 + ty1) * 0.5
    th = 0.72

    add_box_bounds("PrinterTable_Top", tx0, tx1, ty0, ty1, th - 0.022, th, col, mats["table_wood"], bevel=0.004)
    for side_x, tilt in [(tx0 + 0.10, -math.radians(8)), (tx1 - 0.10, math.radians(8))]:
        add_box(f"PrinterTable_LegF_{side_x:.2f}", (0.022, 0.022, th - 0.01), (side_x, ty1 - 0.06, (th - 0.01) / 2), col, mats["black_metal"], rot=(0, tilt, 0))
        add_box(f"PrinterTable_LegB_{side_x:.2f}", (0.022, 0.022, th - 0.01), (side_x, ty0 + 0.06, (th - 0.01) / 2), col, mats["black_metal"], rot=(0, tilt, 0))
        add_box(f"PrinterTable_SideBar_{side_x:.2f}", (0.020, ty1 - ty0 - 0.12, 0.020), (side_x, tcy, 0.15), col, mats["black_metal"])
    add_box_bounds("PrinterTable_UnderFrame", tx0 + 0.08, tx1 - 0.08, ty0 + 0.06, ty1 - 0.06, th - 0.045, th - 0.022, col, mats["black_metal"])

    # Bambu Lab A1 + AMS Lite
    px, py, pz = 2.20, 0.30, th
    add_box_bounds("BambuA1_Base", px - 0.175, px + 0.175, py - 0.17, py + 0.17, pz, pz + 0.055, col, mats["printer_white"], bevel=0.006)
    add_box_bounds("BambuA1_Bed", px - 0.135, px + 0.135, py - 0.135, py + 0.135, pz + 0.062, pz + 0.075, col, mats["black_metal"], bevel=0.002)
    add_box_bounds("BambuA1_BedPlate", px - 0.130, px + 0.130, py - 0.130, py + 0.130, pz + 0.075, pz + 0.080, col, mats["rack_grey"])
    add_box("BambuA1_Screen", (0.085, 0.014, 0.052), (px - 0.145, py + 0.175, pz + 0.060), col, mats["printer_lcd"], rot=(math.radians(-22), 0, 0), bevel=0.003)

    add_box_bounds("BambuA1_ColL", px + 0.165, px + 0.210, py - 0.04, py + 0.04, pz, pz + 0.45, col, mats["printer_alu"], bevel=0.004)
    add_box_bounds("BambuA1_ColR", px - 0.210, px - 0.165, py - 0.04, py + 0.04, pz, pz + 0.45, col, mats["printer_alu"], bevel=0.004)
    add_box_bounds("BambuA1_TopBeam", px - 0.210, px + 0.210, py - 0.035, py + 0.035, pz + 0.415, pz + 0.455, col, mats["printer_alu"], bevel=0.004)
    add_box_bounds("BambuA1_XRail", px - 0.20, px + 0.21, py - 0.025, py + 0.025, pz + 0.18, pz + 0.215, col, mats["printer_alu"], bevel=0.003)
    add_box_bounds("BambuA1_Toolhead", px + 0.12, px + 0.185, py - 0.045, py + 0.055, pz + 0.155, pz + 0.255, col, mats["printer_white"], bevel=0.006)
    add_box_bounds("BambuA1_PurgeBox", px + 0.21, px + 0.27, py - 0.05, py + 0.06, pz, pz + 0.045, col, mats["rack_grey"], bevel=0.003)

    ams_z = pz + 0.455
    add_box_bounds("AMSLite_Mount", px - 0.055, px + 0.055, py - 0.045, py + 0.045, ams_z, ams_z + 0.22, col, mats["printer_alu"], bevel=0.005)
    add_box_bounds("AMSLite_Arms", px - 0.15, px + 0.15, py - 0.025, py + 0.025, ams_z + 0.09, ams_z + 0.125, col, mats["printer_alu"])
    for sx_off, tag in [(-0.145, "R"), (0.145, "L")]:
        sp_pos = (px + sx_off, py + 0.03, ams_z + 0.115)
        add_cylinder(f"AMS_Spool_{tag}_FlangeF", 0.102, 0.008, (sp_pos[0], sp_pos[1] + 0.032, sp_pos[2]), col, mats["spool_black"], rot=(math.pi / 2, 0, 0))
        add_cylinder(f"AMS_Spool_{tag}_FlangeB", 0.102, 0.008, (sp_pos[0], sp_pos[1] - 0.032, sp_pos[2]), col, mats["spool_black"], rot=(math.pi / 2, 0, 0))
        add_cylinder(f"AMS_Spool_{tag}_Filament", 0.088, 0.058, sp_pos, col, mats["monitor_black"], rot=(math.pi / 2, 0, 0))
        add_cylinder(f"AMS_Spool_{tag}_Hub", 0.028, 0.072, sp_pos, col, mats["printer_white"], rot=(math.pi / 2, 0, 0))

    add_tube_curve(
        "AMS_PTFE_Tube1",
        [(px + 0.03, py + 0.03, ams_z + 0.21), (px + 0.09, py + 0.06, ams_z + 0.30), (px + 0.20, py + 0.05, pz + 0.44), (px + 0.16, py + 0.02, pz + 0.25)],
        0.0035, col, mats["printer_white"]
    )
    add_tube_curve(
        "AMS_PTFE_Tube2",
        [(px - 0.03, py + 0.03, ams_z + 0.21), (px + 0.05, py + 0.08, ams_z + 0.32), (px + 0.18, py + 0.07, pz + 0.42), (px + 0.15, py + 0.02, pz + 0.25)],
        0.0035, col, mats["printer_white"]
    )
    add_tube_curve(
        "Printer_PowerCord",
        [(px - 0.17, py - 0.08, pz + 0.03), (1.85, 0.18, 0.78), (1.70, 0.08, 0.90), (1.61, 0.035, 1.06)],
        0.004, col_cutaway_hide, mats["black_metal"]
    )

    # White Electric Toothbrush + small red screwdriver & tools on right of table (Photos 5 & 6)
    add_cylinder("Toothbrush_Base", 0.024, 0.015, (2.51, 0.34, pz + 0.008), col, mats["printer_white"])
    add_cylinder("Toothbrush_Handle", 0.012, 0.145, (2.51, 0.34, pz + 0.085), col, mats["printer_white"])
    add_cylinder("Toothbrush_Neck", 0.005, 0.065, (2.51, 0.34, pz + 0.185), col, mats["printer_white"])
    add_box("Table_Screwdriver", (0.10, 0.014, 0.014), (1.94, 0.44, pz + 0.007), col, mats["red_plastic"], rot=(0, 0, math.radians(22)))
    add_box("Table_CardNotes", (0.11, 0.075, 0.008), (1.89, 0.47, pz + 0.004), col, mats["tote_cream"], rot=(0, 0, math.radians(-10)))

    # Two Stacked Clear Plastic Storage Bins with visible red side latches
    for i, bz0 in enumerate([0.0, 0.265]):
        add_box_bounds(f"StorageBin_{i+1}_Body", tcx - 0.24, tcx + 0.24, 0.10, 0.46, bz0 + 0.005, bz0 + 0.245, col, mats["bin_clear"], bevel=0.012)
        add_box_bounds(f"StorageBin_{i+1}_Lid", tcx - 0.25, tcx + 0.25, 0.09, 0.47, bz0 + 0.242, bz0 + 0.265, col, mats["bin_lid"], bevel=0.008)
        add_box_bounds(f"StorageBin_{i+1}_LatchL", tcx - 0.262, tcx - 0.24, 0.24, 0.34, bz0 + 0.19, bz0 + 0.255, col, mats["red_plastic"], bevel=0.003)
        add_box_bounds(f"StorageBin_{i+1}_LatchR", tcx + 0.24, tcx + 0.262, 0.24, 0.34, bz0 + 0.19, bz0 + 0.255, col, mats["red_plastic"], bevel=0.003)
    add_box("Bin_InnerKeyboard", (0.30, 0.12, 0.025), (tcx + 0.03, 0.36, 0.33), col, mats["keycap_white"], rot=(math.radians(35), 0, 0))
    add_box("Bin_InnerBox", (0.34, 0.24, 0.16), (tcx, 0.28, 0.10), col, mats["cardboard"])

    # Vintage Black-Framed Wall Clock on South Wall
    ck_x, ck_z = 1.66, 2.22
    add_cylinder("WallClock_Frame", 0.22, 0.052, (ck_x, 0.026, ck_z), col_cutaway_hide, mats["clock_frame"], vertices=48, rot=(math.pi / 2, 0, 0))
    add_cylinder("WallClock_Dial", 0.182, 0.010, (ck_x, 0.048, ck_z), col_cutaway_hide, mats["clock_face"], vertices=48, rot=(math.pi / 2, 0, 0), cap_uv=True)
    add_box("WallClock_HourHand", (0.012, 0.006, 0.115), (ck_x + 0.038, 0.056, ck_z - 0.026), col_cutaway_hide, mats["clock_frame"], rot=(0, math.radians(-125), 0))
    add_box("WallClock_MinHand", (0.009, 0.006, 0.155), (ck_x + 0.048, 0.058, ck_z - 0.038), col_cutaway_hide, mats["clock_frame"], rot=(0, math.radians(-132), 0))


# ==============================================================================
# 5. STORAGE, CARDBOARD BOXES, METAL RACK, SILVER CURTAIN, BROWN ALMIRAH
# ==============================================================================

def build_east_and_storage(mats):
    col = get_or_create_collection("05_Storage_And_East_Wall")

    # SE Corner Cardboard Boxes Stack (Photos 4 & 5)
    add_box_bounds("Box_AsianPaints", 2.76, 3.32, 0.04, 0.50, 0.0, 0.36, col, mats["cardboard"], bevel=0.004)
    add_box_bounds("Box_GlassFragile", 3.35, 3.92, 0.04, 0.54, 0.0, 0.39, col, mats["cardboard"], bevel=0.004)
    # Black RC Helicopter display box with front clear window & red stripe accent
    add_box_bounds("Box_Helicopter", 3.36, 3.90, 0.22, 0.50, 0.39, 0.62, col, mats["box_black"], bevel=0.004)
    add_box_bounds("Box_Heli_Window", 3.55, 3.85, 0.495, 0.505, 0.44, 0.58, col, mats["box_heli_window"], bevel=0.002)
    add_box_bounds("Box_Heli_RedAccent", 3.38, 3.54, 0.495, 0.505, 0.49, 0.52, col, mats["red_plastic"])
    # Dark box + White MacBook Air box + Notebook stacked behind/above
    add_box_bounds("Box_BlackFlat", 3.24, 3.74, 0.05, 0.36, 0.39, 0.49, col, mats["box_black"], bevel=0.003)
    add_box_bounds("Box_MacBookAir", 3.28, 3.72, 0.07, 0.34, 0.49, 0.57, col, mats["desk_white"], bevel=0.003)
    add_box_bounds("Box_NotebookTop", 3.32, 3.68, 0.09, 0.32, 0.57, 0.61, col, mats["tote_cream"], bevel=0.002)
    add_cylinder("Rolled_Mat", 0.036, 0.44, (3.60, 0.30, 0.64), col, mats["tote_cream"], rot=(0, math.pi / 2, math.radians(8)))

    # Slouched folded cream canvas tote bag (flat folded cloth silhouette + strap loops!)
    add_box("Tote_Bag_Base", (0.44, 0.28, 0.095), (3.06, 0.30, 0.405), col, mats["tote_cream"], rot=(0, math.radians(-5), math.radians(10)), bevel=0.025)
    add_box("Tote_Bag_FoldTop", (0.34, 0.22, 0.055), (3.10, 0.26, 0.465), col, mats["tote_cream"], rot=(math.radians(8), math.radians(-12), math.radians(6)), bevel=0.020)
    add_tube_curve("Tote_Bag_Strap", [(3.22, 0.36, 0.43), (3.34, 0.40, 0.46), (3.32, 0.28, 0.42), (3.20, 0.26, 0.41)], 0.008, col, mats["tote_cream"])

    # Dark Charcoal 5-Tier Metal Shelving Rack on East Wall (Photo 4)
    rx0, rx1 = 3.58, 3.98
    ry0, ry1 = 1.18, 2.00
    rh = 1.90
    post = 0.032
    for px in [rx0, rx1 - post]:
        for py in [ry0, ry1 - post]:
            add_box_bounds(f"Rack_Post_{px:.2f}_{py:.2f}", px, px + post, py, py + post, 0.0, rh, col, mats["rack_grey"])
    for idx, sz in enumerate([0.06, 0.54, 0.96, 1.40, 1.88]):
        add_box_bounds(f"Rack_Shelf_{idx+1}", rx0, rx1, ry0, ry1, sz, sz + 0.025, col, mats["rack_grey"], bevel=0.002)

    add_box_bounds("Rack_WhiteTower", 3.62, 3.94, 1.32, 1.86, 0.085, 0.50, col, mats["desk_white"], bevel=0.006)
    add_box_bounds("Rack_OrangeBox", 3.64, 3.88, 1.24, 1.48, 0.565, 0.65, col, mats["fig_orange"], bevel=0.003)
    add_box_bounds("Rack_WhiteBox", 3.64, 3.88, 1.30, 1.56, 0.65, 0.74, col, mats["desk_white"], bevel=0.003)
    add_box_bounds("Rack_Gadget1", 3.64, 3.86, 1.40, 1.66, 0.985, 1.05, col, mats["box_black"], bevel=0.003)
    for bi, (by, bh, bmat) in enumerate([
        (1.28, 0.14, mats["desk_white"]),
        (1.36, 0.16, mats["keycap_blue"]),
        (1.44, 0.13, mats["desk_white"]),
        (1.52, 0.17, mats["silver_metal"]),
        (1.60, 0.12, mats["box_black"]),
    ]):
        add_cylinder(f"Rack_Bottle_{bi}", 0.024, bh, (3.72, by, 1.425 + bh / 2), col, bmat)
    add_box_bounds("Rack_MotherboardBox", 3.62, 3.94, 1.24, 1.64, 1.905, 1.98, col, mats["box_black"], bevel=0.003)

    # Silver-Grey Pleated Window Curtain on East Wall (Photo 1)
    cy0, cy1 = 2.02, 3.02
    cz0, cz1 = 0.42, 2.22
    add_cylinder("EastCurtain_Rod", 0.012, 1.10, (ROOM_W - 0.07, (cy0 + cy1) * 0.5, cz1 + 0.03), col, mats["silver_metal"], rot=(math.pi / 2, 0, 0))
    c_mesh = bpy.data.meshes.new("East_Curtain_mesh")
    bm = bmesh.new()
    nu, nv = 46, 14
    grid = []
    for iv in range(nv + 1):
        row = []
        tz = iv / nv
        z = cz0 + tz * (cz1 - cz0)
        for iu in range(nu + 1):
            ty = iu / nu
            y = cy0 + ty * (cy1 - cy0)
            pleat = 0.044 * math.sin(ty * 12.0 * math.pi)
            x = (ROOM_W - 0.07) + pleat * (0.65 + 0.35 * (1.0 - tz))
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for iv in range(nv):
        for iu in range(nu):
            bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
    bm.to_mesh(c_mesh)
    bm.free()
    c_obj = bpy.data.objects.new("East_Curtain", c_mesh)
    c_obj.data.materials.append(mats["curtain_silver"])
    for poly in c_mesh.polygons:
        poly.use_smooth = True
    link_obj(c_obj, col)

    # Chestnut-Brown Steel Almirah in NE Corner (facing South -Y, Photo 1)
    ax0, ax1 = 3.09, 3.97
    ay0, ay1 = 3.04, 3.53
    ah = 1.90
    acx = (ax0 + ax1) * 0.5

    for lx in [ax0 + 0.04, ax1 - 0.04]:
        for ly in [ay0 + 0.04, ay1 - 0.04]:
            add_box(f"Almirah_Leg_{lx:.2f}_{ly:.2f}", (0.05, 0.05, 0.06), (lx, ly, 0.03), col, mats["almirah_brown"])
    add_box_bounds("Almirah_Body", ax0, ax1, ay0 + 0.02, ay1, 0.06, ah, col, mats["almirah_brown"], bevel=0.006)
    add_box_bounds("Almirah_Door_L", ax0 + 0.015, acx - 0.004, ay0, ay0 + 0.022, 0.09, ah - 0.03, col, mats["almirah_brown"], bevel=0.003)
    add_box_bounds("Almirah_Door_R", acx + 0.004, ax1 - 0.015, ay0, ay0 + 0.022, 0.09, ah - 0.03, col, mats["almirah_brown"], bevel=0.003)
    add_box_bounds("Almirah_LockPlate", acx - 0.025, acx + 0.005, ay0 - 0.006, ay0 + 0.002, 1.18, 1.24, col, mats["silver_metal"])
    add_cylinder("Almirah_KeyShaft", 0.004, 0.045, (acx - 0.010, ay0 - 0.022, 1.21), col, mats["silver_metal"], rot=(math.pi / 2, 0, 0))
    add_cylinder("Almirah_KeyHead", 0.015, 0.005, (acx - 0.010, ay0 - 0.044, 1.20), col, mats["silver_metal"], rot=(0, math.pi / 2, 0))
    add_cylinder("Almirah_Handle", 0.007, 0.09, (acx + 0.055, ay0 - 0.015, 0.98), col, mats["silver_metal"], rot=(0, math.pi / 2, 0))
    add_box_bounds("Almirah_Sticker", ax1 - 0.30, ax1 - 0.14, ay0 - 0.003, ay0 + 0.002, 1.66, 1.74, col, mats["tote_cream"])
    # Folded patterned cloth on top of almirah (Photo 1)
    add_box("Almirah_TopCloth", (0.64, 0.40, 0.14), (acx + 0.04, ay0 + 0.24, ah + 0.07), col, mats["cloth_top"], bevel=0.045)
    add_box("Almirah_TopClothDrape", (0.20, 0.035, 0.20), (ax0 + 0.22, ay0 + 0.008, ah - 0.03), col, mats["cloth_top"], rot=(math.radians(8), 0, 0), bevel=0.014)


# ==============================================================================
# LIGHTING & CAMERAS
# ==============================================================================

def setup_lighting():
    col_l = get_or_create_collection("06_Lighting_And_Cameras")

    world = bpy.data.worlds.new("RoomWorld")
    bpy.context.scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.025, 0.025, 0.03, 1.0)
        bg.inputs["Strength"].default_value = 0.20

    def add_area_light(name, loc, energy, size_x, size_y, color=(1.0, 0.96, 0.89), rot=(0, 0, 0)):
        ld = bpy.data.lights.new(name=name, type='AREA')
        ld.energy = energy
        ld.shape = 'RECTANGLE'
        ld.size = size_x
        ld.size_y = size_y
        ld.color = color
        lo = bpy.data.objects.new(name=name, object_data=ld)
        lo.location = loc
        lo.rotation_euler = rot
        return link_obj(lo, col_l)

    # Balanced indoor LED lighting (warm-neutral 4000K, natural contrast & shadows)
    add_area_light("Light_Tray_SW", (1.10, 1.35, CEIL_TOP_Z - 0.06), 62.0, 0.40, 0.40, (1.0, 0.96, 0.90))
    add_area_light("Light_Tray_NW", (1.10, 2.38, CEIL_TOP_Z - 0.06), 62.0, 0.40, 0.40, (1.0, 0.96, 0.90))
    add_area_light("Light_Tray_E", (2.92, 1.82, CEIL_TOP_Z - 0.06), 68.0, 0.50, 0.65, (1.0, 0.95, 0.88))
    add_area_light("Light_SoftFill", (2.00, 1.75, 2.40), 18.0, 1.6, 1.4, (1.0, 0.95, 0.88))

    pt = bpy.data.lights.new(name="Light_FanBlue", type='POINT')
    pt.energy = 3.0
    pt.color = (0.12, 0.40, 1.0)
    pt.shadow_soft_size = 0.06
    po = bpy.data.objects.new("Light_FanBlue", pt)
    po.location = (2.02, 1.82, 2.46)
    link_obj(po, col_l)


def create_aimed_camera(name, eye, target, lens=22.0, col=None):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.clip_start = 0.05
    cam_data.clip_end = 50.0
    cam_obj = bpy.data.objects.new(name, cam_data)
    cam_obj.location = eye
    direction = Vector(target) - Vector(eye)
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    if col is not None:
        link_obj(cam_obj, col)
    else:
        bpy.context.scene.collection.objects.link(cam_obj)
    return cam_obj


def configure_render(samples=48, res_x=1152, res_y=864):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = -0.35


def render_all_views():
    col_l = get_or_create_collection("06_Lighting_And_Cameras")
    scene = bpy.context.scene

    cameras = [
        # 1. Matches Photo 1: Clean Bed + Almirah + Curtain + Ceiling
        ("cam_01_bed_almirah", (0.55, 1.05, 1.48), (2.48, 3.25, 1.02), 21.0),
        # 2. Matches Photos 2 & 3: Computer Desk + Chair + Picture Frame + Bed Left Edge
        ("cam_02_desk_setup", (1.12, 1.22, 1.38), (0.35, 2.75, 0.92), 23.0),
        # 3. Matches Photos 4, 5 & 6: South Wall (3D Printer + Clock + Boxes + Door 2 + Rack)
        ("cam_03_printer_south", (2.15, 2.48, 1.45), (2.42, 0.15, 0.98), 20.0),
        # 4. Matches Photos 10 & 11: West Wall + Ceiling Fan & Dark Wood Panel
        ("cam_04_west_wall", (3.62, 1.52, 1.45), (0.40, 1.85, 1.38), 18.0),
    ]

    for cname, eye, target, lens in cameras:
        cam = create_aimed_camera(cname, eye, target, lens=lens, col=col_l)
        scene.camera = cam
        scene.render.filepath = os.path.join(RENDER_DIR, f"{cname}.png")
        bpy.ops.render.render(write_still=True)

    # 5. Cutaway Isometric Dollhouse Overview (cleanly hide ceiling & front-wall collections!)
    cam_iso = create_aimed_camera("cam_05_cutaway_overview", (-2.6, -2.5, 4.1), (2.15, 1.90, 0.85), lens=32.0, col=col_l)
    prev_hidden = []
    for cname in ["01b_Ceiling_And_Fan", "01c_FrontWalls_Cutaway"]:
        c = bpy.data.collections.get(cname)
        if c:
            for o in c.objects:
                prev_hidden.append((o, o.hide_render))
                o.hide_render = True

    # Slightly brighten exposure just for the open-top cutaway shot
    old_exp = scene.view_settings.exposure
    scene.view_settings.exposure = -0.05
    scene.camera = cam_iso
    scene.render.filepath = os.path.join(RENDER_DIR, "cam_05_cutaway_overview.png")
    bpy.ops.render.render(write_still=True)

    # Restore visibility & exposure before saving .blend and exporting .glb
    scene.view_settings.exposure = old_exp
    for o, old_val in prev_hidden:
        o.hide_render = old_val
    scene.camera = bpy.data.objects["cam_01_bed_almirah"]


def save_and_export():
    blend_path = os.path.join(OUT_DIR, "my_room.blend")
    glb_path = os.path.join(OUT_DIR, "my_room.glb")

    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_cameras=True,
        export_lights=True,
        use_visible=True,
    )
    print(f"SAVED_BLEND: {blend_path} ({os.path.getsize(blend_path)} bytes)")
    print(f"EXPORTED_GLB: {glb_path} ({os.path.getsize(glb_path)} bytes)")


def main():
    clear_scene()
    mats = build_materials()
    build_architecture(mats)
    build_clean_bed(mats)
    build_computer_desk_area(mats)
    build_3d_printer_station(mats)
    build_east_and_storage(mats)
    setup_lighting()
    configure_render(samples=48, res_x=1152, res_y=864)
    render_all_views()
    save_and_export()


if __name__ == "__main__":
    main()
