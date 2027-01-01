"""Hair, turban, sash, fur, slippers: the parts that are grown or wound rather than cut."""
import bpy, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from garment import verts, bone, B


def mesh(name, v, f, uv=None, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, x)) for x in v], [], [tuple(map(int, x)) for x in f])
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); uv = np.asarray(uv, float)
        idx = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', idx)
        l.data.foreach_set('uv', uv[idx].astype('f').ravel())
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: o.data.materials.append(mat)
    return o


def grid(nu, nv, close_u=False):
    f = []
    for j in range(nv - 1):
        for i in range(nu - 1 if not close_u else nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            f.append((a, b, b + nu, a + nu))
    return f


def save_image(a, path):
    h, w, c = a.shape
    if c == 3: a = np.concatenate([a, np.ones((h, w, 1))], -1)
    im = bpy.data.images.new(path.split('/')[-1], w, h, alpha=True)
    im.pixels.foreach_set(np.clip(a[::-1], 0, 1).astype('f').ravel())
    im.filepath_raw = path; im.file_format = 'PNG'; im.save()
    bpy.data.images.remove(im)
    return path


def hair_texture(path, base, spread, seed=1, w=512, h=512, per=44):
    """Four locks side by side. v=0 (bottom) is the root. Transparent between hairs, thinner toward the tip."""
    r = np.random.default_rng(seed)
    a = np.zeros((h, w, 4)); a[..., :3] = base
    cw = w // 4
    for c in range(4):
        for k in range(per):
            x0 = (r.normal(0.5, 0.17)) * cw; x1 = 0.5 * cw + (x0 - 0.5 * cw) * r.uniform(0.3, 1.1) + r.normal(0, 6)
            end = r.uniform(0.6, 1.0); bend = r.normal(0, 7); shade = np.clip(np.array(base) * r.uniform(0.7, 1.25) + r.normal(0, spread), 0, 1)
            for y in range(int(h * end)):
                t = y / h; x = x0 + (x1 - x0) * t + bend * math.sin(t * math.pi)
                half = 1.5 * (1 - (t / end) ** 2.2) + 0.5
                lo, hi = int(max(1, x - half)), int(min(cw - 2, x + half))
                if hi >= lo:
                    a[h - 1 - y, c * cw + lo:c * cw + hi + 1, :3] = shade * (0.72 + 0.28 * min(1, t * 3))
                    a[h - 1 - y, c * cw + lo:c * cw + hi + 1, 3] = 1
    return save_image(a, path)


def locks(name, roots, width, mat, segs=5, seed=2, dome=0.25):
    """roots: list of (points[segs+1], normal). Each becomes one ribbon, slightly cupped."""
    r = np.random.default_rng(seed)
    V, F, UV, N = [], [], [], []
    for pts, n in roots:
        pts = np.asarray(pts); n = np.asarray(n)
        c = r.integers(0, 4); b = len(V); w = width * r.uniform(0.75, 1.3)
        for i, p in enumerate(pts):
            t = i / (len(pts) - 1)
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
            s = np.cross(d, n); s /= np.linalg.norm(s) + 1e-9
            k = w * (1 - 0.45 * t) / 2
            N += [n - s * .35, n + s * .35]
            V += [p - s * k, p + s * k]; UV += [(c / 4 + .005, t), ((c + 1) / 4 - .005, t)]
            if i:
                f = (b + 2 * i - 2, b + 2 * i - 1, b + 2 * i + 1, b + 2 * i)
                g = np.cross(V[f[1]] - V[f[0]], V[f[3]] - V[f[0]])
                F.append(f if g @ n > 0 else f[::-1])  # face outward, so both sides light alike
    o = mesh(name, V, F, UV, mat)
    N = np.array(N); N /= np.linalg.norm(N, axis=1)[:, None]
    o.data.normals_split_custom_set_from_vertices(N.tolist())
    return o


def sample(o, n, seed=0, weight=None):
    r = np.random.default_rng(seed)
    co = verts(o); o.data.calc_loop_triangles()
    tri = np.array([t.vertices[:] for t in o.data.loop_triangles])
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    nn = np.cross(b - a, c - a); area = np.linalg.norm(nn, axis=1)
    p = area.copy()
    if weight is not None: p *= weight((a + b + c) / 3)
    i = r.choice(len(tri), n, p=p / p.sum())
    u, v = r.random(n), r.random(n); m = u + v > 1; u[m], v[m] = 1 - u[m], 1 - v[m]
    return a[i] + (b - a)[i] * u[:, None] + (c - a)[i] * v[:, None], nn[i] / area[i][:, None]


def beard(region, solid, mat, chin=0.15, cheek=0.035, lip_only=False, lip_len=1.0, curl_up=0.0, whiskers=0.036, n=1500, width=0.011, seed=4):
    """Grow a full beard and moustache from the area `region` covers, falling over the `solid` surfaces."""
    r = np.random.default_rng(seed)
    P, N = sample(region, n, seed)
    lo, hi = verts(region).min(0), verts(region).max(0)
    front = lo[1]
    trees = [BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in solid]
    head = trees[0]
    zmouth = lo[2] + (hi[2] - lo[2]) * 0.40
    out = []
    for p, _ in zip(P, N):
        loc, nrm, _, _ = head.find_nearest(Vector(p))
        nrm = np.array(nrm); p0 = np.array(loc) - nrm * 0.001
        fwd = np.clip(1 - (p0[1] - front) / 0.07, 0, 1)                    # 1 at the chin and lips, 0 by the ears
        low = np.clip((zmouth - p0[2]) / 0.045, 0, 1)
        lip = p0[2] > zmouth and fwd > 0.35 and abs(p0[0]) < whiskers
        if lip_only and not lip: continue
        if lip:
            L = r.uniform(0.028, 0.045) * lip_len; s = np.sign(p0[0]) or 1
            d = np.array([s * (0.55 + 6 * abs(p0[0])), -0.16, -0.75 * (1 - curl_up)]); drop = 0.5
        else:
            L = cheek + (chin - cheek) * fwd * (0.35 + 0.65 * low); L *= r.uniform(0.72, 1.12)
            d = np.array([p0[0] * 2.0, -0.28 * fwd - 0.05, -1.0]); drop = 0.9
        d = d / np.linalg.norm(d)
        pts = [p0]; dirn = nrm * 0.75 + d * 0.65 + r.normal(0, 0.10, 3); dirn /= np.linalg.norm(dirn)
        S = 5
        for i in range(S):
            q = pts[-1] + dirn * L / S
            for t in trees:
                l, nn, _, dist = t.find_nearest(Vector(q))
                if l is None: continue
                nn = np.array(nn); h = (q - np.array(l)) @ nn; need = 0.003 + 0.006 * (i + 1) / S * r.uniform(.4, 1.6)
                if h < need and dist < 0.06: q = q + nn * (need - h)
            pts.append(q)
            # draw together toward the middle, into a point
            pull = np.array([-q[0] * 3.0 * low, 0, 0])
            dirn = dirn * (1 - drop * 0.55) + (d + pull + r.normal(0, 0.05, 3)) * drop * 0.55; dirn /= np.linalg.norm(dirn)
        out.append((pts, nrm))
    return locks('Beard', out, width, mat, seed=seed)


def fur(path, nrm, mat_core, mat_hair, radius=0.022, length=0.024, density=520, seed=6):
    """A fur trim along a polyline: a soft core and short hairs standing off it."""
    r = np.random.default_rng(seed)
    path = np.asarray(path); nrm = np.asarray(nrm); m = len(path); K = 8
    tan = np.gradient(path, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]
    side = np.cross(tan, nrm); side /= np.linalg.norm(side, axis=1)[:, None]
    V, UV = [], []
    for i in range(m):
        for k in range(K):
            a = k / K * 2 * math.pi; rr = radius * r.uniform(0.9, 1.1)
            V.append(path[i] + nrm[i] * (math.sin(a) * rr * 0.6 + radius * 0.35) + side[i] * math.cos(a) * rr); UV.append((k / K, i * 0.1))
    core = mesh('FurCore', V, grid(K, m, True), UV, mat_core)
    if mat_hair is None: return core, None
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1); total = seg.sum(); cum = np.r_[0, np.cumsum(seg)]
    roots = []
    for _ in range(int(total * density)):
        s = r.uniform(0, total); i = min(np.searchsorted(cum, s) - 1, m - 2); i = max(i, 0); f = (s - cum[i]) / seg[i]
        a = r.uniform(-0.25, math.pi + 0.25)
        n = nrm[i]; sd = side[i]; o = n * math.sin(a) * 0.6 + sd * math.cos(a)
        p = path[i] * (1 - f) + path[i + 1] * f + n * radius * 0.35 + o * radius * 0.85
        down = np.array([0, 0, -1.0]); L = length * r.uniform(.7, 1.3)
        d = o * 0.8 + down * 0.45 + r.normal(0, .16, 3); d /= np.linalg.norm(d)
        q = p + d * L * .5; d2 = d * .75 + down * .5; d2 /= np.linalg.norm(d2)
        roots.append(([p, q, q + d2 * L * .5], o / np.linalg.norm(o)))
    hair = locks('FurHair', roots, 0.017, mat_hair, seed=seed)
    return core, hair


