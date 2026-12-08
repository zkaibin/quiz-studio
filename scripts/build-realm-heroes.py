# Rebuild Realm Quest heroes with Blender 4.5 LTS + the MIT VRM add-on.
# Headless:
#   BLENDER_USER_SCRIPTS=$HOME/blender-scripts \
#   blender --background --python scripts/build-realm-heroes.py
#
# Geometry, textures, rig, expressions and clips are generated here.
# Nothing is traced from an existing series.
import json
import math
import os
import resource
import sys

try:
    sys.stdout.reconfigure(line_buffering=True)
except Exception:
    pass

import bpy
import bmesh
import numpy as np
from mathutils import Vector

def stage(msg):
    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    with open("/tmp/hero-stage.txt", "a", encoding="utf-8") as handle:
        handle.write(f"{msg} rss_kb={rss}\n")


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(ROOT, "assets", "realm")
os.makedirs(OUT_DIR, exist_ok=True)

# Character faces -Y (Blender front). Z is up. The VRM exporter converts to glTF Y-up.
CHARACTERS = [
    {
        "file": "ren-kai",
        "name": "Ren Kai",
        "scale": 1.0,
        "feminine": False,
        "skin": (0.95, 0.76, 0.62),
        "hair": (0.18, 0.11, 0.08),
        "hair_hi": (0.93, 0.78, 0.42),
        "outfit": (0.08, 0.48, 0.46),
        "cloth": (0.94, 0.90, 0.82),
        "wrap": (0.98, 0.42, 0.40),
        "boot": (0.22, 0.16, 0.13),
        "accent": (0.96, 0.74, 0.18),
        "eye": (0.05, 0.42, 0.40),
        "hair_style": "spikes",
        "outfit_style": "gi",
        "emblem": "sun",
    },
    {
        "file": "kael-voss",
        "name": "Kael Voss",
        "scale": 1.02,
        "feminine": False,
        "skin": (0.86, 0.66, 0.50),
        "hair": (0.72, 0.74, 0.78),
        "hair_hi": (0.95, 0.96, 0.98),
        "outfit": (0.12, 0.16, 0.38),
        "cloth": (0.93, 0.94, 0.96),
        "wrap": (0.75, 0.78, 0.82),
        "boot": (0.10, 0.10, 0.14),
        "accent": (0.82, 0.16, 0.22),
        "eye": (0.45, 0.12, 0.16),
        "hair_style": "swept",
        "outfit_style": "coat",
        "emblem": "chevron",
    },
    {
        "file": "mira-sol",
        "name": "Mira Sol",
        "scale": 0.98,
        "feminine": True,
        "skin": (0.93, 0.74, 0.62),
        "hair": (0.86, 0.68, 0.28),
        "hair_hi": (1.0, 0.92, 0.62),
        "outfit": (0.10, 0.12, 0.16),
        "cloth": (0.18, 0.42, 0.72),
        "wrap": (0.20, 0.72, 0.70),
        "boot": (0.12, 0.12, 0.14),
        "accent": (0.95, 0.78, 0.28),
        "eye": (0.12, 0.38, 0.62),
        "hair_style": "bob",
        "outfit_style": "gadget",
        "emblem": "spark",
    },
    {
        "file": "orin-quill",
        "name": "Orin Quill",
        "scale": 1.14,
        "feminine": False,
        "skin": (0.62, 0.42, 0.30),
        "hair": (0.12, 0.08, 0.10),
        "hair_hi": (0.55, 0.40, 0.48),
        "outfit": (0.32, 0.16, 0.38),
        "cloth": (0.78, 0.62, 0.42),
        "wrap": (0.55, 0.36, 0.22),
        "boot": (0.18, 0.10, 0.12),
        "accent": (0.78, 0.62, 0.28),
        "eye": (0.35, 0.22, 0.12),
        "hair_style": "long",
        "outfit_style": "robe",
        "emblem": "quill",
    },
    {
        "file": "vesper-lane",
        "name": "Vesper Lane",
        "scale": 1.04,
        "feminine": True,
        "skin": (0.90, 0.78, 0.74),
        "hair": (0.72, 0.62, 0.82),
        "hair_hi": (0.95, 0.90, 0.98),
        "outfit": (0.36, 0.16, 0.48),
        "cloth": (0.86, 0.78, 0.92),
        "wrap": (0.78, 0.62, 0.28),
        "boot": (0.20, 0.10, 0.22),
        "accent": (0.92, 0.76, 0.28),
        "eye": (0.42, 0.16, 0.48),
        "hair_style": "updo",
        "outfit_style": "gown",
        "emblem": "diamond",
    },
    {
        "file": "pia-brook",
        "name": "Pia Brook",
        "scale": 0.96,
        "feminine": True,
        "skin": (0.93, 0.73, 0.58),
        "hair": (0.35, 0.2, 0.12),
        "hair_hi": (0.82, 0.62, 0.36),
        "outfit": (0.2, 0.55, 0.72),
        "cloth": (0.95, 0.9, 0.8),
        "wrap": (0.95, 0.78, 0.4),
        "boot": (0.28, 0.18, 0.12),
        "accent": (0.95, 0.72, 0.28),
        "eye": (0.15, 0.35, 0.42),
        "hair_style": "bob",
        "outfit_style": "coat",
        "emblem": "sun",
    },
]


def enable_addon():
    if "io_scene_vrm" not in bpy.context.preferences.addons:
        bpy.ops.preferences.addon_enable(module="io_scene_vrm")


