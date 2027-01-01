import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector, Quaternion, Euler
import person as P, garment as G
W = os.environ.get('SARAY_WORK', os.path.expanduser('~/Library/Caches/saray-people')) + '/'
B = G.B
stage = sys.argv[-1]

from people import PEOPLE
who = os.environ['WHO']; C = PEOPLE[who]; SPEC = C['body']
F = W + who + '_'

if stage == 'body':
    P.clear()
    b = P.make_body(SPEC)
    parts = [P.asset(b, *x) for x in [('eyes/high-poly/high-poly.mhclo', 'Eyes'), (f"eyebrows/{C['brow']}/{C['brow']}.mhclo", 'Eyebrows'),
             ('eyelashes/eyelashes01/eyelashes01.mhclo', 'Eyelashes'), ('teeth/teeth_base/teeth_base.mhclo', 'Teeth'), ('tongue/tongue01/tongue01.mhclo', 'Tongue'),
             ('clothes/grinsegold_beard_sigmund_wip/grinsegold_beard_sigmund_wip.mhclo', 'Clothes')]]
    P.TargetService.bake_targets(b)
    for n in ('jawOpen', 'eyeBlinkLeft', 'eyeBlinkRight', 'mouthFunnel', 'browInnerUp', 'mouthSmileLeft', 'mouthSmileRight'):
        P.TargetService.load_target(b, P.DATA + f'/targets/faceunits/{n}.target', weight=0.0, name=n)
    rig = P.HumanService.add_builtin_rig(b, 'mixamo'); rig.name = 'Rig'
    print('>>', [k.name for k in b.data.shape_keys.key_blocks], [o.name for o in parts], rig.matrix_world, b.matrix_world)
    for n in ('Hips', 'Spine', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftFoot'): print('>>', n, *[x.round(3) for x in G.bone(rig, n)])
    bpy.ops.wm.save_as_mainfile(filepath=F + 'body.blend')

if stage in ('drape', 'cutcheck'):
    bpy.ops.wm.open_mainfile(filepath=F + 'body.blend')
    b, rig = bpy.data.objects['Body'], bpy.data.objects['Rig']
    waist = G.bone(rig, 'Hips')[0][2] - .004; I, U = C['inner'], C['outer']
    for o in list(bpy.data.objects):
        if o not in (b, rig): o.hide_render = o.hide_viewport = True
    inner = G.robe(b, rig, 'Inner', 0.016, waist, I.get('hem', .085), I.get('flare', .13), I.get('sleeve', .96), I.get('cuff', .012), folds=9, fold_depth=0.012, neck=0.012)
    outer = G.robe(b, rig, 'Outer', 0.036, waist, U.get('hem', .10), U.get('flare', .22), U.get('sleeve', .12), U.get('cuff', .085), open_front=U.get('gap', (0.045, 0.10)), folds=11, fold_depth=0.02, neck=-0.006)
    print('>>', len(inner.data.vertices), len(outer.data.vertices))
    # skin for the cloth to rest on
    skin = G.submesh(b, G.group_mask(b, 'body'), 'Collider')
    skin.modifiers.new('a', 'ARMATURE').object = rig
    c = skin.modifiers.new('c', 'COLLISION'); skin.collision.thickness_outer = 0.004; skin.collision.cloth_friction = 12
    sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = 75
    # arms come down from the A-pose to rest at the sides, elbows a little bent
    rig.animation_data_clear()
    for f, k in ((1, 0), (32, 1)):
        for s, sg in (('Left', 1), ('Right', -1)):
            for bn, axis, deg in ((s + 'Arm', (0, 1, 0), 30 * sg), (s + 'ForeArm', (-1, 0, 0), 14)):
                pb = rig.pose.bones[B + bn]; pb.rotation_mode = 'QUATERNION'
                q = Quaternion(Vector(axis), math.radians(deg * k)); m = pb.bone.matrix_local.to_quaternion()
                pb.rotation_quaternion = m.inverted() @ q @ m; pb.keyframe_insert('rotation_quaternion', frame=f)
    for g, off in ((inner, 0), (outer, 0)):
        co = G.verts(g); nh = G.bone(rig, 'Neck')[0]; sh = abs(G.bone(rig, 'LeftArm')[0][0])
        pin = np.clip((co[:, 2] - (nh[2] - 0.10)) / 0.07, 0, 1) * (np.abs(co[:, 0]) < sh + .02)
        g.modifiers.new('a', 'ARMATURE').object = rig
        if g is inner:
            # the sash holds the waist
            pin = np.maximum(pin, np.clip(1 - np.abs(co[:, 2] - waist - .02) / 0.07, 0, 1) * (np.abs(co[:, 0]) < sh + .05) * 0.8)
        G.cloth(g, pin, bending=1.0 if g is inner else 2.5, quality=6)
    ic = inner.modifiers.new('c', 'COLLISION'); inner.collision.thickness_outer = 0.006; inner.collision.cloth_friction = 6
    if stage == 'drape':
        import time; t = time.time()
        for f in range(1, 76):
            sc.frame_set(f)
        print('>> sim', round(time.time() - t), 's')
        dg = bpy.context.evaluated_depsgraph_get()
        for g in (inner, outer):
            e = g.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e)
            n = bpy.data.objects.new(g.name + 'Draped', me); sc.collection.objects.link(n)
            print('>>', n.name, G.verts(n).min(0).round(3), G.verts(n).max(0).round(3))
        bpy.ops.wm.save_as_mainfile(filepath=F + 'drape.blend')
    for o in (inner, outer):
        if stage == 'drape': o.hide_render = True
    for n, t, s in (('Inner', *I['cloth']), ('Outer', *U['cloth'])):
        m = P.material(n, image=W + f'tex/{t}.jpg', rough=.6)
        nt = m.node_tree; tx = [x for x in nt.nodes if x.type == 'TEX_IMAGE'][0]
        mp = nt.nodes.new('ShaderNodeMapping'); uv = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Scale'].default_value = (1 / s[0], 1 / s[1], 1)
        nt.links.new(uv.outputs['UV'], mp.inputs[0]); nt.links.new(mp.outputs[0], tx.inputs[0])
        P.set_material(bpy.data.objects[n + ('Draped' if stage == 'drape' else '')], m)
    skin.hide_render = True
    P.set_material(b, P.material('skin', color=(.5, .33, .25)))
    cam = P.studio(12)
    P.shoot(cam, F + stage + '_f.png', (0.9, -4.6, 1.3), (0, 0, .92), lens=70, size=(620, 900))
    P.shoot(cam, F + stage + '_b.png', (-2.6, 3.6, 1.4), (0, 0, .92), lens=70, size=(620, 900))

