"""
Renders the Messenger Extension icon with Blender in background mode.

    blender --background --factory-startup --python-exit-code 1 --python scripts/blender/icon.py -- <out_dir> [--samples N] [--master FILE] [--preview FILE]

Builds the scene from scratch (no .blend file to keep in sync):
a chat bubble in solid Messenger blue (#0866FF), lit for gentle depth, holding a
white chat list: three avatar dots with name bars of shrinking length, the way
the list folds down into the dock.
It renders one 1024 px master with a transparent background, then scales it
down with OpenImageIO (bundled with Blender) to every size the browsers use.
"""

import argparse
import math
import os
import sys
import tempfile

import bpy

# ---------------------------------------------------------------- arguments

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))

raw_argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
parser = argparse.ArgumentParser(prog="icon.py")
parser.add_argument("out_dir", nargs="?", default=os.path.join(REPO_ROOT, "public", "icon"))
parser.add_argument("--samples", type=int, default=96)
parser.add_argument("--master", default=None)
parser.add_argument("--preview", default=None)
opts = parser.parse_args(raw_argv)

OUT_DIR = os.path.abspath(opts.out_dir)
SAMPLES = opts.samples
EXPLICIT_MASTER = opts.master is not None
if EXPLICIT_MASTER:
    MASTER_PATH = os.path.abspath(opts.master)
else:
    fd, MASTER_PATH = tempfile.mkstemp(prefix="messenger-extension-icon-", suffix=".png")
    os.close(fd)
PREVIEW_PATH = os.path.abspath(opts.preview) if opts.preview else None
MASTER = 1024
SIZES = [16, 32, 48, 96, 128]

# Messenger's primary blue (sRGB hex).
BLUE = "#0866FF"


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value: str):
    value = value.lstrip("#")
    r, g, b = (int(value[i : i + 2], 16) / 255 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), 1.0)


# ---------------------------------------------------------------- scene

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = MASTER
scene.render.resolution_y = MASTER
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "16"
scene.render.filter_size = 1.2
try:
    # Keep the brand colors as they are instead of a filmic tone curve.
    scene.view_settings.view_transform = "Standard"
except TypeError:
    pass
scene.view_settings.look = "None"

world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs["Color"].default_value = (0.9, 0.92, 1.0, 1.0)
bg.inputs["Strength"].default_value = 0.35


# ---------------------------------------------------------------- shapes

def superellipse(cx, cy, rx, ry, n=4.0, steps=200, start=0.0, end=2 * math.pi):
    pts = []
    for i in range(steps + 1):
        t = start + (end - start) * i / steps
        c, s = math.cos(t), math.sin(t)
        x = cx + rx * math.copysign(abs(c) ** (2 / n), c)
        y = cy + ry * math.copysign(abs(s) ** (2 / n), s)
        pts.append((x, y))
    return pts


def quad_bezier(p0, p1, p2, steps=24):
    out = []
    for i in range(1, steps + 1):
        t = i / steps
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]
        out.append((x, y))
    return out


def bubble_outline():
    """Squircle body with a tail at the bottom left, as one closed outline."""
    a1, a2 = math.radians(196), math.radians(244)
    body = superellipse(0.06, 0.06, 0.92, 0.88, n=3.6, steps=260, start=a2, end=a1 + 2 * math.pi)
    p_start, p_end = body[-1], body[0]
    tip = (-0.98, -0.98)
    tail = quad_bezier(p_start, (-0.72, -0.42), tip, 18)
    tail += quad_bezier(tip, (-0.56, -0.86), p_end, 18)[:-1]
    return body + tail


def rounded_rect(x0, y0, x1, y1, r, steps=10):
    pts = []
    corners = [(x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)]
    for cx, cy, a in corners:
        for i in range(steps + 1):
            t = math.radians(a + 90 * i / steps)
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return pts


def circle(cx, cy, r, steps=64):
    return [(cx + r * math.cos(2 * math.pi * i / steps), cy + r * math.sin(2 * math.pi * i / steps)) for i in range(steps)]


def solid(name, outline, z, extrude, bevel, material):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    curve.extrude = extrude
    curve.bevel_depth = bevel
    curve.bevel_resolution = 10
    spline = curve.splines.new("POLY")
    spline.points.add(len(outline) - 1)
    for p, (x, y) in zip(spline.points, outline):
        p.co = (x, y, 0.0, 1.0)
    spline.use_cyclic_u = True
    obj = bpy.data.objects.new(name, curve)
    obj.location.z = z
    obj.data.materials.append(material)
    scene.collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------- materials

def set_bsdf_input(bsdf, names, value):
    for name in names:
        if name in bsdf.inputs:
            bsdf.inputs[name].default_value = value
            return