def cloth_noise(path, w=512, h=512, seed=3, strength=2.2, streak=8):
    """Normal map of fine muslin: crossed threads and long soft creases."""
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w] / w * 2 * np.pi
    z = np.zeros((h, w))
    for _ in range(26):
        fx, fy = r.integers(0, 3), r.integers(2, 26); z += np.sin(fx * x * 1.0 + fy * y + r.uniform(0, 6.3) + 0.8 * np.sin(x * r.integers(1, 3) + r.uniform(0, 6))) / (1 + fy * 0.22)
    z = z * 0.55 + 0.10 * np.sin(x * 128) + 0.10 * np.sin(y * 128)
    dx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) * strength; dy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return save_image(n * .5 + .5, path)


def turban(center, rx, ry, height, tilt, mat, mat_cap, bulge=0.048, wraps=5, cap_h=.05, nu=112, nv=64):
    """Muslin wound round a tall kavuk; the folds cross in a V over the brow. center is the middle of the brow band."""
    c = np.asarray(center, float)
    V, UV = [], []
    for j in range(nv):
        t = j / (nv - 1)
        # base hugs the head, swells, then tapers to the cap
        prof = np.interp(t, [0, .06, .22, .45, .72, .92, 1], [-0.012, 0.012, bulge * .92, bulge, bulge * .55, -0.012, -0.045])
        for i in range(nu):
            a = i / nu * 2 * math.pi  # 0 = front (-y)
            ph = t * wraps + 0.55 * math.cos(a) * (1 - t * .4) + 0.18 * math.sin(2 * a + 1) + .1 * math.sin(3 * a)
            fr = ph % 1.0
            band = (math.sin(math.pi * fr) ** 0.55) * 0.017 + 0.006 * fr
            crease = 0.0016 * math.sin(ph * 2 * math.pi * 2 + 3 * math.sin(a * 2))
            env = min(1, t * 9) * min(1, (1 - t) * 7)
            r = prof + (band + crease) * env
            z = t * height + 0.012 * math.cos(a) * (1 - t)
            V.append((c[0] + math.sin(a) * (rx + r), c[1] - math.cos(a) * (ry + r), c[2] + z)); UV.append((i / nu * 4, ph * .8))
    V = np.array(V)
    s, k = math.sin(tilt), math.cos(tilt); d = V - c
    V = c + np.stack([d[:, 0], d[:, 1] * k + d[:, 2] * s, -d[:, 1] * s + d[:, 2] * k], 1)
    # uv seam: duplicate the first column
    f = grid(nu, nv, True)
    o = mesh('Turban', V, f, UV, mat)
    uv = o.data.uv_layers[0].data
    for p in o.data.polygons:
        us = [uv[l].uv[0] for l in p.loop_indices]
        if max(us) - min(us) > 2:
            for l in p.loop_indices:
                if uv[l].uv[0] < 2: uv[l].uv[0] += 4
    # the ribbed felt cap showing at the crown
    cv, cuv = [], []; n2, m2 = 48, 9 if cap_h < .1 else 18
    for j in range(m2):
        t = j / (m2 - 1); rr = math.cos(t * math.pi / 2) if cap_h < .1 else (1 - .30 * t) * math.sqrt(max(0, 1 - t ** 5))
        for i in range(n2):
            a = i / n2 * 2 * math.pi; rib = 1 + 0.035 * abs(math.sin(a * 8)) ** .5
            cv.append((c[0] + math.sin(a) * (rx - .012) * rr * rib, c[1] - math.cos(a) * (ry - .012) * rr * rib, c[2] + height * .93 + (math.sin(t * math.pi / 2) if cap_h < .1 else t) * cap_h)); cuv.append((i / n2 * 3, t))
    cv = np.array(cv); d = cv - c; cv = c + np.stack([d[:, 0], d[:, 1] * k + d[:, 2] * s, -d[:, 1] * s + d[:, 2] * k], 1)
    cap = mesh('Cap', cv, grid(n2, m2, True), cuv, mat_cap)
    return o, cap