if stage == 'dress':
    import dress as D, bmesh
    from mathutils import Matrix
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    bpy.ops.wm.open_mainfile(filepath=F + 'drape.blend')
    O = bpy.data.objects; b, rig = O['Body'], O['Rig']
    sc = bpy.context.scene; sc.frame_set(75)
    waist = G.bone(rig, 'Hips')[0][2] - .004; NK = G.bone(rig, 'Neck')[0][2]; KN = G.bone(rig, 'LeftLeg')[0][2]; SHX = abs(G.bone(rig, 'LeftArm')[0][0])
    for n in ('Inner', 'Outer', 'Collider'): bpy.data.objects.remove(O[n])
    for o in list(O):
        if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o)
        else: o.hide_viewport = o.hide_render = False
    # ---- make the relaxed pose the rest pose: skin the body by hand, face shapes included
    names = [g.name for g in b.vertex_groups]
    M = {p.name: np.array(p.matrix @ p.bone.matrix_local.inverted()) for p in rig.pose.bones}
    nv = len(b.data.vertices); acc = np.zeros((nv, 4, 4)); tot = np.zeros(nv)
    for v in b.data.vertices:
        for g in v.groups:
            m = M.get(names[g.group])
            if m is not None: acc[v.index] += m * g.weight; tot[v.index] += g.weight
    tot[tot == 0] = 1; acc[acc[:, 3, 3] == 0] = np.eye(4) ; acc /= np.where(tot > 0, tot, 1)[:, None, None]
    acc[acc[:, 3, 3] < .5] = np.eye(4)
    for k in b.data.shape_keys.key_blocks:
        a = np.empty(nv * 3, 'f'); k.data.foreach_get('co', a); a = np.c_[a.reshape(-1, 3), np.ones(nv)]
        a = np.einsum('nij,nj->ni', acc, a)[:, :3]; k.data.foreach_set('co', a.astype('f').ravel())
        if k.name == 'Basis': b.data.vertices.foreach_set('co', a.astype('f').ravel())
    for m in list(b.modifiers): b.modifiers.remove(m)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
    rig.animation_data_clear()
    for pb in rig.pose.bones: pb.matrix_basis.identity()
    bpy.context.view_layer.update()

    # ---- materials
    T = F + 'tex_'
    im = bpy.data.images.load(P.DATA + '/skins/' + C['skin']); im.scale(2048, 2048)
    a = np.empty(2048 * 2048 * 4, 'f'); im.pixels.foreach_get(a); a = a.reshape(2048, 2048, 4)[::-1, :, :3].astype(float)
    lum = a.mean(-1)
    def blur(z, n):
        for ax in (0, 1):
            c = np.cumsum(np.concatenate([z[-n:] if ax == 0 else z[:, -n:], z, z[:n + 1] if ax == 0 else z[:, :n + 1]], ax), ax)
            z = (np.take(c, range(2 * n + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * n - 1), ax)) / (2 * n + 1); z = z[:2048, :2048]
            if z.shape[ax] < 2048: z = np.concatenate([z, np.repeat(np.take(z, [-1], ax), 2048 - z.shape[ax], ax)], ax)
        return z
    det = blur(lum, 1) - blur(lum, 14)
    nx = (np.roll(det, 1, 1) - np.roll(det, -1, 1)) * C['wrinkle']; ny = (np.roll(det, -1, 0) - np.roll(det, 1, 0)) * C['wrinkle']
    nn = np.stack([nx, ny, np.ones_like(nx)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    D.save_image(nn * .5 + .5, T + 'skin_n.png')
    D.save_image(np.clip(a ** 1.1 * np.array(C['tone']), 0, 1), T + 'skin.png')
    skin = P.material('Skin', image=T + 'skin.png', normal=T + 'skin_n.png', rough=.48)
    def cut_alpha(m, thr=.4):
        nt = m.node_tree; bs = nt.nodes['Principled BSDF']; tx = [x for x in nt.nodes if x.type == 'TEX_IMAGE'][0]
        g = nt.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = thr
        nt.links.new(tx.outputs['Alpha'], g.inputs[0]); nt.links.new(g.outputs[0], bs.inputs['Alpha']); return m
    def orm(m, path):
        nt = m.node_tree; bs = nt.nodes['Principled BSDF']; tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(path); tx.image.colorspace_settings.name = 'Non-Color'
        sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tx.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], bs.inputs['Roughness']); nt.links.new(sp.outputs[2], bs.inputs['Metallic']); return m
    grey = cut_alpha(P.material('Beard', image=D.hair_texture(T + 'beard.png', C['beard']['color'], C['beard'].get('mix', .05)), rough=.62, alpha=True))
    furm = cut_alpha(P.material('FurHair', image=D.hair_texture(T + 'fur.png', C.get('fur', (.17, .10, .06)), .03, per=30, seed=9), rough=.75, alpha=True))
    furc = P.material('FurCore', color=tuple(x * .13 for x in C['fur']) if C.get('fur') else C.get('trim', (.3, .2, .05)), rough=.95)
    muslin_n = D.cloth_noise(T + 'muslin_n.png')
    muslin = P.material('Muslin', color=C['turban'].get('color', (.80, .765, .69)), normal=muslin_n, rough=.82, normal_strength=.7)
    capm = P.material('Felt', color=C['turban'].get('cap', (.27, .012, .018)), rough=.85)
    gold = P.material('Gold', color=(.83, .55, .20), rough=.28, metal=1.0)
    emer = P.material('Emerald', color=(.004, .22, .09), rough=.06, metal=.25)
    ruby = P.material('Ruby', color=(.36, .006, .02), rough=.08, metal=.25)
    leather = P.material('Leather', color=C.get('shoe', (.55, .30, .045)), rough=.5)
    plume = cut_alpha(P.material('Plume', image=D.hair_texture(T + 'plume.png', (.93, .9, .82), .02, per=60, seed=5, w=256, h=256), rough=.8, alpha=True))
    # the sash: crimson silk with gold-thread stripes
    y, x = np.mgrid[0:256, 0:256] / 256
    st = ((y * 8) % 1 < .16) | (np.abs((y * 8) % 1 - .28) < .03); tw = .9 + .1 * np.sin((x + y) * 2 * np.pi * 64)
    D.save_image(np.where(st[..., None], np.array(C['sash'][1]), np.array(C['sash'][0])) * tw[..., None], T + 'sash.png')
    silk = P.material('Sash', image=T + 'sash.png', normal=muslin_n, rough=.5, normal_strength=.5)
    robe_i = orm(P.material('RobeInner', image=W + f"tex/{C['inner']['cloth'][0]}.jpg"), W + f"tex/{C['inner']['cloth'][0]}_orm.png")
    robe_o = orm(P.material('RobeOuter', image=W + f"tex/{C['outer']['cloth'][0]}.jpg"), W + f"tex/{C['outer']['cloth'][0]}_orm.png")

    inner, outer = O['InnerDraped'], O['OuterDraped']
    for o, s, m in ((inner, C['inner']['cloth'][1], robe_i), (outer, C['outer']['cloth'][1], robe_o)):
        for l in o.data.uv_layers[0].data: l.uv = (l.uv[0] / s[0], l.uv[1] / s[1])
        P.set_material(o, m)
        co = G.verts(o); co[:, 2] = np.maximum(co[:, 2], .03); o.data.vertices.foreach_set('co', co.astype('f').ravel())
        names_o = [g.name for g in o.vertex_groups]
        # the skirt swings with the legs
        z = co[:, 2]; s1 = np.clip((waist - .06 - z) / (waist - .44), 0, 1); leg = (.92 if C.get('legs') else .62) * s1 ** (.6 if C.get('legs') else 1); low = np.clip((KN - z) / .5, 0, 1) * .4; right = 1 - 1 / (1 + np.exp(-co[:, 0] / .045))
        keep = [g for g in o.vertex_groups if g.name.startswith(B)]
        for g in [g for g in o.vertex_groups if not g.name.startswith(B)]: o.vertex_groups.remove(g)
        need = {n: o.vertex_groups.get(B + n) or o.vertex_groups.new(name=B + n) for n in ('Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg')}
        for v in o.data.vertices:
            i = v.index
            if z[i] < waist - .02:
                f = np.clip((waist - .02 - z[i]) / .1, 0, 1); old = [(g.group, g.weight) for g in v.groups]; t = sum(w for _, w in old) or 1
                for g, w in old: o.vertex_groups[g].add([i], w / t * (1 - f), 'REPLACE')
                need['Hips'].add([i], f * (1 - leg[i]), 'ADD')
                for sd, k in (('Right', right[i]), ('Left', 1 - right[i])):
                    need[sd + 'UpLeg'].add([i], f * leg[i] * k * (1 - low[i]), 'ADD'); need[sd + 'Leg'].add([i], f * leg[i] * k * low[i], 'ADD')

    # ---- sash under the outer robe; ease the outer robe over it
    sh, R, cy = D.sash(inner, waist - .06, waist + .075, silk)
    co = G.verts(outer); ang = np.arctan2(co[:, 0], -(co[:, 1] - cy)) % (2 * np.pi); r = np.hypot(co[:, 0], co[:, 1] - cy)
    Rr = np.interp(ang, np.arange(len(R) + 1) / len(R) * 2 * np.pi, np.r_[R, R[0]]) + .008
    torso = np.abs(co[:, 0]) < SHX + .035; k = np.clip(1 - (np.abs(co[:, 2] - waist - .007) - .07) / .07, 0, 1) * torso
    push = np.maximum(0, Rr - r) * k; co[:, 0] += np.sin(ang) * push; co[:, 1] -= np.cos(ang) * push
    outer.data.vertices.foreach_set('co', co.astype('f').ravel())

    # ---- face hair
    region = O['Body.grinsegold_beard_sigmund_wip']
    skin_only = G.submesh(b, G.group_mask(b, 'body'), 'SkinOnly')
    bd = D.beard(region, [skin_only, inner, outer], grey, **{k: v for k, v in C['beard'].items() if k not in ('color', 'mix')})
    # ---- turban, set on the brow
    hv = G.verts(skin_only); top = hv[:, 2].max(); band = top - C['turban'].get('band', .088)
    ringv = hv[np.abs(hv[:, 2] - band) < .012]; ringv = ringv[np.abs(ringv[:, 0]) < .12]
    c = ((ringv[:, 0].min() + ringv[:, 0].max()) / 2, (ringv[:, 1].min() + ringv[:, 1].max()) / 2, band - .012)
    rx, ry = np.ptp(ringv[:, 0]) / 2, np.ptp(ringv[:, 1]) / 2
    print('>> head', top, c, rx, ry)
    more = []
    if C['turban'].get('bork'): tb, cap, more = D.bork(c, rx + .004, ry + .004, muslin, gold)
    else: tb, cap = D.turban(c, rx + .004, ry + .004, C['turban'].get('height', .27), C['turban'].get('tilt', -.10), muslin, capm, bulge=C['turban'].get('bulge', .048), wraps=C['turban'].get('wraps', 5), cap_h=C['turban'].get('cap_h', .05))
    # the jewel and plume at the front of the turban
    tr = BVHTree.FromObject(tb, bpy.context.evaluated_depsgraph_get()); h = tr.ray_cast(Vector((0, -.6, band + .10)), Vector((0, 1, 0)))[0]; jy = h.y - .006
    jew = more if not C.get('jewel') else [D.gem('J0', (0, jy, h.z), (.021, .010, .027), emer), D.gem('J1', (0, jy + .006, h.z), (.030, .008, .037), gold, 2)]
    for i in range(12 if C.get('jewel') else 0):
        an = i / 12 * 2 * math.pi; jew.append(D.gem(f'JR{i}', (math.sin(an) * .031, jy, h.z + math.cos(an) * .038), (.0055,) * 3, ruby if i % 2 else gold))
    fe = [] if not C.get('jewel') else [D.feather((x0, jy + .004, h.z + .03), hh, ln, plume, w=.05) for x0, hh, ln in ((0, .19, .0), (-.008, .165, -.05), (.008, .165, .05))]
    # ---- fur down the front and round the collar
    bm = bmesh.new(); bm.from_mesh(outer.data); bm.verts.ensure_lookup_table()
    adj = {}
    for e in bm.edges:
        if e.is_boundary: adj.setdefault(e.verts[0].index, []).append(e.verts[1].index); adj.setdefault(e.verts[1].index, []).append(e.verts[0].index)
    seen, loops = set(), []
    for s0 in adj:
        if s0 in seen: continue
        cur, prev, lp = s0, None, []
        while cur not in seen:
            seen.add(cur); lp.append(cur); nx_ = [q for q in adj[cur] if q != prev and q not in seen]
            if not nx_: break
            prev, cur = cur, nx_[0]
        loops.append(lp)
    loops.sort(key=len, reverse=True); print('>> loops', [len(l) for l in loops[:6]])
    co = G.verts(outer); lp = loops[0]
    HEM = C['outer'].get('hem', .10) + .05
    # up one front edge, round the neck and down the other: the longest run of the loop that is not hem
    hem = np.array([co[i][2] < HEM for i in lp]); st0 = int(np.nonzero(hem)[0][0]); lp = lp[st0:] + lp[:st0]; runs, cur = [], []
    for i in lp + [lp[0]]:
        if co[i][2] < HEM: runs.append(cur); cur = []
        else: cur.append(i)
    path = co[max(runs, key=len)]
    for _ in range(4): path[1:-1] = (path[:-2] + path[1:-1] * 2 + path[2:]) / 4
    sl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; ns = int(sl[-1] / .022); u = np.linspace(0, sl[-1], ns); path = np.stack([np.interp(u, sl, path[:, i]) for i in range(3)], 1)
    ot = BVHTree.FromObject(outer, bpy.context.evaluated_depsgraph_get()); nrm = []
    for p in path:
        n = np.array(ot.find_nearest(Vector(p))[1]); out = np.array([p[0], p[1] - cy, 0.0]); out /= np.linalg.norm(out) + 1e-9
        n = n if n @ out > 0 else -n; n = n * .4 + out * .6 + (np.array([0, 0, .5]) if p[2] > NK - .03 else 0); nrm.append(n / np.linalg.norm(n))
    print('>> fur path', len(path), path[0].round(2), path[len(path) // 2].round(2), path[-1].round(2))
    if C.get('fur'): fc, fh = D.fur(path, nrm, furc, furm)
    else: fc, fh = D.fur(path, nrm, furc, None, radius=.010)
    # ---- buttons down the inner robe
    it = BVHTree.FromObject(inner, bpy.context.evaluated_depsgraph_get()); btn = []
    for i in range(9):
        q = it.ray_cast(Vector((0, -.6, NK - .06 - i * .045)), Vector((0, 1, 0)))[0]
        if q: btn.append(D.gem(f'Bt{i}', (0, q.y - .004, q.z), (.008, .008, .008), gold, 2))
    # ---- a dagger in the sash
    a0 = .55; rr = float(np.interp(a0, np.arange(len(R)) / len(R) * 2 * np.pi, R)) + .012; q = np.array([math.sin(a0) * rr, cy - math.cos(a0) * rr, waist + .04])
    dg_ = []
    for i, (t, s, m) in enumerate([] if not C.get('dagger') else [(-.045, (.017, .012, .062), gold), (.045, (.011, .011, .05), gold), (.10, (.016, .016, .018), gold), (.03, (.0125, .015, .011), emer), (.055, (.012, .0145, .010), emer), (.08, (.0115, .014, .010), emer), (.122, (.010, .010, .010), ruby)]):
        g = D.gem(f'Dg{i}', (0, 0, t), s, m, 2 if m is gold else 1); g.data.transform(Matrix.Translation(Vector(q)) @ Matrix.Rotation(-.5, 4, 'Y')); dg_.append(g)
    slip = [D.slipper(rig, s, leather) for s in ('Left', 'Right')]

    legs = D.legs(b, rig, C['inner']['hem'] + .17, P.material('Trousers', color=C['legs'], normal=muslin_n, rough=.85), P.material('Boots', color=(.05, .026, .016), rough=.55)) if C.get('legs') else []
    if legs:
        for o in slip: bpy.data.objects.remove(o)
        slip = []

    # ---- body: only what shows
    P.set_material(b, skin); co = G.verts(b); body_mask = G.group_mask(b, 'body')
    lw = {s: G.bone(rig, s + 'Hand')[0] for s in ('Left', 'Right')}; ld = {s: (lambda a, c: (c - a) / np.linalg.norm(c - a))(*G.bone(rig, s + 'ForeArm')) for s in lw}
    vis = (co[:, 2] > NK - .055) & (np.abs(co[:, 0]) < .13)
    for s in lw: vis |= ((co - lw[s]) @ ld[s] > -C.get('bare_arm', .10)) & (np.sign(co[:, 0]) == np.sign(lw[s][0])) & (np.abs(co[:, 0]) > .2) & (co[:, 2] > .7)
    # morph sources, before anything is deleted (the hidden helper mesh carries teeth, tongue and lashes)
    kb = b.data.shape_keys.key_blocks; basis = co; deltas = {}
    for k in kb[1:]:
        a = np.empty(nv * 3, 'f'); k.data.foreach_get('co', a); deltas[k.name] = a.reshape(-1, 3) - basis
    def kd_of(mask):
        idx = np.nonzero(mask)[0]; kd = KDTree(len(idx))
        for i in idx: kd.insert(Vector(basis[i]), int(i))
        kd.balance(); return kd
    grp = lambda *n: np.any([G.group_mask(b, x) for x in n], 0)
    src = {'Teeth': kd_of(grp('helper-lower-teeth', 'helper-upper-teeth')), 'Tongue': kd_of(grp('helper-tongue')), 'Lash': kd_of(grp('helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2')), 'Face': kd_of(body_mask)}
    def follow(o, which, keys, roots=None):
        c = G.verts(o); o.shape_key_add(name='Basis')
        for key in keys:
            k = o.shape_key_add(name=key); d = np.zeros_like(c)
            for i, p in enumerate(c if roots is None else roots):
                hits = src[which].find_n(Vector(p), 4); w = np.array([1 / (h_[2] + 1e-4) for h_ in hits]); d[i] = (deltas[key][[h_[1] for h_ in hits]] * w[:, None]).sum(0) / w.sum()
            k.data.foreach_set('co', (c + d).astype('f').ravel()); k.value = 0
    MOUTH = ['jawOpen', 'mouthFunnel', 'mouthSmileLeft', 'mouthSmileRight']
    eyes, brow, lash, teeth, tongue = [O['Body.' + n] for n in ('high-poly', C['brow'], 'eyelashes01', 'teeth_base', 'tongue01')]
    A = P.DATA + '/'
    P.set_material(eyes, cut_alpha(P.material('Eyes', image=A + 'eyes/materials/' + C.get('eyes', 'brown') + '_eye.png', rough=.12, alpha=True), .5))
    bi = bpy.data.images.load(A + f"eyebrows/{C['brow']}/{C['brow']}.png"); bw, bh = bi.size; ba = np.empty(bw * bh * 4, 'f'); bi.pixels.foreach_get(ba); ba = ba.reshape(bh, bw, 4)[::-1].copy(); ba[..., :3] = ba[..., :3] * .5 + np.array(C['brow_add']); D.save_image(ba, T + 'brow.png')
    P.set_material(brow, cut_alpha(P.material('Brows', image=T + 'brow.png', rough=.7, alpha=True), .3))
    P.set_material(lash, cut_alpha(P.material('Lashes', image=A + 'eyelashes/eyelashes01/eyelashes01.png', rough=.7, alpha=True), .3))
    P.set_material(teeth, P.material('Teeth', image=A + 'teeth/teeth_base/teeth.png', rough=.25)); P.set_material(tongue, P.material('Tongue', color=(.42, .10, .09), rough=.4))
    dm = teeth.modifiers.new('d', 'DECIMATE'); dm.ratio = .35; bpy.context.view_layer.objects.active = teeth
    if teeth.data.shape_keys: teeth.shape_key_clear()
    bpy.ops.object.modifier_apply(modifier='d')
    follow(teeth, 'Teeth', ['jawOpen']); follow(tongue, 'Tongue', ['jawOpen']); follow(lash, 'Lash', ['eyeBlinkLeft', 'eyeBlinkRight']); follow(brow, 'Face', ['browInnerUp'])
    bc = G.verts(bd); per = 12; follow(bd, 'Face', MOUTH, roots=np.repeat(bc.reshape(-1, per, 3)[:, :2].mean(1), per, 0))
    bpy.data.objects.remove(region); bpy.data.objects.remove(skin_only)
    bm = bmesh.new(); bm.from_mesh(b.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not (body_mask[v.index] and vis[v.index])], context='VERTS'); bm.to_mesh(b.data); bm.free()
    for p in b.data.polygons: p.use_smooth = True
    for g in [g for g in b.vertex_groups if not g.name.startswith(B)]: b.vertex_groups.remove(g)

    # ---- bind everything
    def rigid(o, n):
        for g in list(o.vertex_groups): o.vertex_groups.remove(g)
        o.vertex_groups.new(name=B + n).add(range(len(o.data.vertices)), 1, 'REPLACE')
    for o in [eyes, brow, lash, teeth, tongue, tb, cap, *jew, *fe, bd]: rigid(o, 'Head')
    for o in [sh, *dg_]: rigid(o, 'Spine')
    for o, s in zip(slip, ('Left', 'Right')): rigid(o, s + 'Foot')
    def borrow(o, frm):
        c = G.verts(frm); kd = KDTree(len(c)); [kd.insert(Vector(p), i) for i, p in enumerate(c)]; kd.balance(); gn = [g.name for g in frm.vertex_groups]
        for g in list(o.vertex_groups): o.vertex_groups.remove(g)
        gs = {n: o.vertex_groups.new(name=n) for n in gn}
        for v in o.data.vertices:
            hits = kd.find_n(v.co, 3)
            for _, i, d in hits:
                for g in frm.data.vertices[i].groups: gs[gn[g.group]].add([v.index], g.weight / 3, 'ADD')
    borrow(fc, outer)
    if fh: borrow(fh, outer)
    for o in btn: borrow(o, inner)
    # the tip of a long beard rests on the chest
    z = G.verts(bd)[:, 2]; k = np.clip((NK - .01 - z) / .10, 0, 1) * .55; hg = bd.vertex_groups[B + 'Head']; cg = bd.vertex_groups.new(name=B + 'Spine2')
    for i, w in enumerate(k):
        if w > 0: hg.add([i], 1 - w, 'REPLACE'); cg.add([i], w, 'REPLACE')
    def join(objs, name):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        for o in objs:
            if o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'
        if len(objs) > 1: bpy.ops.object.join()
        objs[0].name = name; return objs[0]
    import props
    extra = props.make(who, C, rig, dict(gold=gold, tassel=P.material('Tassel', color=(.45, .02, .02), rough=.9), page=P.material('Page', image=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'page.jpg'), rough=.9), wood=P.material('Wood', color=(.16, .07, .03), rough=.55), leather=P.material('Hide', color=(.055, .028, .016), rough=.6), paper=P.material('Paper', color=(.78, .68, .48), rough=.9), red=P.material('RedLeather', color=(.30, .02, .025), rough=.5), steel=P.material('Steel', color=(.55, .55, .56), rough=.3, metal=1.0), ink=P.material('Ink', color=(.03, .02, .02), rough=.8)), dict(front=cy - R[0], waist=waist))
    if legs:
        for o in legs: extra.append(o)
    rig['front'] = float(cy - R[0])
    print('>> front', rig['front'], waist)
    out = [join([b], 'Skin'), join([teeth], 'Teeth'), join([tongue], 'Tongue'), join([lash], 'Lashes'), join([brow], 'Brows'), join([eyes], 'Eyes'), join([bd], 'Beard'), join([inner], 'RobeInner'), join([outer], 'RobeOuter'),
           join([tb, cap, *jew, *fe, sh, *dg_, *btn, *slip, fc, *([fh] if fh else []), *extra], 'Finery')]
    for o in list(O):
        if o not in out and o is not rig: bpy.data.objects.remove(o)
    for o in out:
        o.parent = rig; o.matrix_parent_inverse.identity(); o.matrix_basis.identity()
        for m in list(o.modifiers): o.modifiers.remove(m)
        o.modifiers.new('Rig', 'ARMATURE').object = rig
        o.data.calc_loop_triangles(); print('>>', o.name, 'tris', len(o.data.loop_triangles), 'mats', len(o.data.materials))
    bpy.ops.wm.save_as_mainfile(filepath=F + 'dress.blend')
    cam = P.studio(16)
    P.shoot(cam, F + 'full.png', (0.9, -4.6, 1.35), (0, 0, 1.02), lens=68, size=(640, 1000))
    P.shoot(cam, F + 'face.png', (0.42, -1.45, 1.76), (0, -.04, 1.74), lens=78, size=(800, 1000))

