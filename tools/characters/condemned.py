"""The condemned man at the block: kneeling, bound, blindfolded. A still model in two parts, body and head,
so the app can part them. blender -b --python condemned.py -- <out.glb>"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Vector
import person as P, garment as G, dress as D, motion as K
from people import S
B = G.B; W = os.environ.get('SARAY_WORK', os.path.expanduser('~/Library/Caches/saray-people')) + '/'; F = W + 'condemned_'
out = sys.argv[-1]

P.clear()
b = P.make_body(dict(age=.60, weight=.34, muscle=.55, height=.48, proportions=.55, race=dict(caucasian=.8, asian=.15, african=.05),
                     targets={'nose/nose-hump-incr': .6, 'nose/nose-scale-vert-incr': .3, 'cheek/*cheek-volume-decr': .6, 'cheek/*cheek-bones-incr': .5}))
region = P.asset(b, 'clothes/grinsegold_beard_sigmund_wip/grinsegold_beard_sigmund_wip.mhclo', 'Clothes')
P.TargetService.bake_targets(b)
rig = P.HumanService.add_builtin_rig(b, 'mixamo'); rig.name = 'Rig'
hip = G.bone(rig, 'Hips')[0][2]

im = bpy.data.images.load(P.DATA + '/skins/' + S['mid']); im.scale(2048, 2048)
a = np.empty(2048 * 2048 * 4, 'f'); im.pixels.foreach_get(a); a = a.reshape(2048, 2048, 4)[::-1, :, :3].astype(float)
D.save_image(np.clip(a ** 1.12 * np.array((.80, .78, .73)), 0, 1), F + 'skin.png')
skin_m = P.material('CSkin', image=F + 'skin.png', rough=.66)
linen_n = D.cloth_noise(F + 'linen_n.png')
linen = P.material('CLinen', color=(.33, .28, .20), normal=linen_n, rough=.9, normal_strength=.45)
band_m = P.material('CBand', color=(.045, .038, .035), normal=linen_n, rough=.9)
rope_m = P.material('CRope', color=(.34, .24, .12), rough=.95)
flesh = P.material('CFlesh', color=(.17, .008, .008), rough=.35)
bone_m = P.material('CBone', color=(.62, .52, .40), rough=.5)
hair = P.material('CBeard', image=D.hair_texture(F + 'beard.png', (.09, .06, .045), .08), rough=.65, alpha=True)

skin = G.submesh(b, G.group_mask(b, 'body'), 'CondemnedSkin'); P.set_material(skin, skin_m)
beard = D.beard(region, [skin], hair, chin=.055, cheek=.022, n=1500)
trousers, boots = D.legs(b, rig, hip + .05, linen, linen); bpy.data.objects.remove(boots)

# the blindfold: a band laid on the head at eye height, with a knot behind
hv = G.verts(skin); top = hv[:, 2].max(); eye = top - .118
from mathutils.bvhtree import BVHTree
tr = BVHTree.FromObject(skin, bpy.context.evaluated_depsgraph_get()); cy = float(np.mean(hv[np.abs(hv[:, 2] - eye) < .01][:, 1]))
nu, V = 72, []
rows = [(-.026, .001), (-.022, .006), (-.008, .0075), (.006, .0065), (.020, .0075), (.026, .001)]
for dz, off in rows:
    for i in range(nu):
        t = i / nu * 2 * math.pi; d = Vector((math.sin(t), -math.cos(t), 0)); z = eye + dz + .022 * (1 - math.cos(t)) / 2
        h = max((tr.ray_cast(Vector((0, cy, z + e)) + d * .3, -d)[0] or Vector((0, cy, z)) + d * .08 for e in (-.012, 0, .012)), key=lambda p: (p - Vector((0, cy, p.z))).length)
        r = (Vector((h.x, h.y, 0)) - Vector((0, cy, 0))).length; V.append(Vector((0, cy, z)) + d * (r + off))
blind = D.mesh('Blind', V, D.grid(nu, len(rows), True), [(i / nu * 6, j * .1) for j in range(len(rows)) for i in range(nu)], band_m)
back = max(V, key=lambda p: p.y); extras = [blind, D.gem('Knot', (0, back.y + .008, back.z), (.022, .014, .018), band_m, 2)]
for s in (-1, 1):
    tail = [Vector((s * (.008 + .022 * t) + w * .012, back.y + .012 + .006 * math.sin(t * 5), back.z - .12 * t)) for t in np.linspace(0, 1, 7) for w in (-1, 1)]
    extras.append(D.mesh('Tail', tail, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(6)], [(k % 2, k // 2 * .2) for k in range(14)], band_m))
def rigid(o, n):
    o.vertex_groups.clear(); o.vertex_groups.new(name=B + n).add(range(len(o.data.vertices)), 1, 'REPLACE')
for o in extras + [beard]: rigid(o, 'Head')
for o in [skin, beard, trousers, *extras]:
    for m in list(o.modifiers): o.modifiers.remove(m)
    o.modifiers.new('a', 'ARMATURE').object = rig

# on his knees, throat over the block, wrists tied behind him
m = K.Mover(rig); m.start('kneel'); lean = 62
z = m.head['Hips'].z
m.key(1, rot={'Hips': (lean, 0, 0), 'Spine': (6, 0, 0), 'Spine1': (5, 0, 0), 'Spine2': (2, 0, 0), 'Neck': (6, 0, 0), 'Head': (-2, 0, 0),
              'LeftUpLeg': (-lean + 4, -4, 0), 'RightUpLeg': (-lean + 2, 5, 0), 'LeftLeg': (84, 0, 0), 'RightLeg': (86, 0, 0), 'LeftFoot': (38, 0, 0), 'RightFoot': (42, 0, 0)},
      hands={'Left': ((.03, .17, z + .08), (-.8, .1, -.55), (0, 1, .1)), 'Right': ((-.03, .20, z + .10), (.8, .1, -.55), (0, 1, .1))}, curl={'Left': 34, 'Right': 40})
bpy.context.scene.frame_set(1); dg = bpy.context.evaluated_depsgraph_get()
def still(o):
    e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e); me.transform(e.matrix_world); q = bpy.data.objects.new(o.name + 'S', me); bpy.context.scene.collection.objects.link(q)
    for p in me.polygons: p.use_smooth = True
    return q
pb = rig.pose.bones; at = lambda n: rig.matrix_world @ pb[B + n].head
neck, head = at('Neck'), at('Head'); wl, wr = at('LeftHand'), at('RightHand'); ax = (head - neck).normalized(); cut = neck.lerp(head, .55)
skinS, beardS, trS = still(skin), still(beard), still(trousers); ex = [still(o) for o in extras]
for i, w in enumerate((wl, wr)):   # rope round both wrists
    for k in range(3):
        bpy.ops.mesh.primitive_torus_add(major_radius=.036, minor_radius=.0055, major_segments=28, minor_segments=8, location=w + (at(('Left', 'Right')[i] + 'ForeArm') - w).normalized() * (.004 + .011 * k))
        t = bpy.context.object; t.rotation_mode = 'QUATERNION'; t.rotation_quaternion = (at(('Left', 'Right')[i] + 'ForeArm') - w).to_track_quat('Z', 'Y'); t.data.materials.append(rope_m); ex.append(t)
ropes = ex[len(extras):]; ex = ex[:len(extras)]

def half(src, keep_head):
    q = src.copy(); q.data = src.data.copy(); bpy.context.scene.collection.objects.link(q)
    q.data.materials.append(flesh); q.data.materials.append(bone_m)
    bm = bmesh.new(); bm.from_mesh(q.data)
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=cut, plane_no=ax, clear_inner=keep_head, clear_outer=not keep_head)
    edge = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_valid]
    vs = list({v for e in edge for v in e.verts}); c = sum((v.co for v in vs), Vector()) / len(vs); s = 1 if keep_head else -1
    print('>> cut', len(vs), 'radius', round(max((v.co - c).length for v in vs), 3))
    ring = {v: v for v in vs}
    for scale, dip, mat in ((.93, .004, 1), (.34, .006, 1), (.30, -.004, 2), (0, -.004, 2)):   # skin, flesh, and the bone in the middle
        nxt = {v: bm.verts.new(c + (v.co - c) * scale + ax * s * dip) for v in vs}
        for e in edge:
            a_, b_ = e.verts; f = [ring[a_], ring[b_], nxt[b_], nxt[a_]]
            if len(set(f)) == 4:
                fc = bm.faces.new(f); fc.material_index = len(q.data.materials) - 3 + mat; fc.smooth = False
        ring = nxt
    caps = [f for f in bm.faces if f.material_index >= len(q.data.materials) - 2]; bmesh.ops.remove_doubles(bm, verts=list(ring.values()), dist=1e-5)
    for f in [f for f in caps if f.is_valid]:
        f.normal_update()
        if f.normal.dot(ax) * s > 0: f.normal_flip()
    bm.to_mesh(q.data); bm.free(); return q
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o
top_, low = half(skinS, True), half(skinS, False)
H = join([top_, beardS, *ex], 'CondemnedHead'); Bd = join([low, trS, *ropes], 'CondemnedBody')
floor = min(v.co.z for v in Bd.data.vertices); shift = Vector((-cut.x, -cut.y, -floor))
for o in (H, Bd): o.data.transform(__import__('mathutils').Matrix.Translation(shift))
hc = sum((v.co for v in H.data.vertices), Vector()) / len(H.data.vertices); H.data.transform(__import__('mathutils').Matrix.Translation(-hc)); H.location = hc
print('>> neck height', round(cut.z - floor, 3), 'head centre', [round(x, 3) for x in hc], 'body back', round(max(v.co.y for v in Bd.data.vertices), 2), 'axis', [round(x, 2) for x in ax])
for o in list(bpy.data.objects):
    if o not in (H, Bd): bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=84, export_yup=True, export_animations=False)
print('>> glb', round(os.path.getsize(out) / 1e6, 1), 'MB')
# a stand-in block for the check renders
bpy.ops.mesh.primitive_cylinder_add(radius=.34, depth=.54, location=(0, 0, .27)); cam = P.studio(16)
P.shoot(cam, F + 'a.png', (-1.7, -2.3, 1.25), (0, .15, .5), lens=60, size=(700, 560))
P.shoot(cam, F + 'b.png', (3.0, .1, .9), (0, .25, .5), lens=60, size=(700, 560))
H.location += Vector((-.1, -.35, -.05)); H.rotation_euler = (1.2, 0, .5)
P.shoot(cam, F + 'c.png', (-1.7, -2.3, 1.25), (0, .0, .5), lens=60, size=(700, 560))
P.shoot(cam, F + 'd.png', (-1.0, 2.2, 1.5), (0, .25, .5), lens=60, size=(700, 560))
