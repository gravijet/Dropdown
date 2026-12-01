# Dropdown website hero: a laptop shows the app, the picture shatters into shards,
# the Bluescreen shows behind it, Strg+Alt+Umschalt+E get pressed and the shards fly back.
# blender -b -noaudio --python media/laptop.py -- [--test] [--frames 0,46,90] [--scale 50]
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
FRAMES = None
SCALE = 100
for i, a in enumerate(argv):
    if a == '--frames': FRAMES = [int(x) for x in argv[i + 1].split(',')]
    if a == '--scale': SCALE = int(argv[i + 1])
END = 139

random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.frame_start, sc.frame_end = 0, END

def smooth(t):
    t = max(0.0, min(1.0, t)); return t * t * t * (t * (t * 6 - 15) + 10)
def ease_out(t):
    t = max(0.0, min(1.0, t)); return 1 - (1 - t) ** 3
def ramp(f, a, b):
    return max(0.0, min(1.0, (f - a) / (b - a)))

# ---------- materials ----------
def principled(name, color, metal=0.0, rough=0.4, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat
    return m

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def screen_mat(name, img_path, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (0.005, 0.005, 0.006, 1)
    p.inputs['Roughness'].default_value = 0.25
    p.inputs['Coat Weight'].default_value = 0.35
    p.inputs['Coat Roughness'].default_value = 0.05
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(img_path)
    tex.interpolation = 'Cubic'
    nt.links.new(tex.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    return m, p

alu = principled('alu', lin('#43474f'), metal=1.0, rough=0.32)
alu_dark = principled('alu_dark', lin('#2b2e34'), metal=1.0, rough=0.42)
bezel = principled('bezel', lin('#08090b'), rough=0.18, coat=0.6)
keycap = principled('keycap', lin('#16181c'), rough=0.55)
label = principled('label', lin('#b9bec8'), rough=0.6)
label.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (*lin('#b9bec8'), 1)
label.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.35
pad = principled('pad', lin('#3a3e46'), metal=1.0, rough=0.55)
glass = principled('glass', lin('#0d1016'), rough=0.08, coat=1.0)
app_mat, _ = screen_mat('app', os.path.join(HERE, 'app.png'))
bsod_mat, bsod_p = screen_mat('bsod', os.path.join(HERE, 'bsod.png'))

def box(name, size, loc, mat, bevel=0.0, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL'); mod.width = bevel; mod.segments = 4; mod.limit_method = 'ANGLE'
    o.data.materials.append(mat)
    for poly in o.data.polygons: poly.use_smooth = True
    if parent: o.parent = parent
    return o

# ---------- base ----------
W, D, H = 0.31, 0.215, 0.015
base = box('base', (W, D, H), (0, 0, H / 2), alu, bevel=0.005)
box('pad', (0.11, 0.068, 0.0004), (0, -0.062, H + 0.0001), pad, bevel=0.002)
box('well', (0.288, 0.118, 0.0006), (0, 0.038, H + 0.0001), alu_dark, bevel=0.002)

FONT = bpy.data.fonts.load('C:/Windows/Fonts/seguisb.ttf')
U, GAP = 0.0186, 0.0024
ROWS = [  # (label, width in key units)
    [('^', 1), ('1', 1), ('2', 1), ('3', 1), ('4', 1), ('5', 1), ('6', 1), ('7', 1), ('8', 1), ('9', 1), ('0', 1), ('ß', 1), ('´', 1), ('⌫', 2)],
    [('Tab', 1.5), ('Q', 1), ('W', 1), ('E', 1), ('R', 1), ('T', 1), ('Z', 1), ('U', 1), ('I', 1), ('O', 1), ('P', 1), ('Ü', 1), ('+', 1), ('#', 1.5)],
    [('Feststell', 1.75), ('A', 1), ('S', 1), ('D', 1), ('F', 1), ('G', 1), ('H', 1), ('J', 1), ('K', 1), ('L', 1), ('Ö', 1), ('Ä', 1), ('Enter', 2.25)],
    [('Umschalt', 2.25), ('Y', 1), ('X', 1), ('C', 1), ('V', 1), ('B', 1), ('N', 1), ('M', 1), (',', 1), ('.', 1), ('-', 1), ('Umschalt ', 2.75)],
    [('Strg', 1.5), ('Fn', 1), ('⊞', 1), ('Alt', 1.25), ('', 5.75), ('Alt Gr', 1.25), ('Strg ', 1.25), ('◀', 1), ('▼', 1), ('▶', 1)],
]
HERO = {'Strg': 80, 'Alt': 84, 'Umschalt': 88, 'E': 93}  # frame each key goes down
RELEASE = 104
keys = {}
top_y = 0.086
x0 = -15 * U / 2
for r, row in enumerate(ROWS):
    x = x0
    y = top_y - r * U
    for name, w in row:
        kw = w * U - GAP
        cx = x + w * U / 2
        mat = keycap
        if name in HERO:
            mat = principled('key_' + name, lin('#16181c'), rough=0.5)
        k = box('key', (kw, U - GAP, 0.0016), (cx, y, H + 0.0011), mat, bevel=0.0007)
        if name.strip():
            bpy.ops.object.text_add()
            t = bpy.context.object
            t.data.body = name.strip()
            t.data.font = FONT
            t.data.size = 0.0052 if len(name.strip()) == 1 else 0.0031
            t.data.align_x = 'CENTER'; t.data.align_y = 'CENTER'
            lm = label
            if name in HERO:
                lm = principled('lab_' + name, lin('#ffffff'), rough=0.5)
                p = lm.node_tree.nodes['Principled BSDF']
                p.inputs['Emission Color'].default_value = (*lin('#ffffff'), 1)
                p.inputs['Emission Strength'].default_value = 0.6
            t.data.materials.append(lm)
            t.parent = k
            t.location = (0, 0, 0.00082)
        if name in HERO: keys[name] = (k, mat)
        x += w * U

# ---------- lid ----------
LT, LH = 0.006, 0.215
SW = 0.294; SH = SW / 1.6; CHIN = 0.021
lid = bpy.data.objects.new('lid', None)
sc.collection.objects.link(lid)
lid.location = (0, D / 2 - 0.004, H)
lid.rotation_euler = (math.radians(-18), 0, 0)
box('lid_shell', (W, LT, LH), (0, 0, LH / 2), alu, bevel=0.004, parent=lid)
box('bezel', (W - 0.006, 0.0004, LH - 0.006), (0, -LT / 2 - 0.0002, LH / 2), bezel, parent=lid)
SY = -LT / 2 - 0.0006          # front of the bezel
SCZ = CHIN + SH / 2
box('bsod', (SW, 0.0002, SH), (0, SY, SCZ), bsod_mat, parent=lid)
bsod_obj = bpy.data.objects['bsod']
# the bsod plane needs screen UVs: front face shows the image unmirrored
for loop in bsod_obj.data.loops:
    v = bsod_obj.data.vertices[loop.vertex_index].co
    bsod_obj.data.uv_layers.active.data[loop.index].uv = ((v.x + SW / 2) / SW, (v.z - (SCZ - SH / 2)) / SH)

# ---------- shards: radial shatter from the impact point, clipped to the screen ----------
IMP = (SW * 0.22, SH * 0.18)  # impact, relative to the screen centre (right, up)
rect = [(-SW / 2, -SH / 2), (SW / 2, -SH / 2), (SW / 2, SH / 2), (-SW / 2, SH / 2)]

def clip(poly, edge_a, edge_b):
    def inside(p):
        return (edge_b[0] - edge_a[0]) * (p[1] - edge_a[1]) - (edge_b[1] - edge_a[1]) * (p[0] - edge_a[0]) >= 0
    def cut(p, q):
        x1, y1 = p; x2, y2 = q; x3, y3 = edge_a; x4, y4 = edge_b
        den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
        t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
        return (x1 + t * (x2 - x1), y1 + t * (y2 - y1))
    out = []
    for i in range(len(poly)):
        p, q = poly[i - 1], poly[i]
        if inside(q):
            if not inside(p): out.append(cut(p, q))
            out.append(q)
        elif inside(p): out.append(cut(p, q))
    return out

N = 13
angles = sorted(random.uniform(0, 2 * math.pi) for _ in range(N))
rings = [0.012, 0.03, 0.06, 0.1, 0.16, 0.26, 0.6]
jit = [[r * random.uniform(0.8, 1.2) if 0 < r < 0.6 else r for r in rings] for _ in range(N)]
cells = []
for i in range(N):
    a0, a1 = angles[i], angles[(i + 1) % N] + (2 * math.pi if i == N - 1 else 0)
    for j in range(len(rings)):
        r_in0 = 0 if j == 0 else jit[i][j - 1]; r_in1 = 0 if j == 0 else jit[(i + 1) % N][j - 1]
        r_out0, r_out1 = jit[i][j], jit[(i + 1) % N][j]
        pts = [(IMP[0] + r_in0 * math.cos(a0), IMP[1] + r_in0 * math.sin(a0)),
               (IMP[0] + r_out0 * math.cos(a0), IMP[1] + r_out0 * math.sin(a0)),
               (IMP[0] + r_out1 * math.cos(a1), IMP[1] + r_out1 * math.sin(a1)),
               (IMP[0] + r_in1 * math.cos(a1), IMP[1] + r_in1 * math.sin(a1))]
        if j == 0: pts = pts[:3]
        # counter-clockwise for the clipper
        area = sum(pts[k - 1][0] * pts[k][1] - pts[k][0] * pts[k - 1][1] for k in range(len(pts)))
        if area < 0: pts.reverse()
        for k in range(4):
            if not pts: break
            pts = clip(pts, rect[k], rect[(k + 1) % 4])
        if len(pts) >= 3:
            ar = abs(sum(pts[k - 1][0] * pts[k][1] - pts[k][0] * pts[k - 1][1] for k in range(len(pts)))) / 2
            if ar > 1e-6: cells.append(pts)

ST = 0.0011
shards = []
for n, pts in enumerate(cells):
    cx = sum(p[0] for p in pts) / len(pts); cz = sum(p[1] for p in pts) / len(pts)
    me = bpy.data.meshes.new('shard')
    bm = bmesh.new()
    front = [bm.verts.new((p[0] - cx, 0, p[1] - cz)) for p in pts]
    face = bm.faces.new(front)
    bm.normal_update()
    if face.normal.y > 0: face.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    for v in ext['geom']:
        if isinstance(v, bmesh.types.BMVert): v.co.y += ST
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.material_index = 0 if f.normal.y < -0.9 else 1  # picture in front, dark glass elsewhere
    uv = bm.loops.layers.uv.new()
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = ((l.vert.co.x + cx + SW / 2) / SW, (l.vert.co.z + cz + SH / 2) / SH)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('shard', me)
    sc.collection.objects.link(o)
    o.data.materials.append(app_mat); o.data.materials.append(glass)
    o.parent = lid
    home = Vector((cx, SY - ST - 0.0003, SCZ + cz))
    rel = Vector((cx - IMP[0], 0, cz - IMP[1]))
    dist = rel.length
    out = rel.normalized() if dist > 1e-6 else Vector((0, 0, 1))
    shards.append(dict(o=o, home=home, out=out, dist=dist,
                       spread=random.uniform(0.04, 0.16) + dist * 0.5,
                       fwd=random.uniform(0.05, 0.26) * (1.2 - min(dist, 0.3)),
                       axis=Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))).normalized(),
                       spin=random.uniform(1.0, 4.0) * random.choice((-1, 1)),
                       delay=dist * 18, crack=Vector((random.uniform(-1, 1), 0, random.uniform(-1, 1))).normalized() * 0.0008))

IMPACT, FLY, DRIFT_END, BACK_END = 41, 45, 104, 127
def shard_state(s, f):
    """Offset and rotation amount for one shard at frame f."""
    if f < IMPACT: return Vector(), 0.0
    if f < FLY:  # cracked, pieces shifted by a hair
        return s['crack'] * ramp(f, IMPACT, IMPACT + 2), 0.02 * ramp(f, IMPACT, IMPACT + 2)
    def flight(k):
        off = s['out'] * s['spread'] * k + Vector((0, -s['fwd'] * k, 0)) + Vector((0, 0, -0.04 * k * k))
        return off, s['spin'] * k
    if f <= DRIFT_END:
        k = ease_out(ramp(f, FLY + s['delay'] * 0.15, FLY + 22 + s['delay'] * 0.15)) + 0.18 * ramp(f, FLY + 22, DRIFT_END)
        return flight(k)
    k = 1.18 * (1 - smooth(ramp(f, DRIFT_END + s['delay'] * 0.2, BACK_END - 4 + s['delay'] * 0.2)))
    return flight(k)

# ---------- camera ----------
cam_data = bpy.data.cameras.new('cam'); cam_data.lens = 50
cam = bpy.data.objects.new('cam', cam_data); sc.collection.objects.link(cam); sc.camera = cam
aim = bpy.data.objects.new('aim', None); sc.collection.objects.link(aim)
con = cam.constraints.new('TRACK_TO'); con.target = aim; con.track_axis = 'TRACK_NEGATIVE_Z'; con.up_axis = 'UP_Y'
POSES = [
    (0,   (0.46, -0.66, 0.40), (0.0, 0.03, 0.10)),
    (28,  (0.34, -0.58, 0.32), (0.0, 0.04, 0.11)),
    (46,  (0.12, -0.70, 0.26), (0.0, 0.05, 0.11)),
    (68,  (-0.06, -0.62, 0.25), (0.0, 0.06, 0.11)),
    (86,  (-0.19, -0.17, 0.19), (-0.085, 0.035, 0.016)),
    (102, (-0.16, -0.19, 0.20), (-0.075, 0.04, 0.02)),
    (128, (-0.44, -0.64, 0.38), (0.0, 0.03, 0.10)),
    (139, (-0.46, -0.66, 0.39), (0.0, 0.03, 0.10)),
]
def pose(f):
    for (fa, pa, ta), (fb, pb, tb) in zip(POSES, POSES[1:]):
        if fa <= f <= fb:
            t = smooth((f - fa) / (fb - fa))
            return Vector(pa).lerp(Vector(pb), t), Vector(ta).lerp(Vector(tb), t)
    return Vector(POSES[-1][1]), Vector(POSES[-1][2])

# ---------- keyframes ----------
for f in range(0, END + 1):
    p, t = pose(f)
    cam.location = p; cam.keyframe_insert('location', frame=f)
    aim.location = t; aim.keyframe_insert('location', frame=f)
    for s in shards:
        off, ang = shard_state(s, f)
        s['o'].location = s['home'] + off
        s['o'].rotation_mode = 'AXIS_ANGLE'
        s['o'].rotation_axis_angle = (ang, *s['axis'])
        s['o'].keyframe_insert('location', frame=f)
        s['o'].keyframe_insert('rotation_axis_angle', frame=f)
    for name, (k, mat) in keys.items():
        down = ramp(f, HERO[name], HERO[name] + 3) * (1 - ramp(f, RELEASE + 6, RELEASE + 10))
        k.location.z = H + 0.0011 - 0.0011 * down
        k.keyframe_insert('location', index=2, frame=f)
        pb = mat.node_tree.nodes['Principled BSDF']
        pb.inputs['Base Color'].default_value = (*Vector(lin('#16181c')).lerp(Vector(lin('#d81e37')), down), 1)
        pb.inputs['Emission Color'].default_value = (*lin('#d81e37'), 1)
        pb.inputs['Emission Strength'].default_value = 1.6 * down
        pb.inputs['Base Color'].keyframe_insert('default_value', frame=f)
        pb.inputs['Emission Strength'].keyframe_insert('default_value', frame=f)
    # black for a moment after the hit, then the Bluescreen comes up
    bsod_p.inputs['Emission Strength'].default_value = 1.0 * (1 - ramp(f, IMPACT, IMPACT + 1)) + ramp(f, 54, 58)
    bsod_p.inputs['Emission Strength'].keyframe_insert('default_value', frame=f)

# ---------- light and render ----------
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
env = world.node_tree.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(os.path.dirname(bpy.app.binary_path), '5.3', 'datafiles', 'studiolights', 'world', 'studio.exr'))
bg = world.node_tree.nodes['Background']; bg.inputs['Strength'].default_value = 0.7
world.node_tree.links.new(env.outputs['Color'], bg.inputs['Color'])

def area(name, loc, power, size, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.size = size; l.color = color
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc
    c = o.constraints.new('TRACK_TO'); c.target = base; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
area('key', (-0.7, -0.6, 1.1), 90, 1.2)
area('rim', (0.7, 0.9, 0.6), 70, 0.8, (0.85, 0.9, 1.0))
area('fill', (0.9, -0.8, 0.3), 25, 1.0)

r = sc.render
r.engine = 'BLENDER_EEVEE'
sc.eevee.taa_render_samples = 64
try: sc.eevee.use_raytracing = True
except Exception: pass
r.film_transparent = True
r.resolution_x, r.resolution_y = 1200, 900
r.resolution_percentage = SCALE
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Khronos PBR Neutral'  # keeps the screen colours true
os.makedirs(OUT, exist_ok=True)

for f in (FRAMES if FRAMES is not None else range(0, END + 1)):
    sc.frame_set(f)
    r.filepath = os.path.join(OUT, f'f{f:04d}.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', f, flush=True)