if stage == 'move':
    import motion as K
    bpy.ops.wm.open_mainfile(filepath=F + 'dress.blend')
    rig = bpy.data.objects['Rig']
    m = K.Mover(rig)
    acts = K.courtier(m, who, C.get('stoop', 0))
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o)
    out = sys.argv[-2]
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=2,
        export_optimize_animation_size=True, export_image_format='WEBP', export_image_quality=84, export_morph=True, export_morph_normal=False, export_skins=True, export_yup=True, export_def_bones=False)
    print('>> glb', round(os.path.getsize(out) / 1e6, 1), 'MB', [a.name for a in bpy.data.actions])
    bpy.ops.wm.save_as_mainfile(filepath=F + 'move.blend')
    cam = P.studio(8); sc = bpy.context.scene
    for n, f in (('idle', 1), ('idle', 61)) if who.startswith('guard') else (('idle', 1), ('talk', 34), *([('execute', 23), ('execute', 31), ('execute', 37)] if who == 'cellat' else [('bow', 23)]), ('walk', 9)):
        rig.animation_data.action = acts[n]
        if hasattr(rig.animation_data, 'action_slot') and acts[n].slots: rig.animation_data.action_slot = acts[n].slots[0]
        sc.frame_set(f); P.shoot(cam, F + f'mv_{n}{f}.png', (1.3, -4.4, 1.4), (0, 0, 1.02), lens=68, size=(380, 620))