def bork(center, rx, ry, felt, gold):
    """The janissary's white felt cap: a tall sleeve that folds over and hangs down behind, with a gilt band and a spoon case in front."""
    c = np.asarray(center, float); nu = 64
    prof = [(-.012, 1.03, 1.03), (.02, 1.05, 1.05), (.08, 1.05, 1.02), (.14, 1.06, .90), (.20, 1.08, .66), (.245, 1.10, .40), (.262, 1.08, .20), (.266, 1.0, .02)]
    zs = np.linspace(0, len(prof) - 1, 30); P_ = np.array(prof); V = []
    for q in zs:
        z, kx, ky = [np.interp(q, range(len(prof)), P_[:, k]) for k in range(3)]
        for i in range(nu):
            a = i / nu * 2 * math.pi; cr = 1 + .012 * math.sin(a * 5 + q) * min(1, q / 3)
            V.append((c[0] + math.sin(a) * rx * kx * cr, c[1] + .010 * q / 3 - math.cos(a) * ry * ky * cr, c[2] + z))
    cap = mesh('Bork', V, grid(nu, len(zs), True), [(i / nu * 4, j * .15) for j in range(len(zs)) for i in range(nu)], felt)
    # the flap: a flat sleeve from the fold down to the nape
    path = np.array([(-.030, .235), (-.005, .275), (.045, .280), (.095, .245), (.128, .17), (.142, .08), (.147, -.02), (.146, -.12), (.150, -.20)]); path[:, 0] *= ry / .10
    t = np.linspace(0, len(path) - 1, 34); Y = np.interp(t, range(len(path)), path[:, 0]); Z = np.interp(t, range(len(path)), path[:, 1])
    for _ in range(3): Y[1:-1] = (Y[:-2] + 2 * Y[1:-1] + Y[2:]) / 4; Z[1:-1] = (Z[:-2] + 2 * Z[1:-1] + Z[2:]) / 4
    V = []; ty, tz = np.gradient(Y), np.gradient(Z); L = np.hypot(ty, tz)
    for j in range(len(t)):
        half = rx * (1.08 + .10 * j / len(t)); ny, nz = -tz[j] / L[j], ty[j] / L[j]
        for i in range(nu):
            a = i / nu * 2 * math.pi; sx = math.sin(a); th = .0085 * math.cos(a) + .010 * sx * sx * (-1 if j > 10 else 0) + .004 * math.sin(sx * 7 + j * .1)
            V.append((c[0] + sx * half, c[1] + Y[j] - ny * th, c[2] + Z[j] - nz * th))
    flap = mesh('Flap', V, grid(nu, len(t), True), [(i / nu * 3, j * .12) for j in range(len(t)) for i in range(nu)], felt)
    V = [(c[0] + math.sin(i / nu * 6.28318) * (rx * 1.05 + o), c[1] - math.cos(i / nu * 6.28318) * (ry * 1.05 + o), c[2] + z) for z, o in ((-.016, .001), (-.014, .006), (.004, .0055), (.008, .0075), (.036, .0075), (.040, .0055), (.058, .006), (.060, .001)) for i in range(nu)]
    band = mesh('Band', V, grid(nu, 8, True), [(i / nu, j / 8) for j in range(8) for i in range(nu)], gold)
    case = mesh('Case', [(c[0] + math.sin(k / 16 * 6.28318) * r, c[1] - ry * 1.05 - .012 - math.cos(k / 16 * 6.28318) * r * .7, c[2] + z) for z, r in ((.0, .001), (.0, .009), (.06, .011), (.15, .013), (.155, .016), (.165, .016), (.165, .001)) for k in range(16)], grid(16, 7, True), [(k / 16, j / 7) for j in range(7) for k in range(16)], gold)
    return cap, flap, [band, case]


