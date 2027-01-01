"""What each one carries. Built in the resting hand, then bound to that hand's bone."""
import bpy, math
import numpy as np
from mathutils import Matrix, Vector
from garment import bone, B
import dress as D


TABLET = (.055, .013, -.058)  # centre of the Kâtip's board in the left hand's grip frame


def grip(rig, s):
    """Frame of a hand at rest: centre of the palm, x = fingers, y = out of the palm, z = toward the thumb."""
    h, t = bone(rig, s + 'Hand'); f = (t - h) / np.linalg.norm(t - h)
    a = bone(rig, s + 'HandIndex1')[0] - bone(rig, s + 'HandPinky1')[0]
    p = np.cross(f, a); p /= np.linalg.norm(p); tip = bone(rig, s + 'HandMiddle3')[1] - bone(rig, s + 'HandMiddle1')[0]
    if tip @ p < 0: p = -p
    z = np.cross(f, p); z = z if z @ a > 0 else -z
    m = Matrix((f, p, z)).transposed().to_4x4(); m.translation = Vector(h + f * .085 + p * .028)
    return m


def box(size, at, mat, bevel=.003):
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * size[0] + at[0], v.co.y * size[1] + at[1], v.co.z * size[2] + at[2]))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES')
    me = bpy.data.meshes.new('box'); bm.to_mesh(me); bm.free(); me.uv_layers.new(name='UVMap'); me.materials.append(mat)
    o = bpy.data.objects.new('box', me); bpy.context.scene.collection.objects.link(o); return o


def rod(profile, mat, n=14, axis='z'):
    """A turned shape: [(position along, radius)]."""
    V = [((r * math.cos(k / n * 6.28318), r * math.sin(k / n * 6.28318), z)) for z, r in profile for k in range(n)]
    return D.mesh('rod', V, D.grid(n, len(profile), True), [(k / n, i * .3) for i in range(len(profile)) for k in range(n)], mat)


def make(who, C, rig, M, info):
    out = []
    def hold(s, *objs, m=None):
        g = grip(rig, s)
        for o in objs:
            o.data.transform(g @ (m or Matrix()))
            if g.to_3x3().determinant() < 0: o.data.flip_normals()
            o.vertex_groups.new(name=B + s + 'Hand').add(range(len(o.data.vertices)), 1, 'REPLACE'); out.append(o)
    if who == 'katip':
        # the board lies on the open hand with the thumb over its edge; he reads along the fingers. The pen is seated in motion.py.
        q = Vector(TABLET); s = .118, .086
        page = D.mesh('page', [q + Vector((a * s[0], .0075, b * s[1])) for a, b in ((-1, 1), (-1, -1), (1, -1), (1, 1))], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], M['page'], smooth=False)
        hold('Left', box((.262, .013, .198), q, M['wood']), page)
    if who == 'defterdar':
        hold('Left', box((.26, .036, .19), (.02, .020, 0), M['red'], .006), box((.25, .028, .186), (.026, .020, .004), M['paper'], .002), box((.06, .0395, .06), (.02, .020, 0), M['gold'], .004))
    if who == 'mimar':
        hold('Left', rod([(-.20, .001), (-.20, .021), (.32, .021), (.32, .001)], M['paper']), rod([(.02, .0225), (.05, .0225)], M['red']))
    if who == 'muneccim':
        hold('Right', rod([(-1.02, .001), (-1.02, .012), (-.6, .0145), (.2, .0155), (.30, .017), (.31, .024), (.33, .024), (.34, .012), (.36, .026), (.385, .034), (.41, .026), (.425, .002)], M['wood']), rod([(.305, .026), (.335, .026)], M['gold']))
        # an astrolabe on the sash
        c = Vector((.075, info['front'] - .012, info['waist'] - .10))
        disc = rod([(-.004, .001), (-.004, .055), (.004, .055), (.004, .050), (.0025, .049), (.0025, .001)], M['gold'], 40); disc.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        out.append(disc); disc.vertex_groups.new(name=B + 'Hips').add(range(len(disc.data.vertices)), 1, 'REPLACE')
        for a in (0.3, 1.2, 2.1):
            bar = box((.09, .003, .005), (0, 0, 0), M['steel'], .0008); bar.data.transform(Matrix.Translation(c + Vector((0, -.006, 0))) @ Matrix.Rotation(a, 4, 'Y')); bar.vertex_groups.new(name=B + 'Hips').add(range(len(bar.data.vertices)), 1, 'REPLACE'); out.append(bar)
    if who.startswith('guard'):  # a spear with a red tassel
        hold('Right', rod([(-1.26, .001), (-1.26, .015), (.98, .0145), (.98, .001)], M['wood'], 12), rod([(-1.27, .001), (-1.27, .010), (-1.18, .0175), (-1.17, .0165)], M['steel'], 12),
             rod([(.90, .017), (.98, .019), (1.02, .013), (1.04, .016), (1.06, .010)], M['gold'], 14), rod([(.78, .006), (.79, .030), (.84, .034), (.89, .024), (.90, .012)], M['tassel'], 18),
             D.mesh('head', [(x * w, y, z) for z, w in ((1.05, .010), (1.10, .030), (1.16, .036), (1.24, .024), (1.34, .0005)) for x, y in ((-1, 0), (0, .006), (1, 0), (0, -.006))], D.grid(4, 5, True), [(k % 4 / 4, k // 4 / 5) for k in range(20)], M['steel'], smooth=False))
    if who == 'cellat':
        haft = rod([(-.26, .001), (-.26, .020), (-.22, .016), (.2, .0165), (.60, .018), (.74, .019), (.74, .001)], M['wood'])
        # crescent blade: outline in the finger/haft plane, thick at the haft and sharp at the edge
        V, F_ = [], []; n = 18
        for i in range(n + 1):
            t = i / n * 2 - 1; edge = Vector((.235 - .055 * t * t, 0, .62 + t * .20)); back = Vector((.0 + .055 * abs(t) ** 1.5, 0, .62 + t * (.055 + .09 * abs(t))))
            mid = back.lerp(edge, .72)
            for q, w in ((back, .012), (mid, .006), (edge, 0), (mid, -.006), (back, -.012)): V.append((q.x, w, q.z))
            if i:
                a, b = (i - 1) * 5, i * 5
                F_ += [(a + k, a + k + 1, b + k + 1, b + k) for k in range(4)] + [(a + 4, a, b, b + 4)]
        blade = D.mesh('blade', V, F_, [(v[0] * 4, v[2] * 4) for v in V], M['steel'], smooth=False)
        hold('Right', haft, blade, rod([(.54, .024), (.70, .024)], M['steel']), rod([(-.10, .0195), (.08, .0195)], M['leather']))
    return out
