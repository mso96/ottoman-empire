"""Hand-made court animation: small, dignified, looping. World axes: x = his left, -y = forward, z = up."""
import bpy, math
import numpy as np
from mathutils import Vector, Quaternion, Matrix
B = 'mixamorig:'
FRONT = -.126  # from the front of the sash to the wrist of the folded hands


def V(*a): return Vector(a)


class Mover:
    def __init__(self, rig):
        self.rig = rig; self.b = rig.data.bones
        for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
        self.rest = {n.name[len(B):]: n.matrix_local.to_quaternion() for n in self.b}
        self.head = {n.name[len(B):]: n.head_local.copy() for n in self.b}; self.tail = {n.name[len(B):]: n.tail_local.copy() for n in self.b}

    def start(self, name):
        rig = self.rig
        if rig.animation_data is None: rig.animation_data_create()
        a = bpy.data.actions.new(name); a.use_fake_user = True; rig.animation_data.action = a
        self.last = {}
        return a

    def key(self, f, rot=None, hips=None, hands=None, curl=None):
        """rot: {bone: (x, y, z) degrees about world axes}; hands: {side: (target, fingers, palm)}; curl: {side: degrees}"""
        P = self.rig.pose.bones; q = {}
        for n, e in (rot or {}).items():
            w = Quaternion((0, 0, 1), math.radians(e[2])) @ Quaternion((0, 1, 0), math.radians(e[1])) @ Quaternion((1, 0, 0), math.radians(e[0])); q[n] = w
        for s, (t, fing, palm) in (hands or {}).items():
            q.update(self.arm(s, Vector(t), Vector(fing).normalized(), Vector(palm).normalized(), q.get(s + 'Shoulder')))
        for s, c in (curl or {}).items():
            idx, pky = self.head[s + 'HandIndex1'], self.head[s + 'HandPinky1']
            axis = (idx - pky).normalized() * (1 if s == 'Left' else -1)
            if not isinstance(c, tuple): c = (c * .85, c, c * 1.08, c * 1.15)
            for fi, k in zip(('Index', 'Middle', 'Ring', 'Pinky'), c):
                for j in (1, 2, 3): q[f'{s}Hand{fi}{j}'] = Quaternion(axis, math.radians(k * (.8 if j == 1 else 1)) * self.curl_sign(s, axis))
        for n in P.keys():
            k = n[len(B):]; w = q.get(k, Quaternion()); r = self.rest[k]; l = r.inverted() @ w @ r
            if k in self.last and self.last[k].dot(l) < 0: l.negate()
            self.last[k] = l.copy(); P[n].rotation_quaternion = l; P[n].keyframe_insert('rotation_quaternion', frame=f)
        h = self.rest['Hips'].inverted() @ Vector(hips or (0, 0, 0)); P[B + 'Hips'].location = h; P[B + 'Hips'].keyframe_insert('location', frame=f)

    def palm(self, s):
        """The way the palm faces at rest."""
        f = (self.tail[s + 'Hand'] - self.head[s + 'Hand']).normalized(); a = self.head[s + 'HandIndex1'] - self.head[s + 'HandPinky1']
        n = f.cross(a).normalized(); th = self.tail[s + 'HandThumb3'] - self.head[s + 'Hand']
        # fingers bend toward the palm at rest
        tip = self.tail[s + 'HandMiddle3'] - self.head[s + 'HandMiddle1']
        return n if n.dot(tip) > 0 else -n, f

    def curl_sign(self, s, axis):
        p, f = self.palm(s); return 1 if axis.cross(f).dot(p) > 0 else -1

    def arm(self, s, t, fing, palm, sh=None):
        S, E, H = self.head[s + 'Arm'], self.head[s + 'ForeArm'], self.head[s + 'Hand']
        L1, L2 = (E - S).length, (H - E).length; d = t - S; D = min(d.length, (L1 + L2) * .995); u = d.normalized()
        sx = 1 if s == 'Left' else -1
        pole = V(sx * .55, .75, -.65); pole = (pole - u * pole.dot(u)).normalized()
        a = (L1 * L1 - L2 * L2 + D * D) / (2 * D); h = math.sqrt(max(0, L1 * L1 - a * a)); e = S + u * a + pole * h; w = S + u * D
        r1 = (E - S).rotation_difference(e - S); f1 = r1 @ (H - E); r2 = f1.rotation_difference(w - e) @ r1
        p0, f0 = self.palm(s)
        def frame(f, p):
            p = (p - f * p.dot(f)).normalized(); return Matrix((f, p, f.cross(p))).transposed()
        rh = (frame(fing, palm) @ frame(f0, p0).transposed()).to_quaternion()
        # share the wrist's twist with the forearm, as real arms do
        rel = r2.inverted() @ rh; ax = (H - E).normalized(); tw = Quaternion((rel.w, *(ax * Vector((rel.x, rel.y, rel.z)).dot(ax)))); tw.normalize()
        r2 = r2 @ Quaternion().slerp(tw, .5)
        return {s + 'Arm': r1, s + 'ForeArm': r1.inverted() @ r2, s + 'Hand': r2.inverted() @ rh}