def clear_scene():
    # Operator select-all misses the startup cube in background mode.
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block in (
        bpy.data.meshes, bpy.data.armatures, bpy.data.materials,
        bpy.data.images, bpy.data.actions,
    ):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def new_image(name, w, h, painter):
    img = bpy.data.images.new(name, w, h, alpha=True)
    buf = np.zeros((h, w, 4), dtype=np.float32)
    painter(buf)
    img.pixels.foreach_set(buf.reshape(-1))
    img.pack()
    return img


def paint_skin(buf, skin):
    h, w, _ = buf.shape
    yy, xx = np.mgrid[0:h, 0:w]
    v = 1.0 - (yy / h) * 0.12
    buf[..., 0] = skin[0] * v
    buf[..., 1] = skin[1] * v
    buf[..., 2] = skin[2] * v
    buf[..., 3] = 1
    # cheek blush
    for cx in (0.32, 0.68):
        dx = (xx / w - cx) / 0.08
        dy = (yy / h - 0.62) / 0.06
        m = np.clip(1 - (dx * dx + dy * dy), 0, 1)
        buf[..., 0] = np.clip(buf[..., 0] + m * 0.12, 0, 1)
        buf[..., 1] = np.clip(buf[..., 1] - m * 0.04, 0, 1)


def paint_hair(buf, dark, hi):
    h, w, _ = buf.shape
    yy, xx = np.mgrid[0:h, 0:w]
    buf[..., 0] = dark[0]
    buf[..., 1] = dark[1]
    buf[..., 2] = dark[2]
    buf[..., 3] = 1
    band = np.abs(xx / w - 0.28) < 0.07
    fade = 1 - yy / h * 0.35
    buf[band, 0] = hi[0] * fade[band]
    buf[band, 1] = hi[1] * fade[band]
    buf[band, 2] = hi[2] * fade[band]


def paint_cloth(buf, color, fold=True):
    h, w, _ = buf.shape
    yy, xx = np.mgrid[0:h, 0:w]
    shade = 0.82 + 0.18 * np.sin(xx / w * math.pi * 6) if fold else 1
    shade = shade * (0.92 + 0.08 * (1 - yy / h))
    buf[..., 0] = color[0] * shade
    buf[..., 1] = color[1] * shade
    buf[..., 2] = color[2] * shade
    buf[..., 3] = 1


def paint_eye(buf, iris):
    h, w, _ = buf.shape
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy = (xx / w - 0.5) * 2, (yy / h - 0.5) * 2
    r = np.sqrt(cx * cx + cy * cy)
    buf[..., 0] = 0.96
    buf[..., 1] = 0.96
    buf[..., 2] = 0.98
    buf[..., 3] = 1
    eye = r < 0.55
    buf[eye, 0] = iris[0]
    buf[eye, 1] = iris[1]
    buf[eye, 2] = iris[2]
    pupil = r < 0.22
    buf[pupil, 0] = 0.04
    buf[pupil, 1] = 0.03
    buf[pupil, 2] = 0.05
    glint = (np.abs(cx + 0.16) < 0.08) & (np.abs(cy - 0.16) < 0.08)
    buf[glint] = (1, 1, 1, 1)


def paint_emblem(buf, kind, accent, cloth):
    h, w, _ = buf.shape
    buf[..., 0] = accent[0]
    buf[..., 1] = accent[1]
    buf[..., 2] = accent[2]
    buf[..., 3] = 1
    yy, xx = np.mgrid[0:h, 0:w]
    nx, ny = xx / w - 0.5, yy / h - 0.5
    if kind == "sun":
        mask = (nx * nx + (ny + 0.05) ** 2) < 0.08
        wave = np.abs(ny - 0.22 - np.sin(nx * 16) * 0.04) < 0.03
        buf[mask | wave, 0] = cloth[0]
        buf[mask | wave, 1] = cloth[1]
        buf[mask | wave, 2] = cloth[2]
    elif kind == "chevron":
        mask = np.abs(ny) < 0.08 + np.abs(nx) * 0.4
        buf[mask, 0] = cloth[0]
        buf[mask, 1] = cloth[1]
        buf[mask, 2] = cloth[2]
    elif kind == "spark":
        mask = (np.abs(nx) < 0.06) | (np.abs(ny) < 0.06)
        buf[mask] = (1, 1, 1, 1)
    elif kind == "quill":
        mask = (np.abs(nx - ny * 0.2) < 0.04) & (np.abs(ny) < 0.35)
        buf[mask, 0] = cloth[0]
        buf[mask, 1] = cloth[1]
        buf[mask, 2] = cloth[2]
    else:
        mask = (np.abs(nx) + np.abs(ny)) < 0.22
        buf[mask, 0] = cloth[0]
        buf[mask, 1] = cloth[1]
        buf[mask, 2] = cloth[2]


def make_material(name, color, image=None, toony=0.92, outline=0.004):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = 0.55
        if image and "Base Color" in bsdf.inputs:
            tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
            tex.image = image
            mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    mtoon = mat.vrm_addon_extension.mtoon1
    mtoon.enabled = True
    try:
        mtoon.pbr_metallic_roughness.base_color_factor = (*color, 1)
    except Exception:
        pass
    try:
        mtoon.shading_toony_factor = toony
        mtoon.extensions.vrmc_materials_mtoon.outline_width_mode = "worldCoordinates"
        mtoon.extensions.vrmc_materials_mtoon.outline_width_factor = outline
        mtoon.parametric_rim_color_factor = (1, 0.92, 0.85, 1)
    except Exception as err:
        print("mtoon factors", name, err)
    if image is not None:
        try:
            mtoon.pbr_metallic_roughness.base_color_texture.index.source = image
        except Exception as err:
            print("mtoon tex", name, err)
    return mat


