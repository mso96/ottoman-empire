"""Robes cut from the body's own suit surface, then draped with a real cloth simulation."""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

B = 'mixamorig:'


def verts(o):
    a = np.empty(len(o.data.vertices) * 3, 'f'); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(float)


def bone(rig, name):
    b = rig.data.bones[B + name]; return np.array(b.head_local), np.array(b.tail_local)


def group_mask(o, name):
    gi = o.vertex_groups[name].index
    return np.array([any(g.group == gi and g.weight > 0.5 for g in v.groups) for v in o.data.vertices])


def submesh(o, mask, name):
    """A new object from the masked vertices, keeping vertex groups for the bones."""
    n = o.copy(); n.data = o.data.copy(); n.name = name
    bpy.context.scene.collection.objects.link(n)
    if n.data.shape_keys:
        n.shape_key_clear()
    for m in list(n.modifiers):
        n.modifiers.remove(m)
    n.parent = None
    bm = bmesh.new(); bm.from_mesh(n.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not mask[v.index]], context='VERTS')
    bm.to_mesh(n.data); bm.free()
    return n


def cut(bm, co, no):
    """Cut with a plane and drop the side the normal points to."""
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no, clear_outer=True)


def robe(body, rig, name, offset, waist, hem, flare, sleeve_end, sleeve_width, open_front=None, folds=11, fold_depth=0.02, neck=0.0, detail=1):
    """offset: distance from the body; flare: radius added at the hem; sleeve_end: 0..1 along the forearm (or <0 for upper arm);
    sleeve_width: extra radius at the cuff; open_front: (gap at neck, gap at hem) or None."""
    g = submesh(body, group_mask(body, 'helper-tights'), name)
    bm = bmesh.new(); bm.from_mesh(g.data)
    # neckline, waist and cuffs
    nh, nt = bone(rig, 'Neck')
    cut(bm, Vector(nh) + Vector((0, 0, 0.035 + neck)), Vector((0, 0.35, 1)).normalized())
    cut(bm, Vector((0, 0, waist)), Vector((0, 0, -1)))
    for s in ('Left', 'Right'):
        h, t = bone(rig, s + 'ForeArm'); ua, _ = bone(rig, s + 'Arm')
        p = h + (t - h) * sleeve_end if sleeve_end >= 0 else h + (h - ua) * sleeve_end
        d = (t - h) if sleeve_end >= 0 else (h - ua)
        d = Vector(d).normalized()
        # only touch that arm
        sign = 1 if h[0] > 0 else -1
        lim = abs(bone(rig, s + 'Arm')[0][0]) + 0.04
        geom_v = [v for v in bm.verts if v.co.x * sign > lim]
        vs = set(geom_v)
        geom = geom_v + [e for e in bm.edges if e.verts[0] in vs and e.verts[1] in vs] + [f for f in bm.faces if all(v in vs for v in f.verts)]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector(p), plane_no=d, clear_outer=True)
    if detail:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=detail, use_grid_fill=True, smooth=0.6)
    for _ in range(6):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    arm = {}
    for s in ('Left', 'Right'):
        a, _ = bone(rig, s + 'Arm'); e, w = bone(rig, s + 'ForeArm'); arm[1 if a[0] > 0 else -1] = (Vector(a), Vector(e), Vector(w))
    for v in bm.verts:
        a, e, w = arm[1 if v.co.x > 0 else -1]
        v.co += v.normal * offset
        if abs(v.co.x) > abs(a.x) + 0.01:
            # widen the sleeve about the arm's axis toward the cuff, hanging a little below it
            up, lo = (e - a), (w - e)
            t = (v.co - a).dot(up.normalized())
            if t < up.length:
                c = a + up.normalized() * t; k = max(0, t / up.length) * 0.45
            else:
                t2 = (v.co - e).dot(lo.normalized()); c = e + lo.normalized() * t2; k = 0.45 + 0.55 * t2 / lo.length
            r = v.co - c
            if r.length > 1e-4:
                v.co += r.normalized() * sleeve_width * k
                v.co.z -= sleeve_width * k * 0.5
    # the skirt: rings from the waist down, wider at the hem, with a hint of folds for the cloth to develop
    loop = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - waist) < 0.05 for v in e.verts) and all(abs(v.co.x) < 0.3 for v in e.verts)]
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    n = int((waist - hem) / 0.022)
    base = {v: v.co.copy() for e in loop for v in e.verts}
    ring = {v: v for v in base}
    cx = sum(c.y for c in base.values()) / len(base)
    prev_edges = loop
    for i in range(1, n + 1):
        t = i / n
        ext = bmesh.ops.extrude_edge_only(bm, edges=prev_edges)
        nv = [x for x in ext['geom'] if isinstance(x, bmesh.types.BMVert)]
        near = {}
        for v in nv:
            # a new vertex sits exactly on the one it came from
            o = min(ring, key=lambda q: (q.co - v.co).length_squared)
            near[v] = ring[o]
        for v, b in near.items():
            d = Vector((base[b].x, base[b].y - cx, 0)); r0 = d.length; d.normalize()
            th = math.atan2(d.x, -d.y)
            r = r0 + 0.05 * min(1, t * 4) + flare * t ** 0.85 + math.cos(th * folds) * fold_depth * min(1, t * 1.6)
            v.co = Vector((d.x * r, cx + d.y * r, waist + (hem - waist) * t))
        ring = near
        prev_edges = [x for x in ext['geom'] if isinstance(x, bmesh.types.BMEdge)]
    if open_front:
        top = nh[2] + 0.05
        for sgn in (1, -1):
            # split along a slanted line on each side of the front
            a, b = open_front
            p0, p1 = Vector((sgn * a, 0, top)), Vector((sgn * b, 0, hem))
            no = (p1 - p0).cross(Vector((0, 1, 0))).normalized()
            fr = [f for f in bm.faces if f.calc_center_median().y < cx - 0.02 and abs(f.calc_center_median().x) < 0.22]
            ed = {e for f in fr for e in f.edges}; vs = {v for f in fr for v in f.verts}
            bmesh.ops.bisect_plane(bm, geom=list(vs) + list(ed) + fr, dist=1e-5, plane_co=p0, plane_no=no)
        def gap(z):
            t = (top - z) / (top - hem); return a + (b - a) * t
        dead = [f for f in bm.faces if f.calc_center_median().y < cx - 0.02 and abs(f.calc_center_median().x) < gap(f.calc_center_median().z)]
        bmesh.ops.delete(bm, geom=dead, context='FACES')
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.normal_update()
    bm.to_mesh(g.data); bm.free()
    uv_robe(g, rig, waist)
    for p in g.data.polygons: p.use_smooth = True
    return g


