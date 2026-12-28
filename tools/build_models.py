"""Part models for the bench and for static/prototype.html. Run:  blender -b --factory-startup -P tools/build_models.py

Millimetres, z up, light along +x. Writes static/models.bin (the bench: each head centred on the beam, the stand on
the table) and static/prototype-parts.bin (whole parts with their stands and cables).
Format: uint32 header length, JSON header, then float32 / uint32 arrays.
"""
import array, json, math, os, struct
import bmesh, bpy
from mathutils import Matrix, Vector

STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'static')
BEVEL = 3         # segments in each chamfer
Z = 75.0          # beam height
PI = math.pi
bpy.ops.wm.read_factory_settings(use_empty=True)
pieces = []       # the part being built


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def solid(verts, faces):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new('o', me))


def lathe(profile, n=56, closed=False, knurl=None):
    """Turn (r, z) points about z. A solid starts and ends at r = 0; a ring is closed. knurl = radius from which to flute."""
    verts, m = [], len(profile)
    for i in range(n):
        a = 2 * PI * i / n
        for r, z in profile:
            k = r * (0.94 if knurl is not None and r >= knurl and i % 2 else 1.0)
            verts.append((k * math.cos(a), k * math.sin(a), z))
    faces = []
    for i in range(n):
        j = (i + 1) % n
        for p in range(m if closed else m - 1):
            q = (p + 1) % m
            faces.append([i * m + p, j * m + p, j * m + q, i * m + q])
    return solid(verts, faces)