def sash(around, z0, z1, mat, extra=0.012, nu=96, nv=14):
    """Cloth wound round the waist, following whatever it is tied over."""
    t = BVHTree.FromObject(around, bpy.context.evaluated_depsgraph_get())
    cy = verts(around)[np.abs(verts(around)[:, 2] - (z0 + z1) / 2) < .05][:, 1].mean()
    R = np.zeros((nv, nu))
    for j in range(nv):
        z = z0 + (z1 - z0) * j / (nv - 1)
        for i in range(nu):
            a = i / nu * 2 * math.pi; d = Vector((math.sin(a), -math.cos(a), 0))
            hit = t.ray_cast(Vector((0, cy, z)), d)  # from inside, so sleeves and hands never count
            R[j, i] = min(hit[3], .31) if hit[0] else .15
    R = np.maximum(R, np.maximum(np.roll(R, 1, 1), np.roll(R, -1, 1)))
    R = np.maximum(R, R.max(0) * .985)
    for _ in range(4): R = (np.roll(R, 1, 1) + R + np.roll(R, -1, 1)) / 3
    V, UV = [], []
    for j in range(nv):
        s = j / (nv - 1)
        for i in range(nu):
            a = i / nu * 2 * math.pi
            ph = s * 4.2 + .35 * math.sin(a + .6) + .2 * math.sin(2 * a)
            r = R[j, i] + extra * (0.35 + min(1, s * 8, (1 - s) * 8) * .65) + .007 * abs(math.sin(ph * math.pi)) ** .6 - (0.012 if j in (0, nv - 1) else 0)
            V.append((math.sin(a) * r, cy - math.cos(a) * r, z0 + (z1 - z0) * s)); UV.append((i / nu * 4, ph * .3))
    return mesh('Sash', V, grid(nu, nv, True), UV, mat), R.max(0) + extra + .008, cy


