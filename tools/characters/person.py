"""Shared helpers: a realistic MakeHuman (CC0) body with face, eyes, brows, teeth and beard, in Blender."""
import os, math
import bpy
import numpy as np
from mathutils import Vector
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

DATA = LocationService.get_user_data()
TARGETS = LocationService.get_mpfb_data('targets')


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import addon_utils
    addon_utils.enable('bl_ext.user_default.mpfb')


def material(name, color=None, image=None, rough=0.6, metal=0.0, alpha=False, normal=None, normal_strength=1.0, tint=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if color:
        b.inputs['Base Color'].default_value = (*color, 1)
    if image:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image if not isinstance(image, str) else bpy.data.images.load(image)
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha:
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = normal if not isinstance(normal, str) else bpy.data.images.load(normal)
        t.image.colorspace_settings.name = 'Non-Color'
        n = nt.nodes.new('ShaderNodeNormalMap')
        n.inputs['Strength'].default_value = normal_strength
        nt.links.new(t.outputs['Color'], n.inputs['Color'])
        nt.links.new(n.outputs['Normal'], b.inputs['Normal'])
    return m


def set_material(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.material_index = 0


def make_body(spec):
    macro = TargetService.get_default_macro_info_dict()
    macro.update(gender=1.0, age=spec['age'], muscle=spec.get('muscle', 0.5), weight=spec.get('weight', 0.55),
                 height=spec.get('height', 0.55), proportions=spec.get('proportions', 0.6))
    macro['race'] = spec.get('race', dict(caucasian=0.85, asian=0.1, african=0.05))
    body = HumanService.create_human(macro_detail_dict=macro, mask_helpers=True)
    for t, w in spec.get('targets', {}).items():
        folder, name = t.split('/')
        names = [f'l-{name}', f'r-{name}'] if name.startswith('*') else [name]
        if name.startswith('*'):
            names = [f'l-{name[1:]}', f'r-{name[1:]}']
        for n in names:
            TargetService.load_target(body, os.path.join(TARGETS, folder, n + '.target.gz'), weight=w, name=n)
    body.name = 'Body'
    return body


def asset(body, rel, kind):
    before = set(bpy.data.objects)
    HumanService.add_mhclo_asset(os.path.join(DATA, rel), body, asset_type=kind, subdiv_levels=0, set_up_rigging=False,
                                 interpolate_weights=False, import_subrig=False, import_weights=False)
    new = [o for o in bpy.data.objects if o not in before]
    assert len(new) == 1, new
    return new[0]


def look_at(o, target):
    o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()


def studio(samples=48):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'
        p.get_devices()
        for d in p.devices:
            d.use = True
        s.cycles.device = 'GPU'
    except Exception as e:
        print('cpu render', e)
    w = bpy.data.worlds.new('w'); s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.09, 0.075, 0.06, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.6
    for loc, e, size, col in [((-1.6, -2.2, 2.7), 95, 1.2, (1, 0.86, 0.68)), ((2.2, -1.4, 1.9), 30, 1.8, (0.7, 0.82, 1)), ((0.8, 2.0, 2.8), 90, 0.8, (1, 0.85, 0.65))]:
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = col
        o = bpy.data.objects.new('l', l); o.location = loc; s.collection.objects.link(o); look_at(o, (0, 0, 1.3))
    s.view_settings.view_transform = 'AgX'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam
    return cam


def shoot(cam, path, loc, target, lens=70, size=(800, 1000)):
    s = bpy.context.scene
    cam.location = loc; look_at(cam, target); cam.data.lens = lens
    s.render.resolution_x, s.render.resolution_y = size
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