def writing_hand(m, L, cl, R, cr):
    """Move the right hand until its fingertips meet just over the page, then seat a reed pen from the page through the grip."""
    from props import grip, TABLET, rod
    from person import material
    m.start('fit'); G = grip(m.rig, 'Left'); P = m.rig.pose.bones
    M = lambda n: P[B + n].matrix @ P[B + n].bone.matrix_local.inverted()
    for _ in range(4):
        m.key(1, hands={'Left': L, 'Right': R}, curl={'Left': cl, 'Right': cr}); bpy.context.scene.frame_set(1); bpy.context.view_layer.update()
        ml = M('LeftHand'); page = ml @ (G @ (V(*TABLET) + V(.015, .008, 0))); n = (ml.to_3x3() @ (G.to_3x3() @ V(0, 1, 0))).normalized()
        pinch = (P[B + 'RightHandThumb3'].tail + P[B + 'RightHandIndex3'].tail) / 2
        R = (tuple(V(*R[0]) + page + n * .048 + V(-.022, .016, 0) - pinch), R[1], R[2])
    tip = page + n * .001; d = (pinch - tip).normalized(); print('>> pen', [round(x, 3) for x in pinch - tip], 'pinch gap', round((P[B + 'RightHandThumb3'].tail - P[B + 'RightHandIndex3'].tail).length, 3))
    pen = rod([(0, .0006), (.022, .0036), (.026, .0048), (.19, .0046), (.192, .001)], material('Reed', color=(.42, .25, .10), rough=.5), 10); pen.name = 'Pen'
    pen.data.transform(M('RightHand').inverted() @ Matrix.Translation(tip) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    pen.vertex_groups.new(name=B + 'RightHand').add(range(len(pen.data.vertices)), 1, 'REPLACE'); pen.parent = m.rig; pen.modifiers.new('Rig', 'ARMATURE').object = m.rig
    bpy.data.actions.remove(bpy.data.actions['fit'])
    m.page = -n.x / n.z, -n.y / n.z  # how the page rises along x and y
    return R, cr


def courtier(m, who='sadrazam', stoop=0):
    acts = {}
    waist = m.head['Hips'].z + .085
    fy = m.rig['front'] + FRONT  # how far the hands sit from the axis: a stout belly pushes them out
    # hands folded before the sash, right over left
    L, R, cl, cr = ((.075, fy, waist), (-1, -.12, -.10), (0, 1, -.15)), ((-.085, fy - .037, waist + .012), (1, -.10, -.12), (0, 1, -.15)), 16, 20
    chestL = ((.02, fy + .02, waist + .20), (-.9, -.1, .35), (0, 1, 0))
    if who == 'katip':      # the tablet on one hand, the pen over it
        L, cl = ((.15, fy - .01, waist + .09), (-.50, -1, .22), (.05, .42, 1)), (-12, -12, -10, -8)
        R, cr = writing_hand(m, L, cl, ((-.10, fy - .10, waist + .20), (.62, -.62, -.42), (.72, .15, -.62)), (30, 36, 66, 74))
    if who == 'defterdar':  # the ledger on one arm, the other hand laid on it
        L, cl = ((.14, fy - .01, waist + .06), (-.75, -.8, .08), (0, .15, 1)), 14
        R, cr = ((-.11, fy - .10, waist + .135), (.95, -.15, -.12), (.1, .1, -1)), 10
    if who == 'mimar':      # a rolled plan in the crook of the hand
        L, cl = ((.16, fy - .03, waist + .10), (-.55, -.8, .0), (-.7, .55, -.1)), 62
    if who == 'muneccim':   # the staff
        R, cr = ((-.35, fy - .15, waist + .10), (.25, -1, -.05), (1, .25, 0)), 66
        L, cl = ((.05, fy - .01, waist), (-1, -.15, -.10), (0, 1, -.15)), 16
    if who.startswith('guard'):  # the spear upright, a thumb in the sash
        R, cr = ((-.34, fy - .06, waist + .20), (.18, -1, .0), (1, .18, 0)), 68
        L, cl = ((.17, fy + .03, waist - .02), (-.8, -.35, -.5), (-.1, 1, -.1)), 34
    if who == 'cellat':     # the axe on his shoulder, a thumb in the belt
        R, cr = ((-.25, fy - .06, waist + .17), (.15, -.75, .60), (1, .05, -.05)), 70
        L, cl = ((.20, fy + .06, waist - .06), (-.75, -.35, -.65), (-.1, 1, -.1)), 34
    curl = {'Left': cl, 'Right': cr}
    def off(h, dz): return ((h[0][0], h[0][1], h[0][2] + dz), h[1], h[2])
    def body(rot):
        r = {k: list(v) for k, v in rot.items()}
        for n, k in (('Spine', .25), ('Spine1', .4), ('Spine2', .35), ('Neck', -.35), ('Head', -.55)):
            r.setdefault(n, [0, 0, 0]); r[n][0] += stoop * k
        return r
    def key(f, rot, **k): m.key(f, rot=body(rot), **k)

    acts['idle'] = m.start('idle')
    N = 240
    for f in range(1, N + 2, 12):
        t = (f - 1) / N * 2 * math.pi; br = math.sin(t * 4)
        look = (0, 0) if who != 'katip' else (9 + 3 * math.sin(t), -2)
        scan = 13 * math.sin(t) if who.startswith('guard') else 0  # guards look along the hall
        key(f, {'Spine': (.4 * br, .7 * math.sin(t), 0), 'Spine1': (-.7 * br, 0, 0), 'Spine2': (-.6 * br, -.4 * math.sin(t), 0), 'Neck': (.4 * br + look[0] * .4, 0, 2 * math.sin(t) + scan * .4),
                'Head': (-3 + look[0] + math.sin(t * 2 + 1), math.sin(t + 2), 4.5 * math.sin(t) + 2 * math.sin(t * 2) + scan), 'LeftUpLeg': (0, -.7 * math.sin(t), 0), 'RightUpLeg': (0, -.7 * math.sin(t), 0)},
            hips=(.010 * math.sin(t), 0, -.002), hands={'Left': off(L, .004 * br), 'Right': off(R, .004 * br)}, curl=curl)

    if who.startswith('guard'):
        m.rig.animation_data.action = acts['idle']
        return acts

    if who == 'katip':
        acts['work'] = m.start('work')
        for f in range(1, 122, 5):
            t = (f - 1) / 120; ln = (t * 3) % 1; x = R[0]
            key(f, {'Neck': (7, 0, 0), 'Head': (9 + math.sin(t * 6.28), 0, -3 + 5 * ln), 'Spine2': (2, 0, 0)}, hands={'Left': L, 'Right': ((x[0] - .035 + .07 * ln, x[1] + .003 * math.sin(t * 75), x[2] + m.page[0] * (.07 * ln - .035) + m.page[1] * .003 * math.sin(t * 75) + .001 * math.sin(t * 90) + (.018 if ln < .05 else 0)), R[1], R[2])}, curl=curl)

    acts['talk'] = m.start('talk')
    z = waist
    # one hand opens, weighs, lays a point down; the other keeps its place. Whoever carries something heavy in the right gestures with the left.
    free = 'Left' if who in ('muneccim', 'cellat') else 'Right'; sx = 1 if free == 'Left' else -1; big = {'cellat': .75, 'katip': .8, 'muneccim': 1.1}.get(who, 1)
    start, c0 = (L, cl) if free == 'Left' else (R, cr)
    def g(x, y, dz, f, p): return ((sx * abs(x), y + fy + .335, z + dz * big), (-sx * f[0], f[1], f[2]), (-sx * p[0], p[1], p[2]))
    beats = [(1, start, c0, 0, 0), (14, g(.23, -.40, .10, (.25, -1, .25), (.35, .1, 1)), 14, 4, -3), (30, g(.29, -.43, .15, (-.05, -1, .30), (.25, .1, 1)), 8, 6, -6), (44, g(.25, -.45, .09, (.15, -1, .1), (.55, .1, .85)), 16, 7, -2),
             (60, g(.20, -.42, .19, (.35, -.8, .6), (.75, .5, .25)), 24, 3, 3), (76, g(.27, -.44, .12, (0, -1, .15), (.3, .1, 1)), 9, 7, 5), (94, g(.21, -.42, .16, (.3, -.9, .45), (.6, .3, .6)), 20, 3, 1), (108, g(.16, -.40, .05, (.7, -.7, 0), (.2, .7, .3)), 18, 5, 0), (121, start, c0, 0, 0)]
    other, held = ('Right', R) if free == 'Left' else ('Left', L)
    for f, r, c, nod, yaw in beats:
        if who == 'katip': c = cr  # keep hold of the pen
        key(f, {'Spine1': (.2 * nod, 0, yaw * .35), 'Spine2': (0, 0, yaw * .35), 'Neck': (nod * .4, 0, yaw * .4), 'Head': (-4 + nod * .8, yaw * .3, yaw * .7)}, hips=(.004 * yaw / 3, 0, 0), hands={free: r, other: held}, curl={free: c, other: curl[other]})

    acts['bow'] = m.start('bow')
    cs = chestL if free == 'Left' else ((-chestL[0][0], chestL[0][1], chestL[0][2]), (.9, -.1, .35), (0, 1, 0))
    cc = 12 if who != 'katip' else cr; deep = {'muneccim': .55, 'cellat': .6}.get(who, 1)
    def planted(h, a):  # a staff stays upright on the floor while the back bends
        q = Quaternion((1, 0, 0), math.radians(-a)); c = V(0, 0, m.head['Spine'].z)
        return (tuple(q @ (V(*h[0]) - c) + c), tuple(q @ V(*h[1])), tuple(q @ V(*h[2])))
    for f, k, r in ((1, 0, start), (9, .15, cs), (20, 1, cs), (27, 1, cs), (38, .1, cs), (47, 0, start)):
        k *= deep
        key(f, {'Hips': (14 * k, 0, 0), 'Spine': (12 * k, 0, 0), 'Spine1': (9 * k, 0, 0), 'Spine2': (6 * k, 0, 0), 'Neck': (6 * k, 0, 0), 'Head': (-3 + 14 * k, 0, 0), 'LeftUpLeg': (-14 * k, 0, 0), 'RightUpLeg': (-14 * k, 0, 0)},
            hips=(0, .06 * k, -.012 * k), hands={free: r, other: planted(held, 38 * k) if who == 'muneccim' else held}, curl={free: cc if r is cs else c0, other: curl[other]})

    acts['walk'] = m.start('walk')
    N = {'muneccim': 44, 'katip': 30, 'cellat': 32}.get(who, 34); stride = {'muneccim': .6, 'cellat': 1.25}.get(who, 1); sway = {'defterdar': 2.0, 'cellat': 1.6}.get(who, 1)
    for f in range(1, N + 2, 2):
        t = (f - 1) / N * 2 * math.pi; r = {}
        for s, ph in (('Left', 0), ('Right', math.pi)):
            sw = math.sin(t + ph) * stride; lift = max(0, math.cos(t + ph)) * stride
            r[s + 'UpLeg'] = (-17 * sw - 7 * lift, 0, 0); r[s + 'Leg'] = (6 + 30 * lift ** 1.5, 0, 0); r[s + 'Foot'] = (-4 - 5.4 * sw, 0, 0)
        r.update({'Hips': (1.5, 1.4 * sway * math.sin(t), 3 * math.sin(t)), 'Spine1': (1, -1.2 * sway * math.sin(t), -3 * math.sin(t)), 'Spine2': (0, 0, -2 * math.sin(t)), 'Neck': (2, 0, math.sin(t)), 'Head': (.6 * math.sin(2 * t), 0, math.sin(t))})
        key(f, r, hips=(.012 * sway * math.sin(t), 0, -.014 + .010 * math.cos(2 * t)), hands={'Left': off(L, .004 * math.sin(2 * t)), 'Right': off(R, .004 * math.sin(2 * t))}, curl=curl)

    if who == 'cellat':
        # up over the head with both hands, a held breath, and down
        acts['execute'] = m.start('execute')
        up = 'Head'; hz = m.head['Head'].z
        ready = (((-.10, fy - .10, waist + .12), (.3, -.75, .55), (1, .1, 0)), ((.06, fy - .10, waist - .02), (-.3, -.75, .55), (-1, .1, 0)))
        high = (((-.09, -.16, hz + .16), (.3, .25, .95), (.95, -.2, -.2)), ((.05, -.24, hz + .10), (-.3, .25, .95), (-.95, -.2, -.2)))
        low = (((-.07, -.60, waist + .10), (.3, -.35, -.9), (1, 0, .2)), ((.06, -.50, waist + .16), (-.3, -.35, -.9), (-1, 0, .2)))
        over = (((-.06, -.46, hz + .04), (.1, -.95, -.25), (1, 0, 0)), ((.05, -.42, hz - .05), (-.1, -.95, -.25), (-1, 0, 0)))  # the haft passing upright: without it the swing cuts through his face
        for f, (r, l), lean, cv in ((1, (R, L), 0, 34), (8, ready, 4, 66), (15, over, 0, 66), (22, high, -12, 66), (27, high, -15, 66), (31, over, 4, 66), (35, low, 31, 66), (46, low, 32, 66), (56, ready, 8, 66), (65, (R, L), 0, 34)):
            key(f, {'Hips': (lean * .3, 0, 0), 'Spine': (lean * .3, 0, 0), 'Spine1': (lean * .3, 0, 0), 'Spine2': (lean * .2, 0, 0), 'Head': (-3 - lean * .25, 0, 0), 'LeftUpLeg': (-lean * .3 - 6, 0, 0), 'RightUpLeg': (-lean * .3 + 8, 0, 0), 'LeftLeg': (8, 0, 0)},
                hips=(0, 0, -.02 if lean > 20 else 0), hands={'Right': r, 'Left': l}, curl={'Right': 70, 'Left': cv})
    m.rig.animation_data.action = acts['idle']
    return acts