def assign(obj, mat):
    obj.data.materials.append(mat)


def only(obj):
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def uv_smart(obj):
    only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=66, island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def shade(obj):
    only(obj)
    bpy.ops.object.shade_smooth()


def add_bone(arm, name, head, tail, parent=None):
    bone = arm.edit_bones.new(name)
    bone.head = Vector(head)
    bone.tail = Vector(tail)
    bone.use_connect = False
    if parent:
        bone.parent = arm.edit_bones[parent]
    return bone


def build_armature(spec):
    s = spec["scale"]
    fem = 0.9 if spec["feminine"] else 1.0
    arm_data = bpy.data.armatures.new("humanoid")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    hip_z = 0.92 * s
    add_bone(arm_data, "hips", (0, 0, hip_z), (0, 0.02, hip_z + 0.06 * s))
    add_bone(arm_data, "spine", (0, 0, hip_z + 0.08 * s), (0, 0, hip_z + 0.22 * s), "hips")
    add_bone(arm_data, "chest", (0, 0, hip_z + 0.24 * s), (0, 0, hip_z + 0.40 * s), "spine")
    add_bone(arm_data, "neck", (0, 0, hip_z + 0.42 * s), (0, 0, hip_z + 0.50 * s), "chest")
    add_bone(arm_data, "head", (0, 0, hip_z + 0.52 * s), (0, 0, hip_z + 0.68 * s), "neck")
    for side, sign in (("left", 1), ("right", -1)):
        sx = sign * fem
        add_bone(arm_data, f"{side}_shoulder", (0.06 * sx, 0, hip_z + 0.38 * s), (0.12 * sx, 0, hip_z + 0.38 * s), "chest")
        add_bone(arm_data, f"{side}_upper_arm", (0.16 * sx, 0, hip_z + 0.38 * s), (0.38 * sx, 0, hip_z + 0.38 * s), f"{side}_shoulder")
        add_bone(arm_data, f"{side}_lower_arm", (0.38 * sx, 0, hip_z + 0.38 * s), (0.58 * sx, 0, hip_z + 0.36 * s), f"{side}_upper_arm")
        add_bone(arm_data, f"{side}_hand", (0.58 * sx, 0, hip_z + 0.36 * s), (0.66 * sx, 0, hip_z + 0.35 * s), f"{side}_lower_arm")
        # Thumb plus four fingers, posable into a fist.
        add_bone(arm_data, f"{side}_thumb", (0.64 * sx, -0.02, hip_z + 0.37 * s), (0.68 * sx, -0.045, hip_z + 0.38 * s), f"{side}_hand")
        for i, name in enumerate(("index", "middle", "ring", "little")):
            zoff = (0.012 - i * 0.008) * s
            add_bone(
                arm_data, f"{side}_{name}",
                (0.66 * sx, -0.008 * i, hip_z + 0.35 * s + zoff),
                (0.74 * sx, -0.01 * i, hip_z + 0.345 * s + zoff),
                f"{side}_hand",
            )
        add_bone(arm_data, f"{side}_upper_leg", (0.09 * sx, 0, hip_z - 0.02 * s), (0.09 * sx, 0.01, hip_z - 0.42 * s), "hips")
        add_bone(arm_data, f"{side}_lower_leg", (0.09 * sx, 0.01, hip_z - 0.42 * s), (0.09 * sx, 0, hip_z - 0.80 * s), f"{side}_upper_leg")
        add_bone(arm_data, f"{side}_foot", (0.09 * sx, 0, hip_z - 0.80 * s), (0.09 * sx, -0.12, hip_z - 0.84 * s), f"{side}_lower_leg")
    # Hair tip and belt bones for a little secondary motion.
    add_bone(arm_data, "hair_tip", (0, 0.02, hip_z + 0.78 * s), (0, -0.02, hip_z + 0.92 * s), "head")
    add_bone(arm_data, "belt", (0, -0.02, hip_z + 0.02 * s), (0, -0.08, hip_z + 0.02 * s), "hips")
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def sculpt_head(obj):
    me = obj.data
    for v in me.vertices:
        z = v.co.z
        if z < -0.01:
            pinch = 1 - min(1.0, (-z) / 0.09) * 0.42
            v.co.x *= pinch
        if v.co.y > 0.01:
            v.co.y *= 0.78
        if z < -0.035 and v.co.y < 0:
            v.co.y -= 0.01
            v.co.z -= 0.008
        # small nose
        if abs(v.co.x) < 0.015 and -0.02 < z < 0.015 and v.co.y < -0.05:
            v.co.y -= 0.016
    only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(me)
    bm.faces.ensure_lookup_table()
    bm.normal_update()

    def center(face):
        return face.calc_center_median()

    for side in (1, -1):
        faces = []
        for face in bm.faces:
            c = center(face)
            if c.x * side > 0.018 and abs(c.x) < 0.055 and c.y < -0.045 and -0.005 < c.z < 0.03:
                faces.append(face)
        if len(faces) >= 2:
            bmesh.ops.inset_region(bm, faces=faces, thickness=0.0035, depth=-0.005)
    mouth = []
    for face in bm.faces:
        c = center(face)
        if abs(c.x) < 0.025 and c.z < -0.04 and c.y < -0.04:
            mouth.append(face)
    if len(mouth) >= 2:
        bmesh.ops.inset_region(bm, faces=mouth, thickness=0.0025, depth=-0.003)
    bmesh.update_edit_mesh(me)
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.subdivide(number_cuts=1)
    bpy.ops.object.mode_set(mode="OBJECT")
    shade(obj)