def slipper(rig, side, mat, sole=0.004):
    """A pointed yellow court slipper."""
    h, t = bone(rig, side + 'Foot'); toe = bone(rig, side + 'ToeBase')
    x = h[0]; out = 0.10 * np.sign(x)
    V, UV = [], []; n, m = 16, 16; heel = h[1] + .075; L = .33
    for j in range(m):
        s = j / (m - 1)
        w = np.interp(s, [0, .06, .3, .62, .85, 1], [.008, .032, .036, .046, .024, .002]); hh = np.interp(s, [0, .06, .3, .5, .85, 1], [.02, .075, .10, .07, .03, .006])
        lift = np.interp(s, [0, .8, 1], [0, 0, .028])
        cy = heel - s * L; cx = x + out * s * .4
        for i in range(n):
            a = i / n * 2 * math.pi; z = max(0, math.cos(a)) * hh + (min(0, math.cos(a)) * .012)
            V.append((cx + math.sin(a) * w, cy, sole + .012 + z + lift)); UV.append((i / n, s))
    return mesh('Slipper' + side, V, grid(n, m, True), UV, mat)


def gem(name, loc, size, mat, seg=1):
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=seg, radius=1)
    me = bpy.data.meshes.new(name); 
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(loc)
    bm.to_mesh(me); bm.free(); me.uv_layers.new(name='UVMap')
    if seg > 1:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat); return o


def feather(base, height, lean, mat, name='Plume', w=0.05):
    V, UV = [], []; n = 9
    for i in range(n):
        t = i / (n - 1); c = np.array(base) + np.array([lean * t * t, .05 * t * t, height * t]); k = w * math.sin(math.pi * min(1, t * .85 + .15)) ** .7 * .5
        V += [c - np.array([k, 0, 0]), c + np.array([k, 0, 0])]; UV += [(0, t), (1, t)]
    return mesh(name, V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)], UV, mat)


def legs(body, rig, top_z, cloth_mat, boot_mat):
    """Baggy trousers gathered into boots, cut from the same suit surface as the robes. They start just under the hem, so a stride cannot push them through the skirt."""
    from garment import submesh, group_mask, cut
    import bmesh
    suit = group_mask(body, 'helper-tights'); co = verts(body); out = []
    knee = bone(rig, 'LeftLeg')[0][2]
    for name, top, bottom, off, mat in (('Trousers', top_z, knee - .22, .012, cloth_mat), ('Boots', knee - .13, -1, .010, boot_mat)):
        o = submesh(body, suit & (co[:, 2] < bone(rig, 'Hips')[0][2] + .1) & (np.abs(co[:, 0]) < .34), name)
        bm = bmesh.new(); bm.from_mesh(o.data)
        cut(bm, Vector((0, 0, top)), Vector((0, 0, 1)))
        if bottom > 0: cut(bm, Vector((0, 0, bottom)), Vector((0, 0, -1)))
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True, smooth=.5); bm.normal_update()
        for v in bm.verts:
            k = off
            if name == 'Trousers':
                t = (v.co.z - bottom) / (top - bottom); k += .050 * math.sin(math.pi * min(1, max(0, t)) ** .55) + .006 * math.sin(math.atan2(v.co.x - math.copysign(.15, v.co.x), v.co.y) * 9)
            v.co += v.normal * k; v.co.z = max(v.co.z, .004)
        bm.to_mesh(o.data); bm.free()
        for p in o.data.polygons: p.use_smooth = True
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        uv = o.data.uv_layers.new(name='UVMap'); c = verts(o); idx = np.empty(len(o.data.loops), 'i'); o.data.loops.foreach_get('vertex_index', idx)
        uv.data.foreach_set('uv', np.stack([c[idx, 0] * 3, c[idx, 2] * 3], 1).astype('f').ravel())
        o.data.materials.clear(); o.data.materials.append(mat)
        for g in [g for g in o.vertex_groups if not g.name.startswith(B)]: o.vertex_groups.remove(g)
        out.append(o)
    return out