def prism(points, depth):
    n = len(points)
    verts = [(x, y, -depth / 2) for x, y in points] + [(x, y, depth / 2) for x, y in points]
    faces = [list(range(n))[::-1], [n + i for i in range(n)]]
    faces += [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return solid(verts, faces)


def box(a, b, c):
    return prism([(-a / 2, -b / 2), (a / 2, -b / 2), (a / 2, b / 2), (-a / 2, b / 2)], c)


def disc(r, h, ch=0.4, n=56, knurl=False):
    """A cylinder with chamfered rims."""
    return lathe([(0, -h / 2), (r - ch, -h / 2), (r, -h / 2 + ch), (r, h / 2 - ch), (r - ch, h / 2), (0, h / 2)],
                 n=96 if knurl else n, knurl=r - 0.01 if knurl else None)


def ring(ro, ri, h, ch=0.4, n=64):
    return lathe([(ri, -h / 2 + ch), (ri + ch, -h / 2), (ro - ch, -h / 2), (ro, -h / 2 + ch),
                  (ro, h / 2 - ch), (ro - ch, h / 2), (ri + ch, h / 2), (ri, h / 2 - ch)], n=n, closed=True)


TURN = {'z': (0, 0, 0), 'x': (0, PI / 2, 0), '-x': (0, -PI / 2, 0), 'y': (-PI / 2, 0, 0), '-y': (PI / 2, 0, 0)}


def cutter(o, loc, axis='z'):
    o.location, o.rotation_euler = loc, TURN[axis]
    o.hide_viewport = o.hide_render = True
    o['cutter'] = True
    return o


def put(o, mat, loc=(0, 0, 0), axis='z', bevel=0.0, holes=(), lines=True, strokes=None, tag=None, turn=None):
    o.location = loc
    o.rotation_euler = turn or TURN[axis]
    for h in holes:
        m = o.modifiers.new('cut', 'BOOLEAN')
        m.operation, m.object, m.solver = 'DIFFERENCE', h, 'EXACT'
    if bevel:
        m = o.modifiers.new('bevel', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, BEVEL, 'ANGLE', math.radians(35)
        m.harden_normals = False
    pieces.append(dict(o=o, mat=mat, lines=lines, strokes=strokes, tag=tag))
    return o


def cyl_strokes(r, h):
    return [((r * math.cos(a), r * math.sin(a), -h / 2), (r * math.cos(a), r * math.sin(a), h / 2)) for a in (0.5, 2.07, 3.64, 5.21)]


def rod(r, h, mat, loc, axis='z', ch=0.4, **kw):
    return put(disc(r, h, ch), mat, loc, axis, strokes=cyl_strokes(r, h), **kw)


# ---------------------------------------------------------------- hardware
def screw(loc, axis='z', r=3.2, mat='steel'):
    """Socket-head cap screw on a washer. The head is separate so it can spin home."""
    a = Vector((0, 0, 1))
    a.rotate(mathutils_euler(TURN[axis]))
    put(ring(r * 1.38, r * 0.7, 0.7, 0.2, 40), 'steel', tuple(Vector(loc) + a * 0.35), axis, lines=False)
    hex_hole = cutter(lathe([(0, -1.2), (r * 0.48, -1.2), (r * 0.48, 1.2), (0, 1.2)], n=6), tuple(Vector(loc) + a * 4.3), axis)
    put(disc(r, 3.6, 0.45), mat, tuple(Vector(loc) + a * 2.5), axis, holes=[hex_hole], tag=('screw', axis))


def mathutils_euler(e):
    from mathutils import Euler
    return Euler(e)


def knob(loc, axis, r=7.5, h=10, mat='steel'):
    """Knurled adjuster knob with a hex socket in its end."""
    a = Vector((0, 0, 1))
    a.rotate(mathutils_euler(TURN[axis]))
    hole = cutter(lathe([(0, -2.5), (2, -2.5), (2, 2.5), (0, 2.5)], n=6), tuple(Vector(loc) + a * (h / 2)), axis)
    put(disc(r, h * 0.7, 0.3, knurl=True), mat, loc, axis, holes=[hole], lines=False)
    put(ring(r, r * 0.55, h * 0.18, 0.5), mat, tuple(Vector(loc) + a * (h * 0.43)), axis)
    put(disc(r * 0.72, h * 0.2, 0.5), mat, tuple(Vector(loc) - a * (h * 0.42)), axis, lines=False)


def thread(r, length, mat, loc, axis, pitch=0.9):
    pts, z = [(0, -length / 2)], -length / 2
    while z < length / 2 - pitch:
        pts += [(r - 0.35, z), (r, z + pitch * 0.5), (r - 0.35, z + pitch)]
        z += pitch
    pts += [(r - 0.35, length / 2), (0, length / 2)]
    put(lathe(pts, n=32), mat, loc, axis, strokes=cyl_strokes(r, length))


def tube(points, r, mat, smooth=True, tag=None):
    """A cable or spring through the points."""
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u, cu.use_fill_caps = '3D', r, 4, 16, True
    sp = cu.splines.new('BEZIER' if smooth else 'POLY')
    pts = sp.bezier_points if smooth else sp.points
    pts.add(len(points) - 1)
    for p, co in zip(pts, points):
        if smooth:
            p.co, p.handle_left_type, p.handle_right_type = co, 'AUTO', 'AUTO'
        else:
            p.co = (*co, 1)
    o = link(bpy.data.objects.new('t', cu))
    step = max(1, len(points) // 60)
    path = [points[i] for i in range(0, len(points), step)] + [points[-1]]
    pieces.append(dict(o=o, mat=mat, lines=False, strokes=list(zip(path, path[1:])) if tag == 'cable' else None, tag=(tag,) if tag else None))


def spring(y, z, x0, x1, r=3.6, turns=6):
    n = turns * 24
    tube([(x0 + (x1 - x0) * i / n, y + r * math.cos(2 * PI * turns * i / n), z + r * math.sin(2 * PI * turns * i / n)) for i in range(n + 1)],
         0.65, 'steel', smooth=False)


def text(body, size, loc, mat, turn, spacing=1.0):
    cu = bpy.data.curves.new('f', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y, cu.extrude, cu.space_character = body, size, 'CENTER', 'CENTER', 0.12, spacing
    o = link(bpy.data.objects.new('f', cu))
    o.location, o.rotation_euler = loc, turn
    pieces.append(dict(o=o, mat=mat, lines=False, strokes=None, tag=None))


FRONT = (PI / 2, 0, 0)      # readable from -y


def post_holder(x, y, top, z0=6.0):
    """Post holder with a thumb screw, and the polished post up to z = top."""
    put(lathe([(0, z0), (15, z0), (15, z0 + 3), (12.5, z0 + 3), (12.5, z0 + 27), (13.6, z0 + 28), (13.6, z0 + 31),
               (13, z0 + 32), (6.8, z0 + 32), (6.8, z0 + 28), (0, z0 + 28)]), 'black', (x, y, 0), bevel=0.35,
        strokes=[((12.5, 0, z0 + 3), (12.5, 0, z0 + 27)), ((-12.5, 0, z0 + 3), (-12.5, 0, z0 + 27))])
    put(ring(13.9, 12.4, 1.4, 0.3), 'steel', (x, y, z0 + 25), lines=False)
    thread(2.4, 6, 'steel', (x, y - 14, z0 + 20), '-y')
    knob((x, y - 20, z0 + 20), '-y', r=5.2, h=6, mat='black')
    put(lathe([(0, z0 + 20), (6.35, z0 + 20), (6.35, top - 1), (5.4, top), (0, top)]), 'steel', (x, y, 0), strokes=cyl_strokes(6.35, 1) and
        [((6.35 * math.cos(a), 6.35 * math.sin(a), z0 + 32), (6.35 * math.cos(a), 6.35 * math.sin(a), top - 1)) for a in (0.5, 2.07, 3.64, 5.21)])


def stand(top):
    """Clamping fork on the table, then the holder and post."""
    w, d = 33, 16
    outline = [(-w + 7, -d), (w - 7, -d), (w, -d + 7), (w, d - 7), (w - 7, d), (-w + 7, d), (-w, d - 7), (-w, -d + 7)]
    slots = [cutter(prism([(-4, -3.4), (4, -3.4), (6.6, -2), (7.4, 0), (6.6, 2), (4, 3.4), (-4, 3.4), (-6.6, 2), (-7.4, 0), (-6.6, -2)], 20), (s * 23, 0, 4))
             for s in (-1, 1)]
    put(prism(outline, 7), 'black', (0, 0, 3.5), bevel=0.9, holes=slots)
    for s in (-1, 1):
        screw((s * 23, 0, 3.4), r=4)
    post_holder(0, 0, top)


# ---------------------------------------------------------------- the parts
def laser_head(rating=None):
    slot = [cutter(box(3.2, 28, 8), (-117 + 7.5 * i, 0, Z + 22)) for i in range(7)]
    put(box(122, 48, 44), 'blue', (-68, 0, Z), bevel=3.2, holes=slot)
    put(box(52, 30, 3), 'dark', (-95, 0, Z + 18), lines=False)                                  # seen through the vents
    for x, sign in ((-130.5, -1), (-5.5, 1)):                                                  # end caps
        put(box(7, 49.5, 45.5), 'black', (x, 0, Z), bevel=2.2)
        for y in (-18.5, 18.5):
            for z in (-16.5, 16.5):
                screw((x + 3.4 * sign, y, Z + z), 'x' if sign > 0 else '-x', r=2.3)
    put(ring(12, 6, 4.5, 0.7), 'steel', (0.2, 0, Z), 'x')                                      # shutter ring
    put(disc(9.6, 2.6, 0.2, knurl=True), 'black', (-1, 0, Z), 'x', lines=False)
    put(ring(6, 2.6, 2, 0.5), 'black', (2.5, 0, Z), 'x')
    put(disc(2.6, 1, 0.2), 'dark', (1.2, 0, Z), 'x', lines=False)
    put(box(62, 0.6, 20), 'label', (-58, -24.1, Z + 3), lines=True)                              # rating plate
    if rating:                                                                                  # the bench writes its own
        text(rating[0], 6.4, (-58, -24.6, Z + 7), 'ink', FRONT)
        text(rating[1], 4.4, (-58, -24.6, Z - 1.5), 'ink', FRONT)
    put(box(24, 0.6, 20), 'warn', (-106, -24.1, Z + 3))
    put(prism([(-6, -4.5), (6, -4.5), (0, 6)], 0.4), 'ink', (-106, -24.6, Z + 6.5), turn=FRONT, lines=False)
    text('!', 5, (-106, -25, Z + 5.4), 'warn', FRONT)
    text('LASER 3R' if rating else 'LASER', 3.6, (-106, -24.6, Z - 3), 'ink', FRONT)
    put(ring(3.4, 1.6, 2.4, 0.4), 'steel', (-22, 0, Z + 23), lines=False)                        # status lamp
    put(lathe([(0, 0), (2.4, 0), (2.2, 1.2), (1.2, 2.2), (0, 2.5)], n=24), 'led', (-22, 0, Z + 22.6), lines=False)
    text('EMISSION', 3.2, (-33, 0, Z + 22.1), 'label', (0, 0, 0))
    rod(6, 6, 'steel', (-137, 0, Z - 6), 'x', ch=0.8)                                           # cable gland


def laser():
    laser_head(('He-Ne LASER', '632.8 nm   5 mW   CW'))
    put(lathe([(0, 0), (4.6, 0), (3, 12), (0, 12)], n=24), 'rubber', (-140, 0, Z - 6), '-x', lines=False)
    tube([(-150, 0, Z - 6), (-166, 4, Z - 26), (-172, 22, 12), (-176, 55, 3), (-182, 120, 3), (-188, 200, 3), (-192, 285, 3)], 2.8, 'rubber', tag='cable')
    put(prism([(-137, -19), (1, -19), (5, -15), (5, 15), (1, 19), (-137, 19), (-141, 15), (-141, -15)], 8), 'black', (0, 0, 4), bevel=0.9)
    for x in (-132, -4):
        screw((x, -11, 7.6), r=3.6)
        screw((x, 11, 7.6), r=3.6)
    for x in (-108, -28):
        post_holder(x, 0, Z - 21, z0=8)


def splitter():
    stand(56)
    splitter_head((0, -18), 0)


def splitter_head(at, yaw):
    """at: where the clamp column stands; yaw: which way its arm lies."""
    put(lathe([(0, 56), (11, 56), (11, 58), (19, 58.6), (20, 59.4), (20, 61.4), (19, 62.2), (0, 62.2)]), 'black', (0, 0, 0), bevel=0.25)
    for a in (0.6, 2.7, 4.8):
        screw((15.5 * math.cos(a), 15.5 * math.sin(a), 61.2), r=1.7)
    put(box(27.5, 27.5, 1.2), 'black', (0, 0, 62.8), bevel=0.3)
    put(box(25.4, 25.4, 25.4), 'glass', (0, 0, Z + 1), bevel=0.7)
    coat = solid([(-12, -12, -12), (12, 12, -12), (12, 12, 12), (-12, -12, 12)], [[0, 1, 2, 3]])
    put(coat, 'coat', (0, 0, Z + 1), lines=True)
    rod(2.4, 34, 'steel', (at[0], at[1], 78.4), ch=0.5)                                         # clamp column, clear of the beams
    put(box(8, math.hypot(*at) + 8, 4), 'black', (at[0] * 0.45, at[1] * 0.45, 95.4), bevel=0.9, turn=(0, 0, yaw))
    screw((at[0], at[1], 97), r=2.4)
    rod(2.2, 4, 'nylon', (0, 0, 91.6), ch=0.6)


def mirror():
    stand(47)
    mirror_head('M1')


def mirror_head(label=None):
    put(lathe([(0, 46), (9, 46), (9, 49.5), (0, 49.5)]), 'steel', bevel=0.4)
    bore = cutter(disc(13.2, 30, 0), (0, 0, Z), 'x')
    lip = cutter(disc(15, 6, 0), (3.5, 0, Z), 'x')
    put(box(9, 56, 54), 'black', (-0.5, 0, Z + 0), bevel=1.6, holes=[bore, lip])                  # front plate, x -5 .. 4
    put(box(8, 56, 54), 'black', (-15, 0, Z), bevel=1.6)                                          # back plate, x -19 .. -11
    put(lathe([(0, -5), (12.3, -5), (12.7, -4.6), (12.7, -0.4), (12.3, 0), (0, 0)], n=72), 'mirror', (0, 0, Z), 'x')
    put(ring(14.8, 12.2, 1.4, 0.35, 72), 'steel', (1.4, 0, Z), 'x')                               # retaining ring
    for k in range(2):
        put(box(1.6, 1.6, 1), 'dark', (2.2, 0, Z + (13.5 if k else -13.5)), lines=False)
    for y, z in ((18, -18), (-18, 18)):
        spring(y, Z + z, -11.4, -4.8)
    put(lathe([(0, -3), (1.6, -2.6), (3, 0), (1.6, 2.6), (0, 3)], n=32), 'steel', (-8, -18, Z - 18), lines=False)  # pivot ball
    for y, z in ((19, 19), (-19, -19)):
        put(ring(6.4, 3.2, 4, 0.6), 'brass', (-20.8, y, Z + z), 'x')
        thread(3.1, 14, 'brass', (-29, y, Z + z), 'x')
        knob((-39, y, Z + z), '-x', r=8, h=11)
    for y in (-22, 22):
        for z in (-21, 21):
            screw((3.6, y, Z + z), 'x', r=2.2, mat='black')
    screw((-0.5, 14, Z + 26.6), r=2.2)
    if label:
        text(label, 6.5, (-0.5, -10, Z + 27.15), 'label', (0, 0, PI / 2))
    text('ADJ', 3.4, (-15, -28.1, Z), 'label', FRONT)


def detector_head(name, kind='Si PHOTODIODE'):
    put(box(32, 42, 42), 'black', (18, 0, Z), bevel=2.4)
    put(ring(13, 8, 3, 0.6), 'black', (1, 0, Z), 'x')
    pts = [(6.6, -3.5)]
    for i in range(5):
        pts += [(9.6, -3 + i * 1.1), (10.2, -2.5 + i * 1.1)]
    pts += [(9.6, 3), (6.6, 3)]
    put(lathe(pts, n=56, closed=True), 'steel', (0.2, 0, Z), 'x', strokes=cyl_strokes(10.2, 6))   # threaded nose, front at x = -3
    put(disc(6.6, 1, 0.2), 'sensor', (1.6, 0, Z), 'x')
    put(box(20, 0.6, 9), 'label', (19, -21.1, Z - 7))
    text(name, 6 if len(name) < 5 else 4.6, (19, -21.6, Z - 7), 'ink', FRONT)
    text(kind, 2.9, (19, -21.3, Z + 8), 'label', FRONT)
    put(ring(5.2, 3.2, 1.8, 0.4), 'steel', (24, 0, Z + 21.6), lines=False)
    put(lathe([(0, 0), (3.6, 0), (3.3, 2), (1.8, 3.4), (0, 3.8)], n=28), 'lamp', (24, 0, Z + 21.2), tag=('lamp',))
    for y in (-14, 14):
        screw((10, y, Z + 20.6), r=2.4)
    rod(7, 4, 'steel', (36, 0, Z), 'x', ch=0.6)                                                  # BNC
    rod(4.8, 12, 'steel', (44, 0, Z), 'x', ch=0.5)
    for s in (-1, 1):
        rod(0.9, 2, 'steel', (45, s * 5.4, Z), 'y', ch=0.2)


def detector(name):
    detector_head(name)
    put(disc(6.2, 10, 0.5, knurl=True), 'steel', (53, 0, Z), 'x', lines=False)
    put(lathe([(0, 0), (4.6, 0), (2.6, 14), (0, 14)], n=24), 'rubber', (57, 0, Z), 'x', lines=False)
    side = 1 if name == 'PD B' else -1
    tube([(68, 0, Z), (84, side * 3, Z - 20), (90, side * 10, 14), (100, side * 22, 3), (118, side * 45, 3), (145, side * 55, 3)], 2.4, 'rubber', tag='cable')
    stand(56)


# ---------------------------------------------------------------- export
data = bytearray()


def pack(kind, values):
    at = len(data)
    data.extend(array.array(kind, values).tobytes())
    return [at, len(values)]


def mesh_of(o, graph):
    return o.evaluated_get(graph).to_mesh()


def feature_lines(p):
    """The drawing: edges of the shape before its bevel, plus any extra strokes."""
    o, out = p['o'], []
    mw = o.matrix_world
    if p['lines']:
        bevel = o.modifiers.get('bevel') if o.type == 'MESH' else None
        if bevel:
            bevel.show_viewport = False
        graph = bpy.context.evaluated_depsgraph_get()
        bm = bmesh.new()
        bm.from_mesh(mesh_of(o, graph))
        bm.normal_update()
        for e in bm.edges:
            if len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(30):
                out += [tuple(mw @ v.co) for v in e.verts]
        bm.free()
        o.evaluated_get(graph).to_mesh_clear()
        if bevel:
            bevel.show_viewport = True
    for a, b in p['strokes'] or []:
        out += [tuple(mw @ Vector(a)), tuple(mw @ Vector(b))]
    return out


def triangles(p, origin):
    graph = bpy.context.evaluated_depsgraph_get()
    me = mesh_of(p['o'], graph)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(38))
    me.calc_loop_triangles()
    mw = p['o'].matrix_world
    rot = mw.to_quaternion()
    normals = me.corner_normals
    for t in me.loop_triangles:
        for loop, vi in zip(t.loops, t.vertices):
            co = mw @ me.vertices[vi].co - origin
            n = rot @ normals[loop].vector
            yield (round(co.x, 3), round(co.y, 3), round(co.z, 3)), (round(n.x, 3), round(n.y, 3), round(n.z, 3))
    p['o'].evaluated_get(graph).to_mesh_clear()


def export(shift=Vector((0, 0, 0))):
    """The pieces built so far, with `shift` as the new origin."""
    bpy.context.view_layer.update()
    buckets, lines = {}, []
    for i, p in enumerate(pieces):
        tag = p['tag'][0] if p['tag'] else None
        lines += [c for v in feature_lines(p) for c in Vector(v) - shift]
        own = tag in ('screw', 'lamp', 'cable')
        key = (p['mat'], i if own else None)
        b = buckets.setdefault(key, dict(mat=p['mat'], tag=tag, seen={}, pos=[], nrm=[], idx=[], origin=shift.copy(), axis=None))
        if tag == 'screw':
            b['origin'], b['axis'] = p['o'].matrix_world.translation.copy(), p['tag'][1]
        for pos, nrm in triangles(p, b['origin']):
            k = (pos, nrm)
            j = b['seen'].get(k)
            if j is None:
                j = b['seen'][k] = len(b['pos']) // 3
                b['pos'] += pos
                b['nrm'] += nrm
            b['idx'].append(j)
    meshes = [dict(mat=b['mat'], tag=b['tag'], axis=b['axis'], at=list(b['origin'] - shift),
                   pos=pack('f', b['pos']), nrm=pack('f', b['nrm']), idx=pack('I', b['idx'])) for b in buckets.values()]
    return dict(meshes=meshes, lines=pack('f', lines)), sum(len(b['idx']) // 3 for b in buckets.values())


def save(filename, models):
    """Build each (name, maker, origin) and write them to static/filename."""
    data.clear()
    parts, total = {}, 0
    for name, make, shift in models:
        pieces.clear()
        make()
        parts[name], count = export(Vector(shift))
        total += count
        print(f'{name}: {count} triangles')
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)
    head = json.dumps(parts, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    with open(os.path.join(STATIC, filename), 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + bytes(data))
    assert total > 20000, 'models came out empty'
    print(f'wrote {filename}: {total} triangles, {(len(data) + len(head)) / 1e6:.1f} MB')


# ---------------------------------------------------------------- parametric builders for all 47 catalog parts
def source_head(body_mat='blue', tag='SOURCE', ports=1, snout='steel'):
    put(box(112, 44, 42), body_mat, (-62, 0, Z), bevel=2.4)
    for x in (-120, -4):
        put(box(6, 46, 44), 'black', (x, 0, Z), bevel=1.4)
    ys = (0,) if ports == 1 else (-8, 8) if ports == 2 else (-11, 0, 11)
    for y in ys:
        put(ring(7.5, 3.8, 5, 0.5, 36), snout, (1, y, Z), 'x')
        put(disc(3.6, 1.2, 0.2, 24), 'dark', (0.5, y, Z), 'x', lines=False)
    put(ring(3.2, 1.6, 2.0, 0.3, 24), 'steel', (-20, 0, Z + 22), lines=False)
    put(disc(1.8, 2.0, 0.3, 20), 'led', (-20, 0, Z + 22.5), lines=False)
    put(box(44, 0.6, 14), 'label', (-60, -22.2, Z + 2))
    text(tag, 4.2, (-60, -22.7, Z + 2), 'ink', FRONT)
    rod(5, 6, 'steel', (-126, 0, Z - 5), 'x', ch=0.6)


def crystal_oven_head(tag='SPDC', length=20, body_mat='brass'):
    put(box(length + 12, 32, 14), body_mat, (0, 0, Z - 11), bevel=1.2)
    put(box(length + 12, 32, 6), 'steel', (0, 0, Z + 10), bevel=0.8)
    for x in (-length * 0.4, length * 0.4):
        for y in (-11, 11):
            screw((x, y, Z + 12.6), r=2.0)
    put(box(length, 9, 9), 'glass', (0, 0, Z), bevel=0.4)
    for s in (-1, 1):
        put(ring(7.5, 4.8, 3.2, 0.4, 32), 'black', (s * (length / 2 + 6.5), 0, Z), 'x')
    text(tag, 3.6, (0, -16.2, Z - 11), 'ink', FRONT)


def optic_mount_head(optic='glass', mount_mat='black', dial=False, thickness=10, glass_thick=3.4, r_in=12.7, r_out=18.2, extra=None):
    put(ring(r_out, r_in, thickness, 0.6, 48), mount_mat, (0, 0, Z), 'x')
    put(box(thickness + 2, 16, 8), 'black', (0, 0, Z - r_out - 2), bevel=0.6)
    if optic == 'glass':
        put(disc(r_in - 0.1, glass_thick, 0.25, 40), 'glass', (0, 0, Z), 'x')
    elif optic == 'coat':
        put(disc(r_in - 0.1, glass_thick, 0.25, 40), 'coat', (0, 0, Z), 'x')
    elif optic == 'dark':
        put(disc(r_in - 0.1, glass_thick, 0.25, 40), 'dark', (0, 0, Z), 'x')
    elif optic == 'lens':
        put(lathe([(0, -3.4), (7, -2.8), (12.4, -0.8), (12.4, 0.8), (7, 2.8), (0, 3.4)], n=40), 'glass', (0, 0, Z), 'x')
    elif optic == 'cylens':
        put(box(4.5, 24, 24), 'glass', (0, 0, Z), bevel=0.5)
    elif optic == 'slit':
        put(disc(r_in - 0.1, 1.8, 0.2, 40), 'dark', (0, 0, Z), 'x')
        for y in (-2.2, 2.2):
            put(box(2.4, 0.9, 12), 'label', (0, y, Z), lines=False)
    elif optic == 'iris':
        put(ring(r_in, 4.8, 2.6, 0.3, 36), 'dark', (0, 0, Z), 'x')
        rod(1.8, 12, 'steel', (0, 0, Z + r_out + 4), 'z', ch=0.3)
    if dial:
        put(ring(r_out + 2.4, r_out - 0.2, 5.2, 0.4, 48), 'steel', (0, 0, Z), 'x')
        put(box(4, 3, 11), 'brass', (0, 0, Z + r_out + 5), bevel=0.4)
        knob((0, r_out + 4, Z), 'y', r=4.2, h=5.5, mat='brass')
    if extra:
        extra()


def barrel_head(length=54, r_out=18.5, collar_mat='brass', tag='ISO', electrodes=False, arrow=False):
    put(ring(r_out, 8.2, length, 0.8, 44), 'black', (0, 0, Z), 'x')
    put(ring(r_out + 1.5, r_out - 0.2, 14, 0.5, 44), collar_mat, (0, 0, Z), 'x')
    for s in (-1, 1):
        put(ring(r_out + 0.8, 9.0, 4.2, 0.4, 40), 'steel', (s * (length / 2 - 2.2), 0, Z), 'x')
    put(box(length * 0.68, 34, 10), 'black', (0, 0, Z - r_out - 1), bevel=0.8)
    if electrodes:
        for x in (-12, 12):
            rod(3.2, 12, 'brass', (x, 0, Z + r_out + 4), 'z', ch=0.4)
    if arrow:
        put(box(18, 3.2, 1.4), 'warn', (0, 0, Z + r_out + 1.2))
    text(tag, 3.4, (0, -r_out - 0.4, Z - 11), 'label', FRONT)


def retro_head():
    put(box(106, 46, 12), 'steel', (10, 0, Z - 26), bevel=0.8)
    put(box(112, 30, 8), 'black', (10, 0, Z - 36), bevel=0.6)
    knob((74, 0, Z - 26), 'x', r=6.5, h=14, mat='brass')
    for s in (-1, 1):
        put(box(4, 34, 28), 'mirror', (2, s * 12.5, Z), turn=(0, 0, s * PI / 4))
    put(box(11, 60, 32), 'black', (22, 0, Z), bevel=1.2)


def grating_head():
    put(box(10, 38, 38), 'black', (10, 0, Z), bevel=1.2)
    put(box(5, 28, 28), 'coat', (2.5, 0, Z), bevel=0.3)
    for y in (-13, 13):
        knob((22, y, Z + y), 'x', r=5.2, h=8, mat='steel')


def phase_head():
    put(box(12, 20, 20), 'glass', (0, 0, Z), bevel=0.5)
    put(box(24, 34, 8), 'black', (0, 0, Z - 14), bevel=0.8)
    put(ring(8.5, 4.5, 4, 0.4, 32), 'steel', (0, 0, Z + 12))
    knob((0, 0, Z + 18), 'z', r=6.0, h=8, mat='brass')


def displacer_head():
    put(box(34, 18, 18), 'glass', (0, 0, Z), bevel=0.5)
    put(box(38, 28, 8), 'black', (0, 0, Z - 13), bevel=0.8)
    put(box(38, 28, 4), 'steel', (0, 0, Z + 11), bevel=0.5)


def slm_head():
    put(box(10, 42, 34), 'black', (2, 0, Z), bevel=1.2)
    put(box(2, 30, 22), 'sensor', (-3.2, 0, Z))
    put(box(14, 44, 6), 'steel', (2, 0, Z - 19), bevel=0.6)


def block_head():
    put(disc(14.5, 22, 0.8, 36), 'black', (11, 0, Z), 'x')
    for x in (5, 10, 15, 20):
        put(ring(17.5, 14.0, 2.0, 0.3, 36), 'black', (x, 0, Z), 'x')
    put(disc(11.5, 3, 0.2, 32), 'dark', (0.5, 0, Z), 'x', lines=False)


def collimator_head():
    put(disc(8.5, 24, 0.6, 36), 'steel', (-13, 0, Z), 'x')
    put(ring(10.0, 5.5, 4.5, 0.4, 36), 'black', (-1.5, 0, Z), 'x')
    put(disc(5.4, 1.4, 0.2, 28), 'glass', (0, 0, Z), 'x', lines=False)
    rod(3.2, 8, 'brass', (-28, 0, Z), 'x', ch=0.4)


def fiber_box_head(w=42, d=24, h=16, mat='black', knob_top=False, arrow=False):
    put(box(w, d, h), mat, (0, 0, Z), bevel=1.2)
    for sx in (-1, 1):
        for sy in (-5, 5):
            rod(2.6, 7, 'brass', (sx * (w / 2 + 3), sy, Z), 'x', ch=0.3)
    if knob_top:
        knob((0, 0, Z + h / 2 + 5), 'z', r=5.2, h=7, mat='brass')
    if arrow:
        put(box(18, 3, 1.2), 'warn', (0, 0, Z + h / 2 + 0.8))


def fpc_head():
    put(box(112, 22, 6), 'black', (0, 0, Z - 10), bevel=0.8)
    for x, ang in ((-32, -0.35), (0, 0.0), (32, 0.35)):
        put(ring(15.5, 12.2, 5.2, 0.5, 36), 'black', (x, 0, Z + 5), turn=(ang, PI / 2, 0))
        put(ring(13.8, 12.8, 1.6, 0.2, 36), 'brass', (x, 0, Z + 5), turn=(ang, PI / 2, 0), lines=False)


def bhd_head():
    put(box(38, 78, 42), 'black', (20, 0, Z), bevel=2.0)
    for y in (-25, 25):
        put(ring(11, 6, 6, 0.5, 36), 'steel', (0, y, Z), 'x')
        put(disc(5.8, 1.2, 0.2, 28), 'sensor', (1.2, y, Z), 'x')
    put(box(16, 78.6, 4), 'brass', (22, 0, Z + 14))
    rod(4.8, 12, 'steel', (44, 0, Z), 'x', ch=0.5)


save('prototype-parts.bin', [(n, m, (0, 0, 0)) for n, m in (
    ('laser', laser), ('beam splitter', splitter), ('mirror', mirror),
    ('detector A', lambda: detector('PD A')), ('detector B', lambda: detector('PD B')))])

BEVEL = 1         # compact crisp chamfers across all 47 bench components
save('models.bin', [
    # Sources (7)
    ('laser', laser_head, (3.5, 0, Z)),
    ('emitter', lambda: source_head('brass', 'EMITTER', 1, 'brass'), (3.5, 0, Z)),
    ('sld', lambda: source_head('black', 'SLD', 1, 'steel'), (3.5, 0, Z)),
    ('spdc', lambda: crystal_oven_head('SPDC', 20, 'brass'), (0, 0, Z)),
    ('fock', lambda: source_head('blue', 'FOCK', 1, 'brass'), (3.5, 0, Z)),
    ('entangled', lambda: source_head('blue', 'ENTANGLED', 2, 'brass'), (3.5, 0, Z)),
    ('shg', lambda: crystal_oven_head('SHG', 16, 'steel'), (0, 0, Z)),
    # Mirrors & splitters (7)
    ('mirror', mirror_head, (0, 0, Z)),
    ('coupler', lambda: optic_mount_head('coat', 'blue', False, 10, 5.0), (0, 0, Z)),
    ('retro', retro_head, (0, 0, Z)),
    ('bs', lambda: splitter_head((-14.5, -14.5), -PI / 4), (0, 0, Z + 1)),
    ('pbs', lambda: splitter_head((14.5, -14.5), PI / 4), (0, 0, Z + 1)),
    ('dichroic', lambda: optic_mount_head('coat', 'black', False, 8, 3.0), (0, 0, Z)),
    ('grating', grating_head, (0, 0, Z)),
    # Polarisation (8)
    ('hwp', lambda: optic_mount_head('glass', 'black', True, 10, 3.2), (0, 0, Z)),
    ('qwp', lambda: optic_mount_head('coat', 'black', True, 10, 3.2), (0, 0, Z)),
    ('polarizer', lambda: optic_mount_head('dark', 'black', True, 12, 4.0), (0, 0, Z)),
    ('pockels', lambda: barrel_head(54, 18.5, 'blue', 'EOM', electrodes=True), (0, 0, Z)),
    ('faraday', lambda: barrel_head(42, 18.0, 'brass', 'FARADAY'), (0, 0, Z)),
    ('isolator', lambda: barrel_head(58, 18.5, 'brass', 'ISO-810', arrow=True), (0, 0, Z)),
    ('birefringent', lambda: optic_mount_head('glass', 'brass', True, 12, 8.0), (0, 0, Z)),
    ('displacer', displacer_head, (0, 0, Z)),
    # Lenses & filters (8)
    ('lens', lambda: optic_mount_head('lens', 'black', False, 9), (0, 0, Z)),
    ('iris', lambda: optic_mount_head('iris', 'black', False, 7), (0, 0, Z)),
    ('slit', lambda: optic_mount_head('slit', 'black', False, 7), (0, 0, Z)),
    ('nd', lambda: optic_mount_head('dark', 'black', False, 8, 3.0), (0, 0, Z)),
    ('bandpass', lambda: optic_mount_head('coat', 'steel', False, 10, 5.0), (0, 0, Z)),
    ('phase', phase_head, (0, 0, Z)),
    ('plate', lambda: optic_mount_head('glass', 'black', False, 10, 6.0), (0, 0, Z)),
    ('block', block_head, (0, 0, Z)),
    # Beam modes (6)
    ('spiral', lambda: optic_mount_head('glass', 'brass', False, 9, 4.0), (0, 0, Z)),
    ('slm', slm_head, (0, 0, Z)),
    ('qplate', lambda: optic_mount_head('coat', 'brass', True, 9, 3.4), (0, 0, Z)),
    ('cylens', lambda: optic_mount_head('cylens', 'black', False, 10), (0, 0, Z)),
    ('modeconv', lambda: barrel_head(26, 17.5, 'steel', 'PI/2'), (0, 0, Z)),
    ('modefilter', lambda: optic_mount_head('iris', 'blue', False, 10), (0, 0, Z)),
    # Fibre optics (5)
    ('collimator', collimator_head, (0, 0, Z)),
    ('fbs', lambda: fiber_box_head(42, 24, 16, 'black'), (0, 0, Z)),
    ('fpc', fpc_head, (0, 0, Z)),
    ('fatt', lambda: fiber_box_head(32, 18, 14, 'black', knob_top=True), (0, 0, Z)),
    ('fcirc', lambda: fiber_box_head(42, 24, 16, 'blue', arrow=True), (0, 0, Z)),
    # Detectors (6)
    ('spad', lambda: detector_head('SPAD', 'SINGLE PHOTON'), (0, 0, Z)),
    ('powermeter', lambda: detector_head('POWER', 'Si PHOTODIODE'), (0, 0, Z)),
    ('camera', lambda: detector_head('sCMOS', 'IMAGING SENSOR'), (0, 0, Z)),
    ('spectrometer', lambda: detector_head('SPEC', 'SPECTROMETER'), (0, 0, Z)),
    ('polarimeter', lambda: detector_head('STOKES', 'POLARIMETER'), (0, 0, Z)),
    ('bhd', bhd_head, (0, 0, Z)),
    # Shared pedestal stand
    ('stand', lambda: stand(38), (0, 0, 0)),
])