def add_shape_keys(head):
    head.shape_key_add(name="Basis")
    blink = head.shape_key_add(name="blink")
    shout = head.shape_key_add(name="aa")
    happy = head.shape_key_add(name="happy")
    determined = head.shape_key_add(name="determined")
    basis = head.data.shape_keys.key_blocks["Basis"]
    for i, v in enumerate(head.data.vertices):
        co = basis.data[i].co
        if -0.01 < co.z < 0.035 and co.y < -0.04 and abs(co.x) > 0.015:
            blink.data[i].co = co + Vector((0, 0.004, -0.012))
        if co.z < -0.04 and abs(co.x) < 0.03 and co.y < -0.04:
            shout.data[i].co = co + Vector((0, -0.01, -0.012 if co.z < -0.055 else 0.006))
            happy.data[i].co = co + Vector((math.copysign(0.006, co.x or 1), -0.004, 0.006))
        if co.z > 0.02 and abs(co.x) > 0.02 and co.y < -0.03:
            determined.data[i].co = co + Vector((0, -0.004, -0.008))


def primitive(kind, **kwargs):
    op = getattr(bpy.ops.mesh, kind)
    op(**kwargs)
    return bpy.context.object


def hair_card(name, start, end, width, mat, bone_weights=None):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=6, y_subdivisions=18, size=1)
    obj = bpy.context.object
    obj.name = name
    start, end = Vector(start), Vector(end)
    direction = end - start
    length = direction.length or 1
    for v in obj.data.vertices:
        t = (v.co.y + 0.5)
        side = v.co.x
        pos = start + direction * t
        # bend back a little
        pos.y += math.sin(t * math.pi) * 0.03
        sideways = Vector((1, 0, 0)) if abs(direction.z) > abs(direction.x) else Vector((0, 0, 1))
        pos += sideways * side * width
        v.co = pos
    assign(obj, mat)
    uv_smart(obj)
    return obj