def blue_material():
    mat = bpy.data.materials.new("Bubble")
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_rgba(BLUE)
    # A little self-glow keeps the blue true on dark toolbars; the lights add the depth.
    set_bsdf_input(bsdf, ("Emission Color", "Emission"), hex_rgba(BLUE))
    set_bsdf_input(bsdf, ("Emission Strength",), 0.15)
    bsdf.inputs["Roughness"].default_value = 0.38
    set_bsdf_input(bsdf, ("Coat Weight", "Clearcoat"), 0.35)
    set_bsdf_input(bsdf, ("Coat Roughness", "Clearcoat Roughness"), 0.15)
    return mat


def white_material():
    mat = bpy.data.materials.new("Glyph")
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
    bsdf.inputs["Roughness"].default_value = 0.4
    set_bsdf_input(bsdf, ("Emission Color", "Emission"), (1, 1, 1, 1))
    set_bsdf_input(bsdf, ("Emission Strength",), 0.25)
    return mat


bubble_mat = blue_material()
glyph_mat = white_material()

# ---------------------------------------------------------------- objects

BUBBLE_EXTRUDE, BUBBLE_BEVEL = 0.06, 0.12
solid("Bubble", bubble_outline(), 0.0, BUBBLE_EXTRUDE, BUBBLE_BEVEL, bubble_mat)

front = BUBBLE_EXTRUDE + BUBBLE_BEVEL
rows = [(0.44, 0.62), (0.06, 0.44), (-0.32, 0.26)]  # (y, bar end x): shrinking names = a list folding into a dock
for i, (y, bar_end) in enumerate(rows):
    solid(f"Avatar{i}", circle(-0.36, y, 0.15), front, 0.015, 0.03, glyph_mat)
    solid(f"Name{i}", rounded_rect(-0.12, y - 0.065, bar_end, y + 0.065, 0.065), front, 0.015, 0.03, glyph_mat)

# ---------------------------------------------------------------- camera and lights

cam_data = bpy.data.cameras.new("Camera")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 2.3
cam = bpy.data.objects.new("Camera", cam_data)
cam.location = (0.0, -0.02, 10.0)
scene.collection.objects.link(cam)
scene.camera = cam


def area_light(name, location, rotation, energy, size, color=(1, 1, 1)):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    obj.rotation_euler = [math.radians(a) for a in rotation]
    scene.collection.objects.link(obj)


area_light("Key", (-2.5, 3.0, 5.0), (-30, -25, 0), 300, 4.0)
area_light("Fill", (3.0, -2.0, 4.0), (25, 30, 0), 140, 5.0)
area_light("Rim", (0.0, 4.0, 1.2), (-75, 0, 0), 120, 3.0)

# ---------------------------------------------------------------- render

os.makedirs(OUT_DIR, exist_ok=True)
master_path = MASTER_PATH
os.makedirs(os.path.dirname(master_path), exist_ok=True)
scene.render.filepath = master_path
try:
    bpy.ops.render.render(write_still=True)
    print(f"[icon] rendered {master_path}")

    try:
        import OpenImageIO as oiio

        src = oiio.ImageBuf(master_path)
        for size in SIZES:
            roi = oiio.ROI(0, size, 0, size, 0, 1, 0, 4)
            dst = oiio.ImageBufAlgo.resize(src, filtername="lanczos3", roi=roi)
            path = os.path.join(OUT_DIR, f"{size}.png")
            if not dst.write(path, "uint8"):
                raise RuntimeError(f"Failed to write {path}: {dst.geterror()}")
            print(f"[icon] wrote {path}")
        if PREVIEW_PATH:
            os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
            roi = oiio.ROI(0, 256, 0, 256, 0, 1, 0, 4)
            dst = oiio.ImageBufAlgo.resize(src, filtername="lanczos3", roi=roi)
            if not dst.write(PREVIEW_PATH, "uint8"):
                raise RuntimeError(f"Failed to write {PREVIEW_PATH}: {dst.geterror()}")
            print(f"[icon] wrote {PREVIEW_PATH}")
    except ImportError:
        # Fallback: render each size directly (including preview if requested).
        for size in SIZES:
            scene.render.resolution_x = scene.render.resolution_y = size
            scene.render.image_settings.color_depth = "8"
            scene.render.filepath = os.path.join(OUT_DIR, f"{size}.png")
            bpy.ops.render.render(write_still=True)
            print(f"[icon] rendered {scene.render.filepath}")
        if PREVIEW_PATH:
            os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
            scene.render.resolution_x = scene.render.resolution_y = 256
            scene.render.image_settings.color_depth = "8"
            scene.render.filepath = PREVIEW_PATH
            bpy.ops.render.render(write_still=True)
            print(f"[icon] rendered {PREVIEW_PATH}")
finally:
    if not EXPLICIT_MASTER and os.path.exists(master_path):
        os.remove(master_path)