def uv_robe(g, rig, waist):
    """Metres as UVs: around the trunk and down, or along the arm and around it. Seams at the armholes and the back."""
    me = g.data
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    uv = me.uv_layers.new(name='UVMap')
    co = verts(g)
    ax = {}
    for s in ('Left', 'Right'):
        a, e = bone(rig, s + 'Arm'); _, w = bone(rig, s + 'ForeArm'); ax[1 if a[0] > 0 else -1] = (a, (w - a) / np.linalg.norm(w - a))
    for p in me.polygons:
        c = co[list(p.vertices)].mean(0)
        sg = 1 if c[0] > 0 else -1
        a, d = ax[sg]
        if abs(c[0]) > abs(a[0]) + 0.015 and c[2] > waist + .01:  # below the waist it is skirt
            side = np.cross(d, [0, 1, 0]); front = np.cross(side, d)
            ang = []
            for v in p.vertices:
                r = co[v] - a; ang.append(math.atan2(r @ front, r @ side))
            m = ang[0]
            for li, v, an in zip(p.loop_indices, p.vertices, ang):
                an = (an - m + math.pi) % (2 * math.pi) - math.pi + m
                uv.data[li].uv = (an * 0.105, -((co[v] - a) @ d))
        else:
            ang = [math.atan2(co[v][0], -(co[v][1])) for v in p.vertices]; m = ang[0]
            for li, v, an in zip(p.loop_indices, p.vertices, ang):
                an = (an - m + math.pi) % (2 * math.pi) - math.pi + m
                uv.data[li].uv = (an * 0.24, co[v][2])


def cloth(o, pin, bending=1.2, mass=0.35, tension=18, quality=7, gap=0.006, self_col=False):
    vg = o.vertex_groups.new(name='pin')
    for i, w in enumerate(pin):
        if w > 0: vg.add([i], float(w), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH')
    s = m.settings
    s.quality = quality; s.mass = mass; s.air_damping = 1.5
    s.tension_stiffness = s.compression_stiffness = tension; s.shear_stiffness = tension * 0.4; s.bending_stiffness = bending
    s.tension_damping = s.compression_damping = 8; s.bending_damping = 1
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
    c = m.collision_settings
    c.collision_quality = 3; c.distance_min = gap; c.use_self_collision = self_col; c.self_distance_min = 0.004
    return m