def build_meshes(spec, arm):
    s = spec["scale"]
    fem = spec["feminine"]
    skin_img = new_image(spec["file"] + "_skin", 1024, 1024, lambda b: paint_skin(b, spec["skin"]))
    hair_img = new_image(spec["file"] + "_hair", 1024, 512, lambda b: paint_hair(b, spec["hair"], spec["hair_hi"]))
    cloth_img = new_image(spec["file"] + "_cloth", 1024, 1024, lambda b: paint_cloth(b, spec["outfit"]))
    pants_img = new_image(spec["file"] + "_pants", 512, 512, lambda b: paint_cloth(b, spec["cloth"], False))
    eye_img = new_image(spec["file"] + "_eye", 256, 256, lambda b: paint_eye(b, spec["eye"]))
    emblem_img = new_image(
        spec["file"] + "_emblem", 256, 256,
        lambda b: paint_emblem(b, spec["emblem"], spec["accent"], spec["outfit"]),
    )
    skin_m = make_material("skin", spec["skin"], skin_img, 0.96, 0.0025)
    hair_m = make_material("hair", spec["hair"], hair_img, 0.9, 0.004)
    cloth_m = make_material("outfit", spec["outfit"], cloth_img, 0.94, 0.004)
    pants_m = make_material("pants", spec["cloth"], pants_img, 0.9, 0.003)
    wrap_m = make_material("wraps", spec["wrap"], None, 0.95, 0.002)
    boot_m = make_material("boots", spec["boot"], None, 0.9, 0.003)
    eye_m = make_material("eyes", (1, 1, 1), eye_img, 0.99, 0.001)
    emblem_m = make_material("emblem", spec["accent"], emblem_img, 0.85, 0.002)
    lash_m = make_material("lashes", (0.08, 0.05, 0.05), None, 1, 0.001)

    hip_z = 0.92 * s
    head = primitive("primitive_uv_sphere_add", segments=32, ring_count=20, radius=0.105 * s, location=(0, 0, hip_z + 0.62 * s))
    head.name = "head_mesh"
    sculpt_head(head)
    add_shape_keys(head)
    assign(head, skin_m)
    uv_smart(head)

    neck = primitive("primitive_cylinder_add", vertices=16, radius=0.045 * s, depth=0.08 * s, location=(0, 0, hip_z + 0.46 * s))
    assign(neck, skin_m)
    torso_r = (0.13 if fem else 0.15) * s
    torso = primitive("primitive_cylinder_add", vertices=40, radius=torso_r, depth=0.42 * s, location=(0, 0, hip_z + 0.22 * s))
    torso.name = "gi"
    # A couple of fold rings.
    for v in torso.data.vertices:
        band = abs((v.co.z - (hip_z + 0.22 * s)) / (0.21 * s))
        if 0.15 < band < 0.35 or 0.55 < band < 0.75:
            v.co.y -= 0.012 * s
            v.co.x *= 1.04
    assign(torso, cloth_m)
    uv_smart(torso)
    shade(torso)

    belt = primitive("primitive_torus_add", major_radius=torso_r * 1.05, minor_radius=0.018 * s, major_segments=24, minor_segments=8, location=(0, 0, hip_z + 0.04 * s))
    belt.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    belt.name = "belt"
    assign(belt, wrap_m if spec["outfit_style"] != "gi" else cloth_m)

    emblem = primitive("primitive_plane_add", size=0.07 * s, location=(0, -torso_r - 0.005, hip_z + 0.28 * s))
    emblem.name = "emblem"
    assign(emblem, emblem_m)
    uv_smart(emblem)

    parts = [head, neck, torso, belt, emblem]
    for side, sign in (("left", 1), ("right", -1)):
        sx = sign * (0.92 if fem else 1)
        upper = primitive(
            "primitive_cylinder_add", vertices=14, radius=0.045 * s, depth=0.22 * s,
            location=(0.27 * sx, 0, hip_z + 0.38 * s), rotation=(0, math.pi / 2, 0),
        )
        assign(upper, cloth_m)
        fore = primitive(
            "primitive_cylinder_add", vertices=12, radius=0.036 * s, depth=0.20 * s,
            location=(0.48 * sx, 0, hip_z + 0.36 * s), rotation=(0, math.pi / 2, 0),
        )
        assign(fore, skin_m)
        wrap = primitive(
            "primitive_cylinder_add", vertices=12, radius=0.042 * s, depth=0.06 * s,
            location=(0.56 * sx, 0, hip_z + 0.355 * s), rotation=(0, math.pi / 2, 0),
        )
        assign(wrap, wrap_m)
        palm = primitive(
            "primitive_cube_add", size=1, location=(0.64 * sx, -0.01, hip_z + 0.35 * s),
        )
        palm.scale = (0.045 * s, 0.03 * s, 0.055 * s)
        bpy.ops.object.transform_apply(scale=True)
        palm.name = f"{side}_palm"
        assign(palm, skin_m)
        thumb = primitive(
            "primitive_cube_add", size=1, location=(0.66 * sx, -0.04, hip_z + 0.38 * s),
        )
        thumb.scale = (0.02 * s, 0.016 * s, 0.028 * s)
        bpy.ops.object.transform_apply(scale=True)
        thumb.name = f"{side}_thumb"
        assign(thumb, skin_m)
        parts += [upper, fore, wrap, palm, thumb]
        for i in range(4):
            finger = primitive(
                "primitive_cube_add", size=1,
                location=(0.70 * sx, -0.012 * i, hip_z + 0.36 * s - i * 0.008 * s),
            )
            finger.scale = (0.035 * s, 0.01 * s, 0.012 * s)
            bpy.ops.object.transform_apply(scale=True)
            finger.name = f"{side}_finger_{i}"
            assign(finger, skin_m)
            parts.append(finger)
        thigh = primitive(
            "primitive_cylinder_add", vertices=16, radius=(0.07 if not fem else 0.065) * s, depth=0.40 * s,
            location=(0.09 * sx, 0, hip_z - 0.22 * s),
        )
        assign(thigh, pants_m if spec["outfit_style"] != "gown" else cloth_m)
        shin = primitive(
            "primitive_cylinder_add", vertices=14, radius=0.048 * s, depth=0.38 * s,
            location=(0.09 * sx, 0, hip_z - 0.60 * s),
        )
        assign(shin, pants_m if spec["outfit_style"] not in ("gown", "robe") else cloth_m)
        boot = primitive(
            "primitive_cube_add", size=1, location=(0.09 * sx, -0.04, hip_z - 0.82 * s),
        )
        boot.scale = (0.05 * s, 0.10 * s, 0.05 * s)
        bpy.ops.object.transform_apply(scale=True)
        assign(boot, boot_m)
        parts += [thigh, shin, boot]
        eye = primitive(
            "primitive_plane_add", size=0.045 * s,
            location=(0.038 * sx, -0.095 * s, hip_z + 0.64 * s),
        )
        eye.name = f"{side}_eye"
        assign(eye, eye_m)
        uv_smart(eye)
        lash = primitive(
            "primitive_cube_add", size=1,
            location=(0.038 * sx, -0.098 * s, hip_z + 0.658 * s),
        )
        lash.scale = (0.028 * s, 0.004 * s, 0.006 * s)
        bpy.ops.object.transform_apply(scale=True)
        lash.name = f"{side}_lash"
        assign(lash, lash_m)
        parts += [eye, lash]

    # Hair cards, not cones.
    hz = hip_z + 0.70 * s
    style = spec["hair_style"]
    cards = []
    if style == "spikes":
        specs = [
            ((0, -0.02, hz), (0, -0.04, hz + 0.20 * s), 0.035),
            ((-0.05, -0.01, hz - 0.02), (-0.08, -0.03, hz + 0.14 * s), 0.03),
            ((0.05, -0.01, hz - 0.02), (0.08, -0.03, hz + 0.14 * s), 0.03),
            ((0, 0.04, hz), (0, 0.08, hz + 0.16 * s), 0.032),
            ((-0.04, 0.03, hz - 0.02), (-0.06, 0.07, hz + 0.12 * s), 0.028),
            ((0.04, 0.03, hz - 0.02), (0.06, 0.07, hz + 0.12 * s), 0.028),
            ((0, -0.05, hz + 0.02), (0, -0.08, hz + 0.08 * s), 0.04),
        ]
    elif style == "swept":
        specs = [
            ((-0.06, 0.02, hz), (0.08, -0.02, hz + 0.10 * s), 0.05),
            ((-0.04, 0.04, hz - 0.02), (0.06, 0.06, hz + 0.08 * s), 0.045),
            ((0.02, -0.02, hz), (0.10, -0.06, hz + 0.06 * s), 0.04),
            ((-0.02, 0.06, hz - 0.04), (0.04, 0.10, hz + 0.02 * s), 0.04),
            ((0.0, 0.01, hz + 0.02), (0.02, -0.08, hz + 0.12 * s), 0.03),
            ((-0.02, -0.02, hz), (-0.08, -0.06, hz + 0.08 * s), 0.028),
        ]
    elif style == "bob":
        specs = [
            ((-0.08, -0.02, hz), (-0.09, -0.04, hz - 0.10 * s), 0.05),
            ((0.08, -0.02, hz), (0.09, -0.04, hz - 0.10 * s), 0.05),
            ((0, -0.06, hz + 0.02), (0, -0.07, hz - 0.02 * s), 0.09),
            ((0, 0.05, hz), (0, 0.06, hz - 0.08 * s), 0.07),
            ((-0.04, 0.02, hz + 0.03), (-0.05, -0.02, hz + 0.08 * s), 0.03),
            ((0.04, 0.02, hz + 0.03), (0.05, -0.02, hz + 0.08 * s), 0.03),
        ]
    elif style == "long":
        specs = [
            ((-0.06, 0.04, hz), (-0.07, 0.06, hz - 0.28 * s), 0.045),
            ((0.06, 0.04, hz), (0.07, 0.06, hz - 0.28 * s), 0.045),
            ((0, 0.06, hz), (0, 0.08, hz - 0.34 * s), 0.06),
            ((0, -0.04, hz + 0.02), (0, -0.05, hz - 0.02 * s), 0.08),
        ]
    else:
        specs = [
            ((-0.04, 0.02, hz + 0.04), (-0.02, -0.02, hz + 0.12 * s), 0.04),
            ((0.04, 0.02, hz + 0.04), (0.02, -0.02, hz + 0.12 * s), 0.04),
            ((0, 0.05, hz), (0, 0.02, hz + 0.10 * s), 0.05),
        ]
    for i, (a, b, width) in enumerate(specs):
        card = hair_card(f"hair_{i}", a, b, width * s, hair_m)
        cards.append(card)
    parts.extend(cards)

    if spec["outfit_style"] == "gown":
        skirt = primitive(
            "primitive_cone_add", vertices=24, radius1=0.22 * s, radius2=0.12 * s, depth=0.45 * s,
            location=(0, 0, hip_z - 0.16 * s),
        )
        assign(skirt, cloth_m)
        parts.append(skirt)
    if spec["outfit_style"] == "robe":
        skirt = primitive(
            "primitive_cone_add", vertices=20, radius1=0.26 * s, radius2=0.16 * s, depth=0.7 * s,
            location=(0, 0, hip_z - 0.22 * s),
        )
        assign(skirt, cloth_m)
        parts.append(skirt)

    for obj in parts:
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.shade_smooth()
    return parts


def subdivide_dense(parts):
    for obj in parts:
        if obj.type != "MESH":
            continue
        if any(tag in obj.name for tag in ("eye", "lash", "emblem", "finger", "thumb", "palm", "belt", "head", "hair")):
            continue
        if len(obj.data.vertices) > 6000:
            continue
        for _ in range(2):
            if len(obj.data.vertices) > 2500:
                break
            only(obj)
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.mesh.subdivide(number_cuts=1)
            bpy.ops.object.mode_set(mode="OBJECT")


def _segment_distance(point, head, tail):
    axis = tail - head
    length2 = axis.length_squared
    if length2 < 1e-8:
        return (point - head).length
    t = max(0.0, min(1.0, (point - head).dot(axis) / length2))
    return (point - (head + axis * t)).length


def skin_to_armature(parts, arm):
    """Nearest-bone weights. Heat weighting a dense mesh blows the memory limit."""
    bones = [
        (bone.name, Vector(bone.head_local), Vector(bone.tail_local))
        for bone in arm.data.bones
    ]
    for obj in parts:
        if obj.type != "MESH":
            continue
        obj.parent = arm
        obj.parent_type = "ARMATURE"
        modifier = obj.modifiers.new(name="Armature", type="ARMATURE")
        modifier.object = arm
        groups = {}
        for name, _, _ in bones:
            groups[name] = obj.vertex_groups.new(name=name)
        for vert in obj.data.vertices:
            point = obj.matrix_world @ vert.co
            ranked = sorted(bones, key=lambda item: _segment_distance(point, item[1], item[2]))
            first, second = ranked[0], ranked[1]
            d1 = _segment_distance(point, first[1], first[2])
            d2 = _segment_distance(point, second[1], second[2])
            if d2 < d1 * 1.45 + 0.02:
                share = d1 / (d1 + d2 + 1e-6)
                groups[first[0]].add([vert.index], 1.0 - share, "REPLACE")
                groups[second[0]].add([vert.index], share, "REPLACE")
            else:
                groups[first[0]].add([vert.index], 1.0, "REPLACE")


def assign_humanoid(arm):
    ext = arm.data.vrm_addon_extension
    ext.spec_version = ext.SPEC_VERSION_VRM1
    bones = ext.vrm1.humanoid.human_bones
    mapping = [
        "hips", "spine", "chest", "neck", "head",
        "left_shoulder", "left_upper_arm", "left_lower_arm", "left_hand",
        "right_shoulder", "right_upper_arm", "right_lower_arm", "right_hand",
        "left_upper_leg", "left_lower_leg", "left_foot",
        "right_upper_leg", "right_lower_leg", "right_foot",
    ]
    # Finger bones stay on the armature for the punch fist, but they are not
    # registered as VRM humanoid fingers (that requires a metacarpal too).
    rename = {}
    for attr in mapping:
        bone_name = rename.get(attr, attr)
        if bone_name in arm.data.bones:
            getattr(bones, attr).node.bone_name = bone_name
    meta = ext.vrm1.meta
    meta.vrm_name = ""  # filled by caller
    meta.avatar_permission = "everyone"
    meta.commercial_usage = "personalNonProfit"
    meta.credit_notation = "required"
    meta.modification = "allowModification"
    meta.allow_redistribution = True


def add_expression(arm, preset_name, mesh_obj, key_name):
    preset = arm.data.vrm_addon_extension.vrm1.expressions.preset
    expr = getattr(preset, preset_name)
    morph = expr.morph_target_binds.add()
    morph.node.bpy_object = mesh_obj
    keys = mesh_obj.data.shape_keys.key_blocks
    morph.index = str(keys.find(key_name))
    morph.weight = 1.0


def pose_bone(arm, name, rot):
    bone = arm.pose.bones.get(name)
    if not bone:
        return
    bone.rotation_mode = "XYZ"
    bone.rotation_euler = rot


def key_all(arm, frame):
    for bone in arm.pose.bones:
        bone.keyframe_insert("rotation_euler", frame=frame)


def reset_pose(arm):
    for bone in arm.pose.bones:
        bone.rotation_mode = "XYZ"
        bone.rotation_euler = (0, 0, 0)


def build_actions(arm):
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    if arm.animation_data is None:
        arm.animation_data_create()

    def clip(name, keys):
        reset_pose(arm)
        action = bpy.data.actions.new(name)
        arm.animation_data.action = action
        if hasattr(arm.animation_data, "action_slot") and getattr(action, "slots", None):
            try:
                arm.animation_data.action_slot = action.slots[0]
            except Exception:
                pass
        for frame, pose in keys:
            reset_pose(arm)
            for bone_name, rot in pose.items():
                pose_bone(arm, bone_name, rot)
            key_all(arm, frame)
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 1, action)
        arm.animation_data.action = None

    swing = {
        "left_upper_arm": (0.4, 0, 0.15),
        "right_upper_arm": (0.4, 0, -0.15),
        "left_lower_arm": (0.2, 0, 0),
        "right_lower_arm": (0.2, 0, 0),
    }
    clip("idle", [
        (1, swing),
        (20, {**swing, "spine": (0.04, 0, 0), "hair_tip": (0.15, 0, 0)}),
        (40, swing),
    ])
    clip("walk", [
        (1, {"left_upper_leg": (0.6, 0, 0), "right_upper_leg": (-0.4, 0, 0), "left_upper_arm": (-0.5, 0, 0.2), "right_upper_arm": (0.5, 0, -0.2)}),
        (12, {"left_upper_leg": (-0.4, 0, 0), "right_upper_leg": (0.6, 0, 0), "left_upper_arm": (0.5, 0, 0.2), "right_upper_arm": (-0.5, 0, -0.2)}),
        (24, {"left_upper_leg": (0.6, 0, 0), "right_upper_leg": (-0.4, 0, 0), "left_upper_arm": (-0.5, 0, 0.2), "right_upper_arm": (0.5, 0, -0.2)}),
    ])
    clip("run", [
        (1, {"left_upper_leg": (0.9, 0, 0), "right_upper_leg": (-0.7, 0, 0), "spine": (0.25, 0, 0), "left_upper_arm": (-0.9, 0, 0.3), "right_upper_arm": (0.9, 0, -0.3)}),
        (8, {"left_upper_leg": (-0.7, 0, 0), "right_upper_leg": (0.9, 0, 0), "spine": (0.25, 0, 0), "left_upper_arm": (0.9, 0, 0.3), "right_upper_arm": (-0.9, 0, -0.3)}),
        (16, {"left_upper_leg": (0.9, 0, 0), "right_upper_leg": (-0.7, 0, 0), "spine": (0.25, 0, 0), "left_upper_arm": (-0.9, 0, 0.3), "right_upper_arm": (0.9, 0, -0.3)}),
    ])
    clip("jump", [
        (1, {"left_upper_leg": (-0.8, 0, 0), "right_upper_leg": (-0.5, 0, 0), "left_upper_arm": (-0.6, 0, 0.4), "right_upper_arm": (-0.4, 0, -0.4)}),
        (10, {"left_upper_leg": (-0.3, 0, 0), "right_upper_leg": (-0.2, 0, 0)}),
    ])
    clip("fly", [
        (1, {"spine": (0.5, 0, 0), "left_upper_arm": (-0.2, 0, 1.1), "right_upper_arm": (-0.2, 0, -1.1), "left_upper_leg": (-0.3, 0, 0), "right_upper_leg": (0.2, 0, 0)}),
        (16, {"spine": (0.45, 0, 0.05), "hair_tip": (0.3, 0, 0), "left_upper_arm": (-0.2, 0, 1.0), "right_upper_arm": (-0.2, 0, -1.0)}),
        (32, {"spine": (0.5, 0, 0), "left_upper_arm": (-0.2, 0, 1.1), "right_upper_arm": (-0.2, 0, -1.1)}),
    ])
    fist = {
        "left_index": (0, 0, 1.2), "left_middle": (0, 0, 1.2), "left_ring": (0, 0, 1.1), "left_little": (0, 0, 1.0), "left_thumb": (0.8, 0, 0.4),
        "right_index": (0, 0, -1.2), "right_middle": (0, 0, -1.2), "right_ring": (0, 0, -1.1), "right_little": (0, 0, -1.0), "right_thumb": (0.8, 0, -0.4),
    }
    clip("punch", [
        (1, {**fist, "right_upper_arm": (0.2, 0, -0.4)}),
        (6, {**fist, "right_upper_arm": (-1.4, 0, -0.5), "spine": (0, 0.4, 0)}),
        (10, {**fist, "right_upper_arm": (0.3, 0, -0.3)}),
        (16, {**fist, "left_upper_arm": (-1.4, 0, 0.5), "spine": (0, -0.35, 0)}),
        (22, fist),
    ])
    clip("kick", [
        (1, {"right_upper_leg": (-0.2, 0, 0)}),
        (8, {"right_upper_leg": (-1.4, 0, 0), "spine": (0.2, 0, -0.2)}),
        (16, {"right_upper_leg": (-0.2, 0, 0)}),
    ])
    clip("special", [
        (1, {"left_upper_arm": (-0.4, 0, 0.6), "right_upper_arm": (-0.2, 0, -0.8)}),
        (12, {"left_upper_arm": (-1.2, 0, 0.4), "right_upper_arm": (-0.3, 0, -1.0), "spine": (-0.1, 0, 0)}),
        (20, {"right_upper_arm": (-0.1, 0, -1.3)}),
    ])
    clip("hit", [
        (1, {"spine": (-0.35, 0, 0), "head": (0.3, 0, 0)}),
        (12, {}),
    ])
    clip("victory", [
        (1, {"left_upper_arm": (-2.4, 0, 0.3), "right_upper_arm": (-2.4, 0, -0.3)}),
        (16, {"left_upper_arm": (-2.2, 0, 0.4), "right_upper_arm": (-2.5, 0, -0.2)}),
        (32, {"left_upper_arm": (-2.4, 0, 0.3), "right_upper_arm": (-2.4, 0, -0.3)}),
    ])
    clip("dawn", [
        (1, swing),
        (14, {"left_upper_arm": (-2.2, 0, 0.6), "right_upper_arm": (-2.2, 0, -0.6), "spine": (-0.15, 0, 0), "head": (-0.2, 0, 0)}),
        (28, {"left_upper_arm": (-2.0, 0, 0.5), "right_upper_arm": (-2.0, 0, -0.5)}),
    ])
    bpy.ops.object.mode_set(mode="OBJECT")


def tri_count():
    total = 0
    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        total += len(obj.data.loop_triangles)
    return total


def export_character(spec):
    stage(f"start {spec['file']}")
    clear_scene()
    stage("cleared")
    arm = build_armature(spec)
    stage(f"armature bones={len(arm.data.bones)}")
    parts = build_meshes(spec, arm)
    stage(f"meshes {len(parts)}")
    subdivide_dense(parts)
    stage("subdivided")
    skin_to_armature(parts, arm)
    stage("skinned")
    assign_humanoid(arm)
    stage("humanoid")
    head = bpy.data.objects["head_mesh"]
    add_expression(arm, "blink", head, "blink")
    add_expression(arm, "aa", head, "aa")
    add_expression(arm, "happy", head, "happy")
    custom = arm.data.vrm_addon_extension.vrm1.expressions.custom.add()
    custom.custom_name = "determined"
    morph = custom.morph_target_binds.add()
    morph.node.bpy_object = head
    morph.index = str(head.data.shape_keys.key_blocks.find("determined"))
    morph.weight = 1.0
    meta = arm.data.vrm_addon_extension.vrm1.meta
    meta.vrm_name = spec["name"]
    meta.version = "1.0.0"
    author = meta.authors.add()
    author.value = "Quiz Studio"
    meta.copyright_information = (
        f"{spec['name']} is an original Quiz Studio character. "
        "Not based on any existing series."
    )
    stage("expressions")
    build_actions(arm)
    stage("actions")
    tris = tri_count()
    print(spec["name"], "triangles", tris)
    path = os.path.join(OUT_DIR, spec["file"] + ".vrm")
    bpy.ops.object.select_all(action="SELECT")
    prefs = bpy.context.preferences.addons["io_scene_vrm"].preferences
    if hasattr(prefs, "export_only_selections"):
        prefs.export_only_selections = False
    hb = arm.data.vrm_addon_extension.vrm1.humanoid.human_bones
    print("assigned hips", hb.hips.node.bone_name, "head", hb.head.node.bone_name)
    import io_scene_vrm.editor.validation as vrm_validation
    original = vrm_validation.WM_OT_vrm_validator.set_error_collection

    def spy(error_collection, state):
        print("VRM ERRORS:")
        for message in state.error_messages:
            print(" -", message)
        print("VRM WARNINGS:")
        for message in state.warning_messages[:8]:
            print(" -", message)
        return original(error_collection, state)

    vrm_validation.WM_OT_vrm_validator.set_error_collection = staticmethod(spy)
    stage("before export")
    result = bpy.ops.export_scene.vrm(
        filepath=path,
        enable_advanced_preferences=True,
        export_gltf_animations=True,
        export_invisibles=False,
        export_only_selections=False,
        ignore_warning=True,
        armature_object_name=arm.name,
    )
    print("EXPORT", result)
    blend_path = os.path.join(OUT_DIR, spec["file"] + ".blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    size = os.path.getsize(blend_path)
    if size > 10 * 1024 * 1024:
        os.remove(blend_path)
        print("blend omitted", spec["file"], size)
    else:
        print("blend", blend_path, size)
    if os.path.exists(path):
        stats = {
            "name": spec["name"],
            "file": spec["file"] + ".vrm",
            "triangles": tris,
            "bytes": os.path.getsize(path),
        }
        with open(os.path.join(OUT_DIR, spec["file"] + ".stats.json"), "w", encoding="utf-8") as handle:
            json.dump(stats, handle)
        print("vrm", path, stats["bytes"], "tris", tris)
    else:
        print("vrm missing after export", path, result)
        raise SystemExit(1)
    if tris < 8000 or tris > 40000:
        print("WARNING triangle count", tris)
    return tris


def main():
    enable_addon()
    only = None
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1:]
        if args:
            only = args[0]
    for spec in CHARACTERS:
        if only and spec["file"] != only:
            continue
        export_character(spec)


if __name__ == "__main__":
    main()
