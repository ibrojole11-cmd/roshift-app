# Connects this Blender to the Roshift app on the same computer, so Roshift can build in it.
# Roshift puts this file in Blender's startup folder when you press Connect, and takes it out when you press Disconnect.
bl_info = {"name": "Roshift", "author": "Roshift", "version": (1, 0, 0), "blender": (3, 3, 0), "category": "3D View"}
import ast, atexit, base64, colorsys, contextlib, ctypes, hashlib, hmac, io, itertools, functools, json, math, os, queue, random, re, secrets, struct, sys, tempfile, threading, time, traceback, types, urllib.request, uuid, zlib
import bpy, bmesh, mathutils
import numpy as np
from mathutils import Matrix, Vector

SETTINGS = os.path.join(os.environ.get("ROSHIFT_HOME") or os.path.join(os.path.expanduser("~"), ".roshift"), "blender.json")
MARK = "roshift_link_open"
MOST = 18000  # triangles in one Roblox mesh. Roblox stops at 20,000


# ---------------------------------------------------------------- colours and materials
def _linear(c):
    return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
def _screen(c):
    c = min(1, max(0, c)); return c * 12.92 if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055
def _rgb(color):  # "#c4281c" or (r, g, b) from 0 to 1 or 0 to 255 -> what Blender counts with
    if isinstance(color, str):
        h = color.strip().lstrip("#"); h = "".join(x * 2 for x in h) if len(h) == 3 else h
        if len(h) != 6 or any(x not in "0123456789abcdefABCDEF" for x in h): raise ValueError(f"{color} isn't a colour. Write it like #c4281c")
        color = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    color = [float(x) for x in list(color)[:3]]
    if max(color) > 1: color = [x / 255 for x in color]
    return [_linear(x) for x in color]

STUFF = [("Neon", "neon glow light lamp bulb led beam"), ("Glass", "glass window windscreen windshield"), ("CorrodedMetal", "rust corroded"), ("DiamondPlate", "diamondplate treadplate"), ("Metal", "metal steel iron chrome gold silver copper brass alum"), ("WoodPlanks", "plank"), ("Wood", "wood bark trunk log timber oak"), ("Brick", "brick"), ("Cobblestone", "cobble"), ("Marble", "marble"), ("Granite", "granite"), ("Slate", "slate rock stone cliff boulder"), ("Concrete", "concrete cement"), ("Grass", "grass"), ("LeafyGrass", "leaf leaves foliage bush"), ("Sand", "sand"), ("Snow", "snow"), ("Ice", "ice crystal"), ("Fabric", "fabric cloth canvas carpet leather seat"), ("Plastic", "rubber tire tyre")]
def _principled(m):
    if m and m.use_nodes and m.node_tree:
        return next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
def _read(m):  # a Blender material -> the closest thing Roblox has
    if not m: return {"name": "Plain", "color": "#c8c8c8", "material": "SmoothPlastic", "transparency": 0}
    n, color, alpha, metal, glow, picture = _principled(m), list(m.diffuse_color)[:3], m.diffuse_color[3], m.metallic, 0, False
    if n:
        def pick(*names):
            return next((n.inputs[x] for x in names if x in n.inputs), None)
        base, a, me = pick("Base Color"), pick("Alpha"), pick("Metallic")
        picture = base.is_linked; color = color if picture else list(base.default_value)[:3]
        alpha, metal = a.default_value, me.default_value
        see = pick("Transmission Weight", "Transmission")
        if see and see.default_value > .3: alpha = min(alpha, 1 - see.default_value * .6)
        e, s = pick("Emission Color", "Emission"), pick("Emission Strength")
        if e and s and s.default_value > .05 and max(list(e.default_value)[:3]) > .02: glow = s.default_value; color = list(e.default_value)[:3]
    words = "".join(x if x.isalpha() else " " for x in m.name.lower())
    kind = m.get("roblox") or ("Neon" if glow else "Glass" if alpha < .9 else next((k for k, w in STUFF if any(x in words for x in w.split())), "Metal" if metal > .5 else "SmoothPlastic"))
    if kind == "Neon" and not glow and "roblox" not in m: kind = "SmoothPlastic"
    out = {"name": m.name, "color": "#" + "".join(f"{round(_screen(x) * 255):02x}" for x in color), "material": kind, "transparency": round(1 - alpha, 2) if alpha < .98 else 0}
    if _maps(m): out["texture"] = m.name
    elif picture: out["picture"] = True
    return out


# ---------------------------------------------------------------- rs: short ways to build good looking pieces
_now = {"name": ""}  # the model being worked on
def _home():
    name = _now["name"] or "Model"
    c = bpy.data.collections.get(name)
    if not c or not c.get("roshift"):  # one of your own with the same name is left alone
        c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    c["roshift"] = True; _now["name"] = c.name; return c
def _deg(r):
    return [math.radians(x) for x in r]
def _put(name, mesh, at=(0, 0, 0), rot=(0, 0, 0), material=None, bevel=0, segments=2, smooth=30):
    m = bpy.data.materials.get(material) if isinstance(material, str) else material
    if m is None and material is not None: bpy.data.meshes.remove(mesh); raise ValueError(f"There is no material called {material}. Make it first with rs.mat")
    if m: mesh.materials.append(m)
    o = bpy.data.objects.new(name, mesh); _home().objects.link(o)
    o.location, o.rotation_euler = at, _deg(rot)
    if bevel and bevel > 0:
        b = o.modifiers.new("Bevel", "BEVEL"); b.width, b.segments, b.limit_method, b.angle_limit = bevel, segments, "ANGLE", math.radians(35)
        if hasattr(b, "harden_normals"): b.harden_normals = False
    if smooth: _smooth(o, smooth)
    if smooth and smooth < 180: _even(o)
    return o
def _even(o):  # big faces decide how the light falls, so a soft edge or a cut window leaves no smears on a flat wall
    with contextlib.suppress(Exception): w = o.modifiers.new("Even Light", "WEIGHTED_NORMAL"); w.keep_sharp, w.weight = True, 90
def _bm(name, fill):
    bm = bmesh.new()
    try:
        fill(bm); bm.normal_update(); mesh = bpy.data.meshes.new(name); bm.to_mesh(mesh)
    finally: bm.free()
    return mesh
def _smooth(o, angle=30):
    for x in (o if isinstance(o, (list, tuple)) else [o]):
        me = x.data; me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); x["roshift_smooth"] = float(angle)
        if hasattr(me, "use_auto_smooth"): me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(angle)
        elif hasattr(me, "set_sharp_from_angle"): me.set_sharp_from_angle(angle=math.radians(angle))
    return o

def start(name):
    """Starts a model with this name. If it was there already, its pieces are taken out so it can be built again."""
    _now["name"] = name; c = _home()
    for o in list(c.all_objects): bpy.data.objects.remove(o, do_unlink=True)
    _forget(name)
    cube = bpy.data.objects.get("Cube")  # the cube every new Blender file starts with. Only hidden, never deleted
    if not bpy.data.filepath and cube and cube.type == "MESH" and len(cube.data.vertices) == 8 and not cube.get("roshift"): cube.hide_set(True); cube.hide_render = True
    return c
def mat(name, color="#c8c8c8", rough=.55, metal=0.0, glow=0.0, alpha=1.0, roblox=None):
    """A material. roblox: the Roblox material it turns into, like Wood, Metal, Glass, Neon, Brick or SmoothPlastic."""
    if isinstance(rough, str): rough, roblox = .55, roblox or rough  # mat("Wall", "#b5533c", "Brick") is clear enough
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    if not m.use_nodes: m.use_nodes = True
    n, c = _principled(m), [*_rgb(color), 1]
    if n:
        def put(value, *names):
            for x in names:
                if x in n.inputs: n.inputs[x].default_value = value; return
        put(c, "Base Color"); put(rough, "Roughness"); put(metal, "Metallic"); put(alpha, "Alpha"); put(c if glow else [0, 0, 0, 1], "Emission Color", "Emission"); put(glow, "Emission Strength")
    if not _conf(m): m.diffuse_color = [*c[:3], alpha]
    m.roughness, m.metallic = max(rough, .3), metal * .3  # only for the pictures: full metal looks black in them
    if _conf(m): return m  # its texture stays on. rs.texture(m, None) takes it off
    if roblox: m["roblox"] = roblox
    elif "roblox" in m: del m["roblox"]
    return m
def box(name, size, at=(0, 0, 0), mat=None, bevel=.06, rot=(0, 0, 0), segments=None, taper=1.0):
    """A block. at is its middle. bevel rounds the edges. taper makes the top smaller (0.8) or bigger (1.2)."""
    x, y, z = [abs(s) / 2 for s in size]
    def fill(bm):
        low = [bm.verts.new(p) for p in ((-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z))]; t = taper
        top = [bm.verts.new(p) for p in ((-x * t, -y * t, z), (x * t, -y * t, z), (x * t, y * t, z), (-x * t, y * t, z))]
        bm.faces.new(low[::-1]); bm.faces.new(top)
        for i in range(4): bm.faces.new((low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]))
    return _put(name, _bm(name, fill), at, rot, mat, min(bevel, x * .9, y * .9, z * .9), segments or (1 if bevel <= .1 else 2), 50)
def cyl(name, r, h, at=(0, 0, 0), mat=None, r2=None, sides=24, bevel=.04, rot=(0, 0, 0)):
    """A cylinder standing up, at its middle. r2 is the radius at the top, 0 makes a cone. rot=(0, 90, 0) lays it along X, (90, 0, 0) along Y."""
    top = r if r2 is None else r2
    return lathe(name, [(0, -h / 2), (r, -h / 2), (top, h / 2), (0, h / 2)], at, mat, sides, rot, bevel=min(bevel, h * .4, max(r, top) * .4))
def lathe(name, profile, at=(0, 0, 0), mat=None, sides=32, rot=(0, 0, 0), bevel=0, smooth=35):
    """Turns a side view around the up axis: [(radius, height), ...] from the bottom to the top. For wheels, barrels, bottles, pillars, bowls and domes."""
    def fill(bm):
        rings = [[bm.verts.new((0, 0, z))] if r <= 1e-5 else [bm.verts.new((r * math.cos(i * math.tau / sides), r * math.sin(i * math.tau / sides), z)) for i in range(sides)] for r, z in profile]
        for a, b in zip(rings, rings[1:]):
            for i in range(sides):
                j = (i + 1) % sides; f = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]; f = [v for k, v in enumerate(f) if v not in f[:k]]
                if len(f) > 2: bm.faces.new(f)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _put(name, _bm(name, fill), at, rot, mat, bevel, 2, smooth)
def ball(name, size, at=(0, 0, 0), mat=None, rot=(0, 0, 0), detail=3):
    """A ball. size is its width, or (x, y, z) for an egg shape. detail 1 is low poly, 4 is very round."""
    s = [size] * 3 if isinstance(size, (int, float)) else size
    def fill(bm): bmesh.ops.create_icosphere(bm, subdivisions=max(1, min(5, int(detail))), radius=.5, matrix=Matrix.Diagonal((*s, 1)))
    return _put(name, _bm(name, fill), at, rot, mat, 0, 2, 180 if detail > 1 else 0)
def tube(name, points, r, mat=None, sides=10, closed=False, curve=True, r2=None):
    """A pipe through these points. curve rounds the bends. r2 is the thickness at the end. For pipes, cables, handles, rails, branches and roots."""
    p = [Vector(x) for x in points]
    if len(p) < 2: raise ValueError("tube needs at least 2 points")
    if curve and len(p) > 2:
        out, n = [], len(p)
        for i in range(n if closed else n - 1):
            a, b, c, d = (p[(i + k) % n] if closed else p[max(0, min(n - 1, i + k))] for k in (-1, 0, 1, 2))
            for s in range(6): t = s / 6; out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        p = out if closed else out + [p[-1]]
    def fill(bm):
        rings, up, n = [], None, len(p)
        for i, x in enumerate(p):
            way = (p[(i + 1) % n] - p[i - 1]) if closed else (p[min(n - 1, i + 1)] - p[max(0, i - 1)])
            way = way.normalized() if way.length > 1e-6 else Vector((0, 0, 1))
            up = (up - way * up.dot(way)) if up else way.orthogonal()
            up = up.normalized() if up.length > 1e-6 else way.orthogonal().normalized()
            side, k = way.cross(up), r if r2 is None else r + (r2 - r) * i / max(1, n - 1)
            rings.append([bm.verts.new(x + (up * math.cos(j * math.tau / sides) + side * math.sin(j * math.tau / sides)) * k) for j in range(sides)])
        for a, b in zip(rings, rings[1:] + ([rings[0]] if closed else [])):
            for j in range(sides): bm.faces.new((a[j], a[(j + 1) % sides], b[(j + 1) % sides], b[j]))
        if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _put(name, _bm(name, fill), (0, 0, 0), (0, 0, 0), mat, 0, 2, 50)
def sweep(name, points, profile, mat=None, closed=False, smooth=30, bevel=0):
    """Pushes a flat outline along a path, with clean corners: crown mouldings, skirting boards, picture and window frames, rims, gutters, bumpers, curbs, rails that aren't round. profile: [(out, up), ...] in studs, where out is to the right of the way it goes. closed joins the end to the start."""
    p = [Vector(x) for x in points]; n = len(p)
    if n < 2 or len(profile) < 3: raise ValueError("sweep needs a path of at least 2 points and a profile of at least 3.")
    def fill(bm):
        rings, up = [], Vector((0, 0, 1))
        for i in range(n):
            a = (p[i] - p[i - 1]) if i or closed else (p[1] - p[0]); b = (p[(i + 1) % n] - p[i]) if i < n - 1 or closed else a; a, b = a.normalized(), b.normalized(); way = (a + b).normalized() if (a + b).length > 1e-4 else a
            if abs(way.z) > .98: up = Vector((0, -1, 0))
            side = way.cross(up); side = side.normalized() if side.length > 1e-4 else way.orthogonal().normalized(); u = side.cross(way).normalized(); turn = a - b; wide = 1 / max(.3, (a + b).length / 2)  # a corner is wider, so the sides keep their thickness
            ks = wide if abs(turn.normalized().dot(side)) > .5 and turn.length > 1e-4 else 1; ku = wide if turn.length > 1e-4 and ks == 1 else 1; rings.append([bm.verts.new(p[i] + side * (x * ks) + u * (y * ku)) for x, y in profile])
        for a, b in zip(rings, rings[1:] + ([rings[0]] if closed else [])):
            for j in range(len(a)): k = (j + 1) % len(a); bm.faces.new((a[j], a[k], b[k], b[j]))
        if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _put(name, _bm(name, fill), (0, 0, 0), (0, 0, 0), mat, bevel, 2, smooth)
def warp(o, bend=0, twist=0, taper=0, axis="Z", to="X", cuts=14):
    """Bends, twists or tapers a finished piece along one of its axes: horns, blades, claws, leaves, banners, bent planks, twisted columns, leaning trees. bend and twist in degrees over the whole length, taper from 0 to 1 (a point). It bends toward to, and the low end stays where it is. Use to="-X" for the other way."""
    if isinstance(o, (list, tuple)): return [warp(x, bend, twist, taper, axis, to, cuts) for x in o]
    way = {k: Vector(v) for k, v in {"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}.items()}; a = way[axis.upper()]; c = way[to.upper().strip("+-")] * (-1 if to.startswith("-") else 1)
    if abs(a.dot(c)) > .5: raise ValueError("to has to be another axis than the one it goes along.")
    b = a.cross(c); _flat(o); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); m = o.matrix_world.copy(); back = m.inverted(); bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(m); z = [v.co.dot(a) for v in bm.verts]; low, high = min(z), max(z); long = max(high - low, 1e-6); mid = [(min(v.co.dot(x) for v in bm.verts) + max(v.co.dot(x) for v in bm.verts)) / 2 for x in (b, c)]
    for i in range(1, max(2, min(64, int(cuts)))): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=a * (low + long * i / cuts), plane_no=a, dist=1e-5)
    k = math.radians(bend)
    for v in bm.verts:
        z, x, y = v.co.dot(a) - low, v.co.dot(b) - mid[0], v.co.dot(c) - mid[1]; t = z / long; f = 1 - max(0, min(1, taper)) * t; x, y = x * f, y * f; w = math.radians(twist) * t; x, y = x * math.cos(w) - y * math.sin(w), x * math.sin(w) + y * math.cos(w)
        if abs(k) > 1e-4: r = long / k; z, y = (r - y) * math.sin(k * t), r - (r - y) * math.cos(k * t)
        v.co = a * (low + z) + b * (mid[0] + x) + c * (mid[1] + y)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.transform(back); bm.normal_update(); bm.to_mesh(o.data); bm.free(); o.data.update(); _smooth(o, o.get("roshift_smooth", 35)); _even(o); return o
def scatter(o, count, over, size=(.8, 1.25), tilt=8, flat=.5, seed=1, sink=0.0):
    """Puts count copies of a piece (or a list, mixed) at random on the surface of another piece: rocks, grass, leaves, mushrooms, rivets, rubble. Each one gets its own turn and size. flat: only on faces that look up at least this much, -1 for everywhere. tilt: degrees they lean. sink: studs into the ground. The first ones are moved too, and all are given back."""
    of = _all([o]); rng = random.Random(seed); me, _ = _joined("Roshift Scatter", _all([over]), keep=True); me.calc_loop_triangles(); v = [x.co.copy() for x in me.vertices]; tris = [(t.area, [v[i] for i in t.vertices], t.normal.copy()) for t in me.loop_triangles if t.normal.z >= flat and t.area > 1e-8]; bpy.data.meshes.remove(me)
    if not tris: raise ValueError("There is no face on it that looks up enough. Use a smaller flat.")
    out = []; foot = [min(c[2] for c in x.bound_box) * x.scale.z for x in of]
    for i, (area, p, n) in enumerate(rng.choices(tris, [t[0] for t in tris], k=max(1, min(2000, int(count))))):
        a, b = sorted((rng.random(), rng.random())); at = p[0] * a + p[1] * (b - a) + p[2] * (1 - b); src_ = of[i % len(of)]; x = src_ if i < len(of) else copy(src_); k = rng.uniform(*size); up = (Vector((0, 0, 1)).lerp(n, .6) if flat > -.5 else n).normalized(); turn = up.to_track_quat("Z", "Y").to_matrix() @ Matrix.Rotation(rng.uniform(0, math.tau), 3, "Z") @ Matrix.Rotation(math.radians(rng.uniform(-tilt, tilt)), 3, "X"); out.append((x, at - up * (foot[i % len(of)] * k + sink), turn, k))
    base = [x.scale.copy() for x in of]
    for (x, at, turn, k), i in zip(out, range(len(out))): x.location, x.rotation_euler, x.scale = at, turn.to_euler(), base[i % len(of)] * k
    return [x[0] for x in out]
def plate(name, outline, h, at=(0, 0, 0), mat=None, bevel=.04, rot=(0, 0, 0)):
    """A flat shape with this outline [(x, y), ...], h thick. For gears, signs, blades, roofs and car sides. rot=(90, 0, 0) stands it up, with the outline seen from the front."""
    def fill(bm):
        f = bm.faces.new([bm.verts.new((x, y, -h / 2)) for x, y in outline])
        up = [v for v in bmesh.ops.extrude_face_region(bm, geom=[f])["geom"] if isinstance(v, bmesh.types.BMVert)]
        for v in up: v.co.z += h
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _put(name, _bm(name, fill), at, rot, mat, bevel, 2, 35)
def _flat(o):  # puts the modifiers into the mesh
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); old = o.data; o.modifiers.clear(); o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return o
def cut(o, *tools):
    """Cuts the shape of the other pieces out of o and deletes them. For windows, doorways, holes and grooves."""
    for t in tools:
        for x in (t if isinstance(t, (list, tuple)) else [t]):
            m = o.modifiers.new("Cut", "BOOLEAN"); m.operation, m.object = "DIFFERENCE", x
            if len(o.modifiers) > 1:
                with contextlib.suppress(Exception): o.modifiers.move(len(o.modifiers) - 1, 0)  # before the bevel, so the new edges are rounded too
            x.hide_render = True
            if o.data.materials and not x.data.materials: x.data.materials.append(o.data.materials[0])  # so the cut faces keep the colour
    bevels = [(m.width, m.segments) for m in o.modifiers if m.type == "BEVEL"]
    for m in [m for m in o.modifiers if m.type != "BOOLEAN"]: o.modifiers.remove(m)
    angle = o.get("roshift_smooth", 30); _flat(o)
    for t in tools:
        for x in (t if isinstance(t, (list, tuple)) else [t]): bpy.data.objects.remove(x, do_unlink=True)
    for w, s in bevels:
        b = o.modifiers.new("Bevel", "BEVEL"); b.width, b.segments, b.limit_method, b.angle_limit = min(w, .05), s, "ANGLE", math.radians(35)
    _smooth(o, angle)
    if 0 < angle < 180: _even(o)
    return o
def copy(o, at=None, rot=None, name=None):
    """Another one just like it."""
    if isinstance(o, (list, tuple)): return [copy(x, at, rot, name) for x in o]
    c = o.copy(); c.data = o.data; _home().objects.link(c); c.name = name or o.name
    if at is not None: c.location = at
    if rot is not None: c.rotation_euler = _deg(rot)
    return c
def _around(o, m):
    c = copy(o); c.matrix_world = m @ (o.matrix_world if o.parent else Matrix.LocRotScale(o.location, o.rotation_euler, o.scale)); return c
def mirror(o, axis="X"):
    """A mirrored copy on the other side of the middle. Give one piece or a list."""
    if isinstance(o, (list, tuple)): return [mirror(x, axis) for x in o]
    s = [1, 1, 1]; s["XYZ".index(axis.upper())] = -1; return _around(o, Matrix.Diagonal((*s, 1)))
def row(o, count, step):
    """count of them in a line, each moved by step from the one before. Gives back all of them."""
    if isinstance(o, (list, tuple)): return [y for x in o for y in row(x, count, step)]
    return [o] + [_around(o, Matrix.Translation(Vector(step) * i)) for i in range(1, count)]
def ring(o, count, axis="Z", middle=(0, 0, 0)):
    """count of them in a circle around the middle. Gives back all of them."""
    if isinstance(o, (list, tuple)): return [y for x in o for y in ring(x, count, axis, middle)]
    m = Matrix.Translation(Vector(middle)); return [o] + [_around(o, m @ Matrix.Rotation(i * math.tau / count, 4, axis.upper()) @ m.inverted()) for i in range(1, count)]
def rough(o, amount=.2, size=1.5, seed=0, detail=2):
    """Makes it uneven, for rocks, ground, bark and bushes. detail adds faces first."""
    if isinstance(o, (list, tuple)): return [rough(x, amount, size, seed, detail) for x in o]
    _flat(o); bm = bmesh.new(); bm.from_mesh(o.data)
    if detail: bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=min(int(detail), 4), use_grid_fill=True)
    bm.normal_update(); off = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
    for v, n in [(v, v.normal.copy()) for v in bm.verts]: v.co += n * mathutils.noise.noise(v.co / max(size, .01) + off) * amount
    bm.to_mesh(o.data); bm.free(); return _smooth(o, o.get("roshift_smooth", 30))
def part(name, *pieces):
    """Keeps these pieces apart in Roblox as one thing with this name, so a script can move it: a wheel, a door, a blade, a turret."""
    if not pieces: raise ValueError(f'rs.part needs the pieces too: rs.part("{name}", piece1, piece2)')
    for p in pieces:
        for o in (p if isinstance(p, (list, tuple)) else [p]): o["roshift_part"] = name
    return pieces
def loft(name, sections, mat=None, sides=24, smooth=40, bevel=0):
    """A smooth skin over slices, for stocks, grips, receivers, limbs, boats, car bodies and bottles that aren't round. sections: [((x, y, z), (width, height), round, turn), ...] along the shape. round 0 is a box with hard corners, 1 is fully round. turn is degrees around the way it goes."""
    if len(sections) < 2: raise ValueError("loft needs at least 2 slices")
    at = [Vector(s[0]) for s in sections]; n = max(1, int(sides) // 4); up = None
    def fill(bm):
        nonlocal up
        rings = []
        for i, s in enumerate(sections):
            way = at[min(len(at) - 1, i + 1)] - at[max(0, i - 1)]; way = way.normalized() if way.length > 1e-6 else Vector((0, 0, 1)); w, h = (s[1], s[1]) if isinstance(s[1], (int, float)) else s[1]; round_ = float(s[2]) if len(s) > 2 and s[2] is not None else .5
            if up is None: want = Vector((0, 0, 1)) if abs(way.z) < .8 else Vector((0, -1, 0)); up = want
            u = up - way * up.dot(way); u = u.normalized() if u.length > 1e-4 else way.orthogonal().normalized(); up = u; x = way.cross(u) * -1
            if len(s) > 3 and s[3]: k = Matrix.Rotation(math.radians(s[3]), 3, way); x, u = k @ x, k @ u
            r = min(w, h) / 2 * max(.02, min(1, round_)); ring_ = []
            for q, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for j in range(n): t = (q + (j / (n - 1) if n > 1 else .5)) * math.pi / 2; ring_.append(bm.verts.new(at[i] + x * (a * (w / 2 - r) + r * math.cos(t)) + u * (b * (h / 2 - r) + r * math.sin(t))))
            rings.append(ring_)
        for a, b in zip(rings, rings[1:]):
            for j in range(len(a)): k = (j + 1) % len(a); bm.faces.new((a[j], a[k], b[k], b[j]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _put(name, _bm(name, fill), (0, 0, 0), (0, 0, 0), mat, bevel, 2, smooth)
def _joined(name, pieces_, keep=False):  # the finished pieces as one mesh, in the place where they stand
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); bm = bmesh.new(); mats = []
    for o in pieces_:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); me.transform(o.matrix_world); own = [s.material for s in o.material_slots] or [None]
        if o.matrix_world.determinant() < 0: me.flip_normals()
        for m in own: m in mats or mats.append(m)
        where = np.array([mats.index(m) for m in own], np.int32); k = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("material_index", k); me.polygons.foreach_set("material_index", where[np.minimum(k, len(own) - 1)]); bm.from_mesh(me); bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if not keep:
        for o in pieces_: bpy.data.objects.remove(o, do_unlink=True)
    return me, mats
def _all(pieces_): return [o for p in pieces_ for o in (_all(p) if isinstance(p, (list, tuple)) else [p])]
def fuse(name, *pieces, detail=.06, smooth=4, triangles=6000, clean=True):
    """Melts pieces into one skin without seams, for bodies, creatures, hands, statues and soft shapes. Let them overlap. detail: how fine, in studs. Every spot keeps the material of the piece it was. clean gives it even four-sided faces, so it bends well."""
    me, mats = _joined(name, _all(pieces)); old = _skin_of(me); size = max((max(v.co[i] for v in me.vertices) - min(v.co[i] for v in me.vertices) for i in range(3))); o = bpy.data.objects.new(name, me); _home().objects.link(o)
    m = o.modifiers.new("Melt", "REMESH"); m.mode, m.voxel_size, m.adaptivity = "VOXEL", max(float(detail), size / 260), 0
    _flat(o); _soften(o.data, int(smooth or 0)); o.data.calc_loop_triangles(); n = len(o.data.loop_triangles)
    if not n: raise ValueError(f"{name} came out empty. Use a smaller detail.")
    if n > triangles and not (clean and _quads(o, triangles // 2)): k = o.modifiers.new("Fewer", "DECIMATE"); k.ratio = triangles / n; _flat(o)
    o.data.materials.clear(); [o.data.materials.append(x) for x in mats]; _skin_back(o, old); o.name = name; return _smooth(o, 180)
def _soften(me, rounds):  # smooth without getting thinner: every step in is followed by one out, so paws, tails and fingers keep their size
    n, e = len(me.vertices), len(me.edges)
    if not rounds or not e: return
    v, k = np.empty(n * 3, np.float32), np.empty(e * 2, np.int32); me.vertices.foreach_get("co", v); me.edges.foreach_get("vertices", k); v = v.reshape(-1, 3).astype(np.float64); a, b = k[::2], k[1::2]; many = np.maximum(np.bincount(k, minlength=n), 1)[:, None]
    for _ in range(rounds * 2):
        for f in (.5, -.53): near = np.stack([np.bincount(a, v[b, i], n) + np.bincount(b, v[a, i], n) for i in range(3)], 1) / many; v += (near - v) * f
    me.vertices.foreach_set("co", v.astype(np.float32).ravel()); me.update()
def _skin_of(me):  # remembers which spot had which material
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new(); bm.from_mesh(me); tree = BVHTree.FromBMesh(bm); bm.faces.ensure_lookup_table(); was = [f.material_index for f in bm.faces]; bm.free(); return tree, was
def _skin_back(o, old):  # and gives it back to new faces, with a neat line where two materials meet
    from mathutils.bvhtree import BVHTree
    tree, was = old; me = o.data
    for f in me.polygons: hit = tree.find_nearest(f.center); f.material_index = was[hit[2]] if hit[2] is not None else 0
    if len(set(was)) < 2: return
    bm = bmesh.new(); bm.from_mesh(me); own = BVHTree.FromBMesh(bm)
    for _ in range(2):  # single teeth go to the side most of their neighbours are on
        new = {}
        for f in bm.faces:
            near = [g.material_index for e in f.edges for g in e.link_faces if g is not f]; best = max(set(near), key=near.count) if near else f.material_index
            if near.count(best) >= 3 and best != f.material_index: new[f] = best
        for f, m in new.items(): f.material_index = m
    line = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index]; near = {}
    for e in line:
        for a, b in (e.verts, reversed(e.verts)): near.setdefault(a, []).append(b)
    for _ in range(8):
        new = {v: v.co.lerp(sum((n.co for n in ns), Vector()) / len(ns), .5) for v, ns in near.items() if len(ns) == 2}
        for v, c in new.items(): hit = own.find_nearest(c); v.co = hit[0] or c
    bm.to_mesh(me); bm.free(); me.update()
def _quads(o, faces):  # new, even, four-sided faces. False when the shape isn't closed, or when thin places would be lost
    from mathutils.bvhtree import BVHTree
    def loose(me):
        up = list(range(len(me.vertices)))
        def top(i):
            while up[i] != i: up[i] = up[up[i]]; i = up[i]
            return i
        for e in me.edges: a, b = (top(i) for i in e.vertices); up[a] = b
        return sum(up[i] == i for i in range(len(up)))
    with contextlib.suppress(Exception):
        bm = bmesh.new(); bm.from_mesh(o.data); closed = all(e.is_manifold for e in bm.edges); bm.free()
        if not closed: return False
        keep = o.data.copy(); pts = [v.co for v in keep.vertices]; size = max(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)); many = loose(keep)
        for more in (1, 1.5):
            for x in bpy.context.view_layer.objects: x.select_set(False)
            o.select_set(True); bpy.context.view_layer.objects.active = o; good = bpy.ops.object.quadriflow_remesh(target_faces=int(faces * more), use_preserve_sharp=False) == {"FINISHED"} and len(o.data.polygons) > max(20, faces * .3)
            if good:
                bm = bmesh.new(); bm.from_mesh(o.data); tree = BVHTree.FromBMesh(bm); good = all(e.is_manifold for e in bm.edges); bm.free(); gap = np.array([tree.find_nearest(p)[3] or 0 for p in pts[::max(1, len(pts) // 4000)]]); good = good and loose(o.data) == many and gap.max() < size * .03 and np.percentile(gap, 97) < size * .006
            if good: bpy.data.meshes.remove(keep); return True
            bad = o.data; o.data = keep.copy(); bpy.data.meshes.remove(bad)
        bpy.data.meshes.remove(keep)
    return False
def retopo(o, faces=1500):
    """Gives a messy or too heavy mesh new, even, four-sided faces that flow along its shape, and keeps its materials. For organic shapes that have to bend."""
    _flat(o); before = len(o.data.polygons); old, mats = _skin_of(o.data), list(o.data.materials)
    if _quads(o, faces): o.data.materials.clear(); [o.data.materials.append(x) for x in mats]; _skin_back(o, old)
    elif before > faces: m = o.modifiers.new("Fewer", "DECIMATE"); m.ratio = faces / before; _flat(o)
    return _smooth(o, o.get("roshift_smooth", 60))
def bolt(name, r, at=(0, 0, 0), mat=None, rot=(0, 0, 0)):
    """A screw head with a hole for the key. It sits on the surface and looks up. rot turns it: (0, 90, 0) looks to +x, (90, 0, 0) to -y."""
    return lathe(name, [(0, r * .12), (r * .48, r * .12), (r * .5, r * .5), (r * .86, r * .5), (r, r * .34), (r, -r * .2)], at, mat, 12, rot, smooth=30)
def rail(name, start, length, width=.2, mat=None, way="-Y"):
    """A mounting rail with teeth, as on top of a rifle. It starts at start and goes along way: X, -X, Y or -Y. Things with a clamp look right on it."""
    w, h, step = width, width * .42, width * .48; n = max(1, int(length / step)); long = step * n
    def fill(bm):
        def slab(a, b, low, high, wl, wh):
            v = [bm.verts.new(p) for z, k in ((low, wl), (high, wh)) for p in ((-k / 2, -a, z), (k / 2, -a, z), (k / 2, -b, z), (-k / 2, -b, z))]
            for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): bm.faces.new([v[i] for i in f])
        slab(0, long, 0, h * .45, w * .72, w * .72)
        for i in range(n): a = i * step + step * .1; slab(a, a + step * .62, h * .4, h * .72, w * .72, w); slab(a, a + step * .62, h * .72, h, w, w * .78)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _put(name, _bm(name, fill), start, (0, 0, {"-Y": 0, "X": 90, "Y": 180, "-X": -90}[way.upper()]), mat, 0, 1, 20)
def point(name, at, rot=(0, 0, 0), on=None):
    """A named spot that comes along to Roblox as an Attachment: Muzzle, Eject, RightGrip, LeftGrip, Sight, Seat. It looks to -y, turned by rot. on: the rs.part it moves with."""
    o = bpy.data.objects.new(name, None); o.empty_display_type, o.empty_display_size = "ARROWS", .2; _home().objects.link(o); o.location, o.rotation_euler = at, _deg(rot); o["roshift_point"] = name; o["roshift_part"] = on or ""; return o
def pivot(part, at, axis="X"):
    """Where a moving part turns or slides, and around which line: a hinge, an axle, a bolt. X, Y or Z, or (x, y, z)."""
    for o in [o for o in _home().objects if o.get("roshift_pivot") == part]: bpy.data.objects.remove(o, do_unlink=True)
    a = Vector({"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}[axis.upper()] if isinstance(axis, str) else axis).normalized(); o = bpy.data.objects.new(f"{part} pivot", None); o.empty_display_type, o.empty_display_size = "SINGLE_ARROW", .4; _home().objects.link(o); o.location = at; o.rotation_euler = a.to_track_quat("Z", "Y").to_euler(); o["roshift_pivot"] = part; o["roshift_axis"] = json.dumps(list(a)); return o
FINGERS = {"Index": (.105, .33, (.15, .088, .072), 10, .033), "Middle": (.037, .345, (.165, .1, .078), 3, .034), "Ring": (-.036, .33, (.152, .095, .076), -5, .032), "Little": (-.104, .3, (.12, .068, .064), -14, .028)}  # at the height, this far from the wrist, its three bones, how far it points aside, how thick
def _arm_bones(side, k=1.0, glove=0.0):  # the joints of one first-person arm. Forward is -y, the thumb is up and the palm looks inward
    x = -side * .62; out = []; at = lambda f, n, u: Vector((x + side * n * k, WRIST - f * k, -.62 + u * k)); n = "Right" if side > 0 else "Left"; sh, el, wr = Vector((x, .55, -.6)), Vector((x - side * .02, -.52, -.66)), Vector((x, WRIST, -.62))
    out += [(n + "UpperArm", "", sh, el, .2), (n + "LowerArm", n + "UpperArm", el, wr, .17), (n + "Hand", n + "LowerArm", wr, at(.3, 0, 0), .11 * k)]
    for f, (u, far, parts_, aside, r) in FINGERS.items():
        p, up, a = at(far, .004, u), n + "Hand", math.radians(aside); bend = 0
        for i, l in enumerate(parts_): bend += math.radians((9, 15, 11)[i]); d = Vector((side * math.sin(bend), -math.cos(bend) * math.cos(a), math.sin(a) * math.cos(bend))); q = p + d * l * k; out.append((f"{n}{f}{i + 1}", up, p, q, (r + glove) * k * (1 - i * .07))); p, up = q, f"{n}{f}{i + 1}"
    p, up = at(.07, .045, .07), n + "Hand"
    for i, (l, d) in enumerate(((.15, (.3, .74, .6)), (.115, (.24, .88, .4)), (.085, (.34, .9, .24)))): d = Vector((side * d[0], -d[1], d[2])).normalized(); q = p + d * l * k; out.append((f"{n}Thumb{i + 1}", up, p, q, ((.046, .038, .035)[i] + glove) * k)); p, up = q, f"{n}Thumb{i + 1}"
    return out
WRIST = -1.45
def arms(name="Arms", gloves="full", sleeves=True, glove=None, palm=None, sleeve=None, skin=None, pad=None, size=1.0, start=True):
    """Two first-person arms with real hands: palm, thumb and four fingers with three joints each, ready for rig_blender and animate_fps. gloves: full, fingerless or none. Give materials from rs.mat to change the looks. It makes its own model."""
    if gloves not in ("full", "fingerless", "none", None, False): raise ValueError("gloves is full, fingerless or none.")
    if start: globals()["start"](name)
    def made(m, n, c, look, **o):
        if m: return m
        m = mat(n, c, .8); texture(m, look, **o); return m
    gl = made(glove, "Glove", "#2e3236", "canvas", tile=.5, color="#34383c", color2="#25282b") if gloves in ("full", "fingerless") else None; pa = made(palm, "Glove Palm", "#4a4238", "leather", tile=.6, color="#4b4338", color2="#352f27") if gl else None; sl = made(sleeve, "Sleeve", "#56604a", "canvas", tile=.7, color="#5a6450", color2="#454d3c") if sleeves else None; pd = made(pad, "Knuckles", "#1e2022", "rubber", tile=.5) if gl else None
    sk = made(skin, "Skin", "#c98f6e", "skin", tile=.8) if gloves != "full" or not sleeves else None; fat = .004 if gl else 0; lines = []; k = float(size)
    for side, n in ((-1, "Left"), (1, "Right")):
        b = {x[0]: x for x in _arm_bones(side, k, fat)}; lines += b.values()
        if n == "Left": continue  # the left arm is the mirror of the right one
        wr = b[n + "Hand"][2]; x = wr.x; main = gl or sk; fore = sl or sk; at = lambda f, m, u: (x + side * m * k, WRIST - f * k, wr.z + u * k); P = []
        el, sh = b[n + "LowerArm"][2], b[n + "UpperArm"][2]; lerp = lambda a, c, t: tuple(a.lerp(c, t)); wave = lambda i: 1 + (.045 * math.sin(i * 2.4) if sl else 0)
        P.append(loft(n + " upper", [(lerp(sh, el, t), (w * wave(i), w * 1.06 * wave(i + 1)), 1) for i, (t, w) in enumerate(((-.05, .43), (.12, .46), (.3, .45), (.5, .43), (.7, .41), (.85, .42), (1.04, .4)))], fore)); end = .8 if sl else 1.0
        P.append(loft(n + " fore", [(lerp(el, wr, t), (w * (1 if t > .7 else wave(i * 1.3)), w * 1.07), 1) for i, (t, w) in enumerate(((-.05, .41), (.1, .42), (.24, .42), (.38, .395), (.52, .36), (.64, .33), (.74, .3), (end, .28 if sl else .2)))], fore))
        if sl: P.append(loft(n + " cuff", [(lerp(el, wr, t), (w, w * 1.07), 1) for t, w in ((.73, .29), (.745, .335), (.79, .34), (.81, .325), (.812, .25))], fore))
        P.append(loft(n + " wrist", [(lerp(el, wr, .68), (.2, .22), 1), (lerp(el, wr, .86), (.185 * k + fat * 2, .215 * k + fat * 2), 1), (at(0, 0, 0), (.165 * k + fat * 2, .215 * k + fat * 2), .95), (at(.06, 0, 0), (.165 * k, .23 * k), .9)], main))
        P.append(loft(n + " palm", [(at(-.03, 0, 0), (.15 * k, .2 * k), .95), (at(.07, .004, .004), (.158 * k, .25 * k), .85), (at(.17, .004, .006), (.15 * k, .29 * k), .8), (at(.27, 0, .006), (.135 * k, .298 * k), .75), (at(.335, .004, .004), (.105 * k, .275 * k), .8), (at(.362, .008, .002), (.07 * k, .24 * k), .9)], main))
        P.append(ball(n + " heel", (.13 * k, .24 * k, .15 * k), at(.13, .05, .07), pa or main, detail=3)); P.append(ball(n + " heel 2", (.1 * k, .25 * k, .13 * k), at(.12, .045, -.075), pa or main, detail=3))
        for f in (*FINGERS, "Thumb"):
            for i in range(3): _, _, a, c, r_ = b[f"{n}{f}{i + 1}"]; bare = gloves == "fingerless" and i > 0; last = i == 2; d = c - a; P.append(loft(f"{n} {f} {i}", [(tuple(a - d * .12), (r_ * 1.9,) * 2, 1), (tuple(a + d * .12), (r_ * 2.06,) * 2, 1), (tuple(a + d * .5), (r_ * 1.94,) * 2, 1), (tuple(a + d * (.82 if last else .95)), (r_ * (1.84 if last else 1.96),) * 2, 1), *([(tuple(a + d * .95), (r_ * 1.35,) * 2, 1), (tuple(c), (r_ * .6,) * 2, 1)] if last else [])], sk if bare else main, sides=16))
            if gloves == "fingerless": _, _, a, c, r_ = b[f"{n}{f}2"]; d = (c - a).normalized(); P.append(loft(f"{n} {f} hem", [(tuple(a - d * .03 * k), (r_ * 2.0,) * 2, 1), (tuple(a - d * .02 * k), (r_ * 2.3,) * 2, 1), (tuple(a + d * .012 * k), (r_ * 2.3,) * 2, 1), (tuple(a + d * .018 * k), (r_ * 1.9,) * 2, 1)], main, sides=16))
            if gloves != "full": _, _, a, c, r_ = b[f"{n}{f}3"]; d = (c - a).normalized(); out = Vector((-side, 0, 0)) if f != "Thumb" else Vector((-side * .55, .1, .8)); out = (out - d * out.dot(d)).normalized(); nail = ball(f"{n} {f} nail", (.034 * k, .05 * k, .014 * k), (0, 0, 0), made(None, "Nail", "#e8c3ae", "plastic", tile=1, color="#e8c3ae", color2="#dcae97") if not bpy.data.materials.get("Nail") else bpy.data.materials["Nail"], detail=2); q = Matrix((d.cross(out), d, out)).transposed(); nail.matrix_world = Matrix.Translation(a + d * (c - a).length * .68 + out * r_ * .86) @ q.to_4x4()
        body = fuse(n + " Arm", *P, detail=.0115 * k, smooth=2, triangles=7600)
        if gl:  # the whole inside of the glove is leather
            me = body.data; i = list(me.materials).index(pa); j = list(me.materials).index(gl); lo = wr.y - .03 * k
            for f in me.polygons: f.material_index = i if f.material_index in (i, j) and f.center.y < lo and f.normal.x * side > .3 else j if f.material_index == i else f.material_index
        if gl:  # hard pieces on top: knuckles, finger guards and the strap on the wrist
            k_ = [at(FINGERS[f][1] - .012, -.064, FINGERS[f][0]) for f in FINGERS]
            for i, (f, p) in enumerate(zip(FINGERS, k_)): g = ball(f"{n} knuckle {f}", (.045 * k, .085 * k, .062 * k), p, pd, detail=2)
            loft(n + " strap", [(at(f, 0, 0), (w * k, h * k), .95) for f, w, h in ((-.1, .19, .225), (-.095, .205, .245), (-.035, .2, .245), (-.03, .185, .225))], pd, sides=28); plate(n + " strap tab", [(-.035, -.05), (.035, -.05), (.035, .05), (-.035, .05)], .018, at(-.065, -.104, .01), pa, .005, (0, 90, 0))
    for o in [o for o in _home().objects if o.type == "MESH"]:
        _flat(o); o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4); o["roshift_arm"] = "Right"; c = o.copy(); c.data = o.data.copy(); c.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); c.data.flip_normals(); c.name = o.name.replace("Right", "Left"); c["roshift_arm"] = "Left"; _home().objects.link(c)
    _home()["roshift_arm_bones"] = json.dumps([{"name": a, "parent": b, "at": list(c), "tip": list(d), "r": e} for a, b, c, d, e in lines]); return _home()
def light(name, at, color="#ffb866", range=16, brightness=1.5, shadows=False):
    """A real light that comes along to Roblox: at a lantern, a candle, a fire, a screen. range is in studs, up to 60."""
    o = bpy.data.objects.new(name, None); o.empty_display_type, o.empty_display_size = "SPHERE", .4; _home().objects.link(o); o.location = at
    o["roshift_light"] = json.dumps({"color": [round(_screen(float(v)), 4) for v in _rgb(color)], "range": max(1, min(60, float(range))), "brightness": max(0, min(10, float(brightness))), "shadows": bool(shadows)}); return o
def _lights(names=None):
    keep = set(names or ()); c = bpy.data.collections.get(_now["name"]) or next((c for c in reversed(bpy.data.collections[:]) if c.get("roshift") and c.all_objects), None)
    return [(o, json.loads(o["roshift_light"])) for o in (c.all_objects if c else []) if o.get("roshift_light") and (not keep or c.name in keep or o.name in keep)][:60]
def move(o, by):
    for x in (o if isinstance(o, (list, tuple)) else [o]): x.location = Vector(x.location) + Vector(by)
    return o
# ---------------------------------------------------------------- textures. Drawn here from numbers, so they repeat without a seam and belong to nobody else
class _Draw:  # one square that repeats. x goes right and y goes up, both from 0 to 1
    def __init__(s, n, seed):
        s.n, s.rng = n, np.random.default_rng(int(seed) & 0xffffffff); a = (np.arange(n, dtype=np.float32) + .5) / n; s.x, s.y = np.meshgrid(a, a); s.one = np.ones((n, n), np.float32)
    def _wave(s, cx, cy):
        cx, cy = max(1, min(int(round(cx)), s.n // 2)), max(1, min(int(round(cy)), s.n // 2)); a = s.rng.random((cy, cx), np.float32) * math.tau; gx, gy = np.cos(a), np.sin(a); t = (np.arange(s.n, dtype=np.float32) + .5) / s.n
        def line(c): p = t * c; i = np.floor(p).astype(np.int32); f = p - i; return i % c, (i + 1) % c, f, f * f * f * (f * (f * 6 - 15) + 10)
        x0, x1, fx, ux = line(cx); y0, y1, fy, uy = line(cy); fy, uy = fy[:, None], uy[:, None]
        def corner(j, i, dx, dy): return gx[j][:, i] * dx + gy[j][:, i] * dy
        low = corner(y0, x0, fx, fy) * (1 - ux) + corner(y0, x1, fx - 1, fy) * ux; high = corner(y1, x0, fx, fy - 1) * (1 - ux) + corner(y1, x1, fx - 1, fy - 1) * ux; return low * (1 - uy) + high * uy
    def noise(s, cells, detail=4, keep=.5, tall=1.0):  # clouds from 0 to 1. tall above 1 stretches them along x
        out, k = 0, 1
        for i in range(detail): out = out + s._wave(cells * 2 ** i, cells * tall * 2 ** i) * k; k *= keep
        low, high = np.percentile(out[::4, ::4], (1, 99)); return np.clip((out - low) / max(high - low, 1e-6), 0, 1)
    def bend(s, amount, cells=4, detail=3): return s.x + (s.noise(cells, detail) - .5) * amount, s.y + (s.noise(cells, detail) - .5) * amount
    def spots(s, cx, cy=None, loose=1.0, at=None):  # round cells: how far to the nearest middle, to the edge between two, a number for each cell, and its shade
        cy = cy or cx; x, y = at or (s.x, s.y); x, y = (x % 1) * cx, (y % 1) * cy; i, j = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32); px, py, r = ((s.rng.random((cy, cx), np.float32) - .5) * loose + .5 for _ in range(3)); shade = s.rng.random((cy, cx), np.float32)
        near, second, who, ox, oy = s.one * 9, s.one * 9, np.zeros((s.n, s.n), np.int32), s.one * 0, s.one * 0
        for b in (-1, 0, 1):
            for a in (-1, 0, 1):
                u, v = (i + a) % cx, (j + b) % cy; ex, ey = x - i - a - px[v, u], y - j - b - py[v, u]; d = np.hypot(ex, ey); closer = d < near; ox, oy = np.where(closer, ex, ox), np.where(closer, ey, oy); second = np.where(closer, near, np.minimum(second, d)); who = np.where(closer, v * cx + u, who); near = np.where(closer, d, near)
        s.off = (ox, oy); return near, second - near, who, shade.ravel()[who]
    def blocks(s, rows, cols, gap, shift=.5, at=None, uneven=0):  # rows of blocks: how far inside each one, its shade, where in it from 0 to 1, its row
        x, y = at or (s.x, s.y); y = (y % 1) * rows; row = np.floor(y).astype(np.int32) % rows; x = (x % 1) * cols + (row * shift if shift != "any" else s.rng.random(rows, np.float32)[row] * cols); base = np.floor(x); fx = x - base; col = base.astype(np.int32) % cols; fy = y - np.floor(y)
        if uneven: cutx = .5 + (s.rng.random((rows, cols), np.float32) - .5) * uneven; c = cutx[row, col]; left = fx < c; fx = np.where(left, fx / c, (fx - c) / (1 - c)); wide = np.where(left, c, 1 - c); col = col * 2 + np.where(left, 0, 1)
        else: wide = 1.0
        in_ = np.minimum(np.minimum(fx, 1 - fx) * wide / cols, np.minimum(fy, 1 - fy) / rows); return np.clip((in_ - gap / 2) * 1.0, 0, 1), s.rng.random((rows, cols * 2), np.float32)[row, col], fx, fy, row
    def stamp(s, count, shape, size=1.4):  # the same small shape many times, each one turned another way. shape gets (along, across, shade) and says how high it is there, below 0 is nothing
        x, y = s.x * count, s.y * count; i, j = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32); px, py, turn, shade, tall = (s.rng.random((count, count), np.float32) for _ in range(5)); h, c, t = s.one * -1, s.one * 0, s.one * 0
        for b in (-1, 0, 1):
            for a in (-1, 0, 1):
                u, v = (i + a) % count, (j + b) % count; dx, dy, w = x - i - a - px[v, u], y - j - b - py[v, u], turn[v, u] * math.tau; k, l = np.cos(w), np.sin(w); p, q = (dx * k + dy * l) * size, (dy * k - dx * l) * size; up = shape(p, q, shade[v, u]); up = np.where(up > 0, up * .6 + tall[v, u] * .4, -1); hit = up > h; h = np.where(hit, up, h); c = np.where(hit, shade[v, u], c); t = np.where(hit, q, t)
        return h, c, t
    def grain(s, rough=1.0, low=2, high=None, tall=1.0):  # uneven the way real things are: big shapes strong, small ones weaker. rough 0 is fine sand, 1 is stone, 1.8 soft clouds. low and high: how many lumps fit side by side. tall above 1 stretches it along x
        f = np.hypot(np.fft.rfftfreq(s.n)[None] * s.n * tall, np.fft.fftfreq(s.n)[:, None] * s.n); f[0, 0] = 1; k = f ** -rough * (f >= low) * (1 if high is None else f <= high); k[0, 0] = 0
        return _even_out(np.fft.irfft2(np.fft.rfft2(s.rng.standard_normal((s.n, s.n), np.float32)) * k, (s.n, s.n)).astype(np.float32))
    def ridge(s, cells, detail=5, keep=.5, tall=1.0):  # sharp crests and wide valleys, like mountains, torn metal or old skin
        out, k, last = 0, 1, 1
        for i in range(detail): w = (1 - np.minimum(np.abs(s._wave(cells * 2 ** i, cells * tall * 2 ** i)) * 1.9, 1)) ** 2 * last; out = out + w * k; last = np.clip(w * 1.6, 0, 1); k *= keep
        return _even_out(out)
    def at(s, a, dx, dy):  # the picture a, moved by dx and dy, which can be pictures too
        x, y = s.x * s.n - .5 + dx * s.n, s.y * s.n - .5 + dy * s.n; i, j = np.floor(x), np.floor(y); u, v = (x - i).astype(np.float32), (y - j).astype(np.float32); i, j = i.astype(np.int32) % s.n, j.astype(np.int32) % s.n; k, l = (i + 1) % s.n, (j + 1) % s.n
        if np.ndim(a) == 3: u, v = u[..., None], v[..., None]
        return (a[j, i] * (1 - u) + a[j, k] * u) * (1 - v) + (a[l, i] * (1 - u) + a[l, k] * u) * v
    def warp(s, a, amount, cells=4, detail=4): return s.at(a, (s.noise(cells, detail) - .5) * amount, (s.noise(cells, detail) - .5) * amount)
    def eat(s, a, by, amount=.02, steps=7, keep=False):  # wears a away along the slopes of by, which breaks and crumbles its edges. keep=True lets it grow instead
        gx, gy = ((np.roll(by, -1, k) - np.roll(by, 1, k)) * s.n / 60 for k in (1, 0)); far = np.maximum(np.hypot(gx, gy), 1); gx, gy = gx / far, gy / far; out = a
        for i in range(1, steps + 1): x = s.at(a, gx * amount * i / steps, gy * amount * i / steps); out = np.maximum(out, x) if keep else np.minimum(out, x)
        return out
    def comb(s, a, way, length=.05):  # draws a out into strands. way: the direction in turns, 0 to 1, one number or a picture
        c, v = np.cos(np.asarray(way) * math.tau), np.sin(np.asarray(way) * math.tau); out, k = a, length / 2
        while k > .4 / s.n: out = (s.at(out, c * k / 2, v * k / 2) + s.at(out, -c * k / 2, -v * k / 2)) / 2; k /= 2
        return _even_out(out)
    def drip(s, a, length=.2):  # what runs down from it
        k = np.exp(-np.arange(s.n) / (length * s.n)).astype(np.float32); k[int(s.n * .9):] = 0; return np.fft.irfft(np.fft.rfft(a, axis=0) * np.conj(np.fft.rfft(k))[:, None], s.n, axis=0).astype(np.float32) / k.sum()
    def stones(s, count, size=.8, flat=.5, sharp=.5, rare=0.0, long=.45, at=None):  # broken stones, crumbs, chips or flakes that lie over each other. Gives their height (0 is none), a shade for each, and how near its rim
        x, y = at or s.bend(.22 / count, count * 1.6, 3); x, y = x % 1 * count, y % 1 * count; i, j = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32); r = [s.rng.random((count, count), np.float32) for _ in range(12)]; h, c, e = s.one * 0, s.one * 0, s.one * 0
        for b in (-1, 0, 1):
            for a in (-1, 0, 1):
                g = (j + b) % count, (i + a) % count; px, py, turn, big, thin, lift, shade = (k[g] for k in r[:7]); w = turn * math.tau; k, l = np.cos(w), np.sin(w); dx, dy = x - i - a - .5 - (px - .5) * .9, y - j - b - .5 - (py - .5) * .9; rad = size * (.35 + .65 * big * big) * .95; p, q = (dx * k + dy * l) / rad, (dy * k - dx * l) / (rad * (1 - long * thin)); m = np.sqrt(p * p + q * q)
                for z in range(4): w = (z + r[7 + z][g] * .8) * math.pi / 2; m = np.maximum(m, (p * np.cos(w) + q * np.sin(w)) / (1 - sharp * .45 * r[11 - z][g]))
                t = np.clip(1 - m, 0, 1); up = (np.minimum(t / max(1 - flat, .05), 1) ** .62 * (.55 + .45 * lift) + (p * (shade - .5) + q * (big - .5)) * .22 * sharp) * (m < 1) * (shade >= rare); hit = up > h; h, c, e = np.where(hit, up, h), np.where(hit, shade, c), np.where(hit, t, e)
        return np.clip(h, 0, 1), c, e
    def planes(s, cells, tall=1.0, at=None):  # broken flat faces, each one leaning another way
        cy = max(1, round(cells * tall)); *_, who, r = s.spots(cells, cy, 1, at or s.bend(.5 / cells, cells * 1.4, 4)); dx, dy = s.off; tx, ty = ((s.rng.random(cells * cy, np.float32)[who] - .5) * 1.5 for _ in (0, 1)); return np.clip(.5 + (r - .5) * .55 + dx * tx + dy * ty, 0, 1)
    def cracks(s, cells, width=.03, much=.6):  # a net of cracks that get thinner and stop. 1 is inside one
        near, edge, *_ = s.spots(cells, None, 1, s.bend(.3 / cells ** .5 * .5, cells * 1.3, 6)); there = s.noise(max(2, cells // 2), 3); w = width * (.35 + s.noise(cells * 3, 3) * .9) * _step(1 - much, 1.15 - much, there); return _step(w + .006, w * .3, edge) * (w > .002)
    def scratches(s, count, length=.2, bend=.15, way=None, spread=.5):  # thin lines in all directions, or around one direction in turns
        out = np.zeros((s.n, s.n), np.float32); k = max(8, int(length * s.n * 1.6)); t = np.linspace(-.5, .5, k, dtype=np.float32)
        for i in range(0, count, 200):
            m = min(200, count - i); x, y, w, l, v, c = (s.rng.random((m, 1), np.float32) for _ in range(6)); w = (w if way is None else way + (w - .5) * spread) * math.tau; l = length * (.15 + .85 * l * l); w = w + t * bend * (c - .5) * 8; px, py = x + np.cos(w) * t * l, y + np.sin(w) * t * l; fade = np.broadcast_to((.3 + .7 * v) * np.clip((.5 - np.abs(t)) * 5, 0, 1), px.shape)
            fx, fy = (px % 1) * s.n, (py % 1) * s.n; ix, iy = np.floor(fx).astype(np.int32), np.floor(fy).astype(np.int32); u, z = fx - ix, fy - iy
            for a, b, q in ((0, 0, (1 - u) * (1 - z)), (1, 0, u * (1 - z)), (0, 1, (1 - u) * z), (1, 1, u * z)): np.maximum.at(out, ((iy + b) % s.n, (ix + a) % s.n), (q * fade).astype(np.float32))
        return np.clip(out * 1.5, 0, 1)
    def hollow(s, h, size=.01): return np.clip((s.soft(h, size) - h) * 2.5, 0, 1)  # the low places next to higher ones, where dirt stays
    def crest(s, h, size=.004): return np.clip((h - s.soft(h, size)) * 4, 0, 1)  # the edges that get rubbed
    def ramp(s, t, *colors):  # many colours in a row, for t from 0 to 1. "#hex", or what d.rgb gives
        c = np.stack([np.asarray(s.rgb(x) if isinstance(x, str) else x, np.float32).reshape(3) for x in colors]); p = np.clip(np.broadcast_to(np.asarray(t, np.float32), (s.n, s.n)), 0, 1) * (len(c) - 1); i = np.minimum(p.astype(np.int32), len(c) - 2); f = (p - i)[..., None]; f = f * f * (3 - 2 * f); return c[i] * (1 - f) + c[i + 1] * f
    def tone(s, c, sat=1.0, light=1.0): return _tone(s.rgb(c) if isinstance(c, str) else c, sat, light)  # the same colour, greyer or stronger, darker or lighter
    def even(s, a): return _even_out(np.asarray(a, np.float32))  # stretches any picture to 0 to 1
    def rings(s, lines=8, wild=1.0, knots=2, tall=3):  # lines that grew: wood, agate, layers of stone. They run along x and flow around knots. Gives 0 to 1 over each line, slow then sudden, and where the knots are
        slow = s.noise(1, 4, .4, max(1, round(tall * .7))); pull, eye = s.one * 0, s.one * 0
        for i in range(knots): kx, ky, big = *s.rng.random(2), .6 + s.rng.random() * .7; dx, dy = s.x - kx, s.y - ky; dx -= np.round(dx); dy -= np.round(dy); q = np.hypot(dx * 8 / big, dy * 17 / big); pull += dy * lines * 1.5 * np.exp(-q * q * .55) - q * 1.1 * np.exp(-q * 1.5); eye = np.maximum(eye, np.exp(-(q * 2.3) ** 2))
        w = (s.y * lines + (slow - .5) * 3.2 * wild + pull + (s.grain(.55, 6, None, 26) - .5) * .13 + (s.noise(3, 3, .5, 4) - .5) * .7 * wild) % 1; return np.where(w < .8, (w / .8) ** 2.2, 1 - _step(.8, 1, w)), eye
    def weave(s, n, over=None, twist=3.0, fuzz=.5):  # yarn that goes over and under. over(i, j) says where the one along x lies on top: (i + j) % 2 == 0 is plain, (i + j) % 4 < 2 is twill. Gives the height, where the one along x is on top, and a shade for each yarn
        wob = (s.noise(7, 3) - .5) * .5 / n; u, v = (s.x + wob) * n, (s.y + wob) * n; i, j = np.floor(u).astype(int) % n, np.floor(v).astype(int) % n; fu, fv = u % 1 - .5, v % 1 - .5; top = (over or (lambda i, j: (i + j) % 2 == 0))(i, j); tx, ty, sx, sy = (.38 + s.rng.random(n, np.float32) * .13)[j], (.38 + s.rng.random(n, np.float32) * .13)[i], s.rng.random(n, np.float32)[j], s.rng.random(n, np.float32)[i]
        rx, ry = np.sqrt(np.clip(1 - (fv / tx) ** 2, 0, 1)), np.sqrt(np.clip(1 - (fu / ty) ** 2, 0, 1)); ax, ay = np.clip(np.cos(fu * math.pi), 0, 1) ** .5, np.clip(np.cos(fv * math.pi), 0, 1) ** .5; hx, hy = rx * np.where(top, .55 + .45 * ax, .42), ry * np.where(top, .42, .55 + .45 * ay); up = hx > hy; h = np.maximum(hx, hy); tw = np.where(up, np.sin((u * twist + fv * 2.2) * math.tau), np.sin((v * twist + fu * 2.2) * math.tau)); return np.clip(h * .82 + tw * .1 * (h > .2) + (s.grain(.4, 60) - .5) * .12 * fuzz, 0, 1), up, np.where(up, sx, sy)
    def poly(s, points, soft=.004):  # an outline of your own: [(x, y), ...]. 1 inside
        p = np.array(points, np.float32); inside, far = np.zeros((s.n, s.n), bool), s.one * 9
        for (x1, y1), (x2, y2) in zip(p, np.roll(p, -1, 0)):
            dx, dy = x2 - x1, y2 - y1; t = np.clip(((s.x - x1) * dx + (s.y - y1) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1); far = np.minimum(far, np.hypot(s.x - x1 - t * dx, s.y - y1 - t * dy))
            if y1 != y2: inside ^= ((y1 > s.y) != (y2 > s.y)) & (s.x < dx * (s.y - y1) / dy + x1)
        return _step(-soft, soft, np.where(inside, far, -far))
    def text(s, words, x, y, height, turn=0):  # letters with their middle at x, y. 1 on a letter
        k = math.radians(turn); dx, dy = s.x - x, s.y - y; return _written(words, (dx * math.cos(k) + dy * math.sin(k)) / height, (dy * math.cos(k) - dx * math.sin(k)) / height)
    def lay(s, under, over, t, thick=.25):  # one surface on another, like moss on stone or paint on steel. Both are (height, colour, roughness, metal), and t from 0 to 1 is where the upper one lies. thick is how far it stands up, below 0 it is cut in
        (h, c, r, m), (h2, c2, r2, m2) = ([x if np.ndim(x) else np.float32(x) for x in y[:4]] for y in (under, over)); t = np.broadcast_to(np.asarray(t, np.float32), (s.n, s.n)); return np.clip(h * (1 - t * .5) + t * (h2 * .5 + thick - .25) if thick >= 0 else h * (1 - t) + t * np.clip(h + thick + (h2 - .5) * .3, 0, 1), 0, 1), _mix(np.broadcast_to(np.asarray(c, np.float32), (s.n, s.n, 3)), np.broadcast_to(np.asarray(c2, np.float32), (s.n, s.n, 3)), t), _mix(r, r2, t), _mix(m, m2, t)
    def step(s, a, b, x): return _step(a, b, x)
    def mix(s, a, b, t): return _mix(np.asarray(a, np.float32), np.asarray(b, np.float32), t)
    def shade(s, c, k): return _shade(c if np.ndim(c) == 3 else np.asarray(c, np.float32)[None, None], np.broadcast_to(np.asarray(k, np.float32), (s.n, s.n)))
    def rgb(s, c): return np.array([_screen(v) for v in _rgb(c)], np.float32)[None, None]
    def sin(s, x): return np.sin(x)
    def cos(s, x): return np.cos(x)
    def abs(s, x): return np.abs(x)
    def sqrt(s, x): return np.sqrt(np.maximum(x, 0))
    def floor(s, x): return np.floor(x)
    def low(s, a, b): return np.minimum(a, b)
    def high(s, a, b): return np.maximum(a, b)
    def where(s, c, a, b): return np.where(c, a, b)
    def dot(s, x, y, r, soft=.006): return _step(r + soft, r - soft, np.hypot((s.x - x + .5) % 1 - .5, (s.y - y + .5) % 1 - .5))  # a round spot, 1 inside
    def rect(s, x, y, w, h, soft=.004, round=0): a, b = np.abs((s.x - x + .5) % 1 - .5) - w / 2 + round, np.abs((s.y - y + .5) % 1 - .5) - h / 2 + round; return _step(soft, -soft, np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - round)
    def line(s, x1, y1, x2, y2, width, soft=.003): dx, dy = x2 - x1, y2 - y1; px, py = (s.x - (x1 + x2) / 2 + .5) % 1 - .5 + dx / 2, (s.y - (y1 + y2) / 2 + .5) % 1 - .5 + dy / 2; t = np.clip((px * dx + py * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1); return _step(width / 2 + soft, width / 2 - soft, np.hypot(px - t * dx, py - t * dy))
    def soft(s, a, size):  # blurs, and still repeats
        k = np.fft.fftfreq(s.n); w = np.exp(-2 * (math.pi * size * s.n) ** 2 * k * k).astype(np.float32); return np.fft.irfft2(np.fft.rfft2(a) * w[:, None] * w[None, :s.n // 2 + 1], (s.n, s.n)).astype(np.float32)
def _step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def _mix(a, b, t): t = t[..., None] if np.ndim(t) == 2 and max(np.ndim(a), np.ndim(b)) > 2 else t; return a + (b - a) * t
def _shade(c, k): return c * k[..., None]
def _hue(d, c, r, amount):  # a little warmer or colder for each piece
    return c * (1 + (r[..., None] - .5) * amount * np.array((1.0, .55, .3), np.float32))

def _even_out(a): low, high = np.percentile(a[::4, ::4], (1, 99)); return np.clip((a - low) / max(high - low, 1e-6), 0, 1)
def _tone(c, sat=1.0, light=1.0): c = np.asarray(c, np.float32); g = c.mean(-1, keepdims=True); return np.clip((g + (c - g) * sat) * light, 0, 1)  # the same colour, greyer or stronger, darker or lighter
_words = {}
def _written(words, u, v):  # letters from Blender's own font. u and v count in letter heights from the middle
    words = str(words)[:40]
    if words not in _words:
        if len(_words) > 30: _words.clear()
        c = bpy.data.curves.new("Roshift Text", "FONT"); c.body, c.align_x = words, "CENTER"; o = bpy.data.objects.new("Roshift Text", c); bpy.context.scene.collection.objects.link(o)
        try: dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); p = np.array([x.co[:2] for x in me.vertices], np.float32).reshape(-1, 2); f = np.array([x.vertices for x in me.loop_triangles], np.int32).reshape(-1, 3); e.to_mesh_clear()
        finally: bpy.data.objects.remove(o, do_unlink=True); bpy.data.curves.remove(c)
        if not len(f): raise ValueError("There is nothing to write.")
        low, high = p.min(0), p.max(0); p = (p - (low + high) / 2) / max(high[1] - low[1], 1e-6); wide = float(p[:, 0].max()) + .1; n = 192; w, h = int(wide * 2 * n), int(1.2 * n); pic = np.zeros((h, w), np.float32); p = (p + (wide, .6)) * n
        for a, b, c in p[f]:
            x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1; gx, gy = np.meshgrid(np.arange(x0, min(x1, w)) + .5, np.arange(y0, min(y1, h)) + .5); side = lambda p, q: (q[0] - p[0]) * (gy - p[1]) - (q[1] - p[1]) * (gx - p[0]); s = np.stack((side(a, b), side(b, c), side(c, a))); pic[y0:y0 + gx.shape[0], x0:x0 + gx.shape[1]][((s >= -.01).all(0)) | ((s <= .01).all(0))] = 1
        _words[words] = (pic, wide, n)
    pic, wide, n = _words[words]; x, y = (u + wide) * n - .5, (v + .6) * n - .5; h, w = pic.shape; i, j = np.clip(np.floor(x), 0, w - 2).astype(np.int32), np.clip(np.floor(y), 0, h - 2).astype(np.int32); fx, fy = np.clip(x - i, 0, 1).astype(np.float32), np.clip(y - j, 0, 1).astype(np.float32); return ((pic[j, i] * (1 - fx) + pic[j, i + 1] * fx) * (1 - fy) + (pic[j + 1, i] * (1 - fx) + pic[j + 1, i + 1] * fx) * fy) * ((x > 0) & (x < w - 1) & (y > 0) & (y < h - 1))
def _grain(conf): return conf.get("grain", 0)
def _checked(draw, d, a, b):  # what draw gave back, in good order
    got = draw(d, a, b)
    if not isinstance(got, tuple) or not 3 <= len(got) <= 6: raise ValueError("draw has to give back (height, colour, roughness, metal), and if you want glow and then holes.")
    h, c, ro, me, *more = [np.nan_to_num(np.asarray(x, np.float32)) for x in (*got, 0)[:max(4, len(got))]]
    if c.ndim == 1 and c.size == 3: c = c[None, None]
    if c.ndim == 2 and c.shape == (d.n, d.n) or not c.ndim: c = _mix(b, a, np.clip(np.broadcast_to(c, (d.n, d.n)), 0, 1))
    for what, x in (("height", h), ("roughness", ro), ("metal", me), *zip(("glow", "holes"), more)):
        if x.ndim and x.shape != (d.n, d.n): raise ValueError(f"{what} has to be one number or a picture of {d.n} by {d.n}, not {x.shape}.")
    if c.ndim != 3 or c.shape[-1] != 3: raise ValueError("colour has to come from d.rgb, a, b, d.mix, d.shade, d.tone or d.ramp, or be a picture from 0 (color2) to 1 (color).")
    if h.max() > 1.35 or h.min() < -.35: raise ValueError(f"height goes from {h.min():.2f} to {h.max():.2f}. It has to stay between 0 and 1: scale it, or use d.even(height).")
    full = lambda x: np.broadcast_to(x, (d.n, d.n)).astype(np.float32); return full(h), np.broadcast_to(c, (d.n, d.n, 3)).astype(np.float32), full(ro), full(me), *(full(x) for x in more)
def _pictures(draw, color, color2, n, seed, basic, tile, deep, wear, hollow, more=False):  # the pictures: colour, bumps, roughness, metal, glow and holes
    d = _Draw(n, seed); a, b = (np.array([_screen(v) for v in _rgb(x)], np.float32)[None, None] for x in (color, color2)); h, c, ro, me, *rest = _checked(draw, d, a, b); glow = rest[:1] if rest and rest[0].max() > 0 else []; hole = rest[1] if len(rest) > 1 else None
    h = np.clip(np.nan_to_num(h), 0, 1).astype(np.float32); near, wide, far = d.soft(h, .005), d.soft(h, .018), d.soft(h, .06)
    calm = max(0, min(1, hollow))  # soft dents on skin, not dark spots that look like mould
    if wear:  # time: dust and dirt stay in the low places, high edges get rubbed, and no spot has quite the same colour or shine as the next
        g, f, big = d.grain(1.2, 4), d.grain(.5, 50), d.grain(1.8, 2); low_ = np.clip((wide - h) * 2.2 + (far - h) * .9, 0, 1) * (.45 + g * .8); c = _mix(c, c * (.42, .4, .38), np.clip(low_ * wear * 1.5 * max(calm, .3), 0, .8))
        c = _mix(c, _tone(c, .8, 1.3), np.clip((h - wide) * 3.4 - f * .6, 0, 1) * wear * .8 * max(calm, .3)); k = np.array((.05, 0, -.05), np.float32); c = c * (1 + (big[..., None] - .5) * wear * (.22 + k * 1.6)) * (1 - wear * .18 * (1 - g))[..., None]; ro = ro + ((g - .5) * .2 + (f - .5) * .08) * wear
    step = 1 / n * tile; dx, dy = ((np.roll(h, -1, k) - np.roll(h, 1, k)) / (2 * step) * deep for k in (1, 0)); steep = np.hypot(dx, dy); k = np.minimum(1, 1.7 / np.maximum(steep, 1e-6)) ** .6; dx, dy = dx * k, dy * k  # a picture can't show a cliff, it only flickers
    if basic: # one picture. The light is painted in, soft and clean, because nothing else gives it shape
        flat = d.soft(np.stack([c[..., i] for i in range(3)], -1).mean(-1), .006)[..., None] / np.maximum(c.mean(-1, keepdims=True), .02); c = _mix(c, c * flat, .7); sx, sy = ((np.roll(x, -1, k) - np.roll(x, 1, k)) / (2 * step) * deep for k, x in ((1, d.soft(h, .0025)), (0, d.soft(h, .0025)))); c = c * np.clip(1 + (-sx * .35 - sy * .6) * .35, .62, 1.3)[..., None] * (1 - np.clip(wide - h, 0, 1) * .5)[..., None]; return {"color": np.clip(c, 0, 1), **({"alpha": np.clip(hole, 0, 1)} if hole is not None else {}), **({"glow": np.repeat(np.clip(glow[0], 0, 1)[..., None], 3, 2)} if glow else {})}
    dark = np.clip((near - h) * 1.0 + (wide - h) * .7 + (far - h) * .3, 0, .62) * calm; c = c * (1 - dark)[..., None]; ro = np.clip(ro + dark * .25, 0, 1); long = np.sqrt(dx * dx + dy * dy + 1); out = {"color": np.clip(c, 0, 1), "normal": np.stack((-dx / long, -dy / long, 1 / long), -1) * .5 + .5, "rough": np.repeat(np.clip(ro, .04, 1)[..., None], 3, 2)}
    if me.max() > .02: out["metal"] = np.repeat(np.clip(me, 0, 1)[..., None], 3, 2)
    if glow: out["glow"] = np.repeat(np.clip(glow[0], 0, 1)[..., None], 3, 2)
    if hole is not None: out["alpha"] = np.clip(hole, 0, 1)
    if more: out["height"] = np.repeat(h[..., None], 3, 2); out["ao"] = np.repeat(np.clip(1 - np.clip((near - h) * 1.6 + (wide - h) * 1.1, 0, .85), 0, 1)[..., None], 3, 2)
    return out
UV = "Roshift UV"
def paint(m, draw, color="#9a9a9a", color2="#4a4a4a", tile=4, deep=.04, hollow=.6, wear=.2, quality="high", turn=0, seed=1, size=None, grain=False, roblox=None, worn=None):
    """Draws a texture of your own and puts it on everything made of that material. draw(d, a, b) gives back (height, colour, roughness, metal), and if you want glow and then holes (0 is open). Each is a number or a picture from 0 to 1. a and b are color and color2. tile: studs before it repeats. deep: how deep the bumps are, in studs. hollow: how dark low places get, 1 stone, .3 plaster or leather, .1 skin or plastic. wear: dirt and rubbed tops, 0 to 1. quality "high" has bumps and shine, "basic" is one clean picture. grain: it runs along the long side of each piece. turn: degrees. size: 256, 512 or 1024 pixels. worn: what a baked edge shows, steel, raw, pale or none. Read the skill textures for what d can do."""
    if isinstance(m, str): m = bpy.data.materials.get(m) or mat(m)
    if not callable(draw): raise ValueError("paint needs a function of yours: def draw(d, a, b). There are no ready-made textures. Read the skill textures.")
    if quality not in ("high", "basic"): raise ValueError('quality has to be "high" or "basic".')
    hexed = lambda x: "#" + "".join(f"{round(_screen(v) * 255):02x}" for v in _rgb(x)); n = int(size) if size in (256, 512, 1024) else 1024 if quality == "high" else 512; lim = lambda x, lo, hi: max(lo, min(hi, float(x)))
    want = {"own": True, "color": hexed(color), "color2": hexed(color2), "quality": quality, "tile": max(.05, float(tile)), "deep": lim(deep, 0, 2), "hollow": lim(hollow, 0, 1), "wear": lim(wear, 0, 1), "turn": float(turn), "seed": int(seed), "size": n, "grain": int(bool(grain)), **({"worn": worn} if worn in ("steel", "raw", "pale", "none") else {})}
    made = _pictures(draw, want["color"], want["color2"], n, want["seed"], quality == "basic", want["tile"], want["deep"], want["wear"], want["hollow"], quality == "high"); hole = made.pop("alpha", None); extra = {k: made.pop(k) for k in ("height", "ao") if k in made}; _strip(m)
    if not m.use_nodes: m.use_nodes = True
    p, t = _principled(m), m.node_tree; maps = {}
    if not p: raise ValueError(f"{m.name} has no Principled BSDF, so a texture can't go on it. Make a new material with rs.mat.")
    def add(kind, x, y): k = t.nodes.new(kind); k.name = "Roshift"; k["roshift"] = True; k.location = (x, y); return k
    where = add("ShaderNodeUVMap", -900, 0); where.uv_map = UV
    def slot(*names): return next((p.inputs[x] for x in names if x in p.inputs), None)
    for i, (k, px) in enumerate(made.items()):
        see = hole is not None and k == "color"; im = bpy.data.images.new(f"{m.name} {k}", n, n, alpha=see); im["roshift"] = True
        if k != "color": im.colorspace_settings.name = "Non-Color"
        full = np.ones((n, n, 4), np.float32); full[..., :3] = px
        if see: im.alpha_mode = "CHANNEL_PACKED"; full[..., 3] = hole
        im.pixels.foreach_set(full.ravel()); im.update(); im.pack(); maps[k] = im.name
        pic = add("ShaderNodeTexImage", -620, 320 - i * 290); pic.image = im; t.links.new(where.outputs[0], pic.inputs[0])
        if k == "normal": bend = add("ShaderNodeNormalMap", -300, 320 - i * 290); bend.uv_map = UV; t.links.new(pic.outputs[0], bend.inputs["Color"]); t.links.new(bend.outputs[0], p.inputs["Normal"])
        else:
            to = {"color": slot("Base Color"), "rough": slot("Roughness"), "metal": slot("Metallic"), "glow": slot("Emission Strength")}[k]; t.links.new(pic.outputs[0], to)
            if k == "color": t.nodes.active = pic
            if see and slot("Alpha"): t.links.new(pic.outputs[1], slot("Alpha"))
            if k == "glow" and slot("Emission Color", "Emission"): t.links.new(next(x for x in t.nodes if x.type == "TEX_IMAGE" and x.image.name == maps["color"]).outputs[0], slot("Emission Color", "Emission"))
    if "rough" not in made: slot("Roughness").default_value = .85; slot("Metallic").default_value = 0
    c = made["color"].reshape(-1, 3).mean(0); m.diffuse_color = [*(_linear(float(x)) for x in c), 1]; m.roughness, m.metallic = .7, 0; m["roblox"] = roblox or m.get("roblox") or "SmoothPlastic"
    for k, px in extra.items(): im = bpy.data.images.new(f"{m.name} {k}", n, n, alpha=False); im["roshift"] = True; im.use_fake_user = True; im.colorspace_settings.name = "Non-Color"; f = np.ones((n, n, 4), np.float32); f[..., :3] = px; im.pixels.foreach_set(f.ravel()); im.update(); im.pack(); maps[k] = im.name
    faults = _faults(m.name, made, hole, want); _said.extend(faults); m["roshift_texture"] = json.dumps({**want, "maps": {k: x for k, x in maps.items() if k not in extra}, "extra": {k: maps[k] for k in extra}}); return m
_said = []  # what is wrong with the textures that were just drawn
def plain(m):
    """Takes the texture off a material again."""
    if isinstance(m, str): m = bpy.data.materials.get(m)
    if _conf(m): _strip(m); _principled(m).inputs["Base Color"].default_value = [*list(m.diffuse_color)[:3], 1]
    return m
def texture(m, look=None, *_, **__):
    if look is None: return plain(m)
    raise ValueError("There are no ready-made textures. Draw it yourself with rs.paint(mat, draw, color, color2, tile, deep). The skill textures shows how to think about a surface and what d can do.")
def _blur(a, k):  # soft, and it still repeats
    f = np.fft.fftfreq(len(a)); w = np.exp(-2 * (math.pi * k) ** 2 * f * f); return np.fft.irfft2(np.fft.rfft2(a) * w[:, None] * w[None, :len(a) // 2 + 1], a.shape)
def _faults(name, p, hole, conf):  # measures what an eye would notice: seams, one size of detail, plastic shine, a spot that shows when it repeats
    out = []; c = p["color"]; n = len(c); g = c @ np.array((.3, .59, .11), np.float32); high = conf["quality"] == "high"; say = lambda x: out.append(f"{name}: {x}")
    for what, a in (("colour", g), *((("bumps", p["normal"][..., 0]),) if high else ())):
        for k, way in ((1, "left and right"), (0, "top and bottom")):
            step_ = np.abs(np.diff(a, axis=k)).mean((1 - k)); edge = np.abs(np.take(a, 0, k) - np.take(a, -1, k)).mean()
            if edge > max(step_.max() * 1.6, .02) and edge > np.median(step_) * 3: say(f"a seam in the {what} between {way}. Something doesn't repeat: use d.noise and d.grain and whole numbers of lines, and % 1 instead of plain distances."); break
    bands = [float(_blur(g, a).std() if not b else (_blur(g, b) - _blur(g, a)).std()) for a, b in ((n / 10, 0), (n / 40, n / 10), (n / 160, n / 40))]; fine = float((g - _blur(g, n / 160)).std()); total = float(g.std())
    if total < .012: say("nearly one even colour. Real surfaces vary: big slow patches, middle shapes and fine grain, each in colour and shine.")
    elif fine > .8 * total and sum(bands) < .035: say("only fine grain. From a few studs away it turns into one grey. Add big soft patches (d.grain(1.7, 2)) and middle sized shapes.")
    elif fine < .1 * total and fine < .008: say("no fine detail, so it looks blurry from close. Add d.grain(.4, 60) to height, colour and roughness.")
    big = _blur(g, n / 12); z = (big - np.median(big)) / max(float(np.abs(big - np.median(big)).mean()) * 1.25, .012)
    if np.abs(z).max() > 4.5: y, x = np.unravel_index(np.abs(z).argmax(), z.shape); say(f"one {'bright' if z[y, x] > 0 else 'dark'} spot at x {x / n:.1f}, y {y / n:.1f} stands out, and you will see it again in every tile. Make it weaker, or have more of them.")
    light = float((((c + .055) / 1.055) ** 2.4).mean()); metal = p["metal"][..., 0] if "metal" in p else None; is_metal = metal is not None and metal.mean() > .5
    if light < .012: say("almost black. Nothing real is darker than coal, #201f1e. Bumps don't show on it.")
    if light > .82 and not "glow" in p: say("almost white. Fresh snow is about #ececee. It burns out in the sun.")
    if is_metal and light < .15: say("bare metal is bright, #a0a0a0 and up. Dark metal looks like plastic. Make dark places rough and not metal: dirt, rust, paint.")
    if high:
        r = p["rough"][..., 0]
        if r.std() < .016: say("the shine is the same everywhere, so it looks like plastic. Vary the roughness: smoother where it gets touched, rougher in hollows and where dirt is.")
        tilt = float(np.degrees(np.arccos(np.clip(p["normal"][..., 2] * 2 - 1, -1, 1))).mean())
        if tilt < 1.2 and conf["deep"] > 0: say(f"the bumps are hardly there ({tilt:.1f} degrees). Raise deep, or give the height more contrast.")
        if tilt > 32: say(f"the bumps are so steep ({tilt:.0f} degrees) that it flickers. Lower deep, or make the height softer.")
        if metal is not None and ((metal > .25) & (metal < .75)).mean() > .3: say("much of it is half metal. Something is metal or it isn't: 0 or 1, and only narrow edges between.")
    if not is_metal and total > .03 and float((c / np.maximum(c.sum(-1, keepdims=True), .03)).std((0, 1)).max()) < .004: say("only lighter and darker, never another hue. Use d.ramp with 3 to 5 colours: shadows a bit colder or redder, tops warmer or greyer.")
    return out
def _lit(p, n):  # a flat piece of it in the sun, seen from straight above
    c = p["color"] ** 2.2; N = p["normal"] * 2 - 1 if "normal" in p else np.dstack([np.zeros(c.shape[:2])] * 2 + [np.ones(c.shape[:2])]); N = N / np.linalg.norm(N, axis=-1, keepdims=True); ro = p["rough"][..., :1] if "rough" in p else np.full((*c.shape[:2], 1), .85); me = p["metal"][..., :1] if "metal" in p else ro * 0; h, w = c.shape[:2]; yy, xx = np.mgrid[0:h, 0:w] / h; F0 = .04 * (1 - me) + c * me; out = c * (1 - me * .6) * .22 * (N[..., 1:2] * .35 + .8)
    for L, k in (((-.55, .55, .62), 2.6), ((.7, -.2, .5), .7)):
        L = np.array(L) / np.linalg.norm(L); H = np.dstack([L[0] + (xx - .5) * .5, L[1] + (yy - .5) * .5, np.full((h, w), L[2] + 1)]); H /= np.linalg.norm(H, axis=-1, keepdims=True); a2 = np.maximum(ro, .06) ** 4; nh = np.clip((N * H).sum(-1, keepdims=True), 0, 1); D = a2 / (np.pi * (nh * nh * (a2 - 1) + 1) ** 2); out = out + k * np.clip(N @ L, 0, 1)[..., None] * (c * (1 - me) * .5 + np.minimum(D, 8) * F0 * .25)
    r = 2 * N[..., 2:3] * N - np.array((0, 0, 1.)); out = out + F0 * np.clip(.45 + .6 * r[..., 1:2] + .3 * r[..., :1], .05, 1.2) * (1 - ro * .5) * .7
    if "glow" in p: out = out + p["glow"] * c * 2
    return np.clip(out, 0, 1) ** (1 / 2.2)
def _less(a, k): return a[:a.shape[0] // k * k, :a.shape[1] // k * k].reshape(a.shape[0] // k, k, a.shape[1] // k, k, -1).mean((1, 3))
def closeup(names):  # each texture in the sun: one tile, how it repeats, and its single pictures
    rows = []; s = 480
    for name in names[:4]:
        m = bpy.data.materials.get(name)
        if not m or not _maps(m): raise ValueError(f"{name} has no texture. These do: {', '.join(x.name for x in bpy.data.materials if _conf(x)) or 'none yet'}.")
        p = {}
        for k, im in {**_maps(m), **{k: bpy.data.images[x] for k, x in (_conf(m) or {}).get("extra", {}).items() if x in bpy.data.images}}.items(): px = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(px); p[k] = px.reshape(im.size[1], im.size[0], 4)[..., :3]
        lit = _lit(p, 0); n = len(lit); fit = lambda a, w: a[(np.arange(w) * len(a) / w).astype(int)][:, (np.arange(w) * len(a) / w).astype(int)] if len(a) < w * 2 else fit(_less(a, 2), w); four = np.tile(fit(lit, s // 3), (3, 3, 1)); q = s // 2; flat = lambda k, d: fit(p[k], q) if k in p else np.full((q, q, 3), d, np.float32)
        rows.append(np.hstack((fit(lit, s), np.ones((s, 6, 3)), four, np.ones((s, 6, 3)), np.vstack((np.hstack((flat("rough", .85), flat("height", .5))), np.hstack((fit(p["color"], q), flat("normal", .5))))))))
    return np.vstack([x for r in rows[::-1] for x in (r, np.ones((6, rows[0].shape[1], 3)))][:-1])
def _conf(m):
    try: return json.loads(m["roshift_texture"]) if m and "roshift_texture" in m else None
    except Exception: return None
def _strip(m):  # takes our own texture off again
    old = _conf(m)
    if m.use_nodes and m.node_tree:
        for x in [x for x in m.node_tree.nodes if x.get("roshift")]: m.node_tree.nodes.remove(x)
    if old:
        del m["roshift_texture"]
        for x in [*old.get("maps", {}).values(), *old.get("extra", {}).values()]:
            im = bpy.data.images.get(x)
            if im and im.get("roshift") and im.users <= int(im.use_fake_user): bpy.data.images.remove(im)
def _maps(m):  # the pictures on a material, ours or the person's own
    c = _conf(m)
    if c: return {k: bpy.data.images[x] for k, x in c["maps"].items() if x in bpy.data.images}
    p, out = _principled(m), {}
    def behind(*names):
        s = next((p.inputs[x] for x in names if x in p.inputs and p.inputs[x].is_linked), None); n = s and s.links[0].from_node
        if n and n.type == "NORMAL_MAP": n = n.inputs["Color"].is_linked and n.inputs["Color"].links[0].from_node
        return n.image if n and n.type == "TEX_IMAGE" and n.image and n.image.size[0] and n.image.source != "TILED" else None
    if p:
        for k, names in (("color", ["Base Color"]), ("normal", ["Normal"]), ("rough", ["Roughness"]), ("metal", ["Metallic"])):
            x = behind(*names)
            if x: out[k] = x
    return out if "color" in out else {}
def _see(m):  # does its picture have holes in it?
    p = _principled(m); return bool(p and p.inputs["Alpha"].is_linked)
def _axis(o):  # the long side of a piece, for wood and brushed metal
    s = sorted(((o.dimensions[i], i) for i in range(3)), reverse=True); return np.array(o.matrix_world.col[s[0][1]][:3], np.float64) if s[0][0] > s[1][0] * 1.25 else None
def _wrap(p, conf, name, long):  # where every corner of every triangle lies on the picture. p: triangles, their 3 corners, x y z
    e = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); area = np.linalg.norm(e, axis=1); n = e / np.maximum(area, 1e-12)[:, None]; grain = _grain(conf); tile = conf["tile"]; total = max(area.sum(), 1e-9); out = np.zeros((len(p), 3, 2)); done = np.zeros(len(p), bool)
    long = long / max(np.linalg.norm(long), 1e-9) if long is not None and grain else None; mid = (p.reshape(-1, 3).min(0) + p.reshape(-1, 3).max(0)) / 2
    keys, which = np.unique(np.round(n * 12), axis=0, return_inverse=True); which = which.reshape(-1); share = np.bincount(which, area) / total
    def round_(a):  # is it turned around this line, like a pillar or a barrel?
        along = n @ a; side = np.abs(along) < .92; k = area[side].sum()
        if k < total * .3: return None
        c = p[side].mean(1) - mid; c -= (c @ a)[:, None] * a; r = np.linalg.norm(c, axis=1); f = n[side] - along[side, None] * a; f /= np.maximum(np.linalg.norm(f, axis=1), 1e-9)[:, None]; fit = np.abs((c / np.maximum(r, 1e-9)[:, None] * f).sum(1)); s = np.bincount(which[side], area[side]) / k
        if (area[side] * (fit > .955)).sum() < k * .93 or (s ** 2).sum() > .13: return None
        return side, r, area[side] * fit
    tries = [a for a in ([long] if long is not None else [])] + [np.array(a, float) for a in ((0, 0, 1), (1, 0, 0), (0, 1, 0))]
    if long is None and conf.get("_long") is not None: tries.insert(0, conf["_long"] / np.linalg.norm(conf["_long"]))
    for a in tries:
        got = round_(a)
        if not got: continue
        side, r, w = got; u0 = np.cross(a, (0, 0, 1) if abs(a[2]) < .9 else (0, 1, 0)); u0 /= np.linalg.norm(u0); v0 = np.cross(a, u0); q = p[side] - mid; x, y, z = q @ u0, q @ v0, q @ a; m = q.mean(1); mt = np.arctan2(m @ v0, m @ u0); far = np.hypot(x, y); t = np.arctan2(y, x) - mt[:, None]; t = (t + math.pi) % math.tau - math.pi; t = np.where(far < 1e-4, 0, t) + mt[:, None]; wide = (r * area[side]).sum() / max(area[side].sum(), 1e-9) * math.tau / tile; wide = round(wide) if wide > .75 else wide
        h, f = z.ravel(), far.ravel(); o = np.argsort(h, kind="stable"); hs = np.unique(np.round(h[o], 3)); fs = np.array([f[(np.abs(h - k) < 2e-3)].max() for k in hs]) if len(hs) < 200 else np.interp(hs, h[o], f[o]); run_ = np.concatenate(([0], np.cumsum(np.hypot(np.diff(hs), np.diff(fs))))); s = np.interp(z, hs, run_) / tile; turn = t / math.tau * wide
        out[side] = np.stack((s, -turn), -1) if grain else np.stack((turn, s), -1); done |= side; break
    if not done.all():
        rest = ~done; flat = share > .06; big = share[flat].sum() > .5; ways = np.stack([n[which == i].mean(0) for i in np.flatnonzero(flat)]) if big and flat.any() else np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float); ways /= np.linalg.norm(ways, axis=1)[:, None]; dot = n[rest] @ ways.T
        if big: ways = np.vstack((ways, [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)])); more = n[rest] @ ways.T; pick = np.where(dot.max(1) > .6, dot.argmax(1), more.argmax(1))
        else: pick = dot.argmax(1)
        us, vs = [], []
        for w in ways:
            if long is not None and abs(long @ w) < .85: u = long - w * (long @ w)
            elif abs(w[2]) < .985: u = np.cross((0, 0, 1), w)
            else: u = np.array((1., 0, 0)) - w * w[0]
            u /= np.linalg.norm(u); v = np.cross(w, u)
            if v[2] < -1e-3 or (abs(v[2]) <= 1e-3 and u.sum() < 0): u, v = -u, -v
            us.append(u); vs.append(v)
        us, vs = np.array(us)[pick], np.array(vs)[pick]; q = p[rest]; out[rest] = np.stack((np.einsum("tcx,tx->tc", q, us), np.einsum("tcx,tx->tc", q, vs)), -1) / tile
    if conf.get("turn"): k = math.radians(conf["turn"]); c, s = math.cos(k), math.sin(k); out = np.stack((out[..., 0] * c - out[..., 1] * s, out[..., 0] * s + out[..., 1] * c), -1)
    if grain: h = zlib.crc32(name.encode()); out += ((h & 255) / 255, (h >> 8 & 255) / 255)  # so two boards never look the same
    return out - np.floor(out.reshape(-1, 2).min(0))
def _lay(me, m, mats, name, long, all_=False):  # writes it into a mesh, so Blender shows the same as Roblox will
    confs = [_conf(x) for x in mats]
    if not any(confs) or not len(me.polygons): return False
    me.calc_loop_triangles(); t, l = len(me.loop_triangles), len(me.loops)
    def get(items, k, size, kind): a = np.empty(size, kind); items.foreach_get(k, a); return a
    v = get(me.vertices, "co", len(me.vertices) * 3, np.float32).reshape(-1, 3).astype(np.float64); r = np.array(m, np.float64); v = v @ r[:3, :3].T + r[:3, 3]; corner = get(me.loop_triangles, "loops", t * 3, np.int32).reshape(-1, 3); at = get(me.loops, "vertex_index", l, np.int32); slot = get(me.loop_triangles, "material_index", t, np.int32)
    if np.linalg.det(r[:3, :3]) < 0: corner = corner[:, ::-1]
    had = me.uv_layers.get(UV); layer = had or me.uv_layers.new(name=UV, do_init=False)
    if not layer: return False
    uv = np.zeros((l, 2), np.float32); own = next((x for x in me.uv_layers if x.name != UV), None)
    if own: own.data.foreach_get("uv", uv.reshape(-1))
    for i, c in enumerate(confs):
        pick = slot == i if len(confs) > 1 else np.ones(t, bool)
        if c and pick.any(): uv[corner[pick].ravel()] = _wrap(v[at[corner[pick]]], {**c, "_long": long}, name, long).reshape(-1, 2)
    layer.data.foreach_set("uv", uv.ravel())
    if not own or all_: me.uv_layers.active = layer
    return True
def _dress():  # the pieces in your Blender window
    seen = set()
    if not any("roshift_texture" in x for x in bpy.data.materials): return
    for o in [o for c in bpy.data.collections if c.get("roshift") for o in c.all_objects]:
        if o.type == "MESH" and o.data.as_pointer() not in seen and any(_conf(s.material) for s in o.material_slots): seen.add(o.data.as_pointer()); _lay(o.data, o.matrix_world, [s.material for s in o.material_slots], o.name, _axis(o))
def _png(im, most=1024):  # a picture as a PNG file, small enough for Roblox
    w, h = im.size; px = np.empty(w * h * im.channels, np.float32); im.pixels.foreach_get(px); px = px.reshape(h, w, im.channels)
    if im.channels < 3: px = np.repeat(px[..., :1], 3, 2)
    px = px[..., :4 if im.channels == 4 and px[..., 3:].min() < .99 else 3]
    if im.is_float and im.colorspace_settings.name != "Non-Color": k = np.clip(px[..., :3], 0, 1); px[..., :3] = np.where(k <= .0031308, k * 12.92, 1.055 * k ** (1 / 2.4) - .055)
    k = math.ceil(max(w, h) / most)
    if k > 1: h, w = h // k, w // k; px = px[:h * k, :w * k].reshape(h, k, w, k, -1).mean((1, 3))
    d = np.clip(px[::-1] * 255 + .5, 0, 255).astype(np.uint8); d = np.ascontiguousarray(d); row = d.reshape(h, -1); up = np.vstack((row[:1], row[1:] - row[:-1])); raw = np.empty((h, row.shape[1] + 1), np.uint8); raw[:, 0] = 2; raw[0, 0] = 0; raw[:, 1:] = up
    part_ = lambda k, x: struct.pack(">I", len(x)) + k + x + struct.pack(">I", zlib.crc32(k + x)); return base64.b64encode(b"\x89PNG\r\n\x1a\n" + part_(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6 if d.shape[2] == 4 else 2, 0, 0, 0)) + part_(b"IDAT", zlib.compress(raw.tobytes(), 4)) + part_(b"IEND", b"")).decode()
def maps(args):  # the pictures of one material, for Roblox
    m = bpy.data.materials.get(args["material"])
    if not m: raise ValueError(f"There is no material called {args['material']} in Blender.")
    found = _maps(m); c = _conf(m) or {}
    if not found: raise ValueError(f"{m.name} has no texture yet. Use texture_blender first.")
    return {"material": m.name, "maps": {k: _png(x) for k, x in found.items()}, "alpha": _see(m), "tile": c.get("tile"), "roblox": m.get("roblox") or _read(m)["material"], "color": _read(m)["color"]}
def _drawer(code, arg):  # the function in a piece of code
    tree = ast.parse(code, "<Roshift>"); guard(tree); names = [n.name for n in tree.body if isinstance(n, ast.FunctionDef)]
    if not names: raise ValueError(f"The code needs a function: def draw({arg}).")
    space = _fresh(); exec(compile(tree, "<Roshift>", "exec"), space); return space["draw" if "draw" in names else names[-1]]
def _where(e, code):  # the line that went wrong
    line = next((f.lineno for f in reversed(traceback.extract_tb(e.__traceback__)) if f.filename == "<Roshift>"), None); lines = code.split("\n"); return f"{type(e).__name__}: {e}" + (f"\nLine {line}: {lines[line - 1].strip()}" if line and line <= len(lines) else "")
def textures(args):  # the tool texture_blender
    done, bad = {}, {}; _said.clear()
    for x in args["items"]:
        name = x.pop("material"); m = bpy.data.materials.get(name); code = x.pop("code", None); off = x.pop("plain", False)
        if not m: raise ValueError(f"There is no material called {name}. These are in the model: {', '.join(info().get('materials', [])) or 'none yet'}.")
        if off: plain(m); done[name] = "plain again"; continue
        if not code: bad[name] = "It needs code with def draw(d, a, b). There are no ready-made textures: read the skill textures."; continue
        try: paint(m, _drawer(code, "d, a, b"), **{k: v for k, v in x.items() if v is not None}); c = _conf(m); done[name] = {k: c[k] for k in ("quality", "tile", "deep", "size")}
        except Exception as e: bad[name] = _where(e, code)
    if bad and not done: raise Blocked("\n".join(f"{k}: {v}" for k, v in bad.items()))
    _dress()
    with contextlib.suppress(Exception), _stage(): bpy.ops.ed.undo_push(message="Roshift")
    with contextlib.suppress(Exception): _show()
    drawn = [k for k, v in done.items() if v != "plain again"]; return {"textured": done, **({"failed": bad} if bad else {}), **({"fix": _said[:10]} if _said else {}), "still_plain": [x for x in info().get("materials", []) if not _maps(bpy.data.materials[x])], **({"png": _sheet_of(closeup(drawn))} if drawn else {})}
def _sheet_of(px):  # rows from the bottom up -> a PNG as text
    h, w = px.shape[:2]; im = bpy.data.images.new("Roshift Sheet", w, h); f = np.ones((h, w, 4), np.float32); f[..., :3] = px; im.pixels.foreach_set(f.ravel()); out = _png(im, 4096); bpy.data.images.remove(im); return out


HELP = [start, mat, paint, plain, sweep, warp, scatter, box, cyl, lathe, ball, tube, plate, loft, fuse, retopo, arms, bolt, rail, cut, copy, mirror, row, ring, rough, part, pivot, point, move, light]
rs = types.SimpleNamespace(**{f.__name__: f for f in HELP}, smooth=_smooth, texture=texture, info=lambda: info())


# ---------------------------------------------------------------- what is in the model
def pieces(names=None):
    if names:
        out = []
        for n in names:
            c, o = bpy.data.collections.get(n), bpy.data.objects.get(n)
            if not c and not o: raise ValueError(f"There is nothing called {n} in Blender.")
            out += list(c.all_objects) if c else [o, *o.children_recursive]
        found = list(dict.fromkeys(out))
    else:
        c = bpy.data.collections.get(_now["name"]) or next((c for c in reversed(bpy.data.collections[:]) if c.get("roshift") and c.all_objects), None)
        found = list(c.all_objects) if c else [o for o in bpy.context.scene.objects if not o.hide_get()]
    found = [o for o in found if o.type in ("MESH", "CURVE", "SURFACE", "FONT", "META") and not o.hide_render]
    if not found: raise ValueError("There is no model yet. Build one first with run_blender.")
    return found
def _bounds(o, dg):
    e = o.evaluated_get(dg); p = [e.matrix_world @ Vector(x) for x in e.bound_box]
    return [min(q[i] for q in p) for i in range(3)], [max(q[i] for q in p) for i in range(3)]
def _count(o, dg):
    e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); n = len(me.loop_triangles); e.to_mesh_clear(); return n
def info(names=None):
    found = pieces(names); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); b = {o.name: _bounds(o, dg) for o in found}
    low, high = [min(x[0][i] for x in b.values()) for i in range(3)], [max(x[1][i] for x in b.values()) for i in range(3)]
    count = {o.name: _count(o, dg) for o in found}; mats = sorted({s.material.name for o in found for s in o.material_slots if s.material})
    out = {"model": _now["name"], "pieces": len(found), "triangles": sum(count.values()), "size": [round(high[i] - low[i], 2) for i in range(3)], "lowest_point": round(low[2], 2), "materials": mats}
    out["objects"] = [{"name": o.name, "at": [round((b[o.name][0][i] + b[o.name][1][i]) / 2, 2) for i in range(3)], "size": [round(b[o.name][1][i] - b[o.name][0][i], 2) for i in range(3)]} for o in found[:60]]
    gap, left = .03 + max(out["size"]) * .004, set(b); notes = []  # which pieces hang together
    groups = []
    while left:
        todo, group = [left.pop()], set()
        while todo:
            x = todo.pop(); group.add(x); lo, hi = b[x]
            for y in [y for y in left if all(b[y][0][i] <= hi[i] + gap and b[y][1][i] >= lo[i] - gap for i in range(3))]: left.discard(y); todo.append(y)
        groups.append(group)
    if len(groups) > 1:
        groups.sort(key=lambda g: -sum(count[x] for x in g)); loose = [x for g in groups[1:] for x in g]
        notes.append(f"These pieces don't touch the rest, so they float: {', '.join(sorted(loose)[:12])}. Fine only if you meant that.")
    if len(mats) < 3 and len(found) > 3 and not any(m.startswith(f"{_now['name']} Skin") for m in mats): notes.append("It has fewer than 3 materials, so it can look plain. Give trim, metal and dark parts their own.")
    bare = [o.name for o in found if not any(s.material for s in o.material_slots)]
    if bare: notes.append(f"No material yet: {', '.join(bare[:10])}.")
    if out["triangles"] > 60000: notes.append("That is a lot of triangles for a game. Use fewer sides, bevel segments or detail.")
    if notes: out["notes"] = notes
    return out


# ---------------------------------------------------------------- baking: all pieces share one drawn skin, with worn edges, dirt in the corners and shade where things touch
ATLAS = "Roshift Atlas"
WEAR = [("none", "Glass Neon ForceField"), ("steel", "Metal DiamondPlate CorrodedMetal Foil"), ("raw", "Wood WoodPlanks"), ("pale", "")]  # what shows when an edge is worn off
def _source(name): return next((c for c in bpy.data.collections if c.get("roshift_source") == name), None)
def _forget(name):  # the pieces from before the last bake
    c = _source(name)
    if c:
        for o in list(c.all_objects): bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.collections.remove(c)
def _unbake(name):  # the single pieces again, as they were before baking
    c, home = _source(name), bpy.data.collections.get(name)
    if not c: return False
    for o in list(home.all_objects) if home else []:
        if o.get("roshift_baked"): bpy.data.objects.remove(o, do_unlink=True)
    _now["name"] = name; home = _home()
    for o in list(c.objects): c.objects.unlink(o); home.objects.link(o)
    bpy.data.collections.remove(c)
    for m in [m for m in bpy.data.materials if m.get("roshift_baked") and not m.users]: _unskin(m)
    return True
def _unskin(m):
    for x in json.loads(m["roshift_baked"]).values():
        im = bpy.data.images.get(x)
        if im: bpy.data.images.remove(im)
    bpy.data.materials.remove(m)
def _buried(me, piece_of):  # faces nobody can ever see, because they are inside another piece. They only cost triangles and room on the picture
    from mathutils.bvhtree import BVHTree
    v = [x.co for x in me.vertices]; polys = [list(f.vertices) for f in me.polygons]; out = np.zeros(len(polys), bool); rays = [Vector(r).normalized() for r in ((0, 0, 1), (.8, 0, .6), (-.8, 0, .6), (0, .8, .6), (0, -.8, .6), (.7, .7, .15), (-.7, -.7, .15), (.7, -.7, .15), (-.7, .7, .15))]
    for g in np.unique(piece_of):
        mine = np.flatnonzero(piece_of == g); tree = BVHTree.FromPolygons(v, [polys[i] for i in mine])
        for i in mine:
            f = me.polygons[int(i)]; n = f.normal
            if n.length < .5: out[i] = True; continue
            q = n.to_track_quat("Z", "Y"); spots = [f.center] + [f.center.lerp(v[k], .9) for k in f.vertices]; seen = False
            for p in spots:
                for r in rays:
                    d = q @ r; hit = tree.ray_cast(p + n * 2e-4, d)
                    if hit[0] is None or hit[1].dot(d) < 0: seen = True; break
                if seen: break
            out[i] = not seen
    return out
def _plug(nt, kind, **set_):
    n = nt.nodes.new(kind)
    for k, v in set_.items(): setattr(n, k, v)
    return n
def _bakers(mats):  # a copy of each material that can show one thing at a time as light
    out = []
    for m in mats:
        c = m.copy() if m else bpy.data.materials.new("Roshift Bake"); c.name = "Roshift Bake"
        if not c.use_nodes: c.use_nodes = True
        out.append(c)
    return out
def _bake(ob, mats, size, how, im, samples=1, margin=6):  # how(nodes, principled, material, number) -> what has to be drawn
    scene = bpy.context.scene; made = _bakers(mats); target = []
    try:
        for i, c in enumerate(made):
            nt = c.node_tree; p = _principled(c)
            if not p: nt.nodes.clear(); p = _plug(nt, "ShaderNodeBsdfPrincipled")
            got = how(nt, p, mats[i], i); out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None) or _plug(nt, "ShaderNodeOutputMaterial")
            if got is not None: e = _plug(nt, "ShaderNodeEmission"); nt.links.new(got, e.inputs[0]) if hasattr(got, "is_linked") else setattr(e.inputs[0], "default_value", list(got)); nt.links.new(e.outputs[0], out.inputs[0])
            else: nt.links.new(p.outputs[0], out.inputs[0])
            t = _plug(nt, "ShaderNodeTexImage"); t.image = im; nt.nodes.active = t; ob.material_slots[i].material = c
        scene.cycles.samples = samples; bpy.ops.object.bake(type="EMIT" if got is not None else "NORMAL", margin=margin, use_clear=True)
        px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); return px.reshape(size, size, 4)[..., :3].copy()
    finally:
        for i, m in enumerate(mats): ob.material_slots[i].material = m
        for c in made: bpy.data.materials.remove(c)
def _big(a, n):  # makes a small picture bigger, softly
    m = a.shape[0]
    if m == n: return a
    x = np.clip((np.arange(n) + .5) * m / n - .5, 0, m - 1); i = np.floor(x).astype(int); j = np.minimum(i + 1, m - 1); f = (x - i).astype(np.float32); f = f.reshape(-1, *[1] * (a.ndim - 1)); a = a[i] * (1 - f) + a[j] * f; f = f.reshape(1, -1, *[1] * (a.ndim - 2)); return a[:, i] * (1 - f) + a[:, j] * f
def _skin(name, maps, rough=.5):  # a normal material out of finished pictures
    m = bpy.data.materials.new(name); m.use_nodes = True; nt, p = m.node_tree, _principled(m); uv = _plug(nt, "ShaderNodeUVMap", uv_map=ATLAS); names = {}
    for i, (k, px) in enumerate(maps.items()):
        n = px.shape[0]; im = bpy.data.images.new(f"{name} {k}", n, n, alpha=False); im["roshift"] = True
        if k != "color": im.colorspace_settings.name = "Non-Color"
        full = np.ones((n, n, 4), np.float32); full[..., :3] = np.clip(px if px.ndim == 3 else np.repeat(px[..., None], 3, 2), 0, 1); im.pixels.foreach_set(full.ravel()); im.update(); im.pack(); names[k] = im.name
        if k not in ("color", "normal", "rough", "metal"): im.use_fake_user = True; continue
        t = _plug(nt, "ShaderNodeTexImage", image=im, location=(-620, 320 - i * 290)); nt.links.new(uv.outputs[0], t.inputs[0])
        if k == "normal": b = _plug(nt, "ShaderNodeNormalMap", uv_map=ATLAS); nt.links.new(t.outputs[0], b.inputs["Color"]); nt.links.new(b.outputs[0], p.inputs["Normal"])
        else: nt.links.new(t.outputs[0], p.inputs[{"color": "Base Color", "rough": "Roughness", "metal": "Metallic"}[k]])
        if k == "color": nt.nodes.active = t
    c = maps["color"].reshape(-1, 3); c = c[c.sum(1) > 0].mean(0); m.diffuse_color = [*(_linear(float(x)) for x in c), 1]; m.roughness = rough; m["roshift_baked"] = json.dumps(names); return m
def _pack(me, margin):  # islands go into each other's gaps where Blender can do that. Its exact way takes very long with many of them
    from bpy_extras.mesh_utils import mesh_linked_uv_islands
    many = len(mesh_linked_uv_islands(me)) > 90; return ({"rotate_method": "CARDINAL", "shape_method": "AABB" if many else "CONCAVE"}, {"shape_method": "AABB"}, {})
def _sheets(ob, size):  # shares the islands out over 4 pictures, each one a quarter of the big one, because Roblox takes 1024 by 1024. Gives back the quarter of every face
    from bpy_extras.mesh_utils import mesh_linked_uv_islands
    me = ob.data; isles = mesh_linked_uv_islands(me); area = np.empty(len(me.polygons), np.float32); me.polygons.foreach_get("area", area); which = np.zeros(len(me.polygons), np.int32)
    if len(isles) < 4: return None
    full = [0.0] * 4; lay = me.uv_layers[ATLAS].data
    for i in sorted(isles, key=lambda i: -float(area[i].sum())): k = full.index(min(full)); which[i] = k; full[k] += float(area[i].sum())
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_mode(type="FACE"); bpy.ops.object.mode_set(mode="OBJECT")
    for k in range(4):
        for group in (me.vertices, me.edges): group.foreach_set("select", np.zeros(len(group), bool))
        me.polygons.foreach_set("select", which == k)
        ways = _pack(me, 8 / size); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.uv.select_all(action="SELECT")
        for more in ways:
            with contextlib.suppress(Exception): bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=8 / size, **more); break
        bpy.ops.object.mode_set(mode="OBJECT")
    lay = me.uv_layers[ATLAS].data; uv = np.empty(len(me.loops) * 2, np.float32); lay.foreach_get("uv", uv); uv = uv.reshape(-1, 2); start, total = (np.empty(len(me.polygons), np.int32) for _ in (0, 1)); me.polygons.foreach_get("loop_start", start); me.polygons.foreach_get("loop_total", total); mine = np.repeat(which, total); uv = np.clip(uv, 0, 1) * .5 + np.stack((mine % 2, mine // 2), -1) * .5; lay.foreach_set("uv", uv.astype(np.float32).ravel()); return which
def _unwrap(ob, size):  # every face gets its own place on the picture
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; layer = ob.data.uv_layers.new(name=ATLAS, do_init=False); ob.data.uv_layers.active = layer; layer.active_render = True
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=3 / size, area_weight=.4, correct_aspect=False)
    with contextlib.suppress(Exception): bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT"); ways = _pack(ob.data, 3 / size) if size < 2048 else (); bpy.ops.object.mode_set(mode="EDIT")
    for more in ways:
        with contextlib.suppress(Exception): bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=3 / size, **more); break
    bpy.ops.object.mode_set(mode="OBJECT")
def _hash3(i, j, k, seed): x = (i.astype(np.uint32) * np.uint32(374761393)) ^ (j.astype(np.uint32) * np.uint32(668265263)) ^ (k.astype(np.uint32) * np.uint32(2147483647 - 1288)) ^ np.uint32(seed * 1274126177 & 0xffffffff); x = (x ^ (x >> np.uint32(13))) * np.uint32(1274126177); x = (x ^ (x >> np.uint32(16))) * np.uint32(2246822519); return ((x ^ (x >> np.uint32(13))) >> np.uint32(8)).astype(np.float32) / 16777216
class _Model:  # the whole surface of a model, every dot of its picture at once. x, y, z are studs, as in Blender
    def __init__(s, pos, nor, edge, hollow, color, rough, metal, which, names, seed=1):
        s.x, s.y, s.z = pos.T; s.nx, s.ny, s.nz = nor.T; s.edge, s.inside, s.color, s.rough, s.metal = edge, hollow, color, rough, metal; s._w, s._names, s._seed = which, names, seed; s.low, s.top = pos.min(0), pos.max(0); s.up = (s.z - s.low[2]) / max(float(s.top[2] - s.low[2]), 1e-5); s.one = np.ones(len(pos), np.float32); s._n = 0
    def on(s, *names):  # 1 where it is made of these materials
        for n in names:
            if n not in s._names: raise ValueError(f"No material called {n} in this model. There are: {', '.join(x for x in s._names if x)}.")
        return np.isin(s._w, [s._names.index(n) for n in names]).astype(np.float32)
    def noise(s, size, detail=4, keep=.5, long=(1, 1, 1)):  # clouds from 0 to 1. size: studs of the big lumps. long: pulls them along x, y or z
        s._n += 1; out, k, at = 0, 1, [a / size / l for a, l in zip((s.x, s.y, s.z), long)]
        for o in range(detail):
            i, j, l = (np.floor(a * 2 ** o + 9.7 * s._n) for a in at); u, v, w = (a * 2 ** o + 9.7 * s._n - b for a, b in zip(at, (i, j, l))); u, v, w = (t * t * (3 - 2 * t) for t in (u, v, w)); i, j, l = (b.astype(np.int64) for b in (i, j, l)); q = lambda a, b, c: _hash3(i + a, j + b, l + c, s._seed * 131 + s._n * 17 + o); mixed = lambda a, b, t: a + (b - a) * t
            out = out + k * mixed(mixed(mixed(q(0, 0, 0), q(1, 0, 0), u), mixed(q(0, 1, 0), q(1, 1, 0), u), v), mixed(mixed(q(0, 0, 1), q(1, 0, 1), u), mixed(q(0, 1, 1), q(1, 1, 1), u), v), w); k *= keep
        low, high = np.percentile(out[::7], (1, 99)); return np.clip((out - low) / max(high - low, 1e-6), 0, 1).astype(np.float32)
    def spots(s, size, at=None):  # round cells in space: how far to the nearest middle, how far to the line between two, and a number for each cell
        s._n += 1; x, y, z = at or (s.x, s.y, s.z); x, y, z = x / size, y / size, z / size; i, j, l = (np.floor(a).astype(np.int64) for a in (x, y, z)); near, second, who = s.one * 9, s.one * 9, s.one * 0
        for a, b, c in itertools.product((-1, 0, 1), repeat=3): h = [_hash3(i + a, j + b, l + c, s._seed * 31 + s._n * 7 + t) for t in range(4)]; d = np.sqrt((i + a + h[0] - x) ** 2 + (j + b + h[1] - y) ** 2 + (l + c + h[2] - z) ** 2); near_ = d < near; second = np.where(near_, near, np.minimum(second, d)); who = np.where(near_, h[3], who); near = np.where(near_, d, near)
        return near, second - near, who
    def dot(s, at, r, soft=.02): return _step(r + soft, r - soft, np.sqrt((s.x - at[0]) ** 2 + (s.y - at[1]) ** 2 + (s.z - at[2]) ** 2))  # a ball in space. 1 inside
    def line(s, a, b, width, soft=.02): a, b = np.array(a, np.float32), np.array(b, np.float32); d = b - a; p = np.stack((s.x, s.y, s.z), -1) - a; t = np.clip(p @ d / max(float(d @ d), 1e-9), 0, 1); return _step(width / 2 + soft, width / 2 - soft, np.linalg.norm(p - t[:, None] * d, axis=1))  # a stripe from a to b
    def band(s, v, a, b, soft=.02): return _step(a - soft, a + soft, v) * _step(b + soft, b - soft, v)  # 1 where v lies between a and b, like m.band(m.z, 1, 1.3)
    def side(s, way, sharp=.5): w = np.array({"front": (0, -1, 0), "back": (0, 1, 0), "left": (-1, 0, 0), "right": (1, 0, 0), "up": (0, 0, 1), "down": (0, 0, -1)}[way] if isinstance(way, str) else way, np.float32); return _step(sharp - .15, sharp + .15, np.stack((s.nx, s.ny, s.nz), -1) @ (w / np.linalg.norm(w)))  # 1 where it looks that way
    def text(s, words, at, height, way="front"):  # letters on one side of it, with their middle at that place
        u, v = {"front": (s.x - at[0], s.z - at[2]), "back": (at[0] - s.x, s.z - at[2]), "right": (s.y - at[1], s.z - at[2]), "left": (at[1] - s.y, s.z - at[2]), "up": (s.x - at[0], s.y - at[1]), "down": (s.x - at[0], at[1] - s.y)}[way]; return _written(words, u / height, v / height) * s.side(way, .3)
    def rgb(s, c): return np.array([_screen(v) for v in _rgb(c)], np.float32)[None]
    def _c(s, c): return np.broadcast_to((s.rgb(c) if isinstance(c, str) else np.asarray(c, np.float32)).astype(np.float32), (len(s.x), 3))
    def mix(s, a, b, t): a, b = (s._c(v) if isinstance(v, str) or np.ndim(v) == 2 else v for v in (a, b)); t = np.asarray(t, np.float32); return a + (b - a) * (t[:, None] if np.ndim(t) and np.ndim(a) == 2 else t)
    def shade(s, c, k): return np.clip(s._c(c) * (k[:, None] if np.ndim(k) else k), 0, 1)
    def tone(s, c, sat=1.0, light=1.0): return _tone(s._c(c), sat, light)
    def ramp(s, t, *colors): c = np.concatenate([s.rgb(x) if isinstance(x, str) else np.asarray(x, np.float32).reshape(1, 3) for x in colors]); p = np.clip(np.broadcast_to(t, s.x.shape), 0, 1) * (len(c) - 1); i = np.minimum(p.astype(np.int32), len(c) - 2); f = (p - i)[:, None]; f = f * f * (3 - 2 * f); return c[i] * (1 - f) + c[i + 1] * f
    step, where, low, high = (staticmethod(f) for f in (_step, np.where, np.minimum, np.maximum)); sin, cos, abs, floor, atan = (staticmethod(f) for f in (np.sin, np.cos, np.abs, np.floor, np.arctan2)); sqrt = staticmethod(lambda x: np.sqrt(np.maximum(x, 0)))
def _paint_on(draw, pos, nor, shp, col, rough, metal, which, names, seed, pic_n):  # the AI's own paint on the finished model. Gives back colour, roughness, metal and a bump picture
    on = which >= 0; m = _Model(pos[on], nor[on], np.clip(shp[..., 1][on], 0, 1), np.clip(1 - shp[..., 0][on], 0, 1), col[on], rough[on], metal[on], which[on], names, seed); got = draw(m); got = got if isinstance(got, tuple) else (got,); n = int(on.sum())
    if not 1 <= len(got) <= 4: raise ValueError("draw has to give back colour, or (colour, roughness, metal), or (colour, roughness, metal, height).")
    for what, x in zip(("colour", "roughness", "metal", "height"), got):
        want = (n, 3) if what == "colour" else (n,)
        if np.ndim(x) and np.shape(x) not in (want, (1, 3)) or what == "colour" and np.ndim(x) != 2: raise ValueError(f"{what} has the wrong shape. Colour comes from m.color, m.mix, m.shade, m.tone or m.ramp, and the rest is a number or one value for every dot, like m.edge.")
    for x, v, k in zip((col, rough, metal), got, ("c", "r", "m")): x[on] = np.clip(np.nan_to_num(np.broadcast_to(np.asarray(v, np.float32), x[on].shape)), 0, 1)
    if len(got) < 4: return None
    h = np.zeros(which.shape, np.float32); h[on] = np.nan_to_num(np.asarray(got[3], np.float32)); k = [(np.roll(on, -1, a) & np.roll(on, 1, a) & on) for a in (1, 0)]; out = []
    for a, ok in zip((1, 0), k): far = np.linalg.norm(np.roll(pos, -1, a) - np.roll(pos, 1, a), axis=-1); mid = np.median(far[ok]) if ok.any() else 1; ok = ok & (far < mid * 4) & (far > 1e-7); out.append(np.where(ok, (np.roll(h, -1, a) - np.roll(h, 1, a)) / np.maximum(far, 1e-7), 0))  # how steep it is, over real studs, and never across to another piece
    return out
def bake_skin(args):  # the tool bake_blender
    name = _named(args.get("model")) or _now["name"] or next((c.name for c in reversed(bpy.data.collections[:]) if c.get("roshift") and c.all_objects), "")
    if args.get("undo"):
        if not _unbake(name): raise ValueError(f"{name or 'The model'} isn't baked.")
        return {"model": name, "baked": False, **{k: v for k, v in info().items() if k in ("pieces", "triangles", "materials")}}
    code = args.get("code"); draw = _drawer(code, "m") if code else None
    _unbake(name); _now["name"] = name; began = time.time(); size = int(args.get("size") or 1024); wear, dirt = (float(args.get(k, d)) for k, d in (("wear", .35), ("dirt", .3))); style = args.get("style") or "realistic"; found = pieces([name] if name in bpy.data.collections else None); _dress()
    if bpy.context.mode != "OBJECT": bpy.ops.object.mode_set(mode="OBJECT")
    alone = lambda m: bool(m) and (_read(m).get("transparency", 0) > .02 or _read(m)["material"] in ("Neon", "Glass", "ForceField") or _see(m) or "glow" in _maps(m))
    scene = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); mats, parts, left = [], [], []; bm = bmesh.new(); tag = bm.faces.layers.int.new("roshift_part"); who = bm.faces.layers.int.new("roshift_piece"); rest = {}
    for number, o in enumerate(found):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); long = _axis(o); own = [s.material for s in o.material_slots] or [None]; _lay(me, o.matrix_world, own, o.name, long); me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: me.flip_normals()
        if UV not in me.uv_layers: (me.uv_layers.new(name=UV) if not len(me.uv_layers) else setattr(me.uv_layers[0], "name", UV))
        for x in [x.name for x in me.uv_layers if x.name != UV]: me.uv_layers.remove(me.uv_layers[x])
        p = o.get("roshift_part", ""); p in parts or parts.append(p)
        for m in own: m in mats or mats.append(m)
        k = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("material_index", k); me.polygons.foreach_set("material_index", np.array([mats.index(m) for m in own], np.int32)[np.minimum(k, len(own) - 1)]); start_ = len(bm.faces); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        for f in bm.faces[start_:]: f[tag], f[who] = parts.index(p), number
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); [me.materials.append(m) for m in mats]; before = len(me.polygons)
    get = lambda me, k: np.array([x.value for x in me.attributes[k].data], np.int32); gone = _buried(me, get(me, "roshift_part")) if before < 40000 else np.zeros(before, bool); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); single = np.array([alone(m) for m in mats]); apart = [f for f in bm.faces if single[f.material_index] and not gone[f.index]]
    clear = bm.copy() if apart else None; bmesh.ops.delete(bm, geom=[f for f in bm.faces if gone[f.index] or single[f.material_index]], context="FACES"); hidden = int(gone.sum())
    if not len(bm.faces): bm.free(); raise ValueError("There is nothing to bake: everything is glass, light or has holes.")
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=2e-5); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS"); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new("Roshift Bake", me); home = _home(); home.objects.link(ob); others = [(o, o.hide_render) for o in scene.objects if o != ob]; keep = {k: getattr(scene.render, k) for k in ("engine",)}; small = size // 2; pic = half = None
    try:
        for o, _ in others: o.hide_render = True
        try: scene.render.engine = "CYCLES"
        except TypeError:
            import addon_utils; addon_utils.enable("cycles"); scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"; scene.cycles.use_denoising = False; scene.render.bake.use_selected_to_active = False; scene.render.bake.normal_space = "TANGENT"; scene.render.bake.target = "IMAGE_TEXTURES"
        _unwrap(ob, size); sheet = _sheets(ob, size) if size >= 2048 else None; pic = bpy.data.images.new("Roshift Bake", size, size, float_buffer=True); pic.colorspace_settings.name = "Non-Color"; half = bpy.data.images.new("Roshift Bake", small, small, float_buffer=True); half.colorspace_settings.name = "Non-Color"; v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3); span = float(np.linalg.norm(v.max(0) - v.min(0))); edge = float(args.get("edge") or max(.006, min(.05, span * .0035))); ground = sum(f.area for f in me.polygons); dots = size * math.sqrt(.7 / max(ground, 1e-6)); seen_ = max(edge * 2, min(5 / dots, span * .02), span * .011)
        def src(p, *names):
            i = next((p.inputs[x] for x in names if x in p.inputs), None); return i.links[0].from_socket if i.is_linked else i.default_value
        grey = lambda x: (x, x, x, 1) if isinstance(x, (int, float)) else x if hasattr(x, "is_linked") else list(x)
        def packed(nt, p, m, i):  # roughness and metal in one go
            c = _plug(nt, "ShaderNodeCombineRGB") if hasattr(bpy.types, "ShaderNodeCombineRGB") else _plug(nt, "ShaderNodeCombineColor")
            for k, x in enumerate(("Roughness", "Metallic")):
                x = src(p, x); nt.links.new(x, c.inputs[k]) if not isinstance(x, (int, float)) else setattr(c.inputs[k], "default_value", x)
            c.inputs[2].default_value = (i + 1) / 255; return c.outputs[0]
        def bent(nt, p, m, i):  # bumps and soft edges
            b = _plug(nt, "ShaderNodeBevel", samples=6); b.inputs[0].default_value = edge; n = p.inputs["Normal"]
            if n.is_linked: nt.links.new(n.links[0].from_socket, b.inputs[1])
            nt.links.new(b.outputs[0], n); return None
        def shape(nt, p, m, i):  # where light can't reach, where the edges are, and some clouds
            c = _plug(nt, "ShaderNodeCombineRGB") if hasattr(bpy.types, "ShaderNodeCombineRGB") else _plug(nt, "ShaderNodeCombineColor"); ao = _plug(nt, "ShaderNodeAmbientOcclusion", samples=12); ao.inputs["Distance"].default_value = span * .06; rim = _plug(nt, "ShaderNodeAmbientOcclusion", samples=12, inside=True); rim.inputs["Distance"].default_value = max(edge * 1.3, seen_)
            n = _plug(nt, "ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 26 / span; n.inputs["Detail"].default_value = 8; g = _plug(nt, "ShaderNodeNewGeometry"); nt.links.new(g.outputs["Position"], n.inputs["Vector"]); soft_ = _plug(nt, "ShaderNodeBevel", samples=8); soft_.inputs[0].default_value = seen_; dot_ = _plug(nt, "ShaderNodeVectorMath", operation="DOT_PRODUCT"); g2 = _plug(nt, "ShaderNodeNewGeometry"); nt.links.new(soft_.outputs[0], dot_.inputs[0]); nt.links.new(g2.outputs["Normal"], dot_.inputs[1])  # an edge is where a rounded surface would look another way, and where it is thin inside
            turn_, thin_, both = (_plug(nt, "ShaderNodeMath", operation=k, use_clamp=True) for k in ("MULTIPLY_ADD", "MULTIPLY_ADD", "MULTIPLY")); turn_.inputs[1].default_value, turn_.inputs[2].default_value, thin_.inputs[1].default_value, thin_.inputs[2].default_value = -7, 7, -3.4, 3.4; nt.links.new(dot_.outputs["Value"], turn_.inputs[0]); nt.links.new(rim.outputs["AO"], thin_.inputs[0]); nt.links.new(turn_.outputs[0], both.inputs[0]); nt.links.new(thin_.outputs[0], both.inputs[1]); nt.links.new(ao.outputs["AO"], c.inputs[0]); nt.links.new(both.outputs[0], c.inputs[1]); nt.links.new(n.outputs[0], c.inputs[2]); return c.outputs[0]
        def place(nt, p, m, i):  # which way it looks, and how high it is
            c = _plug(nt, "ShaderNodeCombineRGB") if hasattr(bpy.types, "ShaderNodeCombineRGB") else _plug(nt, "ShaderNodeCombineColor"); g = _plug(nt, "ShaderNodeNewGeometry")
            n = _plug(nt, "ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 95 / span; n.inputs["Detail"].default_value = 12; n.inputs["Roughness"].default_value = .62; nt.links.new(g.outputs["Position"], n.inputs["Vector"]); nt.links.new(n.outputs[0], c.inputs[2])
            for k, (out_, mul, add) in enumerate((("Normal", .5, .5), ("Position", 1 / max(tall, 1e-4), -v.min(0)[2] / max(tall, 1e-4)))): z = _plug(nt, "ShaderNodeSeparateXYZ"); q = _plug(nt, "ShaderNodeMath", operation="MULTIPLY_ADD"); q.inputs[1].default_value, q.inputs[2].default_value = float(mul), float(add); nt.links.new(g.outputs[out_], z.inputs[0]); nt.links.new(z.outputs[2], q.inputs[0]); nt.links.new(q.outputs[0], c.inputs[k])
            return c.outputs[0]
        def water(nt, p, m, i):  # noise pulled long from top to bottom, two sizes of it
            c = _plug(nt, "ShaderNodeCombineRGB") if hasattr(bpy.types, "ShaderNodeCombineRGB") else _plug(nt, "ShaderNodeCombineColor"); g = _plug(nt, "ShaderNodeNewGeometry")
            for k, (wide_, long_) in enumerate(((110, 5), (38, 2.4), (11, 11))): q = _plug(nt, "ShaderNodeVectorMath", operation="MULTIPLY"); q.inputs[1].default_value = (wide_ / span, wide_ / span, long_ / span); n = _plug(nt, "ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 1; n.inputs["Detail"].default_value = 5; nt.links.new(g.outputs["Position"], q.inputs[0]); nt.links.new(q.outputs[0], n.inputs["Vector"]); nt.links.new(n.outputs[0], c.inputs[k])
            return c.outputs[0]
        floor_, big_ = v.min(0), float(max((v.max(0) - v.min(0)).max(), 1e-4))
        def spot(nt, p, m, i): g = _plug(nt, "ShaderNodeNewGeometry"); q = _plug(nt, "ShaderNodeVectorMath", operation="MULTIPLY_ADD"); q.inputs[1].default_value = (1 / big_,) * 3; q.inputs[2].default_value = [float(-x / big_) for x in floor_]; nt.links.new(g.outputs["Position"], q.inputs[0]); return q.outputs[0]
        def looks_(nt, p, m, i): g = _plug(nt, "ShaderNodeNewGeometry"); q = _plug(nt, "ShaderNodeVectorMath", operation="MULTIPLY_ADD"); q.inputs[1].default_value = (.5,) * 3; q.inputs[2].default_value = (.5,) * 3; nt.links.new(g.outputs["Normal"], q.inputs[0]); return q.outputs[0]
        pos = _bake(ob, mats, size, spot, pic, 1, 7) * big_ + floor_ if draw else None; way_ = _bake(ob, mats, size, looks_, pic, 1, 7) * 2 - 1 if draw else None
        tall = float(v.max(0)[2] - v.min(0)[2]); col = _bake(ob, mats, size, lambda nt, p, m, i: grey(src(p, "Base Color")), pic, 6); col = np.where(col <= .0031308, col * 12.92, 1.055 * np.maximum(col, 0) ** (1 / 2.4) - .055); rm = _bake(ob, mats, size, packed, pic); nor = _bake(ob, mats, size, bent, pic, 7); shp = _big(_bake(ob, mats, small, shape, half, 4, 4), size); plc = _bake(ob, mats, size, place, pic, 1, 6); wet = _big(_bake(ob, mats, small, water, half, 1, 4), size)
    except Exception:
        bpy.data.objects.remove(ob, do_unlink=True); raise
    finally:
        for o, h in others: o.hide_render = h
        for k, x in keep.items():
            with contextlib.suppress(Exception): setattr(scene.render, k, x)
        for im in (pic, half): im and bpy.data.images.remove(im)
    id_ = np.clip(np.round(rm[..., 2] * 255).astype(int) - 1, -1, len(mats) - 1); rough, metal = rm[..., 0], rm[..., 1]; ao, rim, cloud = shp[..., 0], shp[..., 1], np.clip((shp[..., 2] - .32) / .36, 0, 1); fine = _Draw(size, 7); up_, rise = plc[..., 0] * 2 - 1, np.clip(plc[..., 1], 0, 1); speck = fine.grain(.2, size // 12); bits = np.clip((plc[..., 2] - .33) / .34, 0, 1); drops, drops2, patch_ = (np.clip((wet[..., i] - .32) / .36, 0, 1) for i in range(3)); lines = np.maximum(fine.scratches(int(900 * (size / 1024) ** 2), .05, .15), fine.scratches(int(160 * (size / 1024) ** 2), .16, .1)); wall = np.clip(1 - np.abs(up_) * 1.5, 0, 1)
    if draw:
        col = np.clip(col, 0, 1).astype(np.float32); rough, metal = rough.copy(), metal.copy()
        try: steep_ = _paint_on(draw, pos.astype(np.float32), way_, shp, col, rough, metal, id_, [m.name if m else "" for m in mats], int(args.get("seed") or 1), size)
        except Exception as e: bpy.data.objects.remove(ob, do_unlink=True); bpy.data.meshes.remove(me); raise Blocked(_where(e, code))
        if steep_: n_ = nor * 2 - 1; z_ = np.maximum(n_[..., 2], .05); gx, gy = n_[..., 0] / z_ - np.clip(steep_[0], -2, 2), n_[..., 1] / z_ - np.clip(steep_[1], -2, 2); l_ = np.sqrt(gx * gx + gy * gy + 1); nor = np.stack((gx / l_, gy / l_, 1 / l_), -1) * .5 + .5
    if style == "stylized":  # painted by hand: every edge catches light, corners go deep in their own colour, and it is lighter at the top
        lit = _step(.3, .62, rim); dark = np.clip((1 - ao) * 1.25, 0, 1); deep_ = np.clip(col, 0, 1) ** 1.45 * np.array((.62, .6, .78), np.float32); col = _mix(col, deep_, np.clip(dark * .95, 0, .9)); col = col * (.8 + .3 * rise ** .8 + .06 * np.clip(up_, 0, 1))[..., None]; grey_ = col.mean(-1, keepdims=True); col = grey_ + (col - grey_) * 1.14; col = _mix(col, np.clip(col * 1.32 + .1, 0, 1), lit * min(1, .35 + wear * 1.1)); rough = np.clip(rough * .55 + .3 - lit * .1, .2, 1); metal = metal * .45
    for i, m in enumerate(mats if style != "stylized" else []):
        at = id_ == i
        if not at.any(): continue
        stuff = _read(m)["material"] if m else ""; kind = (_conf(m) or {}).get("worn") or next(k for k, names in WEAR if not names or stuff in names.split()); cloth = stuff in ("Rubber", "Fabric", "Leather", "Carpet"); much = wear * (.35 if cloth or kind == "none" else .55 if kind == "pale" else 1); r, c = rim[at], col[at]
        e, b2, s1 = rim[at], bits[at], lines[at]; x = e * (.5 + cloud[at] * .62) + (b2 - .5) * .62 + (patch_[at] - .5) * .24; cut_ = .78 - much * .56; hard = .035 if kind == "steel" else .13; t = _step(cut_ - hard, cut_ + hard, x) * (e > .08) * min(1, much * 4); t = np.maximum(t, s1 * _step(.45, .8, patch_[at] + e * .5) * min(1, much * 1.4) * (.75 if kind == "steel" else .3)); painted = stuff in ("SmoothPlastic", "Plastic")
        if kind == "steel": base_metal = metal[at]; lift = np.maximum(c * 1.15, np.array((.78, .78, .77), np.float32)) * (.84 + speck[at] * .2 + (b2 - .5) * .2)[:, None]; line_ = np.clip(_step(cut_ - hard * 2.6, cut_ - hard, x) * (e > .06) * min(1, much * 4) - t, 0, 1) * (base_metal < .5); c = _mix(c, c * .62 + .1, (line_ * .7)[:, None]); c = _mix(c, lift, (t * .92)[:, None]); metal[at] = np.maximum(base_metal, t * .95); rough[at] = rough[at] * (1 - t * .55) + .3 * t * .55
        elif kind == "raw": c = _mix(c, np.clip(c * 1.45 + .06, 0, 1), (t * .75)[:, None]); rough[at] = np.minimum(1, rough[at] + t * .12)
        elif kind == "pale": c = _mix(c, np.clip(c * 1.3 + .045, 0, 1), (t * (.45 if painted else .6))[:, None]); rough[at] = np.clip(rough[at] - t * .08, .05, 1)
        c = c * (1 + (patch_[at] - .5) * .16 * (.4 + wear) + (b2 - .5) * .08 * (.4 + wear))[:, None]; rough[at] = np.clip(rough[at] + ((patch_[at] - .5) * .22 + (b2 - .5) * .12) * (.35 + wear), .04, 1); col[at] = c
    if style != "stylized": dust = np.clip(up_ - .3, 0, 1) * _step(.3, .9, cloud * .6 + bits * .5 + ao * .1) * dirt * .55; run_ = wall * _step(.52, .95, drops * .55 + drops2 * .55) * np.clip(.25 + (1 - ao) * 1.6 + (1 - rise) * .35, 0, 1) * dirt * .6; col = col * (1 - run_ * .55)[..., None] + np.array((.05, .038, .025), np.float32) * (run_ * .5)[..., None]; rough = np.clip(rough + run_ * .22, 0, 1); metal = metal * (1 - run_ * .5); col = _mix(col, np.array((.46, .42, .36), np.float32)[None, None] * (.85 + speck * .3)[..., None], dust); rough = _mix(rough, .88, dust); metal = metal * (1 - dust); col = col * (.93 + rise * .09)[..., None]  # dust lies on what looks up, and light falls from above
    dirt = dirt if style != "stylized" else 0; grime = np.clip((1 - ao) * 1.7 * (.3 + cloud * .6 + bits * .55) - .1, 0, 1) * dirt; col = _mix(col, np.array((.17, .145, .115), np.float32)[None, None] * (.7 + speck * .5)[..., None], np.clip(grime * .8, 0, .85)[..., None]); rough = np.clip(rough + grime * .35 + (cloud - .5) * .16 * (.4 + wear), .05, 1); metal = np.clip(metal * (1 - grime * .8), 0, 1); col = col * (1 - (1 - ao) * (.5 if style != "stylized" else .2))[..., None]
    pics = {"color": col, "normal": nor, "rough": rough, **({"metal": metal} if metal.max() > .03 else {}), "ao": ao, "edges": np.clip(rim, 0, 1)}; cuts = [pics] if sheet is None else [{k: x[(q // 2) * (size // 2):(q // 2 + 1) * (size // 2), (q % 2) * (size // 2):(q % 2 + 1) * (size // 2)] for k, x in pics.items()} for q in range(4)]; skins = [_skin(f"{name} Skin{f' {q + 1}' if len(cuts) > 1 else ''}", x) for q, x in enumerate(cuts)]; kind_ = max(((int((id_ == i).sum()), _read(m)["material"]) for i, m in enumerate(mats) if m), default=(0, "SmoothPlastic"))[1]; [x.__setitem__("roblox", kind_) for x in skins]
    if sheet is not None:
        n_ = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_total", n_); at_ = np.repeat(sheet, n_); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[ATLAS].data.foreach_get("uv", uv); uv = (uv.reshape(-1, 2) - np.stack((at_ % 2, at_ // 2), -1) * .5) * 2; me.uv_layers[ATLAS].data.foreach_set("uv", uv.astype(np.float32).ravel()); me.polygons.foreach_set("material_index", sheet)
    used = float((id_ >= 0).mean()); old = bpy.data.collections.new(f"{name} before baking"); old["roshift_source"] = name; old.use_fake_user = True
    for o in found:
        for c in list(o.users_collection): c.objects.unlink(o)
        old.objects.link(o)
    me.uv_layers.remove(me.uv_layers[UV]); made = []
    def split(me, label, mat_of):  # one piece for each rs.part
        part_ = get(me, "roshift_part")
        for i in np.unique(part_):
            bm = bmesh.new(); bm.from_mesh(me); k = bm.faces.layers.int["roshift_part"]; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[k] != i], context="FACES"); x = bpy.data.meshes.new(name); bm.to_mesh(x); bm.free()
            for m in mat_of: x.materials.append(m)
            if mat_of is skins and len(skins) == 1: x.polygons.foreach_set("material_index", [0] * len(x.polygons))
            o = bpy.data.objects.new((parts[i] or name) + label, x); home.objects.link(o); o["roshift_baked"] = True; o["roshift_smooth"] = 180
            if parts[i]: o["roshift_part"] = parts[i]
            made.append(o); len(mat_of) > 1 and mat_of is skins and _tidy(o)
            if hasattr(x, "use_auto_smooth"): x.use_auto_smooth = True; x.auto_smooth_angle = math.pi
    split(me, "", skins)
    if clear:
        bmesh.ops.delete(clear, geom=[f for f in clear.faces if gone[f.index] or not single[f.material_index]], context="FACES"); x = bpy.data.meshes.new(name); clear.to_mesh(x); clear.free(); split(x, " Clear", mats); bpy.data.meshes.remove(x)
        for o in made:
            if o.name.startswith(tuple((p or name) + " Clear" for p in parts)): _tidy(o)
    bpy.data.objects.remove(ob, do_unlink=True); bpy.data.meshes.remove(me)
    with contextlib.suppress(Exception), _stage(): bpy.ops.ed.undo_push(message="Roshift")
    with contextlib.suppress(Exception): _show()
    x = info(); px_ = size * math.sqrt(used / max(1e-6, sum(f.area for o in made if o.data.materials and o.data.materials[0] in skins for f in o.data.polygons))); thin = f"Only {px_:.0f} pixels for each stud, so it will look blurry up close. " + ("Bake it again with size 2048 (that makes 4 pictures of 1024), or take the baking back with undo and keep the repeating textures." if size < 2048 else "It is too big for one picture. Take the baking back with undo and keep the repeating textures.") if px_ < 45 else ""; return {"model": name, "baked": True, "style": style, "seconds": round(time.time() - began, 1), "pictures": [k for k in pics], "picture_size": size if sheet is None else f"4 pictures of {size // 2}", "picture_used": f"{used * 100:.0f}%", "pixels_per_stud": round(size * math.sqrt(used / max(1e-6, sum(f.area for o in made if o.data.materials and o.data.materials[0] in skins for f in o.data.polygons)))), "hidden_faces_removed": hidden, "pieces": len(made), "triangles": x["triangles"], "materials": x["materials"], **({"notes": (x.get("notes") or []) + ([thin] if thin else [])} if x.get("notes") or thin else {})}
def _tidy(o):  # only the materials it really has
    k = np.empty(len(o.data.polygons), np.int32); o.data.polygons.foreach_get("material_index", k); use = np.unique(k); m = [o.data.materials[int(i)] for i in use]; o.data.materials.clear(); [o.data.materials.append(x) for x in m]; o.data.polygons.foreach_set("material_index", np.searchsorted(use, k).astype(np.int32)); o.data.update()

# ---------------------------------------------------------------- looking a mesh over, and files
def check(args):  # the tool check_blender
    found = [o for o in pieces(args.get("objects")) if o.type == "MESH"]; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); out, fixed, tri, seen = [], {}, 0, set()
    def bad(bm, baked=False):
        c = {"loose_points": sum(not v.link_faces for v in bm.verts), "open_edges": sum(e.is_boundary for e in bm.edges), "messy_edges": sum(len(e.link_faces) > 2 for e in bm.edges), "empty_faces": sum(f.calc_area() < 1e-9 for f in bm.faces)}
        k = bm.copy(); was = [f.normal.copy() for f in k.faces]; bmesh.ops.recalc_face_normals(k, faces=k.faces); k.faces.ensure_lookup_table(); k.normal_update(); c["inside_out"] = sum(f.normal.dot(w) < -.1 for f, w in zip(k.faces, was)) if not c["messy_edges"] and not baked else 0; k.free()  # a baked model is open where faces were hidden, so this can't be told any more
        k = bm.copy(); n = len(k.verts); bmesh.ops.remove_doubles(k, verts=k.verts, dist=1e-4); c["double_points"] = n - len(k.verts); k.free(); return {a: int(b) for a, b in c.items() if b}
    for o in found:
        one = o.data.as_pointer() not in seen; seen.add(o.data.as_pointer())
        if args.get("fix") and one:
            bm = bmesh.new(); bm.from_mesh(o.data); was = bad(bm, bool(o.get("roshift_baked")))
            if was.keys() - {"open_edges"}:
                if not o.get("roshift_baked"): bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
                bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
                if was.get("inside_out"): bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                bm.to_mesh(o.data); o.data.update(); fixed[o.name] = was
            bm.free()
        e = o.evaluated_get(dg) if not fixed.get(o.name) else None
        if e is None: dg.update(); e = o.evaluated_get(dg)
        me = e.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); n = sum(len(f.verts) - 2 for f in bm.faces); tri += n; c = bad(bm, bool(o.get("roshift_baked"))); layer = next((x for x in me.uv_layers if x.name != UV), None)
        if layer and ATLAS in me.uv_layers:
            l = bm.loops.layers.uv[ATLAS]; u = [(f.calc_area(), abs(sum(a[l].uv.x * b[l].uv.y - b[l].uv.x * a[l].uv.y for a, b in zip(f.loops, [*f.loops[1:], f.loops[0]]))) / 2) for f in bm.faces]; d = np.array([math.sqrt(b / a) for a, b in u if a > 1e-5 and b > 0]); c["uv_outside"] = int(sum(not -1e-3 <= x[l].uv[k] <= 1.001 for f in bm.faces for x in f.loops for k in (0, 1))); c["uv_empty"] = int(sum(a > 1e-5 and b < 1e-12 for a, b in u)); c["uv_uneven"] = round(float(np.percentile(d, 95) / max(np.percentile(d, 5), 1e-9)), 1) if len(d) else 0
            if c["uv_uneven"] < 3: del c["uv_uneven"]
            c = {k: v for k, v in c.items() if v}
            if o.get("roshift_baked"): c.pop("open_edges", None)  # hidden faces were taken out on purpose
        bm.free(); e.to_mesh_clear(); x = {k: v for k, v in c.items() if k not in ("double_points",) or not o.get("roshift_baked")}
        if n > MOST: x["over_the_limit"] = n
        if any(abs(s) < 1e-5 for s in o.matrix_world.to_scale()): x["flat_scale"] = True
        if x: out.append({"name": o.name, **x})
    flats = {}  # two faces in the same place flicker
    for o in found[:400]:
        r = o.matrix_world; e = o.evaluated_get(dg); me = e.to_mesh()
        for f in me.polygons:
            if f.area > .02:
                n = (r.to_3x3() @ f.normal).normalized(); c = r @ f.center; flats.setdefault((*(round(x, 2) for x in n), round(c.dot(n), 3)), []).append((o.name, c, math.sqrt(f.area) / 2))
        e.to_mesh_clear()
    flicker = sorted({tuple(sorted((a[0], b[0]))) for x in flats.values() if 1 < len(x) < 200 for i, a in enumerate(x) for b in x[i + 1:] if a[0] != b[0] and (a[1] - b[1]).length < max(a[2], b[2]) * .8})
    words = {"open_edges": "has holes in its surface (fine for a flat sheet)", "messy_edges": "has edges with more than two faces", "inside_out": "has faces that look inwards, so they can't be seen in Roblox", "over_the_limit": f"has more than {MOST} triangles, so it is split into more meshes"}
    return {"model": _now["name"], "triangles": tri, "pieces": len(found), "good": not [x for x in out if x.keys() - {"name", "open_edges"}] and not flicker, "problems": out[:40], **({"fixed": fixed} if fixed else {}), **({"flicker": [f"{a} and {b} have faces in the same place. Move one by .01 or more." for a, b in flicker[:12]]} if flicker else {}), "means": {k: v for k, v in words.items() if any(k in x for x in out)}}
def _folder(name):  # where files for the person go
    base = os.environ.get("ROSHIFT_FILES") or os.path.join(os.path.expanduser("~"), "Downloads", "Roshift"); path = os.path.join(base, re.sub(r"[^\w \-]+", "", name).strip()[:60] or "Model"); os.makedirs(path, exist_ok=True); return path
def export(args):  # the tool export_blender
    found = pieces(args.get("objects")); name = args.get("name") or _now["name"] or "Model"; folder = _folder(name); kind = args.get("format") or "fbx"; files = []; rigs = [o for o in bpy.data.objects if o.type == "ARMATURE" and any(m.type == "ARMATURE" and m.object == o for x in found for m in x.modifiers)]
    if bpy.context.mode != "OBJECT": bpy.ops.object.mode_set(mode="OBJECT")
    _dress(); was = [o for o in bpy.context.view_layer.objects if o.select_get()]
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in [*found, *rigs]: o.select_set(True)
    bpy.context.view_layer.objects.active = (rigs or found)[0]; path = os.path.join(folder, f"{os.path.basename(folder)}.{kind}")
    with _stage():
        if kind == "fbx":
            import addon_utils; addon_utils.enable("io_scene_fbx"); bpy.ops.export_scene.fbx(filepath=path, use_selection=True, apply_scale_options="FBX_SCALE_ALL", mesh_smooth_type="FACE", use_tspace=False, add_leaf_bones=False, bake_anim=bool(rigs), bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, path_mode="STRIP", use_mesh_modifiers=True)
        elif kind == "glb":
            import addon_utils; addon_utils.enable("io_scene_gltf2"); bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=not rigs, export_yup=True)
        else: bpy.ops.wm.obj_export(filepath=path, export_selected_objects=True, forward_axis="NEGATIVE_Z", up_axis="Y", export_materials=True, path_mode="STRIP")
    for o in bpy.context.view_layer.objects: o.select_set(o in was)
    files.append(path)
    for m in {s.material for o in found for s in o.material_slots if s.material} if args.get("textures", True) else ():
        got = _maps(m); c = _conf(m); every = {k: _png(x, 4096) for k, x in got.items()}
        for k, x in json.loads(m.get("roshift_baked", "{}")).items():
            if k not in every and x in bpy.data.images: every[k] = _png(bpy.data.images[x], 4096)
        for k, x in (c or {}).get("extra", {}).items():
            if x in bpy.data.images: every[k] = _png(bpy.data.images[x], 4096)
        for k, x in every.items():
            path = os.path.join(folder, re.sub(r"[^\w\-]+", "_", f"{m.name}_{dict(rough='roughness', metal='metalness', glow='emission').get(k, k)}") + ".png")
            with open(path, "wb") as f: f.write(base64.b64decode(x))
            files.append(path)
    return {"folder": folder, "files": [{"name": os.path.basename(f), "kb": round(os.path.getsize(f) / 1024)} for f in files]}


# ---------------------------------------------------------------- running code. It can build, but it can't reach files, the internet or other programs
MODULES = {"bpy", "bmesh", "mathutils", "math", "random", "colorsys", "itertools", "functools", "rs"}
BAD_NAMES = {"open", "exec", "eval", "compile", "input", "globals", "locals", "vars", "breakpoint", "memoryview", "exit", "quit", "help", "delattr"}
BAD_PARTS = {"utils", "app", "path", "preferences", "libraries", "texts", "driver_add", "drivers", "animation_data_create", "expression", "save", "save_render", "save_as", "load", "msgbus", "as_module", "write", "script", "script_directories", "tofile", "dump", "dumps", "ctypes", "filepath", "filepath_raw", "directory", "use_scripts", "window_manager", "sounds", "movieclips", "volumes", "cache_files", "batch_remove", "user_map", "orphans_purge", "f_globals", "gi_frame", "tb_frame", "gi_code", "f_builtins", "f_back", "ag_frame", "cr_frame"}
OPS = {"mesh", "object", "transform", "curve", "curves", "surface", "armature", "pose", "material", "uv", "geometry", "collection", "lattice", "mball", "node", "sculpt", "paint", "particle"}
class Blocked(Exception): pass
def guard(tree):
    inside = set()
    for n in ast.walk(tree):
        if isinstance(n, (ast.Import, ast.ImportFrom)):
            for name in ([a.name for a in n.names] if isinstance(n, ast.Import) else [n.module or ""]):
                if name.split(".")[0] not in MODULES: raise Blocked(f"{name or 'That'} can't be imported here. These can: {', '.join(sorted(MODULES))}.")
            if isinstance(n, ast.ImportFrom) and any(a.name in BAD_PARTS or a.name.startswith("_") or a.name in ("ops", "*") for a in n.names): raise Blocked("Import the module itself instead, like import bpy.")
            if isinstance(n, ast.Import) and any("." in a.name and a.name.split(".")[1] in BAD_PARTS | {"ops"} for a in n.names): raise Blocked("Import the module itself instead, like import bpy.")
        elif isinstance(n, ast.Name) and (n.id in BAD_NAMES or n.id.startswith("__")): raise Blocked(f"{n.id} can't be used here.")
        elif isinstance(n, ast.Attribute):
            if n.attr.startswith("_") or n.attr in BAD_PARTS: raise Blocked(f".{n.attr} can't be used here. Roshift only builds: no files, scripts, settings or internet.")
            v = n.value
            if isinstance(v, ast.Attribute) and v.attr == "ops":
                if n.attr not in OPS: raise Blocked(f"bpy.ops.{n.attr} can't be used here.")
                inside.add(v)
        elif isinstance(n, ast.keyword) and n.arg in ("filepath", "directory", "filename", "files"): raise Blocked("Files can't be opened or saved from here.")
        elif isinstance(n, ast.Constant) and n.value in ("filepath", "directory", "filename"): raise Blocked("Files can't be opened or saved from here.")
        elif isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in ("getattr", "setattr", "hasattr"):
            a = n.args[1] if len(n.args) > 1 else None
            if not (isinstance(a, ast.Constant) and isinstance(a.value, str)) or a.value.startswith("_") or a.value in BAD_PARTS or a.value == "ops": raise Blocked(f"{n.func.id} needs a plain name here.")
    calls = {n.func.id for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)}; seen = sum(isinstance(n, ast.Name) and n.id in ("getattr", "setattr") for n in ast.walk(tree)); used = sum(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in ("getattr", "setattr") for n in ast.walk(tree))
    if seen != used: raise Blocked("getattr can't be passed around here.")
    if any(isinstance(n, ast.Attribute) and n.attr == "ops" and n not in inside for n in ast.walk(tree)): raise Blocked("Write bpy.ops calls out in full.")

import builtins as _b
def _bring(name, g=None, l=None, fromlist=(), level=0):
    if level or name.split(".")[0] not in MODULES: raise ImportError(f"{name} can't be imported here.")
    return rs if name == "rs" else _b.__import__(name, g, l, fromlist, level)
SAFE = {k: v for k, v in vars(_b).items() if k not in BAD_NAMES and k != "__import__"}; SAFE["__import__"] = _bring
_kept = {}
def _fresh():
    return {"__name__": "roshift", "__builtins__": SAFE, "bpy": bpy, "bmesh": bmesh, "mathutils": mathutils, "Vector": Vector, "Matrix": Matrix, "math": math, "random": random, "rs": rs}
@contextlib.contextmanager
def _stage():  # the 3D view, which many Blender commands need
    wm = bpy.context.window_manager; w = bpy.context.window or (wm.windows[0] if wm and len(wm.windows) else None)
    a = w and next((a for a in w.screen.areas if a.type == "VIEW_3D"), None)
    if a:
        with bpy.context.temp_override(window=w, area=a, region=next(r for r in a.regions if r.type == "WINDOW")): yield a
    elif w:
        with bpy.context.temp_override(window=w): yield None
    else: yield None
def run(args):
    code = args["code"]; tree = ast.parse(code, "<Roshift>"); guard(tree)
    if not _kept: _kept.update(_fresh())
    if args.get("model"): _now["name"] = args["model"]
    out, limit, done = io.StringIO(), min(float(args.get("timeout") or 60), 280), threading.Event()
    main = threading.get_ident()
    def late():
        while not done.wait(.5):
            if time.time() > end: ctypes.pythonapi.PyThreadState_SetAsyncExc(ctypes.c_ulong(main), ctypes.py_object(TimeoutError)); done.wait(2)
    before, every = _yours(), {o.as_pointer() for o in bpy.data.objects}; end = time.time() + limit; threading.Thread(target=late, daemon=True).start()
    try:
        with _stage(), contextlib.redirect_stdout(out):
            with contextlib.suppress(Exception): bpy.ops.ed.undo_push(message="Before Roshift")
            if bpy.context.mode != "OBJECT": bpy.ops.object.mode_set(mode="OBJECT")
            exec(compile(tree, "<Roshift>", "exec"), _kept)
            if bpy.context.mode != "OBJECT": bpy.ops.object.mode_set(mode="OBJECT")
    except TimeoutError: raise Blocked(f"Stopped after {limit:g} seconds. Printed so far:\n{out.getvalue()[-2000:]}")
    except Exception as e:
        lines = code.split("\n"); line = next((f.lineno for f in reversed(traceback.extract_tb(e.__traceback__)) if f.filename == "<Roshift>"), None)
        raise Blocked(f"{type(e).__name__}: {e}" + (f"\nLine {line}: {lines[line - 1].strip()}" if line and line <= len(lines) else "") + (f"\nPrinted before the error:\n{out.getvalue()[-2000:]}" if out.getvalue() else ""))
    finally:
        done.set()
        with contextlib.suppress(Exception), _stage(): bpy.ops.ed.undo_push(message="Roshift")
    fresh = [o for o in bpy.context.scene.objects if o.as_pointer() not in every and not any(c.get("roshift") for c in o.users_collection)]
    for o in fresh:  # made without rs: keep it with the rest
        for c in list(o.users_collection): c.objects.unlink(o)
        _home().objects.link(o)
    still = {o.as_pointer() for o in bpy.data.objects}; gone = {n for p, n in before.items() if p not in still}
    if gone:
        with contextlib.suppress(Exception), _stage(): bpy.ops.ed.undo()
        _kept.clear(); raise Blocked(f"That would have deleted things the person made: {', '.join(sorted(gone)[:8])}. " + ("It was undone. " if all(n in bpy.data.objects for n in gone) else "Tell the person to press undo in Blender. ") + "Only change what you made yourself.")
    faults = list(_said); _said.clear(); r = _kept.pop("result", None); result = {"printed": out.getvalue()[:12000]}
    if r is not None: result["result"] = r if isinstance(r, (str, int, float, bool)) else str(r)[:4000]
    with contextlib.suppress(ValueError):
        x = info(); x.pop("objects"); result.update(x)
    if faults: result["textures_to_fix"] = faults[:10]
    with contextlib.suppress(Exception): _dress()
    with contextlib.suppress(Exception): _show()
    return result
def _yours():  # everything Roshift didn't make. A new file's cube, light and camera don't count
    mine = {o.name for c in bpy.data.collections if c.get("roshift") or c.get("roshift_anim") or c.get("roshift_source") for o in c.all_objects}
    return {o.as_pointer(): o.name for o in bpy.data.objects if o.name not in mine and o.users_scene and (bpy.data.filepath or o.name not in ("Cube", "Light", "Camera"))}
def _show():  # turns your view to what was just built
    found, dg = pieces(), bpy.context.evaluated_depsgraph_get(); b = [_bounds(o, dg) for o in found]
    low, high = [min(x[0][i] for x in b) for i in range(3)], [max(x[1][i] for x in b) for i in range(3)]
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            if a.type == "VIEW_3D":
                s = a.spaces.active; s.region_3d.view_location = [(low[i] + high[i]) / 2 for i in range(3)]; s.region_3d.view_distance = max(3, (Vector(high) - Vector(low)).length * 1.5)
                if s.shading.type == "SOLID": s.shading.color_type = "TEXTURE" if any(_conf(x.material) for o in found for x in o.material_slots) else "MATERIAL"
                a.tag_redraw()


# ---------------------------------------------------------------- pictures
ANGLES = {"front": (0, -1, .12), "back": (0, 1, .12), "left": (-1, 0, .12), "right": (1, 0, .12), "top": (0, -.02, 1), "corner": (.8, -1, .55), "back corner": (-.8, 1, .55), "low": (.6, -1, .08)}
def _nice(scene, extra, size):  # sun and sky, so bumps and shine can be seen
    for x in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try: scene.render.engine = x; break
        except TypeError: pass
    e = scene.eevee
    for k, v in (("taa_render_samples", 24), ("use_gtao", True), ("gtao_distance", size * .04), ("use_soft_shadows", True), ("use_ssr", False), ("shadow_cascade_size", "4096")):
        with contextlib.suppress(Exception): setattr(e, k, v)
    w = bpy.data.worlds.new("Roshift Look"); w.color = (.5, .56, .66); scene.world = w
    if not w.use_nodes: w.use_nodes = True
    for n in w.node_tree.nodes:
        if n.type == "BACKGROUND": back = n
    t = w.node_tree; at_, split_, ramp = (t.nodes.new(k) for k in ("ShaderNodeTexCoord", "ShaderNodeSeparateXYZ", "ShaderNodeValToRGB")); half = t.nodes.new("ShaderNodeMath"); half.operation = "MULTIPLY_ADD"; half.inputs[1].default_value = half.inputs[2].default_value = .5
    for a, b in ((at_.outputs["Generated"], split_.inputs[0]), (split_.outputs[2], half.inputs[0]), (half.outputs[0], ramp.inputs[0]), (ramp.outputs[0], back.inputs[0])): t.links.new(a, b)
    e_ = ramp.color_ramp.elements; e_[0].position, e_[0].color, e_[1].position, e_[1].color = 0, (.1, .09, .085, 1), 1, (.2, .3, .5, 1)  # dark ground, a bright line far away, soft clouds and a blue sky: metal needs something to mirror
    for x, c in ((.46, (.2, .18, .16, 1)), (.5, (1.0, .95, .88, 1)), (.58, (.55, .62, .72, 1)), (.72, (.9, .93, 1, 1)), (.82, (.42, .55, .76, 1))): k = e_.new(x); k.color = c
    back.inputs[1].default_value = .85
    for at, power, tint in (((.75, -.55, .8), 3.0, (1, .93, .82)), ((-.8, .5, .45), 1.1, (.75, .85, 1)), ((-.4, 1, .35), 1.4, (.9, .95, 1))):
        l = bpy.data.lights.new("Roshift Look", "SUN"); l.energy, l.color, l.angle = power, tint, .05; o = extra(bpy.data.objects.new("Roshift Look", l)); o.rotation_euler = Vector(at).to_track_quat("Z", "Y").to_euler()
    return w
CLOSE = "One row for each texture. Left: one tile in the sun. Middle: nine tiles next to each other, to see whether it repeats in an ugly way. Right: colour, bumps, roughness (dark is shiny) and height on their own."
def look(args):
    if args.get("textures"): px = closeup(args["textures"]); return {"png": _sheet_of(px), "width": px.shape[1], "height": px.shape[0], "views": CLOSE}
    found = pieces(args.get("objects")); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); b = [_bounds(o, dg) for o in found]
    low, high = Vector([min(x[0][i] for x in b) for i in range(3)]), Vector([max(x[1][i] for x in b) for i in range(3)]); mid, size = (low + high) / 2, max((high - low).length, .1)
    eye = args.get("from"); views = ["from inside"] if eye else [args["angle"]] if args.get("angle") else ["corner", "back corner", "right", "top"]
    old = bpy.context.scene; scene = bpy.data.scenes.new("Roshift Look"); made = []; folder = tempfile.mkdtemp(prefix="roshift-"); skin = any(_maps(s.material) for o in found for s in o.material_slots if s.material); keep, world = [], None
    try:
        for o in found:
            if skin: # copies with their texture laid on exactly as Roblox gets it
                me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); x = bpy.data.objects.new("Roshift Look", me); x.matrix_world = o.matrix_world; keep.append(x); _lay(me, o.matrix_world, [s.material for s in o.material_slots] or [None], o.name, _axis(o), True); scene.collection.objects.link(x); continue
            scene.collection.objects.link(o)
            for s in o.material_slots:
                if s.material and _principled(s.material) and not s.material.get("roshift_seen"): # so materials made another way show their colour too
                    c = _read(s.material); s.material.diffuse_color = [*_rgb(c["color"]), 1 - c["transparency"]]
        def extra(o): scene.collection.objects.link(o); made.append(o); return o
        if len(views) == 4 and 2.4 < high.z - low.z < 60: # a player next to it, so sizes can be judged
            grey = bpy.data.materials.new("Roshift Player"); grey.diffuse_color = (.35, .45, .6, 1)
            for n, sx, sy, sz, x, z in (("legs", 1.9, .9, 2, 0, 1), ("body", 2, 1, 2, 0, 3), ("head", 1.2, 1.2, 1, 0, 4.5), ("arm", .9, .9, 2, 1.5, 3), ("arm", .9, .9, 2, -1.5, 3)):
                me = bpy.data.meshes.new("Roshift Player"); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((high.x + 3.2 + x, mid.y, low.z + z)) @ Matrix.Diagonal((sx, sy, sz, 1))); bm.to_mesh(me); bm.free(); me.materials.append(grey); extra(bpy.data.objects.new("Roshift Player", me))
        cam = extra(bpy.data.objects.new("Roshift Look", bpy.data.cameras.new("Roshift Look"))); cam.data.lens = 45; cam.data.clip_end = size * 40 + 100; cam.data.clip_start = .02; scene.camera = cam
        w, h = (960, 720) if len(views) == 1 else (640, 480); corners = []
        for x in found:  # the real points, a few of each, so it fills the picture
            e = x.evaluated_get(dg); pts = e.data.vertices if hasattr(e.data, "vertices") and len(e.data.vertices) else None; step_ = max(1, len(pts) // 400) if pts else 1
            corners += [e.matrix_world @ v.co - mid for v in list(pts)[::step_]] if pts else [e.matrix_world @ Vector(c) - mid for c in e.bound_box]
        man = [o.matrix_world @ Vector(c) - mid for o in made if o.type == 'MESH' for c in o.data.vertices for c in [c.co]]; r = scene.render; skin = _nice(scene, extra, size) if skin else None; world = skin; r.engine = r.engine if skin else "BLENDER_WORKBENCH"; r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = w, h, 100, True; r.image_settings.file_format = "PNG"
        d = scene.display.shading; d.light, d.color_type, d.show_cavity, d.show_shadows = "STUDIO", "MATERIAL", True, False; d.cavity_type = "BOTH"; scene.display.shadow_focus = .3; scene.view_settings.view_transform = "Standard"
        lamps = _lights(args.get("objects")) if skin else []
        for o, x in lamps: l = bpy.data.lights.new("Roshift Look", "POINT"); l.energy, l.color, l.shadow_soft_size = x["brightness"] * x["range"] * 14, _rgb(x["color"])[:3], .3; extra(bpy.data.objects.new("Roshift Look", l)).location = o.matrix_world.translation
        sheet = []
        for i, v in enumerate(views):
            way = Vector(ANGLES.get(v, ANGLES["corner"])).normalized(); turn = (-way).to_track_quat("-Z", "Y"); side, up = turn @ Vector((1, 0, 0)), turn @ Vector((0, 1, 0))
            if len(views) == 4:
                for o in made: o.hide_render = o.type == "MESH" and i > 1
            there = corners + (man if len(views) == 4 and i < 2 else []); far, off = .1, []
            for d, t in ((side, .382), (up, .286)):  # as close as it can be with everything in the picture, and the middle of what you see in the middle
                a, b = max(c.dot(d) + t * c.dot(way) for c in there), max(t * c.dot(way) - c.dot(d) for c in there); far = max(far, (a + b) / 2 / t); off.append((a, b, t, d))
            shift = sum((d * ((a - b) / 2) for a, b, t, d in off), Vector((0, 0, 0)))
            cam.location, cam.rotation_euler = mid + way * far + shift, turn.to_euler()
            if eye:  # standing in a room, with a lamp in the hand
                here = Vector(eye); to = Vector(args.get("to") or (mid.x, mid.y, here.z)) - here; to = to if to.length > .01 else Vector((0, 1, 0)); cam.location, cam.rotation_euler, cam.data.lens = here, to.to_track_quat("-Z", "Y").to_euler(), 22
                l = bpy.data.lights.new("Roshift Look", "POINT"); l.energy, l.color, l.shadow_soft_size = 700 if lamps else 2600, (1, .82, .62), 1.2; extra(bpy.data.objects.new("Roshift Look", l)).location = here + Vector((0, 0, 1.6))
            r.filepath = os.path.join(folder, f"{i}.png"); bpy.ops.render.render(write_still=True, scene=scene.name)
            p = bpy.data.images.load(r.filepath); px = np.empty(w * h * 4, np.float32); p.pixels.foreach_get(px); bpy.data.images.remove(p); px = px.reshape(h, w, 4); px[..., :3] = np.minimum(px[..., :3] * (1 if skin else 1.45), 1) * px[..., 3:] + np.array((.27, .28, .31), np.float32) * (1 - px[..., 3:]); px[..., 3] = 1; sheet.append(px)
        if len(sheet) == 4: px = np.vstack((np.hstack((sheet[2], sheet[3])), np.hstack((sheet[0], sheet[1])))); w, h = w * 2, h * 2 # Blender counts rows from the bottom
        else: px = sheet[0]
        out = bpy.data.images.new("Roshift Sheet", w, h); out.pixels.foreach_set(px.ravel()); out.filepath_raw = os.path.join(folder, "sheet.png"); out.file_format = "PNG"; out.save(); bpy.data.images.remove(out)
        with open(os.path.join(folder, "sheet.png"), "rb") as f: png = base64.b64encode(f.read()).decode()
    finally:
        for o in made + keep:
            d = o.data; bpy.data.objects.remove(o, do_unlink=True); (bpy.data.meshes if isinstance(d, bpy.types.Mesh) else bpy.data.lights if isinstance(d, bpy.types.Light) else bpy.data.cameras).remove(d)
        if world: bpy.data.worlds.remove(world)
        m = bpy.data.materials.get("Roshift Player"); m and bpy.data.materials.remove(m); bpy.data.scenes.remove(scene)
        for f in os.listdir(folder): os.remove(os.path.join(folder, f))
        os.rmdir(folder)
    return {"png": png, "width": w, "height": h, "views": "Top left: front corner. Top right: back corner. Bottom left: right side. Bottom right: from above. " + ("The blue-grey figure is a 5 stud tall player for scale, not part of the model." if high.z - low.z > 2.4 else "") if len(views) == 4 else views[0], **{k: v for k, v in info(args.get("objects")).items() if k != "objects"}}


# ---------------------------------------------------------------- to Roblox. One mesh for every material, because a Roblox mesh has one colour
FLIP = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], np.float64)  # Blender's up is Z and its front is -Y. Roblox's up is Y and its front is -Z
def _mesh(o, dg):  # its points, triangles, directions, materials and where they lie on their picture
    e = o.evaluated_get(dg); me = e.to_mesh()
    try:
        if hasattr(me, "calc_normals_split"): me.calc_normals_split()
        me.calc_loop_triangles(); n, t, l = len(me.vertices), len(me.loop_triangles), len(me.loops)
        if not t: return None
        def get(items, name, size, kind): a = np.empty(size, kind); items.foreach_get(name, a); return a
        v = get(me.vertices, "co", n * 3, np.float32).reshape(-1, 3); corner = get(me.loop_triangles, "loops", t * 3, np.int32).reshape(-1, 3); slot = get(me.loop_triangles, "material_index", t, np.int32); at = get(me.loops, "vertex_index", l, np.int32)
        nor = get(me.corner_normals, "vector", l * 3, np.float32).reshape(-1, 3) if hasattr(me, "corner_normals") else get(me.loops, "normal", l * 3, np.float32).reshape(-1, 3)
        m = np.array(e.matrix_world, np.float64); r = m[:3, :3]; world = v @ r.T + m[:3, 3]; v = world @ FLIP.T; nor = nor @ np.linalg.inv(r) @ FLIP.T; nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
        if np.linalg.det(r) < 0: corner = corner[:, ::-1]
        uv = np.zeros((t, 3, 2)); own = next((x for x in me.uv_layers if x.active_render and x.name != UV), None) or next((x for x in me.uv_layers if x.name != UV), None); has = False; mats = [s.material for s in o.material_slots] or [None]
        for i in np.unique(slot):
            x = mats[min(i, len(mats) - 1)]; c, pick = _conf(x), slot == i
            if c: long = _axis(o); uv[pick] = _wrap(world[at[corner[pick]]], {**c, "_long": long}, o.name, long); has = True
            elif own and x and _maps(x): uv[pick] = get(own.data, "uv", l * 2, np.float32).reshape(-1, 2)[corner[pick]]; has = True
        return v, at[corner], nor[corner], slot, uv if has else None
    finally: e.to_mesh_clear()
def _home_of():  # the collection of the model being worked on
    return bpy.data.collections.get(_now["name"]) or next((c for c in reversed(bpy.data.collections[:]) if c.get("roshift") and c.all_objects), None)
def _spots(base, k):  # named points and hinges, in Roblox directions
    c = _home_of(); out = {"points": [], "pivots": []}; turn = np.array(FLIP)
    for o in c.all_objects if c else []:
        if "roshift_point" in o: r = turn @ np.array(o.matrix_world.to_3x3().normalized()) @ turn.T; out["points"].append({"name": o["roshift_point"], "part": o.get("roshift_part", ""), "position": np.round((turn @ np.array(o.matrix_world.translation) - base) * k, 4).tolist(), "turn": np.round(r, 5).tolist()})
        elif "roshift_pivot" in o: out["pivots"].append({"part": o["roshift_pivot"], "position": np.round((turn @ np.array(o.matrix_world.translation) - base) * k, 4).tolist(), "axis": np.round(turn @ np.array(json.loads(o["roshift_axis"])), 4).tolist()})
    return {a: b for a, b in out.items() if b}
def send(args):
    found = pieces(args.get("objects")); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); extra, notes = [], []
    groups = {}
    def key(o, i): m = o.material_slots[i].material if i < len(o.material_slots) else None; return (o.get("roshift_part", ""), m.name if m else "")
    try:
        many = {}
        for o in found:
            n = _count(o, dg); k = (o.get("roshift_part", ""), o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else ""); many.setdefault(k, []).append((o, n))
        for k, list_ in many.items():
            total = sum(n for _, n in list_)
            if total > MOST * 4:  # up to there it is split into a few meshes instead, so nothing is lost
                notes.append(f"{k[1] or 'A mesh'} had {total} triangles, so it was made simpler. Under {MOST * 4} nothing is lost.")
                for o, n in list_:
                    if o.type == "MESH" and n > 60: m = o.modifiers.new("Roshift Simple", "DECIMATE"); m.ratio = MOST * 4 / total * .97; extra.append((o, m))
        if extra: dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        for o in found:
            x = _mesh(o, dg)
            if x is None: continue
            v, f, n, slot, uv = x
            for i in np.unique(slot): pick = slot == i; groups.setdefault(key(o, int(i)), []).append((v, f[pick], n[pick], uv[pick] if uv is not None else np.zeros((int(pick.sum()), 3, 2))))
    finally:
        for o, m in extra: o.modifiers.remove(m)
    if not groups: raise ValueError("Nothing in that model has a surface.")
    flat = np.vstack([v[np.unique(f)] for g in groups.values() for v, f, *_ in g]); low, high = flat.min(0), flat.max(0); base = np.array([(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2]); k = float(args.get("scale") or 1); out = []
    for (piece, mat_), list_ in groups.items():
        info_ = _read(bpy.data.materials.get(mat_) if mat_ else None)
        if info_.pop("picture", None): notes.append(f"{mat_} uses a picture, which doesn't come along. It gets one colour in Roblox. texture_blender can give it a texture that does.")
        v, f, n, t, off = [], [], [], [], 0; skin = "texture" in info_
        for a, b, c, d in list_:
            t.append(d)
            use, back = np.unique(b, return_inverse=True); v.append(a[use]); f.append(back.reshape(-1, 3) + off); n.append(c.reshape(-1, 3)); off += len(use)
        v, f, n = (np.vstack(v) - base) * k, np.vstack(f), np.vstack(n)
        v, same = np.unique(np.round(v, 4), axis=0, return_inverse=True); f = same.reshape(-1)[f]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f, n, t = f[ok], n.reshape(-1, 3, 3)[ok], np.vstack(t)[ok]
        if not len(f): continue
        for i in range(0, len(f), MOST):
            part_f, part_n = f[i:i + MOST], n[i:i + MOST]; use, back = np.unique(part_f, return_inverse=True); pv = v[use]; mid = (pv.min(0) + pv.max(0)) / 2; dirs, where = np.unique(np.round(part_n.reshape(-1, 3), 3) + 0.0, axis=0, return_inverse=True)
            out.append({**info_, "part": piece, "position": np.round(mid, 4).tolist(), "size": np.round(pv.max(0) - pv.min(0), 4).tolist(), "v": np.round(pv - mid, 4).tolist(), "f": (back.reshape(-1, 3) + 1).tolist(), "n": dirs.tolist(), "fn": (where.reshape(-1, 3) + 1).tolist()})
            if skin: part_t = t[i:i + MOST].reshape(-1, 2) * (1, -1) + (0, 1); spots, on = np.unique(np.round(part_t, 4) + 0.0, axis=0, return_inverse=True); out[-1].update(uv=spots.tolist(), fuv=(on.reshape(-1, 3) + 1).tolist())  # Roblox counts a picture from its top
    if len(out) > 80: raise ValueError(f"That would be {len(out)} meshes. Use fewer materials or parts.")
    return {"name": args.get("name") or _now["name"] or "Model", "meshes": out, "size": np.round((high - low) * k, 2).tolist(), "triangles": sum(len(x["f"]) for x in out), "lights": [{**x, "name": re.sub(r"\.\d+$", "", o.name), "part": o.get("roshift_part", ""), "position": np.round((FLIP @ np.array(o.matrix_world.translation) - base) * k, 3).tolist(), "range": min(60, x["range"] * k)} for o, x in _lights(args.get("objects"))], "zero": np.round(-base * k, 3).tolist(), **_spots(base, k), "notes": notes}

# ---------------------------------------------------------------- rigging: bones for any model. Everything is counted in Roblox directions, and the zero pose stands straight with the arms hanging down, so R15 moves fit on every person
F3 = np.array(FLIP, np.float64)
NEAR6 = ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))
def _np(m): return np.array([list(r)[:3] for r in m][:3], np.float64)
def _spin(a):  # the same as CFrame.Angles, in radians
    (x, y, z), c, s = a, math.cos, math.sin; return np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]]) @ np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]) @ np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]])
def _angles(r):  # and back
    y = math.asin(max(-1, min(1, r[0, 2]))); return (math.atan2(-r[1, 2], r[2, 2]), y, math.atan2(-r[0, 1], r[0, 0])) if abs(r[0, 2]) < .99999 else (math.atan2(r[2, 1], r[1, 1]), y, 0.0)
def _between(a, b):  # the shortest turn from one direction to another
    a, b = (np.asarray(x, float) / max(np.linalg.norm(x), 1e-9) for x in (a, b)); v, c = np.cross(a, b), float(a @ b)
    if c < -.9999: k = np.cross(a, (1, 0, 0) if abs(a[0]) < .9 else (0, 1, 0)); k /= np.linalg.norm(k); return 2 * np.outer(k, k) - np.eye(3)
    x = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + x + x @ x / (1 + c)
class Skel:  # bones: name, parent, at (its joint), tip, turn (how it stands in the model, seen from the zero pose)
    def __init__(s, bones, kind_="custom", points=()):
        s.kind, s.points = kind_, list(points); s.bones = [{**b, "at": np.array(b["at"], float), "tip": np.array(b["tip"], float), "turn": np.array(b.get("turn") if b.get("turn") is not None else np.eye(3), float)} for b in bones]; s.names = [b["name"] for b in s.bones]; s.i = {n: i for i, n in enumerate(s.names)}; s.up = [s.i.get(b.get("parent") or "", -1) for b in s.bones]; s.off = []
        for b, u in zip(s.bones, s.up): s.off.append(b["at"].copy() if u < 0 else s.bones[u]["turn"].T @ (b["at"] - s.bones[u]["at"]))
    def solve(s, pose):  # pose: name -> x, y, z turn in radians and x, y, z move. Gives where every bone is
        R, P = [], []
        for b, u, o in zip(s.bones, s.up, s.off):
            v = pose.get(b["name"]); r = _spin(v[:3]) if v is not None else np.eye(3); t = o + np.asarray(v[3:6], float) if v is not None and len(v) > 3 else o
            if u < 0: R.append(r); P.append(np.array(t))
            else: R.append(R[u] @ r); P.append(P[u] + R[u] @ t)
        return np.array(R), np.array(P)
    def rest(s): return {b["name"]: (*_angles((s.bones[u]["turn"].T if u >= 0 else np.eye(3)) @ b["turn"]), 0, 0, 0) for b, u in zip(s.bones, s.up)}  # the pose the model was made in
    def bend(s, v, w, R, P):  # the points of the mesh in that pose
        out = np.zeros_like(v)
        for i, b in enumerate(s.bones):
            k = w[:, i] > 0
            if k.any(): out[k] += w[k, i, None] * ((v[k] - b["at"]) @ (R[i] @ b["turn"].T).T + P[i])
        return out
    def pack(s): return json.dumps({"kind": s.kind, "points": s.points, "bones": [{**b, "at": np.round(b["at"], 5).tolist(), "tip": np.round(b["tip"], 5).tolist(), "turn": np.round(b["turn"], 6).tolist()} for b in s.bones]})
    @staticmethod
    def load(ob): d = json.loads(ob["roshift_skel"]); return Skel(d["bones"], d["kind"], d["points"])
def _named(name):  # the model you mean. A wrong name is said, so nothing happens to another model
    if not name or name in bpy.data.collections: return name
    there = [c.name for c in bpy.data.collections if c.get("roshift") and c.all_objects and "roshift_source" not in c]; same = next((n for n in there if n.lower() == name.lower()), None)
    if there and not same: raise ValueError(f"There is no model called {name}. There are: {', '.join(there)}.")
    return same or name
def _rigged(name=None, must=True):  # the bones of a model
    name = _named(name)
    c = bpy.data.collections.get(name or "") or _home_of(); found = next((o for o in (c.all_objects if c else ()) if o.get("roshift_skel")), None) or (None if name else next((o for o in reversed(bpy.data.objects[:]) if o.get("roshift_skel")), None))
    if not found and must: raise ValueError(f"{name or 'That model'} has no bones yet. Use rig_blender first.")
    return found

class _Vox:  # the model filled with little cubes, to see how it is built from the inside
    def __init__(s, v, f, most=60):
        s.low = v.min(0); span = v.max(0) - s.low; s.h = max(span.max() / most, 1e-5); s.low = s.low - s.h * 2.5; s.n = np.ceil(span / s.h).astype(int) + 6; p = (v - s.low) / s.h; votes = np.zeros(s.n, np.int8); skin = np.zeros(s.n, bool); t = p[f]; nor = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        for ax in range(3):  # shoot lines through it from three sides, and count going in and coming out
            a, b = (ax + 1) % 3, (ax + 2) % 3; acc = np.zeros(s.n, np.int16); lo = np.floor(t.min(1)).astype(int); hi = np.ceil(t.max(1)).astype(int); way = np.sign(nor[:, ax]); wide = (hi[:, a] - lo[:, a] + 1) * (hi[:, b] - lo[:, b] + 1)
            for size in np.unique(wide):  # all triangles of the same size together
                for k in np.array_split(np.flatnonzero((wide == size) & (way != 0)), max(1, int((wide == size).sum() * size / 400000))):
                    if not len(k): continue
                    na = (hi[k, a] - lo[k, a] + 1); step = np.arange(size)[None]; ca = lo[k, a][:, None] + step % na[:, None]; cb = lo[k, b][:, None] + step // na[:, None]; x, y = ca + .5003, cb + .5007; A, B, C = (t[k, i] for i in range(3)); den = (B[:, b] - C[:, b]) * (A[:, a] - C[:, a]) + (C[:, a] - B[:, a]) * (A[:, b] - C[:, b]); den = np.where(np.abs(den) < 1e-12, 1e-12, den)[:, None]
                    u = ((B[:, b] - C[:, b])[:, None] * (x - C[:, a][:, None]) + (C[:, a] - B[:, a])[:, None] * (y - C[:, b][:, None])) / den; w = ((C[:, b] - A[:, b])[:, None] * (x - C[:, a][:, None]) + (A[:, a] - C[:, a])[:, None] * (y - C[:, b][:, None])) / den; z = u * A[:, ax][:, None] + w * B[:, ax][:, None] + (1 - u - w) * C[:, ax][:, None]; ok = (u >= 0) & (w >= 0) & (u + w < 1)
                    cz = np.clip(np.floor(z + .5).astype(int), 0, s.n[ax] - 1); idx = [None] * 3; idx[a], idx[b], idx[ax] = ca[ok], cb[ok], cz[ok]; np.add.at(acc, tuple(idx), -np.broadcast_to(way[k][:, None], ok.shape)[ok].astype(np.int16)); idx[ax] = np.clip(np.floor(z[ok]).astype(int), 0, s.n[ax] - 1); skin[tuple(idx)] = True
            votes += np.cumsum(acc, ax) > 0
        s.full = (votes >= 2) | skin
        for _ in range(3):  # pieces that nearly touch belong together
            lab, sizes = s.groups(s.full)
            if len(sizes) < 2 or sizes.max() > .9 * sizes.sum(): break
            s.full = s.grow(s.full)
        lab, sizes = s.groups(s.full); s.main = lab == int(np.argmax(sizes)) + 1 if len(sizes) else s.full; c, left = np.zeros(s.n, np.int16), s.main.copy(); i = 0
        while left.any(): c[left] += 1; left = ~s.grow(~left, i % 2 == 1); i += 1
        s.clear = c
    def grow(s, a, full=False):
        o = a.copy()
        for ax in range(3):
            k = o if full else a; up, dn = np.roll(k, 1, ax), np.roll(k, -1, ax); o = o | up | dn
        return o
    def groups(s, a):  # which cubes hang together
        lab = np.zeros(a.shape, np.int32); left = a.copy(); sizes = []
        while left.any() and len(sizes) < 60:
            now = np.zeros(a.shape, bool); now[tuple(np.argwhere(left)[0])] = True; all_ = now
            while now.any(): now = s.grow(now, True) & left & ~all_; all_ = all_ | now
            sizes.append(int(all_.sum())); lab[all_] = len(sizes); left &= ~all_
        return lab, np.array(sizes)
    def spot(s, p): return tuple(np.clip(np.floor((np.asarray(p) - s.low) / s.h).astype(int), 0, s.n - 1))
    def at(s, c): return s.low + (np.asarray(c, float) + .5) * s.h
    def wave(s, seeds, inside):  # how far from the seeds, going only through the inside. seeds can be many at once
        d = np.full(seeds.shape, 32000, np.int16); d[seeds] = 0; now = seeds; i = 0
        while now.any():
            i += 1; new = now.copy()
            for ax in range(-3, 0):
                k = new if i % 2 else now; new = new | np.roll(k, 1, ax) | np.roll(k, -1, ax)
            now = new & inside & (d == 32000); d[now] = i
        return d
    def routes(s, root):  # the way through the middle from every cube to the root
        import heapq
        c = s.clear; cost = 1 + 7.0 / np.maximum(c, .6) ** 2; best = np.full(s.n, np.inf); back = {}; best[root] = 0; todo = [(0.0, root)]; steps = [(i, j, k, math.sqrt(i * i + j * j + k * k)) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1) if i or j or k]; main, cost_ = s.main, cost
        while todo:
            d, p = heapq.heappop(todo)
            if d > best[p]: continue
            for i, j, k, l in steps:
                q = (p[0] + i, p[1] + j, p[2] + k)
                if main[q]:
                    e = d + l * cost_[q]
                    if e < best[q] - 1e-9: best[q] = e; back[q] = p; heapq.heappush(todo, (e, q))
        return back
    def tree(s, shortest=.11, most=14):  # the thin skeleton inside: one line to every end that sticks out
        c = np.argwhere(s.main); mid = c.mean(0); thick = s.clear[s.main]; score = thick / thick.max() - np.linalg.norm(c - mid, axis=1) / s.n.max() * 1.2; root = tuple(c[int(np.argmax(score))]); back = s.routes(root); on = np.zeros(s.n, bool); on[root] = True; lines = []; cover = np.zeros(s.n, bool)
        grid = np.stack(np.meshgrid(*[np.arange(x) for x in s.n], indexing="ij"), -1)
        def hide(path):
            for p in path[::2] + path[-1:]: r = s.clear[p] * 1.35 + 1.5; lo = [max(0, int(x - r)) for x in p]; hi = [int(x + r) + 2 for x in p]; box_ = tuple(slice(a, b) for a, b in zip(lo, hi)); cover[box_] |= ((grid[box_] - p) ** 2).sum(-1) < r * r
        hide([root, root])
        for _ in range(most):
            d = s.wave(on, s.main); d = np.where(s.main & ~cover & (d < 32000), d, -1); k = int(d.argmax()); tip = tuple(int(x) for x in np.unravel_index(k, d.shape))
            if d[tip] < max(4, shortest * s.n.max()): break
            path = [tip]
            while not on[path[-1]] and path[-1] in back: path.append(back[path[-1]])
            for p in path: on[p] = True
            lines.append(path); hide(path)
        return root, lines
def _even_line(path, n=None, step=None):  # points at the same distance along a line, softened
    p = np.array(path, float)
    for _ in range(3): p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    d = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))); return lambda t: np.array([np.interp(np.asarray(t) * d[-1], d, p[:, i]) for i in range(3)]).T, d[-1]

def _person(vox, v, notes):  # finds the joints of someone with two arms, two legs and a head
    s, h = vox, vox.h; low, high = v.min(0), v.max(0); H = high[1] - low[1]; full = s.main; cx = (s.at(np.argwhere(full)).mean(0))[0]; mid = s.spot((cx, 0, 0))[0]; root, lines = s.tree(); tips = [(s.at(l[0]), l) for l in lines]; J = {}
    k = slice(max(0, mid - 0), mid + 1); gap = [y for y in range(s.n[1]) if s.at((0, y, 0))[1] > low[1] + h * .6 and full[k, y, :].any()]; crotch = s.at((0, gap[0], 0))[1] if gap else low[1] + H * .47
    if not low[1] + H * .2 < crotch < low[1] + H * .62: notes.append("The legs are hard to tell apart, so the hips are where they normally are."); crotch = low[1] + H * .46
    def slab(y):  # the cubes at one height
        j = s.spot((0, y, 0))[1]; return np.argwhere(full[:, j, :])
    def cut_(y, side):  # the middle of one leg at one height
        c = slab(y); x = s.low[0] + (c[:, 0] + .5) * h - cx; c = c[(x * side > h * .5)]; return None if not len(c) else np.array([s.low[0] + (c[:, 0].mean() + .5) * h, y, s.low[2] + (c[:, 1].mean() + .5) * h])
    torso = crotch + (high[1] - crotch) * .22; c = slab(torso); xs = np.unique(c[:, 0]) if len(c) else np.array([mid]); run_ = [mid]
    while run_[-1] + 1 in xs: run_.append(run_[-1] + 1)
    left_ = mid
    while left_ - 1 in xs: left_ -= 1
    W = max((run_[-1] - left_ + 1) * h / 2, H * .07)
    arms = {}
    for side in (-1, 1):
        t = [(abs(p[0] - cx), p, l) for p, l in tips if (p[0] - cx) * side > W * 1.05 and p[1] > low[1] + H * .2]
        if t: arms[side] = max(t, key=lambda x: x[0] + len(x[2]) * h * .2)
    if len(arms) == 1: notes.append("Only one arm was found. The other is its mirror.")
    hipy = crotch + H * .035; ankley = low[1] + max(H * .05, h * 1.5); J["Waist"] = np.array([cx, hipy + (high[1] - hipy) * .14, 0.0]); J["Hips"] = np.array([cx, hipy, 0.0])
    for side, n in ((-1, "Left"), (1, "Right")):
        a = cut_(crotch - H * .05, side); b = cut_(ankley + H * .01, side); a = a if a is not None else np.array([cx + side * W * .5, crotch, 0]); b = b if b is not None else a * (1, 0, 1); hip = np.array([a[0] if abs(a[0] - cx) < W * 1.3 else cx + side * W * .55, hipy, a[2]]); an = np.array([b[0], ankley, b[2]]); foot = slab(low[1] + h); x = s.low[0] + (foot[:, 0] + .5) * h - cx; foot = foot[x * side > 0]
        toe = s.low[2] + (foot[:, 1].min() + .5) * h if len(foot) else an[2] - H * .08; back_ = s.low[2] + (foot[:, 1].max() + .5) * h if len(foot) else an[2]; an[2] = min(back_ - h * .5, max(an[2], toe + (back_ - toe) * .55)); knee = cut_((hipy + ankley) / 2, side); knee = knee if knee is not None else (hip + an) / 2; knee[2] = min(knee[2], (hip[2] + an[2]) / 2) - H * .006; J.update({n + "Hip": hip, n + "Knee": knee, n + "Ankle": an, n + "Toe": np.array([an[0], low[1] + h * .5, toe])})
    for side, n in ((-1, "Left"), (1, "Right")):
        if side not in arms: continue
        _, tip, line = arms[side]; f, long = _even_line([s.at(p) for p in line]); t = np.linspace(0, 1, 80); pts = f(t); c = np.array([s.clear[s.spot(p)] for p in pts], float); inside = np.flatnonzero(np.abs(pts[:, 0] - cx) < W * .96); arm_r = np.median(c[5:max(8, (inside[0] if len(inside) else 60))]); fat = np.flatnonzero(c > arm_r * 1.9); e = min([x for x in (inside[0] if len(inside) else 79, fat[fat > 30][0] if (fat > 30).any() else 79)]); sh = pts[e].copy(); sh[0] = cx + side * max(abs(sh[0] - cx), W * .8)
        arm = pts[:e + 1]; d = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(arm, axis=0), axis=1)))); L = max(d[-1], 1e-6); zone = np.flatnonzero((d / L > .1) & (d / L < .34)); wr = zone[int(np.argmin(c[zone] + np.abs(d[zone] / L - .19) * 6))] if len(zone) else len(arm) // 5; wrist = arm[wr].copy(); m = int(np.argmin(np.abs(d - (d[wr] + L) / 2))); elbow = arm[m].copy(); J.update({n + "Shoulder": sh, n + "Elbow": elbow, n + "Wrist": wrist, n + "Finger": tip.copy()})
    for a, b, side in (("Left", "Right", 1), ("Right", "Left", -1)):
        if a + "Shoulder" in J and b + "Shoulder" not in J:
            for k in ("Shoulder", "Elbow", "Wrist", "Finger"): p = J[a + k].copy(); p[0] = 2 * cx - p[0]; J[b + k] = p
    if "LeftShoulder" not in J:
        notes.append("No arms stick out, so they are where they normally are. Give joints to say where they really are."); sy = crotch + (high[1] - crotch) * .62
        for side, n in ((-1, "Left"), (1, "Right")): J.update({n + "Shoulder": np.array([cx + side * W * .85, sy, 0]), n + "Elbow": np.array([cx + side * W * 1.02, sy - H * .15, 0]), n + "Wrist": np.array([cx + side * W * 1.05, sy - H * .28, 0]), n + "Finger": np.array([cx + side * W * 1.05, sy - H * .36, 0])})
    sy = (J["LeftShoulder"][1] + J["RightShoulder"][1]) / 2; levels = [y for y in np.arange(sy, high[1] - H * .02, h)]; area = []
    for y in levels: c = slab(y); x = s.low[0] + (c[:, 0] + .5) * h; area.append(int((np.abs(x - cx) < W * 1.1).sum()) or 9999)
    if len(levels) > 3: k = int(np.argmin(np.array(area[:max(2, int(len(area) * .6))]) * (1 + np.arange(max(2, int(len(area) * .6))) * .004))); neck = levels[k]
    else: neck = sy + (high[1] - sy) * .2
    def depth(y): c = slab(y); x = s.low[0] + (c[:, 0] + .5) * h - cx; c = c[np.abs(x) < W * .5]; return s.low[2] + (c[:, 1].mean() + .5) * h if len(c) else 0.0
    J["Neck"] = np.array([cx, neck, depth(neck)]); J["Top"] = np.array([cx, high[1], J["Neck"][2]])
    for k in ("Hips", "Waist"): J[k][2] = depth(J[k][1])
    for n in ("Left", "Right"):  # a knee bends forward and an elbow back, also when the model is perfectly straight
        a, b, e = (J[n + k] for k in ("Shoulder", "Wrist", "Elbow")); m = (a + b) / 2
        if np.linalg.norm(e - m) < H * .012: e[2] += H * .008
    gap = max(np.linalg.norm((J["Left" + k] - (cx, 0, 0)) * (-1, 1, 1) - (J["Right" + k] - (cx, 0, 0))) for k in ("Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle"))
    if gap > H * .06: notes.append("Left and right are not the same. Fine if the model itself isn't.")
    elif gap:  # tiny differences come from the cubes, so both sides get the middle
        for k in ("Shoulder", "Elbow", "Wrist", "Finger", "Hip", "Knee", "Ankle", "Toe"):
            l, r = J["Left" + k] - (cx, 0, 0), J["Right" + k] - (cx, 0, 0); m = (l * (-1, 1, 1) + r) / 2; J["Right" + k], J["Left" + k] = m + (cx, 0, 0), m * (-1, 1, 1) + (cx, 0, 0)
    return J, len(arms) == 2
def _person_bones(J, r6=False):
    out = [{"name": "LowerTorso", "parent": "", "at": J["Hips"], "tip": J["Waist"]}, {"name": "UpperTorso", "parent": "LowerTorso", "at": J["Waist"], "tip": J["Neck"]}, {"name": "Head", "parent": "UpperTorso", "at": J["Neck"], "tip": J["Top"]}] if not r6 else [{"name": "Torso", "parent": "", "at": J["Hips"], "tip": J["Neck"]}, {"name": "Head", "parent": "Torso", "at": J["Neck"], "tip": J["Top"]}]
    for n in ("Left", "Right"):
        if r6: a, b = J[n + "Shoulder"], J[n + "Finger"]; out += [{"name": n + " Arm", "parent": "Torso", "at": a, "tip": b, "turn": _between((0, -1, 0), b - a)}, {"name": n + " Leg", "parent": "Torso", "at": J[n + "Hip"], "tip": J[n + "Ankle"]}]; continue
        up = "UpperTorso"
        for a, b, c in (("UpperArm", "Shoulder", "Elbow"), ("LowerArm", "Elbow", "Wrist"), ("Hand", "Wrist", "Finger")): p, q = J[n + b], J[n + c]; way = J[n + "Wrist"] - J[n + "Shoulder"]; out.append({"name": n + a, "parent": up, "at": p, "tip": q, "turn": _between((0, -1, 0), way)}); up = n + a  # an elbow that is a little bent in the model stays a little bent
        up = "LowerTorso"
        for a, b, c in (("UpperLeg", "Hip", "Knee"), ("LowerLeg", "Knee", "Ankle"), ("Foot", "Ankle", "Toe")): out.append({"name": n + a, "parent": up, "at": J[n + b], "tip": J[n + c]}); up = n + a
    return out
def _paw(p, t):  # where the leg turns into a long paw: from there it runs along the floor more than down. None when it has no long paw
    tall = p[0][1] - p[-1][1]; d = p[np.minimum(np.arange(len(p)) + 2, len(p) - 1)] - p[np.maximum(np.arange(len(p)) - 2, 0)]; down = -d[:, 1] / np.maximum(np.linalg.norm(d, axis=1), 1e-9); k = np.flatnonzero((t > .4) & (down < .8) & (p[:, 1] - p[-1][1] < tall * .36))
    return float(t[k[0]]) if len(k) and np.linalg.norm((p[-1] - p[k[0]])[[0, 2]]) > tall * .14 and t[k[0]] < .9 else None
def _animal(vox, v, notes):  # anything else with a body: legs, a head, a tail, wings, arms
    s, h = vox, vox.h; low, high = v.min(0), v.max(0); H, size = high[1] - low[1], max(high - low); root, lines = s.tree(.1); mid = s.at(root); cx = (low[0] + high[0]) / 2; ends = []
    for l in lines:
        f, long = _even_line([s.at(p) for p in l]); t = np.linspace(0, 1, 60); p = f(t); c = np.array([s.clear[s.spot(x)] for x in p], float) * h; body = s.clear[l[-1]] * h; r = np.median(c[3:40]); fat = np.flatnonzero((c > max(r * 1.8, body * .55)) & (t > .35)); e = int(fat[0]) if len(fat) else 59; ends.append({"tip": p[0], "line": p[:e + 1][::-1], "long": long * t[e], "joint": p[e]})
    for e in ends:  # a leg starts at its own side of the body, not in the middle of it
        k = np.abs(e["line"][:, 0] - cx) >= abs(e["tip"][0] - cx) * (.55 if abs(e["tip"][0] - cx) < H * .4 else .2)
        if e["tip"][1] < low[1] + H * .16 and abs(e["tip"][0] - cx) > h * 2 and k.any() and not k[0]: e["line"] = e["line"][int(np.argmax(k)):]; e["joint"] = e["line"][0]; e["long"] = float(np.linalg.norm(np.diff(e["line"], axis=0), axis=1).sum())
    legs = [e for e in ends if e["tip"][1] < low[1] + H * .16 and e["joint"][1] > e["tip"][1] + H * .1]; rest_ = [e for e in ends if not any(e is x for x in legs)]; bones = []; wide = high[0] - low[0]
    if len(legs) < 2: rest_, legs = ends, []
    front = min(rest_, key=lambda e: e["tip"][2] - e["tip"][1] * .35, default=None); head = front if front and (front["tip"][2] < mid[2] - size * .08 or front["tip"][1] > mid[1] + H * .2) and abs(front["tip"][0] - cx) < wide * .2 + h else None; rest_ = [e for e in rest_ if e is not head]; tail = max((e for e in rest_ if abs(e["tip"][0] - cx) < wide * .15 + h and e["tip"][2] > mid[2]), key=lambda e: e["tip"][2], default=None); rest_ = [e for e in rest_ if e is not tail]
    def centre(p): return np.array([cx if abs(p[0] - cx) < wide * .12 + h * 2 else p[0], p[1], p[2]])
    def chain(name, line, n, up, parts_=None):  # bones along a line
        f, long = _even_line(line); ts = parts_ or [i / n for i in range(n)]; ts = [*ts, 1.0]; pts = [f(t) for t in ts]; names = [f"{name}{i + 1}" if n > 1 else name for i in range(n)] if isinstance(name, str) else name
        for i, x in enumerate(names): bones.append({"name": x, "parent": up, "at": pts[i], "tip": pts[i + 1]}); up = x
        return up
    sides = [e for e in ends if abs(e["tip"][0] - cx) > wide * .3 and e["long"] > size * .18]
    if not legs and ends and not any(e["long"] > size * .45 for e in sides):  # a snake, a fish or a worm: one line from the head to the tail
        straight = [e for e in ends if not any(e is x for x in sides)] or ends; a = min(straight, key=lambda e: e["tip"][2]); b = max((e for e in straight if e is not a), key=lambda e: e["tip"][2], default=None); line = np.vstack((a["line"][::-1], b["line"][1:] if b else mid[None])); line = line if line[0][2] < line[-1][2] else line[::-1]; n = max(5, min(10, round(size / max(np.median([s.clear[s.spot(p)] for p in line]) * h * 2.6, size / 10)))); line = [centre(p) for p in line]; fork = [e for e in straight if b and e is not b and e is not a and np.linalg.norm(e["tip"] - b["tip"]) < size * .3]
        if fork: line[-1] = np.mean([line[-1], *[e["tip"] for e in fork]], axis=0); line = [*line[:-max(2, len(line) // 12)], line[-1]]  # the two halves of a tail fin move together
        f, _ = _even_line(line); m = n // 2; pts = [f(i / n) for i in range(n + 1)]; names = ["Head", *[f"Body{i}" for i in range(1, n)]]; bones.append({"name": names[m], "parent": "", "at": pts[m], "tip": pts[m + 1]})
        for i in range(m + 1, n): bones.append({"name": names[i], "parent": names[i - 1], "at": pts[i], "tip": pts[i + 1]})
        for i in range(m - 1, -1, -1): bones.append({"name": names[i], "parent": names[i + 1], "at": pts[i + 1], "tip": pts[i]})
        for e in sides: q = e["joint"]; near = min(bones, key=lambda b: float(_segment(q[None], b["at"], b["tip"])[0])); chain(("Left" if e["tip"][0] < cx else "Right") + "Fin" + ("2" if any(b["name"] == ("Left" if e["tip"][0] < cx else "Right") + "Fin" for b in bones) else ""), e["line"], 1, near["name"])
        return bones, "swimmer"
    pairs = {1: sorted((e for e in legs if e["tip"][0] >= cx), key=lambda e: e["joint"][2]), -1: sorted((e for e in legs if e["tip"][0] < cx), key=lambda e: e["joint"][2])}; n = max(len(pairs[1]), len(pairs[-1]))
    zs = [e["joint"][2] for e in legs] or [mid[2]]; ys = float(np.mean([e["joint"][1] for e in legs])) if legs else mid[1]; zf, zb = min(zs), max(zs); by = max(ys, mid[1] * .6 + ys * .4); hips = np.array([cx, by, zb if zb - zf > size * .12 else mid[2]]); long_body = zb - zf > size * .2
    if long_body: chest = np.array([cx, by, zf]); m = (hips + chest) / 2; bones += [{"name": "Hips", "parent": "", "at": hips, "tip": m}, {"name": "Chest", "parent": "Hips", "at": m, "tip": chest}]
    else: bones.append({"name": "Hips", "parent": "", "at": hips, "tip": np.array([cx, mid[1] + H * .1, mid[2]])})
    spine = "Chest" if long_body else "Hips"
    if head:
        line = [centre(p) for p in head["line"]]; c = np.array([s.clear[s.spot(p)] for p in head["line"]], float); k = int(np.argmin(c[:45])) if len(c) > 20 else 0; L = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1)))); cut_ = .5 if len(line) < 5 else float(np.clip(L[min(k + 3, len(L) - 1)] / max(L[-1], 1e-6), .35, .7)); chain(["Neck", "Head"], line, 2, spine, [0, cut_])
    if tail: n_ = 4 if tail["long"] > size * .3 else 3 if tail["long"] > size * .15 else 2; chain("Tail", [centre(p) for p in tail["line"]], n_, "Hips")
    words = {1: ["Middle"], 2: ["Front", "Back"], 3: ["Front", "Middle", "Back"]}.get(n) or [f"Leg{i + 1}" for i in range(n)]
    for side, label in ((-1, "Left"), (1, "Right")):
        for i, e in enumerate(pairs[side]):
            p = e["line"]; d = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))); t = d / max(d[-1], 1e-6); a, b = p[0], p[-1]; paw = _paw(p, t); end = paw or 1.0; b = p[int(np.searchsorted(t, end))] if paw else b; away = np.linalg.norm(np.cross(p - a, (b - a) / max(np.linalg.norm(b - a), 1e-9)), axis=1) * ((t > (.36 if paw else .25) * end) & (t < .72 * end)); knee = float(t[int(away.argmax())]) if away.max() > e["long"] * (.065 if paw else .05) else (.55 if paw else .48) * end; w = ("" if n == 1 else words[i] if len(words) == n else f"Leg{i + 1}"); up = "Hips" if not long_body or a[2] > (hips[2] + zf) / 2 else "Chest"; chain([f"{w}{label}Upper", f"{w}{label}Lower", f"{w}{label}Foot"], p, 3, up, [0, knee, paw or max(knee + .2, .86)])
    used = {}
    for e in sorted(rest_, key=lambda e: -e["long"])[:8]:
        side = "Left" if e["tip"][0] < cx - h else "Right" if e["tip"][0] > cx + h else ""; flat = side and e["long"] > size * .22 and abs(e["tip"][0] - cx) > wide * .3; word = ("Wing" if flat and legs else "Arm" if flat else "Horn" if e["tip"][1] > mid[1] else "Extra"); used[(word, side)] = i = used.get((word, side), 0) + 1; near = min(bones, key=lambda b: np.linalg.norm(np.cross(b["tip"] - b["at"], e["joint"] - b["at"])) / max(np.linalg.norm(b["tip"] - b["at"]), 1e-6) + max(0, np.linalg.norm(e["joint"] - (b["at"] + b["tip"]) / 2) - np.linalg.norm(b["tip"] - b["at"])))["name"] if word == "Horn" else spine; chain(f"{side}{word}{i if i > 1 else ''}" + ("_" if e["long"] > size * .15 else ""), e["line"], 3 if flat else 2 if e["long"] > size * .15 else 1, near)
    return bones, ("quadruped" if n == 2 else "biped" if n == 1 else f"{len(legs)} legs" if n else "creature")

def _blocks(V):  # a figure built of separate blocks, like the old Roblox ones. Says which piece belongs to which limb
    box_ = [(p.min(0), p.max(0)) for p in V]; low, high = np.min([b[0] for b in box_], 0), np.max([b[1] for b in box_], 0); H, cx = high[1] - low[1], (low[0] + high[0]) / 2; big = [float(np.prod(np.maximum(b - a, 1e-4))) for a, b in box_]; mid = [(a + b) / 2 for a, b in box_]
    if len(V) < 6 or H < (high[2] - low[2]) * 1.3: return None
    def pick(test): k = [i for i in range(len(V)) if test(i)]; return max(k, key=lambda i: big[i]) if k else None
    t = pick(lambda i: abs(mid[i][0] - cx) < H * .05 and low[1] + H * .35 < mid[i][1] < low[1] + H * .75)
    if t is None: return None
    a, b = box_[t]; hang = lambda i: box_[i][1][1] > a[1] + (b[1] - a[1]) * .6 and box_[i][0][1] > low[1] + H * .15 and (box_[i][1] - box_[i][0])[1] > H * .2; got = {"Torso": t, "Head": pick(lambda i: abs(mid[i][0] - cx) < H * .05 and box_[i][0][1] > b[1] - H * .06)}
    for side, n in ((-1, "Left"), (1, "Right")): got[n + " Arm"] = pick(lambda i: (mid[i][0] - cx) * side > (b[0] - a[0]) * .45 and hang(i)); got[n + " Leg"] = pick(lambda i: (mid[i][0] - cx) * side > H * .02 and box_[i][1][1] < a[1] + H * .06 and box_[i][0][1] < low[1] + H * .08 and (box_[i][1] - box_[i][0])[1] > H * .2)
    if None in got.values() or len(set(got.values())) < 6: return None
    who = {}
    for i in range(len(V)):
        gap = {n: float(np.linalg.norm(np.maximum(0, np.maximum(box_[k][0] - mid[i], mid[i] - box_[k][1])))) + .02 * float(np.linalg.norm(mid[i] - mid[k])) for n, k in got.items()}; who[i] = next((n for n, k in got.items() if k == i), None) or min(gap, key=gap.get)
    return got, who
def _blocks_bones(V, got):  # the joints where R6 has them
    b = {n: (V[i].min(0), V[i].max(0)) for n, i in got.items()}; t0, t1 = b["Torso"]; c = (t0 + t1) / 2; out = [{"name": "Torso", "parent": "", "at": c, "tip": np.array([c[0], t1[1], c[2]]), "rigid": True}, {"name": "Head", "parent": "Torso", "at": np.array([c[0], t1[1], c[2]]), "tip": np.array([c[0], b["Head"][1][1], c[2]]), "rigid": True}]
    for side, n in ((-1, "Left"), (1, "Right")):
        a0, a1 = b[n + " Arm"]; m = (a0 + a1) / 2; l0, l1 = b[n + " Leg"]; k = (l0 + l1) / 2; drop = (a1[1] - a0[1]) * .25; out += [{"name": n + " Arm", "parent": "Torso", "at": np.array([t0[0] if side < 0 else t1[0], a1[1] - drop, m[2]]), "tip": np.array([m[0], a0[1], m[2]]), "rigid": True}, {"name": n + " Leg", "parent": "Torso", "at": np.array([k[0], l1[1], k[2]]), "tip": np.array([k[0], l0[1], k[2]]), "rigid": True}]
    return out
def _segment(p, a, b): k = b - a; t = np.clip((p - a) @ k / max(k @ k, 1e-12), 0, 1); return np.linalg.norm(p - a - t[:, None] * k, axis=1)
def _weigh(v, f, sk, vox, only=None):  # how much every point listens to every bone
    _, one, back = np.unique(np.round(v / max(vox.h * .02, 1e-5)).astype(np.int64), axis=0, return_index=True, return_inverse=True); back = back.reshape(-1); u = v[one]; B = len(sk.bones); d = np.empty((len(u), B)); reach = np.empty(B); inside = vox.full; seeds = np.zeros((B, *vox.n), bool)
    for i, b in enumerate(sk.bones):
        a, t = b["at"], b["tip"]; k = max(2, int(np.linalg.norm(t - a) / vox.h * 1.5)); pts = [a + (t - a) * x for x in np.linspace(0, .97, k)]; c = []
        for p in pts:
            q = vox.spot(p); c.append(vox.clear[q]); seeds[(i, *q)] = True
        d[:, i] = _segment(u, a, t); reach[i] = b["r"] if b.get("r") else max(np.mean(c), 1.0) * vox.h
    walk = vox.wave(seeds, inside[None]); q = (u - vox.low) / vox.h - .5; lo = np.floor(q).astype(int); t = q - lo; g, got = np.zeros((len(u), B)), np.zeros((len(u), 1))
    for c in range(8):  # read between the cubes, so it changes smoothly
        o = np.array([c & 1, c >> 1 & 1, c >> 2]); k = np.clip(lo + o, 0, vox.n - 1); part = np.prod(np.where(o, t, 1 - t), 1) * inside[k[:, 0], k[:, 1], k[:, 2]]; g += part[:, None] * walk[:, k[:, 0], k[:, 1], k[:, 2]].T; got += part[:, None]
    g = np.where(got > 1e-6, g / np.maximum(got, 1e-6), 0) * vox.h; d = d + 2 * np.maximum(0, np.minimum(g, 1e5) - d * 1.5 - 3 * vox.h); s = d / reach[None]; w = 1 / (s ** 4 + .004)
    if only is not None: w *= only[one] if only.ndim > 1 else only
    def best(w):
        fifth = -np.partition(-w, 4, axis=1)[:, 4:5] if B > 4 else 0; w = np.maximum(0, w - np.maximum(fifth, .03 * w.max(1, keepdims=True))); return w / np.maximum(w.sum(1, keepdims=True), 1e-12)
    w = best(w); e = np.unique(np.sort(back[np.vstack((f[:, :2], f[:, 1:], f[:, [2, 0]]))], axis=1), axis=0); e = e[e[:, 0] != e[:, 1]]; deg = np.bincount(e.ravel(), minlength=len(u)).astype(float)
    def soften(w, times, where=None):
        for _ in range(times):
            s_ = np.zeros_like(w); np.add.at(s_, e[:, 0], w[e[:, 1]]); np.add.at(s_, e[:, 1], w[e[:, 0]]); n = np.where(deg[:, None] > 0, w * .5 + s_ / np.maximum(deg, 1)[:, None] * .5, w); w = n if where is None else np.where(where[:, None], n, w)
        return w
    w = soften(w, 5); lab = np.arange(len(u))  # which points hang together
    while True:
        m = np.minimum(lab[e[:, 0]], lab[e[:, 1]]); n = lab.copy(); np.minimum.at(n, e[:, 0], m); np.minimum.at(n, e[:, 1], m); n = n[n]
        if (n == lab).all(): break
        lab = n
    solid = np.zeros(len(u), bool)
    for c in np.unique(lab):  # a small loose piece, like a button, an eye or a buckle, moves as one
        k = lab == c; p = u[k]; mean = w[k].mean(0); i = int(mean.argmax()); big = np.linalg.norm(p.max(0) - p.min(0))
        if big < reach[i] * 1.5 or mean[i] > .93 and big < reach[i] * 4 and k.sum() < len(u) * .2: w[k] = mean if mean[i] < .7 else np.eye(B)[i]; solid[k] = True
    return best(w), back, e, u, soften, best, solid, reach
def _fingers(v, sk):  # a point listens to one finger and its hand, never to the finger next to it, and never to the other arm
    sets = {}; ok = np.ones((len(v), len(sk.bones)))
    for i, n in enumerate(sk.names):
        if n[-1:].isdigit(): sets.setdefault(n[:-1], []).append(i)
    d = np.array([np.min([_segment(v, sk.bones[i]["at"], sk.bones[i]["tip"]) / sk.bones[i].get("r", .03) for i in k], 0) for k in sets.values()]); near = d.argmin(0)
    for j, k in enumerate(sets.values()): ok[np.ix_(near != j, k)] = 0
    for i, n in enumerate(sk.names): ok[(v[:, 0] > 0) != n.startswith("Right"), i] *= n == "Root"
    return ok
def _trial(sk):  # poses that show if it bends well: every joint further than a game needs
    out = []; base = sk.rest()
    def put(ways): out.append({**base, **{n: (*_angles(_spin([math.radians(x) for x in a]) @ _spin(base[n][:3])), 0, 0, 0) for n, a in ways.items() if n in sk.i}})
    if "LeftUpperArm" in sk.i and "UpperTorso" in sk.i:
        z = {n: (0, 0, 0, 0, 0, 0) for n in sk.names}; out += [{**z, **{k: (*[math.radians(x) for x in a], 0, 0, 0) for k, a in p.items()}} for p in ({}, {"RightUpperArm": (150, 0, 10), "RightLowerArm": (40, 0, 0), "LeftUpperArm": (35, 0, -25), "LeftLowerArm": (95, 0, 0), "RightUpperLeg": (75, 0, 0), "RightLowerLeg": (-90, 0, 0), "LeftUpperLeg": (-20, 0, 0), "LeftLowerLeg": (-25, 0, 0), "UpperTorso": (-12, 25, 0), "Head": (5, -25, 0)}, {"RightUpperArm": (40, 0, 75), "LeftUpperArm": (40, 0, -75), "RightLowerArm": (70, 0, 0), "LeftLowerArm": (70, 0, 0), "RightUpperLeg": (85, 0, 20), "LeftUpperLeg": (85, 0, -20), "RightLowerLeg": (-110, 0, 0), "LeftLowerLeg": (-110, 0, 0), "UpperTorso": (-25, 0, 0), "Head": (20, 0, 0), "RightFoot": (25, 0, 0), "LeftFoot": (25, 0, 0)})]; return out
    if sk.kind == "first-person arms":
        fist, grab = {}, {}
        for side, n in ((1, "Right"), (-1, "Left")):
            fist.update({n + "LowerArm": (55, 0, 0), n + "Hand": (-20, 0, 0)}); grab.update({n + "LowerArm": (20, 40 * side, 0), n + "Hand": (25, 20 * side, 30 * side)})
            for f in (*FINGERS, "Thumb"):
                for i in range(3): fist[f"{n}{f}{i + 1}"] = (0, side * (78, 88, 55)[i], 0) if f != "Thumb" else (-8 * (i == 0), side * (12, 30, 40)[i], side * (22, 10, 0)[i]); grab[f"{n}{f}{i + 1}"] = (0, side * (35, 45, 30)[i], 0) if f != "Thumb" else (0, side * 10, side * 12)
        put(grab); put(fist); return out
    a, b = {}, {}
    for i, n in enumerate(sk.names):
        u = sk.up[i]
        if u < 0: continue
        way = sk.bones[i]["tip"] - sk.bones[i]["at"]; way = way / max(np.linalg.norm(way), 1e-9); k = 38 if "Foot" not in n else 20; flip = -1 if i % 2 else 1; a[n] = (k * flip * (1 - abs(way[0])), 0, k * .6 * abs(way[0]) * flip); b[n] = (-k * .5 * flip * (1 - abs(way[0])), k * .7 * flip * (1 - abs(way[1])), -k * .5 * flip * abs(way[1]))
    put(a); put(b); return out
def _stretch(sk, u, w, e, f, solid):  # where it tears or folds in those poses
    long = np.linalg.norm(u[e[:, 0]] - u[e[:, 1]], axis=1); real = long > np.percentile(long, 20) * .5; bad = np.zeros(len(u), bool); worst = []
    for p in _trial(sk): q = sk.bend(u, w, *sk.solve(p)); k = np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1) / np.maximum(long, 1e-9); k = np.where(real, k, 1); worst.append(k); t = (k > 2.1) | (k < .18); bad[e[t].ravel()] = True
    k = np.concatenate(worst); k = k[np.isfinite(k)]; return bad & ~solid, float(np.percentile(k, 99)), float(k.max()), float((k > 2.1).mean())
def _bones_to_blender(sk, name, home):  # the same bones as an armature you can see, pose and export
    old = next((o for o in home.all_objects if o.get("roshift_skel")), None)
    if old: a = old.data; bpy.data.objects.remove(old, do_unlink=True); bpy.data.armatures.remove(a)
    arm = bpy.data.armatures.new(name + " Rig"); ob = bpy.data.objects.new(name + " Rig", arm); home.objects.link(ob); arm.display_type = "STICK"; ob.show_in_front = True
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode="EDIT")
    for b in sk.bones:
        x = arm.edit_bones.new(b["name"]); h, t = Vector(F3 @ b["at"]), Vector(F3 @ b["tip"]); x.head = h; x.tail = t if (t - h).length > 1e-3 else h + Vector((0, 0, .1)); x.parent = arm.edit_bones[b["parent"]] if b.get("parent") else None; x.use_connect = False; x.align_roll(Vector((0, -1, 0)) if abs((x.tail - x.head).normalized().y) < .9 else Vector((0, 0, 1)))
    bpy.ops.object.mode_set(mode="OBJECT"); ob["roshift_skel"] = sk.pack()
    for b in ob.pose.bones: b.rotation_mode = "QUATERNION"
    return ob
def _groups(o, sk, w):  # writes the weights into the mesh
    o.vertex_groups.clear()
    for i, n in enumerate(sk.names):
        k = np.flatnonzero(w[:, i] > 0)
        if not len(k): continue
        g = o.vertex_groups.new(name=n); val = np.round(w[k, i], 3)
        for x in np.unique(val):
            if x > 0: g.add(k[val == x].tolist(), float(x), "REPLACE")
def _bind(o, ob):
    for m in [m for m in o.modifiers if m.type == "ARMATURE"]: o.modifiers.remove(m)
    m = o.modifiers.new("Armature", "ARMATURE"); m.object = ob; m.use_deform_preserve_volume = False
def _points_of(sk_names, root, part_of=None):  # the named points, and the bone each belongs to
    c = _home_of(); out = []
    for o in c.all_objects if c else ():
        if "roshift_point" in o: r = F3 @ _np(o.matrix_world.to_3x3().normalized()) @ F3.T; b = o.get("roshift_part") or ""; out.append({"name": o["roshift_point"], "bone": b if b in sk_names else root, "at": np.round(F3 @ np.array(o.matrix_world.translation), 4).tolist(), "turn": np.round(r, 5).tolist()})
    return out
def rig(args):  # the tool rig_blender
    began = time.time(); name = _named(args.get("model")) or _now["name"]; _now["name"] = name; found = [o for o in pieces([name] if name in bpy.data.collections else None) if o.type == "MESH"]; home = _home(); kind_ = args.get("kind") or "auto"; notes, fixed = [], []; given = args.get("bones") or []
    if bpy.context.mode != "OBJECT": bpy.ops.object.mode_set(mode="OBJECT")
    for o in found:
        for m in [m for m in o.modifiers if m.type == "ARMATURE"]: o.modifiers.remove(m)
        o.vertex_groups.clear()
        if o.modifiers or o.data.users > 1: _flat(o)
        if o.matrix_world != Matrix.Identity(4):  # every size and turn goes into the mesh, or it breaks in Roblox
            neg = o.matrix_world.determinant() < 0; o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix.Identity(4)
            if neg: o.data.flip_normals()
    for o in found: o.data.calc_loop_triangles()
    V = [np.array([x.co for x in o.data.vertices], np.float64).reshape(-1, 3) @ F3.T for o in found]; T = [np.array([t.vertices for t in o.data.loop_triangles], np.int64).reshape(-1, 3) for o in found]; off = np.cumsum([0, *map(len, V)]); v = np.vstack(V); f = np.vstack([t + a for t, a in zip(T, off)]); parts = [o.get("roshift_part", "") for o in found]; home_points = [o for o in home.all_objects if "roshift_pivot" in o]; what = ""
    pivots = {o["roshift_pivot"]: (F3 @ np.array(o.matrix_world.translation), F3 @ np.array(json.loads(o["roshift_axis"]))) for o in home_points}
    own = json.loads(home["roshift_arm_bones"]) if home.get("roshift_arm_bones") and kind_ in ("auto", "arms") and not given else None
    if kind_ == "arms" and not own: raise ValueError("Make the arms with rs.arms() first, or give bones with the joints of these arms.")
    if own: given = [{"name": "Root", "at": [0, 0, 0], "tip": [0, -.3, 0]}, *({**b, "parent": b["parent"] or "Root"} for b in own)]; kind_ = "custom"
    blocks = _blocks(V) if kind_ in ("auto", "r6") and not given and not any(parts) and not args.get("joints") else None
    table = None
    if kind_ in ("auto", "mechanical") and any(parts) and not args.get("parents"):  # parts with the names of a Roblox body already say how they hang together
        table = next((t for t in (R15, R6) if sum(p in t for p in set(parts)) >= 6), None)
        if table: args = {**args, "parents": {n: table[n][0] for n in set(parts) if n in table and table[n][0] in set(parts)}, "root": next((n for n in ("LowerTorso", "Torso") if n in parts), None)}
    if blocks: kind_ = "blocks"
    if kind_ == "auto": kind_ = "custom" if given else "mechanical" if any(parts) and len(set(parts)) > 1 else "auto"
    vox = None if kind_ in ("mechanical", "blocks") else _Vox(v, f)
    if vox and vox.main.sum() > 40000: vox = _Vox(v, f, 60 * (40000 / vox.main.sum()) ** (1 / 3))  # a fat shape needs fewer cubes
    for b in given:
        for k in ("at", "tip"):
            if b.get(k) is not None: b[k] = F3 @ np.array(b[k], float)
    if kind_ == "blocks": bones = _blocks_bones(V, blocks[0]); what = "R6, made of blocks"; parts = [blocks[1][i] for i in range(len(V))]
    elif kind_ == "mechanical":  # every rs.part is one solid bone
        names = list(dict.fromkeys(p for p in parts if p)); root = args.get("root") or ("Body" if "Body" not in names else "Root"); up = args.get("parents") or {}; mid = (v.min(0) + v.max(0)) / 2; bones = [{"name": root, "parent": "", "at": F3 @ np.array(args["origin"], float) if args.get("origin") else np.array([mid[0], v[:, 1].min(), mid[2]]), "tip": mid, "rigid": True}]
        if root in names: p = np.vstack([x for x, q in zip(V, parts) if q == root]); bones[0].update(at=(p.min(0) + p.max(0)) / 2, tip=np.array([mid[0], p[:, 1].max(), mid[2]]))
        left = [n for n in names if n != root]; placed = {root}
        for n in up: n in names or notes.append(f"There is no part called {n}. There are: {', '.join(names)}.")
        while left:
            go = [n for n in left if (up.get(n) or root) in placed]
            if not go: raise ValueError(f"The parents go round in a circle or aren't there: {', '.join(left)}.")
            for n in go:
                p = np.vstack([x for x, q in zip(V, parts) if q == n]); at, ax = pivots.get(n, ((p.min(0) + p.max(0)) / 2, None))
                own = next((t[n] for t in (R15, R6) if n in t and table), None) if n not in pivots else None
                if own: at = (p.min(0) + p.max(0)) / 2 + np.array(own[2]) * (p.max(0) - p.min(0)) / np.array(own[3])  # the joint sits where Roblox has it
                elif n not in pivots: notes.append(f"{n} turns around its own middle. rs.pivot says where it really turns or slides.")
                c = (p.min(0) + p.max(0)) / 2; tip = at + ax * .3 if ax is not None and np.linalg.norm(c - at) < .05 else c; bones.append({"name": n, "parent": up.get(n) or root, "at": at, "tip": tip if np.linalg.norm(tip - at) > .01 else at + (0, .2, 0), "rigid": True, **({"axis": np.round(ax, 4).tolist()} if ax is not None else {})}); placed.add(n); left.remove(n)
        what = "mechanical"
    elif given and kind_ in ("custom", "auto"):
        at = {b["name"]: b for b in given}; bones = []
        for b in given:
            if b.get("parent") and b["parent"] not in at: raise ValueError(f"{b['name']} hangs on {b['parent']}, and there is no such bone.")
            kid = next((c for c in given if c.get("parent") == b["name"]), None); tip = b["tip"] if b.get("tip") is not None else kid["at"] if kid else None
            if tip is None: u = at.get(b.get("parent") or ""); way = b["at"] - u["at"] if u else np.array([0, .3, 0]); tip = b["at"] + way * .6
            bones.append({"name": b["name"], "parent": b.get("parent") or "", "at": b["at"], "tip": tip, **({"rigid": True} if b.get("rigid") else {}), **({"r": b["r"]} if b.get("r") else {})})
        order, seen = [], set()
        while len(order) < len(bones):
            go = [b for b in bones if b["name"] not in seen and (not b["parent"] or b["parent"] in seen)]
            if not go: raise ValueError("The bones hang on each other in a circle. One bone has to have no parent.")
            order += go; seen |= {b["name"] for b in go}
        bones = order; what = "first-person arms" if own else "custom"
    else:
        want = {k: F3 @ np.array(p, float) for k, p in (args.get("joints") or {}).items()}; J = None
        if kind_ in ("auto", "humanoid", "r15", "r6"):
            tall = v.max(0) - v.min(0); hint = []; J, sure = _person(vox, v, hint)
            if kind_ == "auto" and not (sure and tall[1] > tall[2] * 1.4 and not any("hard to tell" in x for x in hint)): J = None
            else:
                notes += hint; bad = [k for k in want if k not in J]
                if bad: raise ValueError(f"There is no joint called {', '.join(bad)}. These exist: {', '.join(J)}.")
                J.update(want); bones = _person_bones(J, kind_ == "r6"); what = "R6" if kind_ == "r6" else "humanoid, with the bone names of R15"
        if J is None:
            bones, what = _animal(vox, v, notes)
            for b in bones:
                if b["name"] in want: old = b["at"].copy(); b["at"] = want[b["name"]]; [c.__setitem__("tip", b["at"]) for c in bones if c["name"] == b["parent"] and np.linalg.norm(c["tip"] - old) < vox.h * 3]
            bad = [k for k in want if k not in {b["name"] for b in bones}]
            if bad: raise ValueError(f"There is no bone called {', '.join(bad)}. These exist: {', '.join(b['name'] for b in bones)}.")
    names = [b["name"] for b in bones]; roots = [b["name"] for b in bones if not b.get("parent")]
    if len(set(names)) < len(names): raise ValueError("Two bones have the same name.")
    if len(roots) != 1: raise ValueError(f"A rig needs exactly one bone without a parent. This has {len(roots)}: {', '.join(roots)}.")
    sk = Skel(bones, what, _points_of(names, roots[0])); W = np.zeros((len(v), len(bones))); rigid = {b["name"] for b in bones if b.get("rigid")}; hard = np.zeros(len(v), bool)
    for o, a, b, p in zip(found, off, off[1:], parts):
        if p in sk.i or kind_ == "mechanical": W[a:b, sk.i.get(p, 0)] = 1; hard[a:b] = True
    stretch = {}; soft = ~hard
    if soft.any():
        pick = np.flatnonzero(soft); new = -np.ones(len(v), int); new[pick] = np.arange(len(pick)); sf = new[f]; sf = sf[(sf >= 0).all(1)]; only = np.array([0.0 if b.get("rigid") else 1.0 for b in bones])
        if not only.any(): only[:] = 1
        if own: only = only * np.array([b["name"] != "Root" for b in bones]) * _fingers(v[pick], sk)
        w, back, e, u, soften, best, solid, reach = _weigh(v[pick], sf, sk, vox, only); first = _stretch(sk, u, w, e, sf, solid); now = first
        for i in range(4):  # softer where it tears, until it doesn't
            if not now[0].any() or now[3] < .0004: break
            near = now[0].copy()
            for _ in range(3): near[e[near[e[:, 0]], 1]] = True; near[e[near[e[:, 1]], 0]] = True
            try_ = best(soften(w, 8, near & ~solid)); after = _stretch(sk, u, try_, e, sf, solid)
            if after[3] >= now[3] * .98 and after[2] >= now[2]: break
            w, now = try_, after
        if now is not first: fixed.append(f"Softened the weights around the joints: the worst stretch went from {first[2]:.1f} to {now[2]:.1f} times.")
        W[pick] = w[back]; stretch = {"stretch_99_percent": round(now[1], 2), "stretch_worst": round(now[2], 2), "edges_torn": f"{now[3] * 100:.2f}%"}
        if now[3] > .004: notes.append("Some places stretch a lot when it bends. Look at the picture: move that joint with joints, or give the mesh more faces around it with rs.retopo or a smaller detail.")
    dead = [n for i, n in enumerate(names) if W[:, i].max(initial=0) < .05 and i]
    if dead: notes.append(f"Nothing follows these bones: {', '.join(dead[:8])}.")
    if vox is not None:
        out_ = [b["name"] for b in bones if not vox.grow(vox.grow(vox.full, True), True)[vox.spot(b["at"])]]
        if out_: notes.append(f"These joints lie outside the model: {', '.join(out_[:8])}. Give joints with the right place.")
    flat = [b["name"] for b in bones if np.linalg.norm(b["tip"] - b["at"]) < 1e-3]
    if flat: notes.append(f"These bones have no length: {', '.join(flat)}.")
    ob = _bones_to_blender(sk, name, home)
    for o, a, b in zip(found, off, off[1:]): _groups(o, sk, W[a:b]); _bind(o, ob)
    size = v.max(0) - v.min(0); checks = {"one_root": True, "bones": len(bones), "deepest": max(_deep(sk, i) for i in range(len(bones))), "most_bones_on_a_point": int((W > 0).sum(1).max()), "points_without_bone": int((W.sum(1) < .5).sum()), **stretch}
    out = {"model": name, "kind": what, "skin": bool(soft.any()), "bones": [{"name": b["name"], "parent": b.get("parent") or None, "at": [round(float(x), 2) for x in F3 @ b["at"]]} for b in bones], "checks": checks, **({"points": [f"{p['name']} on {p['bone']}" for p in sk.points]} if sk.points else {}), **({"fixed": fixed} if fixed else {}), **({"notes": notes} if notes else {}), "seconds": round(time.time() - began, 1)}
    if args.get("picture", True): out["png"] = _rig_picture(sk, found, W, off, v, f)
    return out
def _deep(sk, i): return 0 if sk.up[i] < 0 else 1 + _deep(sk, sk.up[i])
def _rig_picture(sk, found, W, off, v, f):  # the bones inside it, and how it bends
    scene = bpy.data.scenes.new("Roshift Look"); made, mats = [], []; shots = []
    try:
        size = float(np.linalg.norm(v.max(0) - v.min(0))); trial = _trial(sk) if sk.kind != "mechanical" and "blocks" not in sk.kind else [{**{n: (0,) * 6 for n in sk.names}, **{b["name"]: (*(np.array(b.get("axis", (1, 0, 0))) * .5), 0, 0, 0) for b in sk.bones[1:]}}]; views = [("bones", (0, -1, .06), None), ("bones", (1, -.05, .06), None), ("bend", (-.7, -1, .35), trial[min(1, len(trial) - 1)]), ("bend", (.7, -1, .35), trial[-1])]
        hot = bpy.data.materials.new("Roshift Bone"); hot.diffuse_color = (1, .32, .02, 1); mats.append(hot)
        def show(pose):
            q = v if pose is None else sk.bend(v, W, *sk.solve(pose)); out = []
            for o, a, b in zip(found, off, off[1:]):
                me = o.data.copy(); me.vertices.foreach_set("co", (q[a:b] @ F3.T).astype(np.float32).ravel()); me.update(); x = bpy.data.objects.new("Roshift Look", me); scene.collection.objects.link(x); out.append(x)
            return q, out
        def sticks():
            bm = bmesh.new()
            for b in sk.bones:
                a, t = Vector(F3 @ b["at"]), Vector(F3 @ b["tip"]); l = (t - a).length; r = max(size * .006, min(l * .1, size * .013)); turn = (t - a).to_track_quat("Z", "Y").to_matrix().to_4x4(); m = Matrix.Translation(a) @ turn; c = [bm.verts.new(m @ Vector(p)) for p in ((0, 0, 0), (r, r, l * .15), (-r, r, l * .15), (-r, -r, l * .15), (r, -r, l * .15), (0, 0, l))]
                for p in ((0, 2, 1), (0, 3, 2), (0, 4, 3), (0, 1, 4), (5, 1, 2), (5, 2, 3), (5, 3, 4), (5, 4, 1)): bm.faces.new([c[i] for i in p])
                bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r * 1.25, matrix=Matrix.Translation(a))
            me = bpy.data.meshes.new("Roshift Look"); bm.to_mesh(me); bm.free(); me.materials.append(hot); x = bpy.data.objects.new("Roshift Look", me); scene.collection.objects.link(x); return x
        hands = np.array([n[-1:].isdigit() or n.endswith("Hand") for n in sk.names]) if sk.kind == "first-person arms" else None; seen = W[:, hands].sum(1) > .5 if hands is not None else slice(None)
        if hands is not None: seen &= v[:, 0] > 0
        textured = any(_maps(s.material) for o in found for s in o.material_slots if s.material); cam = bpy.data.objects.new("Roshift Look", bpy.data.cameras.new("Roshift Look")); scene.collection.objects.link(cam); scene.camera = cam
        for what, way, pose in views:
            q, objs = show(pose); bones_ = sticks() if what == "bones" else None; shots.append(_still(scene, cam, q[seen] @ F3.T, way, 520, 560, xray=.42 if bones_ else 0, textured=textured and not bones_))
            for o in [*objs, *([bones_] if bones_ else [])]: me = o.data; bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(me)
        c = cam.data; bpy.data.objects.remove(cam, do_unlink=True); bpy.data.cameras.remove(c); return _sheet([[shots[2], shots[3]], [shots[0], shots[1]]])
    finally:
        bpy.data.scenes.remove(scene)
        for m in mats: bpy.data.materials.remove(m)
def _still(scene, cam, pts, way, w, h, xray=0, textured=False, lens=50):  # one quick picture with everything in it
    way = Vector(way).normalized(); turn = (-way).to_track_quat("-Z", "Y"); side, up = (np.array(turn @ Vector(x)) for x in ((1, 0, 0), (0, 1, 0))); to = np.array(way); mid = sum(k * ((pts @ k).min() + (pts @ k).max()) / 2 for k in (side, up, to)); p = pts - mid; t = 18 / lens * .94; far = float((p @ to + np.maximum(np.abs(p @ side) / t, np.abs(p @ up) / (t * h / w))).max()); cam.data.lens, cam.data.sensor_width, cam.data.sensor_fit, cam.data.clip_end, cam.data.clip_start = lens, 36, "HORIZONTAL", far * 20 + 100, max(.001, far * .01); cam.location, cam.rotation_euler = Vector(mid) + way * far, turn.to_euler()
    r = scene.render; r.engine = "BLENDER_WORKBENCH"; r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = w, h, 100, True; r.image_settings.file_format = "PNG"; d = scene.display.shading; d.light, d.color_type, d.show_cavity, d.show_shadows, d.cavity_type = "STUDIO", "TEXTURE" if textured else "MATERIAL", True, False, "BOTH"; d.show_xray = bool(xray); d.xray_alpha = xray or 1; scene.view_settings.view_transform = "Standard"; folder = tempfile.mkdtemp(prefix="roshift-")
    try: r.filepath = os.path.join(folder, "a.png"); bpy.ops.render.render(write_still=True, scene=scene.name); p = bpy.data.images.load(r.filepath); px = np.empty(w * h * 4, np.float32); p.pixels.foreach_get(px); bpy.data.images.remove(p)
    finally:
        for x in os.listdir(folder): os.remove(os.path.join(folder, x))
        os.rmdir(folder)
    px = px.reshape(h, w, 4); px[..., :3] = np.minimum(px[..., :3] * 1.4, 1) * px[..., 3:] + np.array((.16, .17, .2), np.float32) * (1 - px[..., 3:]); px[..., 3] = 1; return px
def _sheet(rows):  # pictures side by side, as one file. The first row is the lowest
    px = np.vstack([np.hstack(r) for r in rows]); im = bpy.data.images.new("Roshift Sheet", px.shape[1], px.shape[0]); im.pixels.foreach_set(np.ascontiguousarray(px, np.float32).ravel())
    try: return _png(im, 4096)
    finally: bpy.data.images.remove(im)

# ---------------------------------------------------------------- animation. A Roblox character, R15 or R6, in a scene of its own. Every bone points up, so its angles are exactly the angles Roblox uses
ANIM = "Roshift Animation"
# part: what it hangs on, where the joint is on that one, where the joint is on itself (studs, Roblox directions: x right, y up, -z forward), its size
R15 = {
    "LowerTorso": ("", (0, 2, 0), (0, -.2, 0), (2, .4, 1)), "UpperTorso": ("LowerTorso", (0, .2, 0), (0, -.8, 0), (2, 1.6, 1)), "Head": ("UpperTorso", (0, .8, 0), (0, -.5, 0), (1.2, 1.2, 1.2)),
    **{s + n: v for s, k in (("Left", -1), ("Right", 1)) for n, v in {
        "UpperArm": ("UpperTorso", (k, .563, 0), (-k * .5, .394, 0), (1, 1.169, 1)), "LowerArm": (s + "UpperArm", (0, -.334, 0), (0, .259, 0), (1, 1.052, 1)), "Hand": (s + "LowerArm", (0, -.501, 0), (0, .125, 0), (1, .3, 1)),
        "UpperLeg": ("LowerTorso", (k * .5, -.2, 0), (0, .421, 0), (1, 1.217, 1)), "LowerLeg": (s + "UpperLeg", (0, -.401, 0), (0, .379, 0), (1, 1.193, 1)), "Foot": (s + "LowerLeg", (0, -.547, 0), (0, .102, 0), (1, .3, 1))}.items()}}
R6 = {"Torso": ("", (0, 3, 0), (0, 0, 0), (2, 2, 1)), "Head": ("Torso", (0, 1, 0), (0, -.5, 0), (1.2, 1.2, 1.2)), **{s + n: v for s, k in (("Left", -1), ("Right", 1)) for n, v in {" Arm": ("Torso", (k, .5, 0), (-k * .5, .5, 0), (1, 2, 1)), " Leg": ("Torso", (k, -1, 0), (k * .5, 1, 0), (1, 2, 1))}.items()}}
RIGS = {"R15": R15, "R6": R6}
AS15 = {"Torso": "LowerTorso", "Left Arm": "LeftUpperArm", "Right Arm": "RightUpperArm", "Left Leg": "LeftUpperLeg", "Right Leg": "RightUpperLeg"}  # an R6 move is worked out on the R15 body, so it gets the same weight and life, and is then put on the six blocks
END15 = {"Left Arm": "LeftHand", "Right Arm": "RightHand", "Left Leg": "LeftFoot", "Right Leg": "RightFoot"}
LAG = {"UpperTorso": .02, "Head": .035, "UpperArm": .035, "LowerArm": .06, "Hand": .085}  # seconds each part comes after the hips when follow_through is 1
EASE = {"smooth": ("BEZIER", "AUTO"), "linear": ("LINEAR", "AUTO"), "hold": ("CONSTANT", "AUTO"), "speed_up": ("CUBIC", "EASE_IN"), "slow_down": ("CUBIC", "EASE_OUT"), "overshoot": ("BACK", "EASE_OUT"), "bounce": ("BOUNCE", "EASE_OUT"), "elastic": ("ELASTIC", "EASE_OUT")}
HELD = {"sword": [((.16, .16, .9), (0, 0, 0), "#5a3b26"), ((.75, .16, .14), (0, 0, -.48), "#c9a24a"), ((.34, .08, 3.4), (0, 0, -2.2), "#d5dbe6")], "pistol": [((.2, .6, .3), (0, 0, 0), "#2a2c33"), ((.24, .3, 1.2), (0, .38, -.4), "#4a4e59")], "rifle": [((.2, .6, .3), (0, 0, 0), "#2a2c33"), ((.3, .4, 3), (0, .35, -.7), "#4a4e59"), ((.2, .6, .3), (0, 0, -1.0), "#2a2c33"), ((.26, .5, .9), (0, .2, 1.0), "#6b4a30")], "staff": [((.18, .18, 6), (0, 0, 0), "#7a4a2b"), ((.5, .5, .5), (0, 0, -3), "#7fd0ff")]}
for g in ("pistol", "rifle"): HELD[g] = [((x, z, y), (a, c, -b), m) for (x, y, z), (a, b, c), m in HELD[g]]  # as Roblox holds a tool: an arm straight out in front aims forward
LIMBS = {s + e: (s + a, s + b, s + e) for s in ("Left", "Right") for a, b, e in (("UpperArm", "LowerArm", "Hand"), ("UpperLeg", "LowerLeg", "Foot"))}
OVER = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))  # Roblox directions -> Blender directions, and back
kind = lambda part: part.replace("Left", "").replace("Right", "")

def _turn(a): return Matrix.Rotation(a[0], 3, "X") @ Matrix.Rotation(a[1], 3, "Y") @ Matrix.Rotation(a[2], 3, "Z")  # the same as CFrame.Angles
def _pose(vals, body=R15):  # where every part is, from its angles. part -> (direction, middle)
    out = {}
    for p, (up, on, own, _) in body.items():
        r, at = out[up] if up else (Matrix.Identity(3), Vector((0, 0, 0))); v = vals.get(p) or (0,) * 6; r2 = r @ _turn(v[:3]); out[p] = (r2, at + r @ (Vector(on) + Vector(v[3:])) - r2 @ Vector(own))
    return out
def _curves(action, ob):  # where the curves of an action are. Blender 4.4 and newer keep them one step deeper
    if not hasattr(action, "slots"): ob.animation_data.action = action; return action.fcurves
    slot = action.slots[0] if len(action.slots) else action.slots.new("OBJECT", ob.name); layer = action.layers[0] if len(action.layers) else action.layers.new("Layer"); strip = layer.strips[0] if len(layer.strips) else layer.strips.new(type="KEYFRAME")
    ob.animation_data.action = action; ob.animation_data.action_slot = slot; return strip.channelbag(slot, ensure=True).fcurves
def _curve(where, path, i, points, loop):  # points: (frame, value, ease)
    c = where.new(path, index=i); c.keyframe_points.add(len(points)); c.keyframe_points.foreach_set("co", [x for p in points for x in p[:2]])
    with contextlib.suppress(Exception): c.auto_smoothing = "CONT_ACCEL"
    if loop: m = c.modifiers.new("CYCLES"); m.mode_before = m.mode_after = "REPEAT"  # so it also flows from the end into the start
    for k, p in zip(c.keyframe_points, points): k.interpolation, k.easing = EASE[p[2]]; k.handle_left_type = k.handle_right_type = "AUTO_CLAMPED"
    c.update(); return c
def _piece(ob, home, rest, name, part, size, at, mat, round_=.09):  # one piece that follows one bone
    def fill(bm):
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)))
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(round_, min(size) * .49), segments=4, affect="EDGES", profile=.5)
        bm.transform(OVER.to_4x4()); bm.transform(Matrix.Translation(OVER @ (rest[part][1] + Vector(at)))); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = _bm(name, fill); me.materials.append(_paint("Roshift " + mat, PAINT.get(mat, mat))); me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); o = bpy.data.objects.new(name, me); home.objects.link(o)
    o.vertex_groups.new(name=part).add(list(range(len(me.vertices))), 1, "REPLACE"); m = o.modifiers.new("Armature", "ARMATURE"); m.object = ob; o.hide_select = True; return o
PAINT = {"Skin": "#f0c39a", "Shirt": "#3f7df0", "Sleeve": "#2f63c9", "Trousers": "#454c5e", "Shoes": "#f4f5f7", "Face": "#23252b"}
def _rig(kind_="R15"):  # the character, made once
    ob = next((o for o in bpy.data.objects if o.get("roshift_rig") and o.get("roshift_kind", "R15") == kind_), None); scene = bpy.data.scenes.get(ANIM); body = RIGS[kind_]
    if ob and scene and ob.name in scene.objects: return ob, scene
    if kind_ != "R15": scene = _rig()[1]  # the floor and the cameras are made with the first one
    scene = scene or bpy.data.scenes.new(ANIM); home = bpy.data.collections.new("Roshift Character" if kind_ == "R15" else "Roshift " + kind_); home["roshift_anim"] = True; scene.collection.children.link(home)
    arm = bpy.data.armatures.new(kind_); ob = bpy.data.objects.new(kind_, arm); ob["roshift_rig"] = True; ob["roshift_kind"] = kind_; home.objects.link(ob); arm.display_type = "STICK"; ob.show_in_front = True; rest = _pose({}, body)
    old = [(w, w.scene) for w in bpy.context.window_manager.windows]; layer = scene.view_layers[0]
    for w, _ in old: w.scene = scene
    with bpy.context.temp_override(scene=scene, view_layer=layer, object=ob, active_object=ob, selected_objects=[ob]):
        layer.objects.active = ob; bpy.ops.object.mode_set(mode="EDIT")
        for p, (up, _, own, size) in body.items():
            b = arm.edit_bones.new(p); at = OVER @ (rest[p][1] + Vector(own)); b.head, b.tail = at, at + Vector((0, 0, .35)); b.align_roll(Vector((0, 1, 0))); b.parent = arm.edit_bones[up] if up else None; b.use_connect = False; b.inherit_scale = "NONE"
        bpy.ops.object.mode_set(mode="OBJECT")
    for b in ob.pose.bones: b.rotation_mode = "ZYX"
    add = lambda *a: _piece(ob, home, rest, *a)
    if kind_ == "R6":  # the classic six blocks. A hair smaller than they are, so a leg that slides into the body doesn't flicker
        add("Torso", "Torso", (2, 2, 1), (0, 0, 0), "Shirt", .07); add("Head", "Head", (1.2, 1.2, 1.2), (0, .1, 0), "Skin", .3)
        for s in ("Left", "Right"):
            add(s + " Arm", s + " Arm", (.95, 1.96, .95), (0, 0, 0), "Skin", .07); add(s + " Sleeve", s + " Arm", (.985, .95, .985), (0, .51, 0), "Sleeve", .05)
            add(s + " Leg", s + " Leg", (.95, 1.97, .95), (0, .015, 0), "Trousers", .07); add(s + " Shoe", s + " Leg", (.98, .3, .98), (0, -.85, 0), "Shoes", .05)
    else:
        for p, (_, _, _, s) in R15.items():
            k = kind(p); mat = {"Head": "Skin", "UpperTorso": "Shirt", "LowerTorso": "Trousers", "UpperArm": "Sleeve", "LowerArm": "Skin", "Hand": "Skin", "UpperLeg": "Trousers", "LowerLeg": "Trousers", "Foot": "Shoes"}[k]
            add(p, p, [x - (0 if i == 1 else {"UpperArm": .04, "LowerArm": .1, "Hand": .07, "UpperLeg": .06, "LowerLeg": .12}.get(k, 0)) for i, x in enumerate(s)] if k != "Foot" else (.95, .3, 1.1), (0, 0, 0) if k != "Foot" else (0, 0, -.05), mat, .3 if k == "Head" else .1)
    up = .1 if kind_ == "R6" else 0
    for x in (-.22, .22): add("Eye", "Head", (.13, .26, .06), (x, .1 + up, -.6), "Face", .03)
    add("Mouth", "Head", (.34, .07, .06), (0, -.2 + up, -.6), "Face", .03)
    for name, mat, off in (("Floor", "#33373f", 0), ("Floor Lines", "#474c57", 1)) if kind_ == "R15" else ():  # squares, so you can see if a foot slides
        def fill(bm):
            for x in range(-8, 8):
                for y in range(-10, 10):
                    if (x + y) % 2 == off: bm.faces.new([bm.verts.new((a * 2, b * 2, 0)) for a, b in ((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1))])
        me = _bm(name, fill); me.materials.append(_paint("Roshift " + name, mat)); o = bpy.data.objects.new(name, me); home.objects.link(o); o["roshift_floor"] = True; o.hide_select = True
    me = _bm("Shadow", lambda bm: bmesh.ops.create_circle(bm, cap_ends=True, segments=48, radius=1.35)); me.materials.append(_paint("Roshift Shadow", "#1b1d22")); o = bpy.data.objects.new("Shadow", me); home.objects.link(o); o.location.z = .012; o.scale.y = .8; o.hide_select = True; c = o.constraints.new("COPY_LOCATION"); c.target, c.subtarget, c.use_z = ob, next(iter(body)), False
    for name in ("Corner", "Side") if kind_ == "R15" else (): c = bpy.data.objects.new("Roshift " + name, bpy.data.cameras.new("Roshift " + name)); home.objects.link(c); c.hide_set(True, view_layer=layer); c["roshift_cam"] = name
    for w, s in old: w.scene = s
    return ob, scene
def _only(scene, ob):  # shows one character and hides the other
    for o in scene.objects:
        whose = o if o.get("roshift_rig") else next((m.object for m in o.modifiers if m.type == "ARMATURE"), None) or next((c.target for c in o.constraints if c.type == "COPY_LOCATION"), None)
        if whose: o.hide_render = o.hide_viewport = whose != ob
def _paint(name, color):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.diffuse_color = [*_rgb(color), 1]; m.roughness = .6; return m
def _hold(what, ob):  # something in the right hand, only so you can see it in the pictures
    for o in [o for o in bpy.data.objects if o.get("roshift_held")]: me = o.data; bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(me)
    if not what or what == "nothing": return
    part, low = _hand(ob["roshift_kind"] if "roshift_kind" in ob else "R15"); rest = _pose({}, RIGS[ob.get("roshift_kind", "R15")])
    for size, at, color in HELD[what]: _piece(ob, ob.users_collection[0], rest, "Held", part, size, (at[0], at[1] + low, at[2]), color, .03)["roshift_held"] = what
def _hand(kind_): return ("Right Arm", -.95) if kind_ == "R6" else ("RightHand", 0)  # where a thing is held

def _flip(vals): return [vals[0], -vals[1], -vals[2], *([-vals[3], vals[4], vals[5]] if len(vals) > 3 else [])]  # left <-> right
def _flip_reach(v): return [-v[0], v[1], v[2], *([v[3], -v[4], -v[5]] if len(v) > 3 else [])]
def _swap(p): return p.replace("Left", "§").replace("Right", "Left").replace("§", "Right")
def _keys(args, old, rig="R15"):  # what was asked for -> a tidy list of keyframes, sorted by time
    names, ends = (AS15, END15) if rig == "R6" else ({}, {}); known = ", ".join(R6) + ", or the R15 names" if rig == "R6" else ", ".join(R15)
    keys = {round(k["time"], 4): k for k in (old or [])}
    for t in args.get("remove") or []: keys.pop(next((k for k in keys if abs(k - t) < .008), None), None)
    for i, k in enumerate(args.get("keyframes") or []):
        t = round(float(k["time"]), 4); t = next((x for x in keys if abs(x - t) < .008), t) if old else t; now = {"time": t, "poses": {}, "reach": {}, "ease": k.get("ease") or "smooth"}
        if t < 0 or t > 30: raise ValueError(f"Keyframe {i + 1}: time has to be from 0 to 30 seconds.")
        for p, v in (k.get("poses") or {}).items():
            if p not in R15 and p in AS15 and rig == "R15": raise ValueError(f"Keyframe {i + 1}: {p} is an R6 part. Send rig R6 for an R6 character.")
            p = names.get(p, p)
            if p not in R15: raise ValueError(f"Keyframe {i + 1}: {p} isn't an {rig} part. They are: {known}.")
            if not isinstance(v, (list, tuple)) or len(v) not in (3, 6) or any(isinstance(x, bool) or not isinstance(x, (int, float)) or abs(x) > 3600 for x in v): raise ValueError(f"Keyframe {i + 1}: {p} needs [x, y, z] in degrees, or six numbers to also move it in studs.")
            now["poses"][p] = [float(x) for x in v]
        for p, v in (k.get("reach") or {}).items():
            p = ends.get(p, p)
            if p not in LIMBS: raise ValueError(f"Keyframe {i + 1}: reach works for {', '.join([*LIMBS, *ends])}.")
            if v is not None and (not isinstance(v, (list, tuple)) or len(v) not in (3, 6) or any(isinstance(x, bool) or not isinstance(x, (int, float)) or abs(x) > 3600 for x in v)): raise ValueError(f"Keyframe {i + 1}: reach {p} needs [x, y, z] in studs from the ground under the character, or six numbers to also turn it.")
            now["reach"][p] = v
        if old and t in keys: was = keys[t]; now = {**was, "poses": {**was["poses"], **now["poses"]}, "reach": {**was["reach"], **now["reach"]}, "ease": k.get("ease") or was["ease"]}
        now["reach"] = {p: [float(x) for x in v] for p, v in now["reach"].items() if v is not None}; keys[t] = now
    out = [keys[t] for t in sorted(keys)]
    if len(out) < 2: raise ValueError("An animation needs at least 2 keyframes.")
    if out[0]["time"] != 0: raise ValueError("The first keyframe has to be at time 0.")
    if out[-1]["time"] < .05: raise ValueError("That is too short to see.")
    return out
def _whole(keys, loop, mirror):  # first and last are whole poses, a loop ends how it starts, and mirror makes the other step
    keys = [json.loads(json.dumps(k)) for k in keys]
    if mirror:
        half = keys[-1]["time"]; first = keys[:-1]; keys = first + [{"time": k["time"] + half, "poses": {_swap(p): _flip(v) for p, v in k["poses"].items()}, "reach": {_swap(p): _flip_reach(v) for p, v in k["reach"].items()}, "ease": k["ease"]} for k in first] + [{"time": half * 2, "poses": {}, "reach": {}, "ease": "smooth"}]; loop = True
    a, z = keys[0], keys[-1]; off = []
    if loop:
        for p in R15:
            v, w = z["poses"].get(p), a["poses"].get(p) or [0] * 6
            if v and max(abs(x - y) for x, y in zip((*v, 0, 0, 0)[:6], (*w, 0, 0, 0)[:6])) > 1: off.append(p)
        z["poses"], z["reach"] = {}, dict(a["reach"])
    for p in R15:
        v = a["poses"].setdefault(p, [0] * 6)
        if p in z["poses"]: continue
        if not loop: last = next((k["poses"][p] for k in reversed(keys) if p in k["poses"]), v); v = [x + 360 * round((y - x) / 360) if i < 3 else x for i, (x, y) in enumerate(zip((*v, 0, 0, 0)[:6], (*last, 0, 0, 0)[:6]))]  # what isn't said goes back to how it started, and never turns a flip back
        z["poses"][p] = v
    return keys, loop, off
def _bend(hip, end, r, pole, a, b):  # two bones that reach from hip to end. Gives back both directions, and how far it was too far
    d = end - hip; far = d.length; up = -d / far if far > 1e-6 else Vector((0, 1, 0)); n = max(abs(a - b) + 1e-3, min(a + b - 1e-4, far))
    if pole: x = up.cross(-(r @ Vector(pole)))
    else:  # a knee is a hinge that points where the hips point, and it can't fold flat
        n = max(n, min(a + b, .66)); side = r @ Vector((1, 0, 0)); x = side - up * side.dot(up)
        if x.length < .35: x = x + up.cross(-(r @ Vector((0, .5, -1)))) * (.35 - x.length)
    x = x.normalized() if x.length > 1e-4 else r @ Vector((1, 0, 0)); side = x.cross(up); c = (a * a + n * n - b * b) / (2 * a * n); s = math.sqrt(max(0, 1 - c * c)); knee = hip - up * (a * c) - side * (a * s) ; tip = hip - up * n
    def face(u): u = u.normalized(); return Matrix((x, u, x.cross(u))).transposed()
    return face(hip - knee), face(knee - tip), max(0, far - a - b)
def _sole(at, turn):  # where the ankle is when the foot stands at that place. A tipped foot stands on its toe or heel, and that doesn't move
    side = turn @ Vector((1, 0, 0)); side.y = 0; side = side.normalized() if side.length > .01 else Vector((1, 0, 0)); flat = Matrix((side, Vector((0, 1, 0)), side.cross(Vector((0, 1, 0))))).transposed()
    c = min((Vector((x, 0, z)) for x in (-.45, .45) for z in (-.5, .5)), key=lambda c: (turn @ c).y); return at + flat @ c - turn @ c + turn @ Vector((0, .252, 0))
def _soft(x, s, loop):  # evens out little shakes
    r = max(1, math.ceil(s * 3)); k = np.exp(-np.arange(-r, r + 1) ** 2 / 2 / s / s); k /= k.sum(); n = len(x) - 1; i = np.arange(-r, n + r + 1); y = x[i % n if loop else np.clip(i, 0, n)]
    return np.stack([np.convolve(c, k, "valid") for c in y.reshape(len(y), -1).T], 1).reshape(x.shape)
def _spring(x, w, damp, fps, loop, push=None):  # something loose that hangs on something that moves: comes later, goes a bit too far, settles
    y, v, out, dt, n = np.array(x[0], float), np.zeros_like(x[0], float), np.empty(x.shape), 1 / fps / 6, len(x) - 1
    for turn in range(5 if loop else 1):
        for f in range(n + 1):
            out[f] = y
            if f == n: break
            for j in range(6): t = (j + 1) / 6; v += dt * (w * w * (x[f] + (x[f + 1] - x[f]) * t - y) - 2 * damp * w * v + (0 if push is None else push[f])); y = y + dt * v
    return out
SIZES = np.array([v[3] for v in R15.values()]); MASS = np.array([{"UpperTorso": 4.2, "LowerTorso": 2, "Head": 1.2, "UpperLeg": 1.7, "LowerLeg": .9, "Foot": .3, "UpperArm": .6, "LowerArm": .4, "Hand": .15}[kind(p)] for p in R15]); CUBE = np.array(list(itertools.product((-.5, .5), repeat=3)))
def _middle(vals):  # the middle of the weight, how hard the body is to turn over, and its lowest point
    now = _pose(vals); at = np.array([m for _, m in now.values()]); c = (at * MASS[:, None]).sum(0) / MASS.sum(); d = at - c; low = min((np.array(r) @ (CUBE * s).T)[1].min() + m[1] for (r, m), s in zip(now.values(), SIZES))
    return c, (MASS * (d[:, 1] ** 2 + d[:, 2] ** 2 + (SIZES[:, 1] ** 2 + SIZES[:, 2] ** 2) / 12)).sum(), low
def _stride(all_, keys, loop, n, life):  # someone who walks or runs also moves the hips and turns the chest the other way. Gives only what the poses leave out
    if not loop or not all(s + "Foot" in k["reach"] for s in ("Left", "Right") for k in keys): return
    t = [k["time"] / keys[-1]["time"] * n for k in keys]; at = lambda s, i: np.interp(np.arange(n + 1), t, [k["reach"][s + "Foot"][i] for k in keys]); far, up = at("Left", 2) - at("Right", 2), at("Left", 1) - at("Right", 1); most = np.abs(far).max()
    if most < .5 or far.min() > -.25 * most or far.max() < .25 * most or np.abs(up).max() < .08: return
    far, up = _soft(far[:, None] / most, n * .03, True)[:, 0], _soft(up[:, None] / np.abs(up).max(), n * .04, True)[:, 0]; run = (np.minimum(at("Left", 1), at("Right", 1)) > .12).any(); hips, chest = all_["LowerTorso"], all_["UpperTorso"]; deg = math.radians
    def fill(x, i, add): need = np.ptp(add); x[:, i] += add * life * min(1, max(0, 1.15 - np.ptp(x[:, i]) / need))
    fill(hips, 4, (.2 if run else -.11) * far ** 2); fill(hips, 3, .06 * up); fill(hips, 1, deg(6 if run else 7) * far); fill(hips, 2, deg(4) * up); fill(chest, 1, deg(-15 if run else -13) * far); fill(chest, 2, deg(-5) * up)
    if run and hips[:, 0].mean() + chest[:, 0].mean() > deg(-6): chest[:, 0] -= deg(9) * life
def _drive(all_, keys, loop, fps, life, body):  # an arm that hits gets its power from the body: hips and chest turn back first, then lead the arm. Gives only what the poses leave out
    if loop: return
    n = len(all_["Head"]) - 1; hand = []
    for f in range(n + 1): now = _pose({p: v[f].tolist() for p, v in all_.items() if "Arm" in p}); hand.append([-now[s + "Hand"][1].z for s in ("Left", "Right")])
    hand = np.array(hand); go = hand[:, 1] - hand[:, 0]; go = _soft((go - go[0])[:, None], .03 * fps, False)[:, 0]; size = np.abs(go).max(); fast = np.abs(np.gradient(go)).max() * fps
    if size < .6 or fast < 5: return
    go = go / size * min(1, size / 1.3); i = np.arange(n + 1); at = lambda by: np.interp(i + by * fps, i, go); lead = lambda by: at(by) - .5 * (at(by + .17) - at(by)); end = np.clip(np.minimum(i, n - i) / (.12 * fps), 0, 1); deg = math.radians
    def fill(p, k, add): x = all_[p]; need = max(1e-6, np.ptp(add)); x[:, k] += add * end * life * min(1, max(0, 1.1 - np.ptp(x[:, k]) / need))
    fill("UpperTorso", 1, deg(30) * lead(.035)); fill("UpperTorso", 0, deg(-9) * np.abs(at(.02))); fill("Head", 1, deg(-22) * lead(.035))
    if body != "upper" and all(s + "Foot" in k["reach"] for s in ("Left", "Right") for k in keys): fill("LowerTorso", 1, deg(22) * lead(.06)); fill("LowerTorso", 5, -.28 * (np.abs(at(.05)) - .6 * np.abs(at(.2) - at(.05)))); fill("LowerTorso", 4, -.16 * np.clip(np.abs(at(.16)), 0, 1))
def _live(every, keys, loop, fps, follow, life, holding, body):  # what a real body does by itself: loose parts swing after, the arms hang on moving shoulders, the head and chest feel every landing, and it breathes
    n = len(every) - 1; T = n / fps; row = lambda p: np.array([v.get(p) or [0] * 6 for v in every], float); all_ = {p: row(p) for p in R15}; end = np.ones(n + 1) if loop else np.clip(np.minimum(np.arange(n + 1), np.arange(n, -1, -1)) / (.14 * fps), 0, 1); end = (end * end * (3 - 2 * end))[:, None]
    fixed = {p for e in LIMBS if any(e in k["reach"] for k in keys) for p in LIMBS[e]}; aim = .25 if holding in ("pistol", "rifle") else 1
    for p in R15:
        lag = LAG.get(kind(p), 0) * follow
        if lag > .004 and p not in fixed: x = all_[p]; all_[p] = x + (_spring(x, min(110, 1.25 / lag), .62, fps, loop) - x) * end
    if life:
        _stride(all_, keys, loop, n, life)
        if aim == 1: _drive(all_, keys, loop, fps, life, body)
        back = lambda f: {p: v[f].tolist() for p, v in all_.items()}; where = [_pose(back(f))["UpperTorso"] for f in range(n + 1)]; at = np.array([m for _, m in where]); go = at[n] - at[0]; line = np.arange(n + 1)[:, None] / n * go if loop else 0
        soft = _soft(at - line, .028 * fps, loop); i = np.arange(n + 1); a, b = ((i - 1) % n, (i + 1) % n) if loop else (np.clip(i - 1, 0, n), np.clip(i + 1, 0, n)); push = (soft[a] + soft[b] - 2 * soft) * fps * fps; push = np.stack([np.array(r.transposed()) @ x for (r, _), x in zip(where, push)]); push = np.tanh(push / 90) * 90
        def swing(p, i, force, hz, most):
            if p in fixed: return
            x = _spring(np.zeros(n + 1), math.tau * hz, .4, fps, loop, force); most = math.radians(most); all_[p][:, i] += np.tanh(x / most) * most * end[:, 0] * life * (aim if "Arm" in p or "Hand" in p else 1)
        for s, out in (("Left", -1), ("Right", 1)):
            hang = np.clip(np.cos(all_[s + "UpperArm"][:, 0]) * .8 + .2, .15, 1)
            swing(s + "UpperArm", 0, push[:, 2] * hang * 1.0, 1.9, 16); swing(s + "UpperArm", 2, (-push[:, 1] * out * .65 - push[:, 0] * .6) * hang, 2.1, 14); swing(s + "LowerArm", 0, push[:, 2] * .6 - push[:, 1] * .7, 2.6, 15); swing(s + "Hand", 0, push[:, 1] * -.9, 3.4, 13)
        swing("Head", 0, push[:, 1] * -.5 + push[:, 2] * .45, 2.8, 9); swing("UpperTorso", 0, push[:, 1] * -.28, 2.6, 8)
        turn = np.max([np.abs(np.gradient(all_[p][:, :3], axis=0)).max(1) for p in R15], 0) * fps; still = _soft(np.exp(-(turn / .9) ** 2), .12 * fps, loop) * end[:, 0] * life; once = math.tau * np.arange(n + 1) / n if loop else math.tau * np.arange(n + 1) / fps / 5.2; many = once * max(1, round(T / 3)) if loop else math.tau * np.arange(n + 1) / fps / 3
        if not loop or T >= 1.4:
            deg = math.radians; slow = lambda by: (np.sin(once + by) + .45 * np.sin(2 * once + 1.7 * by + 1)) / 1.2  # two waves, so it doesn't look like a machine
            for p, i, size, wave in (("UpperTorso", 0, deg(2.4), np.sin(many)), ("UpperTorso", 1, deg(2.2), slow(.4)), ("UpperTorso", 2, deg(1.4), slow(2.2)), ("Head", 0, deg(-1.8), np.sin(many - .5)), ("Head", 1, deg(5), slow(-.6)), ("Head", 2, deg(1.6), slow(1.3)), ("LeftUpperArm", 2, deg(-2.6), np.sin(many - .4)), ("RightUpperArm", 2, deg(2.3), np.sin(many - .7)), ("LeftLowerArm", 0, deg(3.4), np.sin(many - .9)), ("RightLowerArm", 0, deg(2.8), np.sin(many - 1.2))):
                if p not in fixed: all_[p][:, i] += size * wave * still * (aim if "Arm" in p else 1)
            if all(s + "Foot" in k["reach"] for s in ("Left", "Right") for k in keys): all_["LowerTorso"][:, 3] += .06 * slow(0) * still; all_["LowerTorso"][:, 4] -= .024 * (1 + np.sin(many - .3)) * still; all_["LowerTorso"][:, 2] += math.radians(1.6) * slow(.3) * still; all_["LowerTorso"][:, 1] += math.radians(2) * slow(.9) * still
    return [{p: v[f].tolist() for p, v in all_.items()} for f in range(n + 1)]
def _fall(every, solved, keys, fps):  # in the air nothing can push: the middle of the weight flies in an arc, and a body that is pulled in turns faster
    n = len(every) - 1; info = [_middle(v) for v in solved]; low = np.array([x[2] for x in info]); flew = []; s = 0; free = np.interp(np.arange(n + 1) / fps, [k["time"] for k in keys], [not any("Foot" in e for e in k["reach"]) for k in keys]); low[(free > .5) & (np.abs(np.gradient([v["LowerTorso"][0] for v in solved])) * fps > 4)] = 1; low[-1] = info[-1][2]
    while s <= n:
        if low[s] <= .09: s += 1; continue
        e = s
        while e < n and low[e + 1] > .09: e += 1
        a, b = s - 1, e + 1; s = e + 1
        if a < 0 or b > n or not .16 <= (b - a) / fps <= 1.7: continue
        now = [json.loads(json.dumps(v)) for v in solved[a:b + 1]]; u = np.linspace(0, 1, b - a + 1); spin = np.array([v["LowerTorso"][0] for v in now]); total = spin[-1] - spin[0]
        if abs(total) > 2.6: ease = 1 / np.array([x[1] for x in info[a:b + 1]]); ease = np.concatenate([[0], np.cumsum((ease[1:] + ease[:-1]) / 2)]); spin = spin[0] + total * ease / ease[-1]
        c = np.array([x[0] for x in info[a:b + 1]]); high = max(0, (c[:, 1] - (c[0, 1] + (c[-1, 1] - c[0, 1]) * u)).max())
        if high < .06 and abs(total) < 2.6: continue
        for i, v in enumerate(now): v["LowerTorso"][0] = spin[i]; v["LowerTorso"][3:] = [x + o for x, o in zip(v["LowerTorso"][3:], c[0] + (c[-1] - c[0]) * u[i] - _middle(v)[0])]
        arc = 4 * u * (1 - u); high = max(high, .55 * 19.6 * ((b - a) / fps) ** 2 / 8 if abs(total) > 2.6 else 0, min(3.5, max([0, *(((.06 - _middle(v)[2]) / arc[i]) for i, v in enumerate(now) if arc[i] > .3)])))  # high enough to get round without touching the ground
        for i, v in enumerate(now): v["LowerTorso"][4] += high * arc[i]; every[a + i] = v
        flew.append((a, b, high))
    return flew
def _animate(keys, loop, fps, follow, ob, action, life=0, holding="nothing", body="whole"):  # writes the curves. Gives back parts that couldn't reach
    curves = _curves(action, ob); [curves.remove(c) for c in list(curves)]; end = keys[-1]["time"]; far = {}
    for p in R15:
        mine = [k for k in keys if p in k["poses"]]; lag = 0 if life else LAG.get(kind(p), 0) * follow; gap = min(y["time"] - x["time"] for x, y in zip(mine, mine[1:])); lag = min(lag, gap * .4)
        if len({tuple(k["poses"][p]) for k in mine}) == 1 and not any(mine[0]["poses"][p]): continue
        at = lambda k: (k["time"] + (lag if loop or 0 < k["time"] < end else 0)) * fps
        for i in range(6):
            pts = [(at(k), (*k["poses"][p], 0, 0, 0)[i], k["ease"]) for k in mine]
            if i > 2 and not any(v for _, v, _ in pts): continue
            _curve(curves, f'pose.bones["{p}"].' + ("location" if i > 2 else "rotation_euler"), i % 3, [(f, math.radians(v) if i < 3 else v, e) for f, v, e in pts], loop)
    help_ = {}
    for e in [e for e in LIMBS if any(e in k["reach"] for k in keys)]:  # where the hand or foot should be, and how much it counts
        mine = [k for k in keys if e in k["reach"]]; full = len(mine) == len(keys)
        help_[e] = [_curve(curves, f'["{e}"]', i, [(k["time"] * fps, (*k["reach"][e], 0, 0, 0)[i], k["ease"]) for k in mine], loop and full) for i in range(6)], None if full else _curve(curves, f'["{e} on"]', 0, [(k["time"] * fps, 1 if e in k["reach"] else 0, k["ease"] if k["ease"] == "hold" else "linear") for k in keys], loop), any(len(k["reach"][e]) > 3 for k in mine)
    n = round(end * fps); every, solved = [], set(); read = _reader(action, ob); start = [read(f) for f in range(n + 1)]
    if life: start = _live([{p: v.get(p) or [0.0] * 6 for p in R15} for v in start], keys, loop, fps, follow, life, holding, body)
    def solve(f, air=False, lift=True):
        vals = {p: list(v) for p, v in start[f].items()}
        def put(limb, new, w=1):
            solved.update(LIMBS[limb])
            for p, m in zip(LIMBS[limb], new):
                if m is None: continue
                v = vals.get(p) or [0] * 6; prev = every[-1].get(p) if every else None
                if w < 1: q, g = _turn(v[:3]).to_quaternion(), m.to_quaternion(); g = -g if q.dot(g) < 0 else g; off = math.degrees(q.rotation_difference(g).angle); m = q.slerp(g, w * max(0, min(1, (165 - off) / 75))).to_matrix()  # a leg that already points the other way isn't pulled back to the ground
                vals[p] = [*(m.to_euler("ZYX", mathutils.Euler(prev[:3], "ZYX")) if prev else m.to_euler("ZYX")), *v[3:]]
        def joint(now, top): r, mid = now[R15[top][0]]; return r, mid + r @ (Vector(R15[top][1]) + Vector((vals.get(top) or (0,) * 6)[3:]))
        for e, (where, on, turned) in help_.items():
            if air: break
            w = 1 if on is None else max(0, min(1, on.evaluate(f)))
            if w <= 0: continue
            top, low, tip = LIMBS[e]; foot = tip.endswith("Foot"); t = [c.evaluate(f) for c in where]; r, hip = joint(_pose(vals), top)
            if foot: sole = _turn([math.radians(x) for x in t[3:]]); goal = _sole(Vector(t[:3]), sole); wide = math.hypot(goal.x - hip.x, goal.z - hip.z); goal.y = min(goal.y, hip.y - math.sqrt(.74 ** 2 - wide * wide)) if wide < .74 and abs(goal.y - hip.y) < .74 else goal.y; u, l, miss = _bend(hip, goal, r, None, .822, .926)
            else:
                out = 1 if tip.startswith("Right") else -1; goal = Vector(t[:3]); lean = Vector((-out * .5, 0, 0))  # the arm hangs half a stud beside its joint
                sole = _turn([math.radians(x) for x in t[3:]]) if turned else None
                for _ in range(6): u, l, miss = _bend(hip + (u @ -lean if _ else r @ -lean), goal + (sole @ Vector((0, .125, 0)) if sole else l @ Vector((0, .125, 0)) if _ else Vector((0, .1, 0))), r, (out * .45, -1, .6), .728, .760)
            if miss > .06 and w > .95:
                wide = math.hypot(goal.x - hip.x, goal.z - hip.z); drop = hip.y - goal.y - math.sqrt(1.74 ** 2 - wide ** 2) if foot and wide < 1.6 and hip.y > goal.y else 0
                if miss > far.get(tip, (0,))[0]: far[tip] = (miss, round(f / fps, 2), drop)
            put(e, (r.transposed() @ u, u.transposed() @ l, l.transposed() @ sole if sole else None), w)
        now = _pose(vals)
        for s in ("Left", "Right") if lift else ():  # a foot that goes a little through the floor is lifted onto it
            sole, mid = now[s + "Foot"]; low = min((mid + sole @ Vector((x, -.15, z))).y for x in (-.45, .45) for z in (-.5, .5)); r, hip = joint(now, s + "UpperLeg"); goal = mid + sole @ Vector((0, .102, 0)) - Vector((0, low, 0))
            if -.8 < low < -.01 and hip.y - goal.y > .3: u, l, _ = _bend(hip, goal, r, None, .822, .926); put(s + "Foot", (r.transposed() @ u, u.transposed() @ l, l.transposed() @ sole))
        every.append(vals)
    flew = []
    if life:
        for f in range(n + 1): solve(f, lift=False)
        flew = _fall(start, every, keys, fps); every.clear(); far.clear()
    up = {f for a, b, _ in flew for f in range(a + 1, b)}
    for f in range(n + 1): solve(f, f in up)
    if life: solved = set(R15)
    dense = {p: [v.get(p, (0, 0, 0))[:3] for v in every] for p in solved}
    for c in [c for h in help_.values() for c in (*h[0], h[1]) if c]: curves.remove(c)
    for p, list_ in dense.items():
        path = f'pose.bones["{p}"].rotation_euler'
        for c in [c for c in curves if c.data_path == path]: curves.remove(c)
        for i in range(3): _curve(curves, path, i, [(f, v[i], "linear") for f, v in enumerate(list_)], loop)
        move = [(v.get(p) or [0] * 6)[3:] for v in every]
        if life and any(abs(x) > 1e-5 for m in move for x in m):
            path = f'pose.bones["{p}"].location'
            for c in [c for c in curves if c.data_path == path]: curves.remove(c)
            for i in range(3): _curve(curves, path, i, [(f, m[i], "linear") for f, m in enumerate(move)], loop)
    return far, [(a / fps, b / fps, h) for a, b, h in flew]
def _blocky(every, reach, body):  # the same move on the six blocks of R6. Arms and legs stay straight, a foot that stands keeps standing, and a leg that is too long slides up into the body, as R6 animators do it
    X, Y, out, prev, sign = Vector((1, 0, 0)), Vector((0, 1, 0)), [], {}, {"Left": -1, "Right": 1}
    def face(u, x): x = x - u * x.dot(u); x = x.normalized() if x.length > .05 else u.orthogonal().normalized(); return Matrix((x, u, x.cross(u))).transposed()
    for vals in every:
        now = _pose(vals); low, lm = now["LowerTorso"]; top, tm = now["UpperTorso"]; hip, neck = lm + low @ Vector((0, -.2, 0)), tm + top @ Vector((0, .8, 0)); new = {}
        T, mid = (Matrix.Identity(3), Vector((0, 3, 0))) if body == "upper" else (face((neck - hip).normalized(), top @ X), (hip + neck) / 2)
        def put(p, r, move): e = (T.transposed() @ r if p != "Torso" else r).to_euler("ZYX", *([prev[p]] if p in prev else [])); prev[p] = e; new[p] = [*e, *move]
        put("Torso", T, mid - Vector((0, 3, 0))); put("Head", now["Head"][0], (0, 0, 0))
        for s, k in sign.items():
            hand, hm = now[s + "Hand"]; pivot = mid + T @ Vector((k, .5, 0)); upper, fore = now[s + "UpperArm"][0], now[s + "LowerArm"][0]; slide = Vector((0, 0, 0))
            if s + "Hand" in reach:  # the hand has to be at that place
                goal = hm + hand @ Vector((0, -.15, 0)); A = upper
                for _ in range(6): d = pivot + A @ Vector((k * .5, 0, 0)) - goal; A = face(d.normalized(), hand @ X) if d.length > .05 else A
                slide = goal - pivot - A @ Vector((k * .5, -1.5, 0)); slide = slide * min(1, .6 / max(1e-6, slide.length))
            else: A = face((upper @ Y + fore @ Y * .6).normalized(), hand @ X)  # mostly where the upper arm points, and a bit to where the elbow bends
            put(s + " Arm", A, T.transposed() @ slide)
            if body == "upper": continue
            foot, fm = now[s + "Foot"]; sole = fm + foot @ Vector((0, -.15, 0)); high = min((fm + foot @ Vector((x, -.15, z))).y for x in (-.45, .45) for z in (-.5, .5)); g = min(1, max(0, (.5 - high) / .45)); g = g * g * (3 - 2 * g)
            hold = mid + T @ Vector((k * .5, -1, 0)); line = hold - sole; bent = (now[s + "UpperLeg"][0] @ Y + now[s + "LowerLeg"][0] @ Y * .6).normalized(); u = line.normalized() * g + bent * (1 - g) if line.length > .3 else bent; u = u.normalized() if u.length > .1 else bent
            L = face(u, foot @ X); end = sole * g + (hold - u * 2) * (1 - g); gap = (hold - end).dot(u) - 2.1
            if gap > 0: end = end + u * gap  # never torn off
            need = min(max(high, 0), .08) - min((end + L @ Vector((x, 0, z))).y for x in (-.5, .5) for z in (-.5, .5))
            if need > 0: end = end + Y * need
            put(s + " Leg", L, T.transposed() @ (end + L @ Vector((k * .5, 2, 0)) - mid) - Vector((k, -1, 0)))
        out.append(new)
    return out
def _write(every, ob, action, loop):  # a finished pose for every frame
    curves = _curves(action, ob); [curves.remove(c) for c in list(curves)]
    for p in every[0]:
        rows = [v[p] for v in every]
        for i in range(6):
            if i < 3 or any(abs(v[i]) > 1e-5 for v in rows): _curve(curves, f'pose.bones["{p}"].' + ("location" if i > 2 else "rotation_euler"), i % 3, [(f, v[i], "linear") for f, v in enumerate(rows)], loop)
def _judge6(read, n, fps, body):  # the mistakes only the blocks can make
    notes, under, inside, deep, jump, prev, lowest = [], {}, {}, {}, {}, None, 9; say = lambda d: ", ".join(f"{k} at {t}s" for k, t in d.items())
    for f in range(n + 1):
        vals = read(f); now = _pose(vals, R6); t = round(f / fps, 2); r, m = now["Torso"]
        for p, v in vals.items():
            if prev and max(abs((x - y + math.pi) % math.tau - math.pi) for x, y in zip(v[:3], prev[p][:3])) * fps > 90 and _turn(v[:3]).to_quaternion().rotation_difference(_turn(prev[p][:3]).to_quaternion()).angle * fps > 75: jump.setdefault(p, t)
        for s, k in (("Left", -1), ("Right", 1)):
            A, am = now[s + " Arm"]; hand = r.transposed() @ (am + A @ Vector((0, -.8, 0)) - m)
            if abs(hand[0]) < .8 and abs(hand[1]) < .9 and abs(hand[2]) < .45: inside.setdefault(f"{s} Arm", t)
            if body == "upper": continue
            L, lm = now[s + " Leg"]; low = min((lm + L @ Vector((x, -1, z))).y for x in (-.5, .5) for z in (-.5, .5)); lowest = min(lowest, low); into = (r.transposed() @ (lm + L @ Vector((0, 1, 0)) - m)).y + 1
            if low < -.12 and low < under.get(s, (0, 0))[0]: under[s] = (low, t)
            if into > .85 and into > deep.get(s, (0, 0))[0]: deep[s] = (into, t)
        prev = vals
    if under: notes.append("Goes under the ground: " + ", ".join(f"{s} Leg by {-l:.2f} studs at {t}s" for s, (l, t) in under.items()) + ". Lift the Torso, or plant it with reach.")
    elif body != "upper" and lowest > .12: notes.append(f"The feet never touch the ground: the lowest they get is {lowest:.2f} studs up. Lower the Torso (fifth number) if it should stand or walk.")
    if deep: notes.append("The body is too low for legs that can't bend: " + ", ".join(f"the {s} Leg goes {d:.2f} studs into the Torso at {t}s" for s, (d, t) in deep.items()) + ". Lift the Torso there, or put the feet further apart.")
    if inside: notes.append(f"Inside the chest: {say(inside)}. Turn it a bit more forward or outward.")
    if jump: notes.append(f"Snaps in a single frame: {say(jump)}. Give it more time, or go the short way round.")
    return notes
def _reader(action, ob):  # frame -> the angles and moves of every part
    find = [(re.match(r'pose\.bones\["([\w ]+)"\]\.(rotation_euler|location)$', c.data_path), c) for c in _curves(action, ob)]; find = [(m[1], c.array_index + (3 if m[2] == "location" else 0), c) for m, c in find if m and (m[1] in R15 or m[1] in R6)]
    def read(f):
        out = {}
        for p, i, c in find: out.setdefault(p, [0.0] * 6)[i] = c.evaluate(f)
        return out
    return read
def _dull(every, fps, loop, speed, flew, body):  # what makes a move look dead. The limits come from measuring real people walk, run, fight and flip
    n = len(every) - 1; T = n / fps; deg = lambda p: np.degrees(np.array([(v.get(p) or [0] * 6)[:3] for v in every], float)); a = {p: deg(p) for p in R15}; wide = {p: np.ptp(x, 0) for p, x in a.items()}; rate = {p: np.linalg.norm(np.gradient(x, axis=0), axis=1) * fps for p, x in a.items()}; out = []; arms = {s: np.hstack((a[s + "UpperArm"], a[s + "LowerArm"])) for s in ("Left", "Right")}; big = max(w.max() for w in wide.values()); whole = body != "upper"
    hips = np.array([(v.get("LowerTorso") or [0] * 6)[3:] for v in every], float); acts = big > 45 and T > .3; twin = np.sqrt(((arms["Left"] * [1, -1, -1, 1, -1, -1] - arms["Right"]) ** 2).mean()); most = max(np.ptp(x, 0).max() for x in arms.values())
    if most > 30 and twin < 4 and not flew: out.append("Both arms do exactly the same, like a robot. Make one 10 to 25 degrees different and let it come 0.05 s later, or give it a job of its own.")
    if most < 3 and T > .8: out.append("The arms hang there dead. Bend the elbows 15 to 30 degrees and let the arms do something.")
    if acts and whole and np.ptp(hips[:, 1]) < .04 and np.ptp(np.linalg.norm(hips[:, [0, 2]], axis=1)) < .08: out.append("The hips stay in one place, so it has no weight. Drop them 0.15 to 0.5 studs when it gets ready and lands, and push them toward the target.")
    if acts and max(wide["UpperTorso"].max(), wide["LowerTorso"].max()) < 10: out.append("Only the arms and legs work. Every strong move comes from the body: turn the hips 15 to 40 degrees first, then the chest 15 to 35.")
    if speed > 2:
        x = a["RightUpperArm"][:, 0] - a["RightUpperArm"][:, 0].mean(); y = a["RightUpperLeg"][:, 0] - a["RightUpperLeg"][:, 0].mean(); same = (x * y).sum() / max(1e-6, math.sqrt((x * x).sum() * (y * y).sum()))
        if wide["RightUpperArm"][0] > 12 and same > .35: out.append("The right arm swings with the right leg. Arms go with the other leg.")
        if speed > 5 and min(a["LeftLowerArm"][:, 0].mean(), a["RightLowerArm"][:, 0].mean()) < 45: out.append("The elbows are too straight for a run. People run with them bent 75 to 115 degrees.")
        if speed > 5 and wide["RightLowerLeg"][0] < 65: out.append("The knees hardly bend for a run. The leg that swings through folds to 100 to 115 degrees, with the heel up behind.")
    if not loop and acts:
        p = max((p for p in R15 if "Arm" in p or "UpperLeg" in p), key=lambda p: rate[p].max()); v = rate[p]; k = int(v.argmax())
        if v[k] > 600:
            i = k
            while i > 0 and v[i] > v[k] * .18: i -= 1
            e = k
            while e < n and v[e] > v[k] * .3: e += 1
            way = a[p][e] - a[p][i]; way = way / max(1e-6, np.linalg.norm(way)); ready = max(((a[q][0] - a[q][max(1, i):k + 1]) @ (way if q == p else w)).max() for q, w in ((p, way), *((q, d * np.sign(a[q][min(n, e)] - a[q][i])) for q in ("LowerTorso", "UpperTorso") for d in np.eye(3))))
            if ready < 8: out.append(f"No wind-up before the fast part at {k / fps:.2f}s. Pull the {'arm' if 'Arm' in p else 'leg'} and the chest back the other way first, for 0.12 to 0.3 s.")
        all_ = _soft(np.mean([rate[p] for p in R15 if "Hand" not in p], 0), 1.2 * fps / 30, False)
        if T > .4 and all_.max() < 1.45 * all_.mean(): out.append("Everything happens at the same speed. Go slowly into the wind-up, very fast through the main moment, and slowly out.")
    for s, e, h in flew:
        t = e - s; real = 19.6 * t * t / 8
        if h < real * .35: out.append(f"Hangs in the air from {s:.2f}s to {e:.2f}s like on strings. Jump about {max(real, .3):.1f} studs higher or make it shorter.")
        elif h > 25 * real: out.append(f"The jump at {s:.2f}s is too quick for its height. Give it {math.sqrt(h / 60 * 8):.2f} s in the air.")
    return out
def _judge(read, n, fps, loop, far, flew=(), conf={}, six=False):  # the mistakes you would only see by looking closely
    notes, under, back, inside, jump, moved, first, prev, speed, lowest, slide, air = [], {}, {}, {}, {}, set(), read(0), None, [], 9, {}, 0; old, every = {}, []
    for f in range(n + 1):
        vals = read(f); every.append(vals); now = _pose(vals); t = round(f / fps, 2); down = 0
        for p, v in vals.items():
            if max(abs(x - y) for x, y in zip(v, first.get(p) or [0] * 6)) > .02: moved.add(p)
            if prev and p in prev and max(abs((x - y + math.pi) % math.tau - math.pi) for x, y in zip(v[:3], prev[p][:3])) * fps > 90 and _turn(v[:3]).to_quaternion().rotation_difference(_turn(prev[p][:3]).to_quaternion()).angle * fps > 75: jump.setdefault(p, t)
        for s in ("Left", "Right"):
            for p, sign, word in ((s + "LowerLeg", 1, "knee"), (s + "LowerArm", -1, "elbow")):
                if (vals.get(p) or [0])[0] * sign > math.radians(8): back.setdefault(f"{s.lower()} {word}", t)
            r, mid = now[s + "Foot"]; low = min((mid + r @ Vector((x, -.15, z)))[1] for x in (-.5, .5) for z in (-.5, .5)); lowest = min(lowest, low)
            if low < -.12: under[s] = min(under.get(s, (0, 0)), (low, t))
            if low < .08:
                down += 1
                if s in old: go = (mid - old[s]) * fps; speed.append(go[2]); slide[s] = slide.get(s, 0) + math.hypot(go[0], go[2]) / fps
                old[s] = mid.copy()
            else: old.pop(s, None)
            tr, tm = now["UpperTorso"]; hand = tr.transposed() @ (now[s + "Hand"][1] - tm)
            if abs(hand[0]) < .85 and abs(hand[1]) < .75 and abs(hand[2]) < .4: inside.setdefault(s.lower() + " hand", t)
        air += not down; prev = vals
    say = lambda d: ", ".join(f"{k} at {t}s" for k, t in d.items())
    if six: under, back, inside, jump, lowest = {}, {}, {}, {}, 0; moved |= {"LowerTorso", "UpperTorso"} if moved & {"LowerTorso", "UpperTorso"} else set()  # for R6 the blocks are looked at, not the body it was worked out on
    if under: notes.append("Goes under the ground: " + ", ".join(f"{s.lower()} foot by {-l:.2f} studs at {t}s" for s, (l, t) in under.items()) + ". Bend the knee more, lift the LowerTorso, or plant the foot with reach.")
    elif lowest > .12: notes.append(f"The feet never touch the ground: the lowest they get is {lowest:.2f} studs up. Lower the LowerTorso (fifth number) if it should stand or walk.")
    if back: notes.append(f"Bends the wrong way: {say(back)}. Knees need x below 0, elbows x above 0.")
    if inside: notes.append(f"Inside the chest: {say(inside)}. Turn the UpperArm a bit more forward or outward.")
    if jump: notes.append(f"Snaps in a single frame: {say(jump)}. Give it more time, or go the short way round.")
    if far: notes.append("Too far to reach: " + ", ".join(f"{p} by {m:.2f} studs at {t}s" + (f" (lower the LowerTorso by {d:.2f} there, or take a shorter step)" if d > 0 else "") for p, (m, t, d) in far.items()) + ". The limb is fully straight there.")
    dead = [] if conf.get("body") == "upper" else [p for p in ("LowerTorso", "UpperTorso", "Head") if p not in moved]
    if six and len(dead) > 1: dead = ["Torso", *dead[2:]]
    if dead: notes.append(f"Never moves: {', '.join(dead)}. A living body always moves a little there, or it looks like a doll.")
    if conf: notes += _dull(every, fps, loop, abs(sorted(speed)[len(speed) // 2]) if loop and speed else 0, flew, conf.get('body'))
    if six: notes = [SIX.get(next((k for k in SIX if x.startswith(k)), ""), x) for x in notes]; notes = [x for x in notes if x]
    out = {}; walk = sorted(speed)[len(speed) // 2] if speed else 0
    if loop and walk > 2: out["ground_speed"] = round(walk, 1)
    elif not loop:
        s = {k: v for k, v in slide.items() if v > .5}
        if s: notes.append("Slides over the ground: " + ", ".join(f"{k.lower()} foot by {v:.1f} studs" for k, v in s.items()) + ". Plant it with the same reach in each keyframe where it stands, also in the last one before a jump and the first one after it.")
    return notes, out
SIX = {"The elbows are": "", "The knees hardly": "", "The arms hang": "The arms hang there dead. Lift them 5 to 15 degrees and let them swing a little.", "Only the arms": "Only the arms and legs work. Every strong move comes from the body: turn the Torso 30 to 60 degrees and lean it 10 to 25."}  # what reads differently without elbows, knees and a waist
def _mark(action, ob, n): return hashlib.sha1(json.dumps([[p, [round(x, 3) for x in v]] for f in range(0, n + 1, max(1, n // 40)) for p, v in sorted(_reader(action, ob)(f).items())]).encode()).hexdigest()
def _back():  # out of the animation scene again, before something is built
    _still_rigs()
    for w in bpy.context.window_manager.windows:
        if w.scene.name == ANIM:
            with contextlib.suppress(Exception):
                if w.screen.is_animation_playing:
                    with bpy.context.temp_override(window=w): bpy.ops.screen.animation_cancel(restore_frame=False)
            w.scene = next((s for s in bpy.data.scenes if s.name == w.scene.get("roshift_from")), None) or next((s for s in bpy.data.scenes if s.name != ANIM), w.scene)
def _find(name):
    a = next((a for a in bpy.data.actions if a.get("roshift_keys") and a.get("roshift_name") == name), None)
    if name and not a: raise ValueError(f"There is no animation called {name}. There are: {', '.join(x['roshift_name'] for x in bpy.data.actions if x.get('roshift_keys')) or 'none yet'}.")
    return a
def animate(args):
    name = str(args["name"])[:60]; was = next((a for a in bpy.data.actions if a.get("roshift_keys") and a.get("roshift_name") == name), None); set_ = json.loads(was["roshift_keys"]) if was else {}
    if args.get("update") and not was: _find(name)
    rig = args.get("rig") or (set_.get("rig") if args.get("update") else None) or "R15"
    if rig not in RIGS: raise ValueError("rig has to be R15 or R6.")
    ob, scene = _rig(rig); ob.animation_data_create()
    if was and not args.get("overwrite") and was.get("roshift_mark") != _mark(was, _rig(set_.get("rig", "R15"))[0], was["roshift_frames"]): raise ValueError(f"The person changed {name} by hand in Blender. Ask them before you replace it, then send overwrite. animation_to_studio sends it with their changes.")
    keep = args.get("update"); pick = lambda k, d: args[k] if args.get(k) is not None else set_.get(k, d) if keep else d
    conf = {"looped": bool(pick("looped", False)), "mirror": bool(pick("mirror", False)), "priority": pick("priority", None), "markers": pick("markers", []), "follow_through": min(1, max(0, pick("follow_through", .5))), "life": min(1, max(0, pick("life", .7))), "holding": pick("holding", "nothing"), "body": pick("body", "whole"), "rig": rig, "keys": _keys(args, set_.get("keys") if keep else None, rig)}
    keys, loop, off = _whole(conf["keys"], conf["looped"], conf["mirror"]); end = keys[-1]["time"]; fps = 60 if end <= 4 else 30; n = max(2, round(end * fps)); conf["looped"] = loop
    if n / fps != end: k = n / fps / end; keys = [{**x, "time": x["time"] * k} for x in keys]
    action = was or bpy.data.actions.new(name); action.use_fake_user = True; action["roshift_name"] = name
    for b in ob.pose.bones: b.location, b.rotation_euler, b.scale = (0, 0, 0), (0, 0, 0), (1, 1, 1)  # nothing left over from the one before
    _only(scene, ob); base = _rig()[0]; base.animation_data_create(); first = base.animation_data.action; work = action if rig == "R15" else bpy.data.actions.get("Roshift Solve") or bpy.data.actions.new("Roshift Solve")
    far, flew = _animate(keys, loop, fps, conf["follow_through"], base, work, conf["life"], conf["holding"], conf["body"]); conf["priority"] = conf["priority"] or ("Movement" if loop else "Action")
    action["roshift_keys"] = json.dumps(conf); action["roshift_fps"], action["roshift_frames"] = fps, n; read = _reader(work, base)
    if rig == "R6": far = {{b: a for a, b in END15.items()}.get(p, p): v for p, v in far.items()}
    notes, more = _judge(read, n, fps, loop, far, flew, conf, rig == "R6")
    if rig == "R6":
        _write(_blocky([read(f) for f in range(n + 1)], {e for k in keys for e in k["reach"]}, conf["body"]), ob, action, loop); base.animation_data.action = first; bpy.data.actions.remove(work)
        read = _reader(action, ob); notes = _judge6(read, n, fps, conf["body"]) + notes; off = list(dict.fromkeys({b: a for a, b in AS15.items()}.get(p, p) for p in off))
    action["roshift_mark"] = _mark(action, ob, n); scene["roshift_kind"] = rig
    if off: notes.insert(0, f"The end didn't match the start for {', '.join(off)}, so the start is used for both.")
    for m in conf["markers"]:
        if m["time"] > end: notes.append(f"The marker {m['name']} comes after the end.")
    _hold(conf["holding"], ob); scene.timeline_markers.clear(); [scene.timeline_markers.new(m["name"], frame=round(m["time"] * fps)) for m in conf["markers"]]
    scene.render.fps, scene.frame_start, scene.frame_end = fps, 0, n - 1 if loop else n; _ground(scene, more.get("ground_speed", 0), n, fps)
    film = _film(scene, ob, read, n, fps, loop); _play(scene, ob)
    return {"name": name, "rig": rig, "seconds": round(n / fps, 3), "looped": loop, "priority": conf["priority"], "keyframes": len(conf["keys"]), **more, **({"notes": notes} if notes else {}), **film}
def _ground(scene, speed, n, fps):  # when it runs on the spot, the floor goes by underneath
    for o in scene.objects:
        if not o.get("roshift_floor"): continue
        o.animation_data_clear(); o.location = (0, 0, 0); o.scale = (1, 1, 1)
        if speed:
            go = speed * n / fps; times = max(1, round(go / 4)); o.scale[1] = go / times / 4; a = bpy.data.actions.get("Roshift Floor " + o.name) or bpy.data.actions.new("Roshift Floor " + o.name); o.animation_data_create(); c = _curves(a, o); [c.remove(x) for x in list(c)]; _curve(c, "location", 1, [(0, 0, "linear"), (n, go, "linear")], False)
def _film(scene, ob, read, n, fps, loop):  # the moving picture: from the corner and from the side
    step = max(1, math.ceil(n / (54 if n / fps < 6 else 80)), round(fps / 30)); frames = list(range(0, n if loop else n + 1, step)); points = [Vector((x, y, 0)) for x in (-1.2, 1.2) for y in (-1, 1)]; held = HELD.get(next((o["roshift_held"] for o in scene.objects if o.get("roshift_held")), ""), [])
    kind_ = ob.get("roshift_kind", "R15"); body = RIGS[kind_]; part, low = _hand(kind_)
    for f in frames:
        now = _pose(read(f), body)
        for p, size, at in [(p, v[3], (0, 0, 0)) for p, v in body.items()] + [(part, s, (a[0], a[1] + low, a[2])) for s, a, _ in held]: r, mid = now[p]; points += [OVER @ (mid + r @ (Vector(at) + Vector([a * b for a, b in zip(c, size)]))) for c in itertools.product((-.5, .5), repeat=3)]
    r = scene.render; r.engine = "BLENDER_WORKBENCH"; w, h = 400, 440; r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = w, h, 100, True; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; r.image_settings.compression = 0
    d = scene.display.shading; d.light, d.color_type, d.show_cavity, d.show_shadows, d.show_specular_highlight, d.cavity_type = "STUDIO", "MATERIAL", True, False, False, "BOTH"; scene.view_settings.view_transform = "Standard"
    sky = np.linspace(.115, .19, h, dtype=np.float32)[:, None, None] * np.array((1, 1.03, 1.12), np.float32)
    folder = tempfile.mkdtemp(prefix="roshift-"); before = scene.frame_start, scene.frame_end, scene.frame_step, scene.camera; shots = {}
    try:
        for view, way in (("Corner", (-.72, -1, .34)), ("Side", (-1, 0, .1))):
            cam = next(o for o in scene.objects if o.get("roshift_cam") == view); way = Vector(way).normalized(); turn = (-way).to_track_quat("-Z", "Y"); side, up = turn @ Vector((1, 0, 0)), turn @ Vector((0, 1, 0)); cam.data.lens = 50; cam.data.sensor_width = 36; cam.data.sensor_fit = "HORIZONTAL"; cam.data.clip_end = 400
            mid = sum((k * (min(p.dot(k) for p in points) + max(p.dot(k) for p in points)) / 2 for k in (side, up, way)), Vector((0, 0, 0))); cam.location = mid + way * max((p - mid).dot(way) + max(abs((p - mid).dot(side)) / .34, abs((p - mid).dot(up)) / (.34 * h / w)) for p in points); cam.rotation_euler = turn.to_euler(); scene.camera = cam
            scene.frame_start, scene.frame_end, scene.frame_step = frames[0], frames[-1], step; r.filepath = os.path.join(folder, view + "_####"); bpy.ops.render.render(animation=True, scene=scene.name)
            for f in frames:
                p = bpy.data.images.load(os.path.join(folder, f"{view}_{f:04d}.png")); px = np.empty(w * h * 4, np.float32); p.pixels.foreach_get(px); bpy.data.images.remove(p); px = px.reshape(h, w, 4); px[..., :3] = np.minimum(px[..., :3] * 1.4, 1) * px[..., 3:] + sky * (1 - px[..., 3:]); shots.setdefault(f, []).append(px)
        r.image_settings.compression = 60
        def write(px):
            hh, ww = px.shape[:2]; px[..., 3] = 1; i = bpy.data.images.new("Roshift Film", ww, hh); i.pixels.foreach_set(np.ascontiguousarray(px, np.float32).ravel()); i.filepath_raw = os.path.join(folder, "out.png"); i.file_format = "PNG"; i.save(); bpy.data.images.remove(i)
            with open(os.path.join(folder, "out.png"), "rb") as f: return base64.b64encode(f.read()).decode()
        line = np.ones((h, 4, 4), np.float32) * .07; whole = {f: np.hstack((s[0], line, s[1])) for f, s in shots.items()}
        out = [{"at": round(f / fps, 4), "png": p} for f, p in zip(frames, _small([whole[f] for f in frames]))]
        some = [frames[round(i * (len(frames) - 1) / 8)] for i in range(9)] if len(frames) > 8 else (frames * 9)[:9]; small = [whole[f][::1, ::1][:h // 2 * 2, :ww_(whole[f])].reshape(h // 2, 2, ww_(whole[f]) // 2, 2, 4).mean((1, 3)) for f in some]; pad = lambda x: np.pad(x, ((6, 6), (6, 6), (0, 0)))
        sheet = np.vstack([np.hstack([pad(small[i * 3 + j]) for j in range(3)]) for i in (2, 1, 0)]); moments = write(sheet)
    finally:
        scene.frame_start, scene.frame_end, scene.frame_step, scene.camera = before
        for f in os.listdir(folder): os.remove(os.path.join(folder, f))
        os.rmdir(folder)
    return {"film": out, "sheet": moments, "moments": [round(f / fps, 2) for f in some]}
def ww_(px): return px.shape[1] // 2 * 2
def _small(pics):  # the same 256 colours in every frame, so a moving picture is a quarter of the size
    tight = [np.clip(p[::-1, :, :3] * 255 + .5, 0, 255).astype(np.uint32) for p in pics]; code = [((p[..., 0] >> 2) << 12) | ((p[..., 1] >> 2) << 6) | (p[..., 2] >> 2) for p in tight]
    count = sum(np.bincount(c.ravel(), minlength=1 << 18) for c in code); used = np.flatnonzero(count); rgb = np.stack((used >> 12, (used >> 6) & 63, used & 63), 1).astype(np.float32) * 4 + 2; weight = np.sqrt(count[used]); boxes = [np.arange(len(used))]
    while len(boxes) < 256:  # split the box with the most different colours in two
        score = [np.ptp(rgb[b], 0).max() * weight[b].sum() ** .5 if len(b) > 1 else 0 for b in boxes]; i = int(np.argmax(score))
        if not score[i]: break
        b = boxes.pop(i); b = b[np.argsort(rgb[b][:, np.ptp(rgb[b], 0).argmax()], kind="stable")]; k = min(len(b) - 1, max(1, int(np.searchsorted(np.cumsum(weight[b]), weight[b].sum() / 2)))); boxes += [b[:k], b[k:]]
    colours = np.array([(rgb[b] * weight[b][:, None]).sum(0) / weight[b].sum() for b in boxes], np.float32); near = np.concatenate([((rgb[i:i + 4096, None] - colours[None]) ** 2).sum(2).argmin(1) for i in range(0, len(rgb), 4096)]); table = np.zeros(1 << 18, np.uint8); table[used] = near
    def part(k, d): return struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d))
    h, w = code[0].shape; head = b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0)) + part(b"PLTE", colours.round().astype(np.uint8).tobytes())
    return [base64.b64encode(head + part(b"IDAT", zlib.compress(np.pad(table[c], ((0, 0), (1, 0))).tobytes(), 9)) + part(b"IEND", b"")).decode() for c in code]
def _play(scene, ob):  # it keeps playing in your Blender window
    for w in bpy.context.window_manager.windows:
        with contextlib.suppress(Exception):
            if w.scene.name != ANIM: scene["roshift_from"] = w.scene.name
            w.scene = scene
            with bpy.context.temp_override(window=w):
                for a in w.screen.areas:
                    if a.type == "VIEW_3D": s = a.spaces.active; s.region_3d.view_perspective = "PERSP"; s.region_3d.view_location = (0, 0, 2.6); s.region_3d.view_distance = 15; s.region_3d.view_rotation = Vector((.72, 1, -.34)).to_track_quat("-Z", "Y"); s.shading.color_type = "MATERIAL"
                if not w.screen.is_animation_playing: bpy.ops.screen.animation_play()
            break
def bake(args):  # what is in Blender now, also what was changed by hand, as keyframes for Roblox
    name = args.get("name"); scene = bpy.data.scenes.get(ANIM); last = scene.get("roshift_kind", "R15") if scene else "R15"; ob = _rig(json.loads(_find(name)["roshift_keys"]).get("rig", "R15") if name else last)[0]; ob.animation_data_create(); now = ob.animation_data.action; action = _find(name) if name else now if now and now.get("roshift_keys") else None
    if not action: raise ValueError("There is no animation yet. Make one with animate_blender first.")
    conf = json.loads(action["roshift_keys"]); fps, n = action["roshift_fps"], action["roshift_frames"]; hand = action.get("roshift_mark") != _mark(action, ob, n)
    if hand: n = max(n, *(int(round(c.range()[1])) for c in _curves(action, ob))) if not conf["looped"] else n
    read = _reader(action, ob); every = [read(f) for f in range(n + 1)]; parts = sorted({p for v in every for p in v if conf.get("body") != "upper" or not (p in ("LowerTorso", "Torso") or "Leg" in p or "Foot" in p)}); rows = np.array([[x for p in parts for x in (v.get(p) or [0] * 6)] for v in every], np.float64); tight = np.array([*([math.radians(.35)] * 3), *([.0045] * 3)] * len(parts))
    if conf["looped"]: rows[-1] = rows[0] + np.round((rows[-1] - rows[0]) / math.tau) * math.tau * (tight > .0046)
    must = {0, n, *(min(n, round(m["time"] * fps)) for m in conf["markers"])}; keep = [0]
    while keep[-1] < n:  # as few keyframes as possible without changing how it looks
        a = keep[-1]; b = a + 1
        while b < n and b not in must and b - a < 12 and len(parts):
            t = np.arange(1, b + 1 - a)[:, None] / (b + 1 - a); 
            if (np.abs(rows[a] + (rows[b + 1] - rows[a]) * t - rows[a + 1:b + 2][:len(t)]) > tight).any(): break
            b += 1
        keep.append(b)
    out = [{"time": round(f / fps, 5), "easing": "Linear", "poses": {p: [*(round(math.degrees(x), 3) for x in rows[f][i * 6:i * 6 + 3]), *(round(x, 4) for x in rows[f][i * 6 + 3:i * 6 + 6])] for i, p in enumerate(parts)}} for f in keep]
    return {"name": action["roshift_name"], "rig": conf.get("rig", "R15"), "keyframes": out, "looped": conf["looped"], "priority": conf["priority"], "markers": conf["markers"], "body": conf.get("body", "whole"), "seconds": round(n / fps, 4), "changed_by_hand": hand}

# ---------------------------------------------------------------- motion for rigs: arms that really hold the weapon, creatures that really walk, and anything by hand
def _unit(v): return np.asarray(v, float) / max(float(np.linalg.norm(v)), 1e-9)
def _base(e, h): e = _unit(e); h = _unit(h - e * (h @ e)) if np.linalg.norm(h - e * (h @ e)) > 1e-6 else _unit(np.cross(e, (.3, .9, .2))); return np.stack((e, np.cross(h, e), h), 1)
def _about(axis, a): x, y, z = _unit(axis); c, s, t = math.cos(a), math.sin(a), 1 - math.cos(a); return np.array([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]])
def _quat(r): return Matrix(r.tolist()).to_quaternion()
def _slerp(a, b, t):  # a turn that lies between two turns
    if t <= 0: return a
    if t >= 1: return b
    return _np(_quat(a).slerp(_quat(b), t).to_matrix())
def _ease01(x): x = np.clip(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10)
def _flow(t, keys):  # goes smoothly through (time, value, value, ...) without stopping at every one, and never shoots past
    k = np.array([x[0] for x in keys], float); v = np.array([x[1:] for x in keys], float); t = np.clip(np.asarray(t, float), k[0], k[-1])
    if len(k) < 2: return np.repeat(v, len(t), 0)
    h = np.maximum(np.diff(k), 1e-6)[:, None]; d = np.diff(v, axis=0) / h; m = np.zeros_like(v); same = d[:-1] * d[1:] > 0; m[1:-1] = np.where(same, 2 * d[:-1] * d[1:] / np.where(same, d[:-1] + d[1:], 1), 0); i = np.clip(np.searchsorted(k, t, "right") - 1, 0, len(k) - 2); s = ((t - k[i]) / h[i, 0])[:, None]; a, b = v[i], v[i + 1]; w = h[i]
    return a * (1 + 2 * s) * (1 - s) ** 2 + m[i] * w * s * (1 - s) ** 2 + b * s * s * (3 - 2 * s) + m[i + 1] * w * s * s * (s - 1)
def _reach(A, T, L1, L2, hinge):  # two bones that reach from A to T. Gives back the joint between them and how far it really came
    d = T - A; far = float(np.linalg.norm(d)); u = d / max(far, 1e-9); go = float(np.clip(far, abs(L1 - L2) * 1.02 + 1e-4, (L1 + L2) * .9995)); h = hinge - u * (hinge @ u); h = _unit(h) if np.linalg.norm(h) > 1e-6 else _unit(np.cross(u, (.2, .1, 1))); a = (L1 * L1 - L2 * L2 + go * go) / (2 * go); return A + u * a + np.cross(h, u) * math.sqrt(max(0, L1 * L1 - a * a)), A + u * go, h, max(0, far - go)
class _Limb:  # an arm or a leg: two bones and what hangs on their end
    def __init__(s, sk, a, b, c, pole=None):
        s.names = a, b, c; A, B, C = (sk.bones[sk.i[n]]["at"] for n in (a, b, c)); s.A, s.B, s.C = A, B, C; s.L1, s.L2 = np.linalg.norm(B - A), np.linalg.norm(C - B); u = _unit(C - A); p = np.asarray(pole, float) if pole is not None else B - A; p = p - u * (p @ u); s.h = _unit(np.cross(u, p)) if np.linalg.norm(p) > 1e-4 else np.array([-1.0, 0, 0]); s.parent = sk.up[sk.i[a]]; s.sk = sk; s.turn = {n: sk.bones[sk.i[n]]["turn"] for n in (a, b, c)}
    def go(s, A, T, R_end, hinge, twist=.55):  # where the three bones stand when the end is at T
        E, W, h, miss = _reach(A, T, s.L1, s.L2, hinge); r1 = _base(E - A, h) @ _base(s.B - s.A, s.h).T; r2 = _base(W - E, h) @ _base(s.C - s.B, s.h).T
        if twist and R_end is not None: q = _quat(r2.T @ R_end); d = _unit(s.C - s.B); a = 2 * math.atan2(float(np.dot(q[1:], d)), q[0]); a = (a + math.pi) % math.tau - math.pi; r2 = r2 @ _about(d, a * twist)
        return (r1, A), (r2, E), (R_end if R_end is not None else r2, W), miss
def _locals(sk, world):  # where bones stand in the model -> how each one turns and moves on the one before. world: name -> (turn from how it was made, place)
    out = {}
    for n, (r, p) in world.items():
        i = sk.i[n]; b, u = sk.bones[i], sk.up[i]; R = r @ b["turn"]
        if u < 0: R0, P0 = np.eye(3), np.zeros(3)
        else: pr, pp = world[sk.names[u]] if sk.names[u] in world else (sk.bones[u]["turn"].T @ np.eye(3) @ sk.bones[u]["turn"], sk.bones[u]["at"]); R0, P0 = pr @ sk.bones[u]["turn"], pp
        out[n] = (*_angles(R0.T @ R), *(R0.T @ (p - P0) - sk.off[i]))
    return out

# ---- clips live in Blender as normal actions, so they can be changed by hand
def _keep_clip(name, sk, ob, frames, conf):  # frames: one pose for every frame
    n = len(frames); rest = np.array([list(map(list, b.matrix_local)) for b in (ob.data.bones[x] for x in sk.names)]); inv = np.linalg.inv(rest); B = len(sk.names); posed = np.zeros((n, B, 4, 4)); posed[..., 3, 3] = 1; f4 = F3
    for f, pose in enumerate(frames):
        R, P = sk.solve(pose)
        for i, b in enumerate(sk.bones): D = f4 @ R[i] @ b["turn"].T @ f4.T; posed[f, i, :3, :3] = D; posed[f, i, :3, 3] = f4 @ P[i] - D @ (f4 @ b["at"])
    posed = posed @ rest[None]; title = f"{name} ({ob.name})"; old = bpy.data.actions.get(title); [bpy.data.actions.remove(old)] if old else None; act = bpy.data.actions.new(title); act.use_fake_user = True; ob.animation_data_create(); where = _curves(act, ob)
    for i, x in enumerate(sk.names):
        u = sk.up[i]; basis = (inv[i] @ rest[u])[None] @ np.linalg.inv(posed[:, u]) @ posed[:, i] if u >= 0 else inv[i][None] @ posed[:, i]; loc = basis[:, :3, 3]; q = np.array([list(_quat(b[:3, :3])) for b in basis])
        for f in range(1, n):
            if q[f] @ q[f - 1] < 0: q[f] = -q[f]
        for path, rows, calm in (("location", loc, (0, 0, 0)), ("rotation_quaternion", q, (1, 0, 0, 0))):
            if np.abs(rows - calm).max() < 1e-5: continue
            for k in range(rows.shape[1]): c = where.new(f'pose.bones["{x}"].{path}', index=k); c.keyframe_points.add(n); c.keyframe_points.foreach_set("co", np.stack((np.arange(n), rows[:, k]), 1).astype(np.float32).ravel()); c.keyframe_points.foreach_set("interpolation", [1] * n); c.update()
    act["roshift_clip"] = json.dumps({**conf, "name": name, "frames": n - 1, "rig": ob.name}); return act
def _read_clip(act, ob):  # the other way round, also after someone changed it in Blender
    sk = Skel.load(ob); conf = json.loads(act["roshift_clip"]); n = conf["frames"] + 1; rest = np.array([list(map(list, ob.data.bones[x].matrix_local)) for x in sk.names]); inv = np.linalg.inv(rest); B = len(sk.names); loc, q = np.zeros((n, B, 3)), np.zeros((n, B, 4)); q[..., 0] = 1
    for c in _curves(act, ob):
        m = re.match(r'pose\.bones\["(.+)"\]\.(rotation_quaternion|location)$', c.data_path)
        if m and m[1] in sk.i: (loc if m[2] == "location" else q)[:, sk.i[m[1]], c.array_index] = [c.evaluate(f) for f in range(n)]
    out = np.zeros((n, B, 6))
    for f in range(n):
        D = [None] * B
        for i in range(B): m = np.eye(4); m[:3, :3] = _np(Matrix.Identity(3)) if q[f, i, 0] > .9999999 else _np(__import__("mathutils").Quaternion(q[f, i]).normalized().to_matrix()); m[:3, 3] = loc[f, i]; u = sk.up[i]; D[i] = (D[u] @ inv[u] @ rest[i] if u >= 0 else rest[i]) @ m
        W = {}
        for i, b in enumerate(sk.bones): d = D[i] @ inv[i]; W[b["name"]] = (F3.T @ d[:3, :3] @ F3, F3.T @ (d[:3, 3] + d[:3, :3] @ (F3 @ b["at"])))
        out[f] = [v for v in _locals(sk, W).values()]
    return sk, conf, out
def _thin(rows, looped):  # as few keys as possible for every bone on its own. rows: frames x 6
    tight = np.array([math.radians(.3)] * 3 + [.003] * 3); rows = rows.copy(); rows[:, :3] = np.unwrap(rows[:, :3], axis=0)
    if np.abs(rows).max() < 1e-4: return []
    if (np.ptp(rows, 0) < tight * .6).all(): return [0]
    keep, todo = {0, len(rows) - 1}, [(0, len(rows) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        t = np.arange(1, b - a)[:, None] / (b - a); off = (np.abs(rows[a] + (rows[b] - rows[a]) * t - rows[a + 1:b]) / tight).max(1); k = int(off.argmax())
        if off[k] > 1: keep.add(a + 1 + k); todo += [(a, a + 1 + k), (a + 1 + k, b)]
    return sorted(keep)
def rig_send(args):  # a model with its bones, for Roblox. Solid pieces hang on one bone, skin bends with up to four
    ob = _rigged(args.get("model")); home = next(c for c in bpy.data.collections if c.get("roshift") and ob.name in c.all_objects); _now["name"] = home.name; sk = Skel.load(ob); dg = bpy.context.evaluated_depsgraph_get(); k = float(args.get("scale") or 1); solid, soft, notes = {}, {}, []; was = ob.data.pose_position; ob.data.pose_position = "REST"; dg.update()
    try:
        for o in pieces([home.name]):
            x = _mesh(o, dg)
            if x is None: continue
            v, f, n, slot, uv = x; w = np.zeros((len(v), len(sk.names)), np.float32); g = {x.index: sk.i[x.name] for x in o.vertex_groups if x.name in sk.i}
            if len(o.data.vertices) != len(v): raise ValueError(f"{o.name} was changed after it got its bones. Use rig_blender again.")
            for q in o.data.vertices:
                for y in q.groups:
                    if y.group in g: w[q.index, g[y.group]] = y.weight
            if not len(g) or w.sum(1).min() < .01: raise ValueError(f"{o.name} has points without a bone. Use rig_blender again.")
            one = np.flatnonzero((w > .001).any(0)); uv = uv if uv is not None else np.zeros((len(f), 3, 2))
            for i in np.unique(slot):
                m = o.material_slots[i].material if i < len(o.material_slots) else None; pick = slot == i; (solid.setdefault((int(one[0]), m.name if m else ""), []) if len(one) == 1 else soft.setdefault((-1, m.name if m else ""), [])).append((v, f[pick], n[pick], uv[pick], w))
    finally: ob.data.pose_position = was
    out = []
    for (bone, mat_), many in [*solid.items(), *soft.items()]:
        info_ = _read(bpy.data.materials.get(mat_) if mat_ else None)
        if info_.pop("picture", None): notes.append(f"{mat_} uses a picture, which doesn't come along. Use texture_blender, or bake_blender for the whole model.")
        off, V, F, N, T, W = 0, [], [], [], [], []
        for v, f, n, t, w in many: V.append(v); F.append(f + off); N.append(n); T.append(t); W.append(w); off += len(v)
        v, f, n, t, w = np.vstack(V) * k, np.vstack(F), np.vstack(N), np.vstack(T), np.vstack(W); key = np.round(v, 4) if bone >= 0 else np.hstack([np.round(v, 4), np.round(w, 2)]); _, first, same = np.unique(key, axis=0, return_index=True, return_inverse=True); v, w, f = np.round(v[first], 4), w[first], same.reshape(-1)[f]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f, n, t = f[ok], n[ok], t[ok]
        for i in range(0, len(f), MOST):
            use, back = np.unique(f[i:i + MOST], return_inverse=True); pv = v[use]; mid = (pv.min(0) + pv.max(0)) / 2; dirs, where = np.unique(np.round(n[i:i + MOST].reshape(-1, 3), 3) + 0.0, axis=0, return_inverse=True)
            out.append({**info_, "bone": sk.names[bone] if bone >= 0 else "", "position": np.round(mid, 4).tolist(), "size": np.round(pv.max(0) - pv.min(0), 4).tolist(), "v": np.round(pv - mid, 4).tolist(), "f": (back.reshape(-1, 3) + 1).tolist(), "n": dirs.tolist(), "fn": (where.reshape(-1, 3) + 1).tolist()})
            if "texture" in info_: spots, on = np.unique(np.round(t[i:i + MOST].reshape(-1, 2) * (1, -1) + (0, 1), 4) + 0.0, axis=0, return_inverse=True); out[-1].update(uv=spots.tolist(), fuv=(on.reshape(-1, 3) + 1).tolist())
            if bone < 0:
                ww = w[use]; top = np.argsort(-ww, axis=1)[:, :4]; val = np.take_along_axis(ww, top, 1); val[val < .005] = 0; val /= val.sum(1, keepdims=True); out[-1]["w"] = [[y for j, x in zip(a, b) if x > 0 for y in (int(j) + 1, round(float(x), 3))] for a, b in zip(top, val)]
    if not out: raise ValueError("That model has no surface.")
    if len(out) > 80: raise ValueError(f"That would be {len(out)} meshes. Use fewer materials, or bake_blender first.")
    low, high = np.min([np.subtract(x["position"], np.array(x["size"]) / 2) for x in out], 0), np.max([np.add(x["position"], np.array(x["size"]) / 2) for x in out], 0); _, P = sk.solve({}); rest = sk.rest(); R, at = sk.solve(rest)
    bones = [{"name": b["name"], "parent": b.get("parent") or "", "at": np.round(b["at"] * k, 5).tolist(), "turn": np.round(b["turn"], 6).tolist()} for b in sk.bones]
    points = [{"name": p["name"], "bone": p.get("bone") or sk.names[0], "position": np.round(np.array(p["at"], float) * k, 4).tolist(), "turn": np.round(np.array(p["turn"], float), 5).tolist() if p.get("turn") is not None else None} for p in sk.points]
    return {"name": home.name, "kind": sk.kind, "scale": k, "meshes": out, "bones": bones, "points": points, "low": np.round(low, 4).tolist(), "high": np.round(high, 4).tolist(), "triangles": sum(len(x["f"]) for x in out), "notes": notes, "clips": [json.loads(a["roshift_clip"])["name"] for a in bpy.data.actions if a.get("roshift_clip") and json.loads(a["roshift_clip"])["rig"] == ob.name]}

def clips(args):  # the clips of a rig as light tracks for Roblox. Every turn counts from how the model was made
    names = args.get("clips"); ob = _rigged(args.get("model")); found = [a for a in bpy.data.actions if a.get("roshift_clip") and json.loads(a["roshift_clip"])["rig"] == ob.name and (not names or json.loads(a["roshift_clip"])["name"] in names)]; out = []
    if names and len(found) < len(names): raise ValueError(f"These clips aren't there: {', '.join(n for n in names if n not in [json.loads(a['roshift_clip'])['name'] for a in found])}.")
    for a in found:
        sk, conf, rows = _read_clip(a, ob); fps = conf["fps"]; tracks = {}; rest = sk.rest(); k = float(args.get("scale") or 1)
        for i, n in enumerate(sk.names):
            r = rows[:, i]; back = _spin(rest[n][:3]).T; stands = np.allclose(back, np.eye(3), atol=1e-5)
            if not stands: r = np.array([(*_angles(back @ _spin(x[:3])), *(back @ x[3:])) for x in r])
            r[:, :3] = np.unwrap(r[:, :3], axis=0); r[:, 3:] *= k; keys = _thin(r, conf["looped"]) or ([0] if np.abs(r[0]).max() > 1e-4 else [])
            if keys: tracks[n] = [[round(k / fps, 4), *(round(math.degrees(x), 2) for x in r[k, :3]), *(round(float(x), 4) for x in r[k, 3:])] for k in keys]
        out.append({"name": conf["name"], "seconds": round(conf["frames"] / fps, 4), "looped": conf["looped"], "priority": conf["priority"], "markers": conf["markers"], "tracks": tracks, **({"speed": conf["speed"]} if conf.get("speed") else {})})
    return {"model": args.get("model") or _home_of().name, "clips": out}

# ---- pictures of it
def _eye(scene, cam, fov=70, w=560, h=340): cam.location = (0, 0, 0); cam.rotation_euler = Vector((0, -1, 0)).to_track_quat("-Z", "Y").to_euler(); cam.data.sensor_fit, cam.data.sensor_height, cam.data.lens, cam.data.clip_start, cam.data.clip_end = "VERTICAL", 24, 12 / math.tan(math.radians(fov) / 2), .05, 200
def _frame_on(cam, pts, way, w, h, lens=42): way = Vector(way).normalized(); turn = (-way).to_track_quat("-Z", "Y"); side, up, to = (np.array(x) for x in (turn @ Vector((1, 0, 0)), turn @ Vector((0, 1, 0)), way)); mid = sum(k * ((pts @ k).min() + (pts @ k).max()) / 2 for k in (side, up, to)); p = pts - mid; t = 18 / lens * .94; far = float((p @ to + np.maximum(np.abs(p @ side) / t, np.abs(p @ up) / (t * h / w))).max()); cam.data.sensor_fit, cam.data.sensor_width, cam.data.lens, cam.data.clip_start, cam.data.clip_end = "HORIZONTAL", 36, lens, max(.01, far * .01), far * 20 + 50; cam.location = Vector(mid) + way * far; cam.rotation_euler = turn.to_euler()
def _shoot(obs, acts, fps, frames, view, w, h, ground=False):  # the frames of one clip, seen by one camera
    scene = bpy.data.scenes.new("Roshift Shoot"); cam = bpy.data.objects.new("Roshift Shoot", bpy.data.cameras.new("Roshift Shoot")); scene.collection.objects.link(cam); scene.camera = cam; folder = tempfile.mkdtemp(prefix="roshift-"); out = []; floor = None
    try:
        for o in obs: scene.collection.objects.link(o)
        for ob, act in acts: ob.data.pose_position = "POSE"; ob.animation_data_create(); _curves(act, ob); [setattr(b, "matrix_basis", Matrix()) for b in ob.pose.bones]  # a bone this clip leaves alone must not keep the pose of the one before
        view(cam); r = scene.render; r.engine = "BLENDER_WORKBENCH"; r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = w, h, 100, True; r.image_settings.file_format = "PNG"; r.image_settings.compression = 0; r.fps = fps; d = scene.display.shading; d.light, d.show_cavity, d.cavity_type, d.show_shadows = "STUDIO", True, "BOTH", False; d.color_type = "TEXTURE" if any(_maps(s.material) for o in obs if o.type == "MESH" for s in o.material_slots if s.material) else "MATERIAL"; scene.view_settings.view_transform = "Standard"; scene.display.render_aa = "5"
        if ground: me = _bm("Roshift Shoot", lambda bm: bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=ground)); m = bpy.data.materials.new("Roshift Shoot"); m.diffuse_color = (.05, .055, .065, 1); me.materials.append(m); floor = bpy.data.objects.new("Roshift Shoot", me); scene.collection.objects.link(floor)
        sky = np.linspace(.13, .24, h, dtype=np.float32)[:, None, None] * np.array((1, 1.05, 1.18), np.float32)
        frames = list(frames); runs, i = [], 0  # rendered as a film: a single picture would keep the pose of the one before
        while i < len(frames):
            j = i + 1; step = frames[j] - frames[i] if j < len(frames) else 1
            while j < len(frames) and frames[j] - frames[j - 1] == step: j += 1
            runs.append((frames[i], frames[j - 1], step)); i = j
        r.filepath = os.path.join(folder, "a_####"); scene.timeline_markers.clear()
        for a, b, step in runs: scene.frame_start, scene.frame_end, scene.frame_step = a, b, step; bpy.ops.render.render(animation=True, scene=scene.name)
        for f in frames: p = bpy.data.images.load(os.path.join(folder, f"a_{f:04d}.png")); px = np.empty(w * h * 4, np.float32); p.pixels.foreach_get(px); bpy.data.images.remove(p); px = px.reshape(h, w, 4); px[..., :3] = np.minimum(px[..., :3] * 1.4, 1) * px[..., 3:] + sky * (1 - px[..., 3:]); px[..., 3] = 1; out.append(px)
    finally:
        for x in os.listdir(folder): os.remove(os.path.join(folder, x))
        os.rmdir(folder); c = cam.data; bpy.data.objects.remove(cam, do_unlink=True); bpy.data.cameras.remove(c)
        if floor: me = floor.data; m = me.materials[0]; bpy.data.objects.remove(floor, do_unlink=True); bpy.data.meshes.remove(me); bpy.data.materials.remove(m)
        bpy.data.scenes.remove(scene); _still_rigs()
    return out
def _still_rigs():  # every model back to how it was made, so nothing is measured or sent while it is bent
    for o in bpy.data.objects:
        if o.type == "ARMATURE" and o.get("roshift_skel"): o.data.pose_position = "REST"
def _wall(pics, across):  # a sheet of moments, the first one top left
    h, w = pics[0].shape[:2]; pics = pics + [np.zeros_like(pics[0]) + np.array((.07, .07, .08, 1), np.float32)] * (-len(pics) % across); rows = [np.hstack([np.pad(p, ((4, 4), (4, 4), (0, 0))) for p in pics[i:i + across]]) for i in range(0, len(pics), across)]; im = np.vstack(rows[::-1]); im[..., 3] = 1; img = bpy.data.images.new("Roshift Sheet", im.shape[1], im.shape[0]); img.pixels.foreach_set(np.ascontiguousarray(im, np.float32).ravel())
    try: return _png(img, 4096)
    finally: bpy.data.images.remove(img)

# ---- hands that close around what they hold
CURL = (1.0, 1.15, .75)
class _Hand:
    def __init__(s, sk, side):
        s.sk, s.side, s.n = sk, side, "Right" if side > 0 else "Left"; n = s.n; s.limb = _Limb(sk, n + "UpperArm", n + "LowerArm", n + "Hand", (0, -1, 0)); s.wrist = sk.bones[sk.i[n + "Hand"]]["at"]; s.fingers = {f: [sk.bones[sk.i[f"{n}{f}{i + 1}"]] for i in range(3)] for f in (*FINGERS, "Thumb")}; s.size = float(np.linalg.norm(s.fingers["Middle"][0]["at"] - s.wrist)) / .345
    def place(s, v): return np.array([-s.side * v[1], v[2], -v[0]]) * s.size  # forward, out of the palm, up to the thumb
    def joints(s, f, R, P, turns):  # the three bones of a finger for a hand that stands at R, P
        out, r, p, last = [], R, P, s.wrist
        for b, a in zip(s.fingers[f], turns): p = p + r @ (b["at"] - last); r = r @ _spin(a); last = b["at"]; out.append((p, r, b)); 
        return out
    def spots(s, f, R, P, turns): return [[(p + r @ (b["tip"] - b["at"]) * t, b["r"] * (1 if t < .9 else .85)) for t in (.3, .65, .95)] for p, r, b in s.joints(f, R, P, turns)]
def _deep_in(tree, p, far=.35):  # how far a point is outside the weapon. Below zero it is inside
    c, n, _, d = tree.find_nearest(Vector(p), far)
    return far if c is None else -d if (Vector(p) - c).dot(n) < 0 else d
def _close(hand, tree, R, P, only=None, most=92):  # every finger closes until it touches
    out = {}; s = hand.side
    for f in FINGERS:
        if only and f not in only: continue
        a, free = [0.0, 0.0, 0.0], [True] * 3; hit = lambda a: [min(_deep_in(tree, p) - r * .94 for p, r in seg) < 0 for seg in hand.spots(f, R, P, [(0, s * math.radians(x), 0) for x in a])]
        while any(hit(a)) and a[0] > -40: a[0] -= 5
        for _ in range(40):
            if not any(free): break
            b = [x + 4 * c * ok for x, c, ok in zip(a, CURL, free)]; h = hit(b)
            if any(h): k = h.index(True); free[:k + 1] = [False] * (k + 1)
            else: a = b
            free = [ok and x < m for ok, x, m in zip(free, a, (most, 100, 70))]
        out[f] = [(0, s * math.radians(x), 0) for x in a]
    best = None
    for a, b, c in itertools.product(range(-10, 61, 14), range(-35, 71, 15), (0, 25, 50)):  # the thumb looks for the place where it lies on the surface, as far around as it can
        t = [(0, s * math.radians(a), s * math.radians(b)), (0, s * math.radians(c * .7), s * math.radians(c * .3)), (0, s * math.radians(c), 0)]; seg = hand.spots("Thumb", R, P, t); gap = [_deep_in(tree, p) - r for x in seg for p, r in x]; tip = R.T @ (seg[2][2][0] - P); cost = abs(gap[-1]) * 4 + 12 * max(0, -min(gap)) - .5 * (-s * tip[0]) / hand.size + .0006 * (abs(a) + abs(b - 15))
        if best is None or cost < best[0]: best = cost, t
    out["Thumb"] = best[1]; return out
def _touch(hand, tree, f, R, P, goal):  # one finger that puts its tip on a spot, like on a trigger
    best = None; s = hand.side
    for a, b, c in itertools.product(range(-25, 66, 10), range(-28, 29, 8), range(0, 86, 14)):
        t = [(math.radians(b), s * math.radians(a), 0), (0, s * math.radians(c), 0), (0, s * math.radians(c * .45), 0)]; seg = hand.spots(f, R, P, t); cost = float(np.linalg.norm(seg[2][1][0] - goal)) + 3 * max(0, -min(_deep_in(tree, p) - r * .8 for x in seg[:2] for p, r in x)) + .0008 * abs(b)
        if best is None or cost < best[0]: best = cost, t
    return best[1]
REST = {f: [(0, math.radians(x), 0) for x in (18, 24, 14)] for f in FINGERS} | {"Thumb": [(0, math.radians(8), math.radians(6)), (0, math.radians(10), 0), (0, math.radians(8), 0)]}  # a hand that does nothing
def _hold_on(hand, tree, style, at, turn, long):  # how a hand stands when it holds the weapon there
    s = hand.side; M = np.diag([s, 1.0, 1.0]); col = lambda n, u: np.stack((-np.asarray(n, float), np.asarray(u, float), np.cross(-np.asarray(n, float), u)), 1)  # for the right hand; the left one is its mirror
    d = math.radians
    if style == "grip": R = _spin((d(-16), d(4), 0))
    elif style == "under": R = col((0, 1, 0), _unit((math.cos(d(54)), 0, -math.sin(d(54)))))
    elif style == "side": R = _spin((d(22), d(6), d(-8)))
    elif style == "hook": R = _spin((d(-12), d(28), d(-6)))
    elif style == "fist": u = long; f = _unit(np.array([0, 0, -1.0]) - u * -u[2]) if abs(u[2]) < .85 else _unit(np.array([0, 1.0, 0]) - u * u[1]); R = np.stack((np.cross(u, -f), u, -f), 1)
    else: raise ValueError("style is grip, under, side, hook or fist.")
    R = turn @ M @ R @ M; palm = R @ np.array([-s, 0, 0]); hit = tree.ray_cast(Vector(at - palm * .9), Vector(palm), 1.6) if style != "hook" else (None,); C = np.array(hit[0]) if hit[0] is not None else at; v = {"grip": (.235, .078, .0), "under": (.25, .078, 0), "side": (.25, .078, .0), "fist": (.26, .078, 0), "hook": (.4, .1, .06)}[style]; P = C - R @ hand.place(v)
    if style == "hook":  # the front fingers hook around the handle, the thumb against it from behind
        f = {k: [(0, s * d(x), 0) for x in (48, 58, 30)] for k in FINGERS} | {"Thumb": [(0, s * d(30), s * d(25)), (0, s * d(20), 0), (0, s * d(25), 0)]}; P = at + turn @ np.array([s * .02, 0, -.06]) - hand.spots("Index", R, np.zeros(3), f["Index"])[2][1][0]
    else: f = _close(hand, tree, R, P)
    return {"R": R, "P": P, "fingers": f}
FPS_CLIPS = ("idle", "walk", "sprint", "equip", "unequip", "fire", "reload", "reload_empty", "inspect", "melee", "land")
def animate_fps(args):  # the tool animate_fps: arms and weapon together, seen through the eyes
    from mathutils.bvhtree import BVHTree
    began = time.time(); none = ValueError("There are no arms yet, only the weapon. Make them in run_blender with rs.start('Arms') and rs.arms(), then rig_blender {model: 'Arms'}.")
    gun_name = _named(args["weapon"]); gun_ = _rigged(gun_name)
    if not args.get("arms") and "Arms" not in bpy.data.collections: raise none
    arms_name = _named(args.get("arms")) or "Arms"; arm_ = _rigged(arms_name); gun, sk = Skel.load(gun_), Skel.load(arm_); notes = []
    if gun_ is arm_: raise none
    if sk.kind != "first-person arms": raise ValueError("Those arms have no hands this tool knows. Make them with rs.arms() and rig_blender.")
    meshes = [o for o in bpy.data.collections[gun_name].all_objects if o.type == "MESH" and "roshift_source" not in o.users_collection[0]]; V, T, off = [], [], 0
    for o in meshes:
        o.data.calc_loop_triangles(); V.append(np.array([o.matrix_world @ x.co for x in o.data.vertices]) @ F3.T); T += [tuple(i + off for i in t.vertices) for t in o.data.loop_triangles]; off += len(V[-1])
    V = np.vstack(V); tree = BVHTree.FromPolygons(V.tolist(), T); pts = {p["name"]: p for p in gun.points}; low, high = V.min(0), V.max(0); root = gun.names[gun.up.index(-1)]
    has = lambda *n: next((x for x in gun.names for y in n if x.lower() == y.lower()), None); mag, bolt, trig = has("Magazine", "Mag", "Clip"), has("Bolt", "Slide", "ChargingHandle", "Charging Handle", "Charge", "Pump", "Lever"), has("Trigger"); gunlike = bool(mag or bolt or trig or "Muzzle" in pts)
    spot = lambda n: np.array(pts[n]["at"], float); turned = lambda n: np.array(pts[n]["turn"], float) if n in pts else np.eye(3); right, left = _Hand(sk, 1), _Hand(sk, -1); styles = args.get("hands") or {}; mid = (low + high) / 2; span = high - low; k = int(span.argmax()); long = np.eye(3)[k] * (1 if gunlike or k != 2 else -1)
    if "RightGrip" not in pts: raise ValueError(f"{gun_name} has no point RightGrip. Add rs.point(\"RightGrip\", at) in the middle of the handle and rig it again, so the hand knows where to hold it.")
    if not gunlike: long = _unit(mid - spot("RightGrip")); long = np.eye(3)[int(np.abs(long).argmax())] * np.sign(long[int(np.abs(long).argmax())])
    G = spot("RightGrip"); hold_r = _hold_on(right, tree, styles.get("right") or ("grip" if gunlike else "fist"), G, turned("RightGrip"), long)
    if trig: b = gun.bones[gun.i[trig]]; tp = V[[i for i, r in enumerate(np.linalg.norm(V - (b["at"] + b["tip"]) / 2, axis=1)) if r < .12]]; c = (b["at"] + b["tip"]) / 2 if np.linalg.norm(b["tip"] - b["at"]) < .25 else b["at"] + (0, -.05, 0); hold_r["fingers"]["Index"] = _touch(right, tree, "Index", hold_r["R"], hold_r["P"], c + np.array([0, -.01, -.045]))
    two = "LeftGrip" in pts; hold_l = _hold_on(left, tree, styles.get("left") or ("under" if gunlike else "fist"), spot("LeftGrip"), turned("LeftGrip"), long) if two else None
    if not two and gunlike and styles.get("left") != "none":  # a pistol: the left hand closes around the right one
        R = _spin((math.radians(-14), math.radians(-22), math.radians(8))); P = hold_r["P"] + R @ np.array([-.2, -.045, -.02]) * left.size; hold_l = {"R": R, "P": P, "fingers": {f: [(0, -math.radians(x), 0) for x in (62, 62, 30)] for f in FINGERS} | {"Thumb": [(0, -math.radians(4), -math.radians(-30)), (0, -math.radians(8), 0), (0, -math.radians(8), 0)]}}
    hold_m = _hold_on(left, tree, styles.get("magazine") or "side", spot("MagGrip") if "MagGrip" in pts else gun.bones[gun.i[mag]]["tip"], turned("MagGrip"), long) if mag else None
    bolt_side = 1 if bolt and "BoltGrip" in pts and spot("BoltGrip")[0] > .03 else -1; hold_b = _hold_on(right if bolt_side > 0 else left, tree, "hook", spot("BoltGrip") if "BoltGrip" in pts else gun.bones[gun.i[bolt]]["at"], turned("BoltGrip"), long) if bolt else None
    # where the weapon stands in front of the eyes
    sight = spot("Sight") if "Sight" in pts else np.array([0, high[1] + .03, G[2]]); rise = max(.15, sight[1] - G[1]); d = float(np.clip(rise / .62, 1.25, 1.9)) if gunlike else 1.75; h = args.get("hold") or {}; hold = np.array([float(h.get("right", .2 * d)) - sight[0], float(h.get("up", -.16 * (d + max(0, G[2] - sight[2])))) - sight[1] if gunlike else -.85 - G[1], -float(h.get("forward", d)) - G[2]]); lean = np.array([0, 1.6, -2.0]) if gunlike else np.array([-8, 6, -10]); pivot = G
    base = gun.bones[gun.i[root]]["at"]; axis = lambda n, way: (lambda a: a * (1 if a @ way >= 0 else -1))(_unit(gun.bones[gun.i[n]].get("axis") or way)); mag_way = axis(mag, np.array([0, -1.0, 0])) if mag else None
    if mag and abs(mag_way[1]) < .5: mag_way = np.array([0, -1.0, 0])
    bolt_way = axis(bolt, np.array([0, 0, 1.0])) if bolt else None; slide = float(args.get("bolt_travel") or min(.3, span[2] * .08)) if bolt else 0; speed = float(args.get("speed") or 1)
    wanted = args.get("clips") or [c for c in FPS_CLIPS if (c != "fire" or gunlike) and (c != "melee" or gunlike) and (c not in ("reload", "reload_empty") or mag) and (c != "reload_empty" or bolt)] + ([] if gunlike else ["swing", "swing_back"]); ok = (*FPS_CLIPS, "swing", "swing_back"); bad = [c for c in wanted if c not in ok]
    if bad: raise ValueError(f"These clips aren't known: {', '.join(bad)}. There are: {', '.join(ok)}. Anything else can be made with animate_rig.")
    fps = 30; made, done, arm_acts, gun_acts = [], {}, {}, {}; worst = {"reach": 0.0, "clip": 0.0, "wrist": 0.0}; where_ = {}
    def weapon(pos, rot): R = _spin([math.radians(x) for x in lean + rot]); return R, hold + pos + pivot - R @ pivot  # model -> in front of the eyes
    R0, t0 = weapon(np.zeros(3), np.zeros(3)); shoulders = {}
    for hand, hd in ((right, hold_r), (left, hold_l)):
        W = R0 @ hd["P"] + t0 if hd else np.array([-.6, -1.4, -1.2]); S = np.array([hand.side * .62, -1.15, -.15]); L = (hand.limb.L1 + hand.limb.L2) * .9
        for _ in range(30):
            dirn = S - W; far = np.linalg.norm(dirn); now = W + dirn / far * min(far, L)
            if now[2] > -.05 or now[1] < -.72 * -now[2] - .36: break
            S = S + (hand.side * .03, -.16, 0)
        shoulders[hand.side] = now
    def build(name, secs, loop, pos, rot, parts=None, lefts=None, rights=None, markers=(), spring=None, priority="Action"):
        # pos, rot: how the weapon moves. lefts, rights: [(from, to, holder)], the hand travels to that holder between those times
        n = max(2, round(secs / speed * fps)); t = np.linspace(0, secs, n + 1); p, r = pos(t) if callable(pos) else _flow(t, pos), rot(t) if callable(rot) else _flow(t, rot)
        if spring: q = _spring(np.hstack((p, r / 30)), spring[0], spring[1], fps, loop); p, r = q[:, :3], q[:, 3:] * 30
        frames_a, frames_g = [], []; parts = parts or {}; tracks = {x: f(t) for x, f in parts.items()}
        for f in range(n + 1):
            R, tr = weapon(p[f], r[f]); w = {root: (*_angles(R), *(R @ base + tr - base))}; frame = {root: (R, tr)}  # a point x of a part stands at frame[part] = turn, shift
            for x, rows in tracks.items():
                row = rows[f]; pr = _spin([math.radians(a) for a in row[3:6]]); b = gun.bones[gun.i[x]]["at"]; w[x] = (*_angles(pr), *row[:3]); frame[x] = (R @ pr, R @ (b - pr @ b + row[:3]) + tr)
            for x in gun.names: frame.setdefault(x, (R, tr))
            frames_g.append(w); pose = {}
            for hand, hd, moves in ((right, hold_r, rights), (left, hold_l, lefts)):
                def stands(key):
                    if key == "away" or hd is None and key == "hold": return _spin((math.radians(25), 0, 0)), np.array([hand.side * .55, -1.95, -1.1]), {f: [tuple(np.array(a) * (1, hand.side, hand.side)) for a in v] for f, v in REST.items()}
                    g, on = {"hold": (hd, root), "mag": (hold_m, mag), "bolt": (hold_b, bolt)}[key]; Rf, tf = frame[on]; return Rf @ g["R"], Rf @ g["P"] + tf, g["fingers"]
                key = "hold"; now = None
                for a, b, to in moves or ():
                    if t[f] >= b: key = to; continue
                    if t[f] > a:
                        s = float(_ease01((t[f] - a) / (b - a))); (Ra, Pa, Fa), (Rb, Pb, Fb) = stands(key), stands(to); arc = math.sin(math.pi * s); go = np.linalg.norm(Pb - Pa); away = lambda M: M @ np.array([hand.side * .34, 0, .1]); now = _slerp(Ra, Rb, s), Pa + (Pb - Pa) * s + (away(Ra) * (1 - s) + away(Rb) * s) * min(1, math.sin(math.pi * s) * 1.3) * min(1, go * 1.4), {x: [tuple(np.array(u) * (1 - s) + np.array(v) * s - np.array([0, hand.side * math.radians(16), 0]) * arc * (x != "Thumb")) for u, v in zip(Fa[x], Fb[x])] for x in Fa}
                    break
                Rh, Ph, F_ = now or stands(key); S = shoulders[hand.side]; L = (hand.limb.L1 + hand.limb.L2) * .97; far = np.linalg.norm(Ph - S); S = Ph + (S - Ph) / far * L if far > L else S; u = _unit(Ph - S); hinge = np.cross(u, np.array([hand.side * .5, -1, .15])); (r1, A), (r2, E), (_, W), miss = hand.limb.go(S, Ph, Rh, hinge); a, b_, c_ = hand.limb.names; pose.update(_locals(sk, {"Root": (np.eye(3), np.zeros(3)), a: (r1, A), b_: (r2, E), c_: (Rh, W)}))
                pose.pop("Root", None); bend = math.degrees(math.acos(float(np.clip(_unit(W - E) @ (Rh @ np.array([0, 0, -1.0])), -1, 1))))
                seen = Ph[1] > .78 * Ph[2] - .25  # below the screen nobody sees it
                for kk, v in (("reach", miss), ("wrist", bend * seen)):
                    if v > worst[kk]: worst[kk] = v; where_[kk] = f"{hand.n.lower()} hand in {name} at {t[f] / speed:.2f} s"
                for x, turns in F_.items():
                    for i, a_ in enumerate(turns): pose[f"{hand.n}{x}{i + 1}"] = (*a_, 0, 0, 0)
                if now and f % 2 == 0 and .12 < s < .88:  # does the hand go through the weapon on its way?
                    Rf, tf = frame[root]
                    for x in ("Index", "Middle", "Little"):
                        for p_, r_ in hand.spots(x, Rh, Ph, F_[x])[1]:
                            dd = -_deep_in(tree, Rf.T @ (p_ - tf)) 
                            if dd > worst["clip"] and dd < .3: worst["clip"] = dd; where_["clip"] = f"{hand.n.lower()} hand in {name} at {t[f] / speed:.2f} s"
            frames_a.append(pose)
        conf = {"fps": fps, "looped": loop, "priority": priority, "markers": [{"name": m, "time": round(x / speed, 3)} for m, x in markers], "speed_": speed}; arm_acts[name] = _keep_clip(f"{gun_name} {name}", sk, arm_, frames_a, conf); gun_acts[name] = _keep_clip(f"{gun_name} {name}", gun, gun_, frames_g, conf); done[name] = (n, frames_a, frames_g); made.append({"name": f"{gun_name} {name}", "seconds": round(n / fps, 2), "looped": loop, **({"markers": [f"{m['name']} {m['time']}" for m in conf["markers"]]} if markers else {})})
    sin, cos, pi = np.sin, np.cos, np.pi; rows = lambda *c: np.stack([np.broadcast_to(x, c[0].shape) if np.ndim(x) == 0 else x for x in c], 1); z3 = [(0, 0, 0, 0)]; still = lambda t: np.zeros((len(t), 3))
    for c in wanted:
        if c == "idle": build(c, 4, True, lambda t: rows(.004 * sin(pi * t / 2 + .5), .013 * sin(pi * t / 2), .007 * sin(pi * t / 2 + .8)), lambda t: rows(.35 * sin(pi * t / 2 + .4) + .1 * sin(pi * t * 1.5), .25 * sin(pi * t / 2 + 1.7), .5 * sin(pi * t / 2 + 1)), priority="Idle")
        elif c == "walk": build(c, .96, True, lambda t: rows(.034 * sin(2 * pi * t / .96), -.012 + .021 * cos(4 * pi * t / .96 + .3), .012 * cos(4 * pi * t / .96)), lambda t: rows(.7 * cos(4 * pi * t / .96 + .9), .9 * sin(2 * pi * t / .96 + .5), 1.5 * sin(2 * pi * t / .96 + .25)), priority="Movement")
        elif c == "sprint": build(c, .62, True, lambda t: rows(-.1 + .075 * sin(2 * pi * t / .62), -.2 + .045 * cos(4 * pi * t / .62 + .3), .2 + .03 * cos(4 * pi * t / .62)), lambda t: rows((-14 if gunlike else 6) + 2 * cos(4 * pi * t / .62 + .9), (34 if gunlike else 10) + 3.2 * sin(2 * pi * t / .62 + .5), (14 if gunlike else -8) + 4 * sin(2 * pi * t / .62 + .3)), priority="Movement")
        elif c == "equip": build(c, .8, False, [(0, .12, -1.5, .35), (.12, .1, -1.15, .3), (.42, 0, 0, 0), (.8, 0, 0, 0)], [(0, 42, 14, -34), (.12, 36, 12, -30), (.45, 0, 0, 0), (.8, 0, 0, 0)], spring=(17, .62), markers=(("Ready", .55),))
        elif c == "unequip": build(c, .36, False, [(0, 0, 0, 0), (.1, 0, .02, 0), (.36, .12, -1.5, .3)], [(0, 0, 0, 0), (.1, 2, 0, 2), (.36, 40, 12, -30)], markers=(("Away", .34),))
        elif c == "fire":
            kick = float(args.get("kick") or 1); parts = {}
            if bolt: parts[bolt] = lambda t: np.hstack((_flow(t, [(0, 0), (.035, 1), (.1, 0), (.24, 0)]) * slide * bolt_way, np.zeros((len(t), 3))))
            if trig: parts[trig] = lambda t: np.hstack((np.zeros((len(t), 3)), _flow(t, [(0, -14, 0, 0), (.06, -16, 0, 0), (.15, 0, 0, 0), (.24, 0, 0, 0)])))
            build(c, .24, False, [(0, 0, 0, 0), (.035, 0, .012 * kick, .085 * kick), (.12, 0, .003, .022 * kick), (.24, 0, 0, 0)], [(0, 0, 0, 0), (.045, 2.1 * kick, .25, .9 * kick), (.13, .4 * kick, 0, -.3), (.24, 0, 0, 0)], parts, markers=(("Fire", 0),))
        elif c in ("reload", "reload_empty"):
            e = c == "reload_empty"; out = lambda x: x * mag_way; T = 3.0 if e else 2.35; drop = np.array([-.3, -1.25, .3])
            def magazine(t, out=out): way = _flow(t, [(0, 0, 0, 0), (.5, 0, 0, 0), (.56, *out(.05)), (.72, *out(.55)), (.98, *(out(.9) + drop)), (1.08, *(out(.9) + drop)), (1.34, *(out(.5) + (.0, -.04, .05))), (1.47, *out(.14)), (1.54, *out(.13)), (1.6, 0, 0, 0), (T, 0, 0, 0)]); return np.hstack((way, _flow(t, [(0, 0, 0, 0), (.56, 0, 0, 0), (.75, 12, 0, 10), (1.0, 30, 0, 25), (1.1, 30, 0, 25), (1.36, 10, 0, 6), (1.5, 0, 0, 0), (T, 0, 0, 0)])))
            parts = {mag: magazine}; lefts = [(.12, .44, "mag"), (1.72, 2.08, "hold")]; rights = None; marks = [("MagOut", .56), ("MagIn", 1.6)]
            pos = [(0, 0, 0, 0), (.3, -.1, .24, -.04), (.56, -.1, .27, -.05), (.66, -.1, .22, -.05), (1.3, -.09, .27, -.05), (1.56, -.09, .25, -.05), (1.63, -.09, .34, -.05), (1.8, -.06, .22, -.03), (2.2, 0, 0, 0), (T, 0, 0, 0)]; rot = [(0, 0, 0, 0), (.3, 13, 5, -25), (.56, 14, 6, -28), (.66, 10, 5, -24), (1.3, 15, 7, -30), (1.56, 14, 6, -28), (1.63, 17, 6, -26), (1.85, 6, 3, -9), (2.2, 0, 0, 0), (T, 0, 0, 0)]
            if e:
                parts[bolt] = lambda t: np.hstack((_flow(t, [(0, 1), (2.06, 1), (2.14, 1.12), (2.2, 1.15), (2.26, 0), (T, 0)]) * slide * bolt_way, np.zeros((len(t), 3)))); marks += [("BoltBack", 2.14), ("BoltRelease", 2.25)]; moves = [(1.76, 2.04, "bolt"), (2.24, 2.58, "hold")]
                if bolt_side > 0: rights = moves; lefts = [(.12, .44, "mag")] + [(2.36, 2.72, "hold")]; pos[7:] = [(1.9, -.09, .17, 0), (2.16, -.09, .16, .05), (2.26, -.09, .17, -.04), (2.7, 0, 0, 0), (T, 0, 0, 0)]; rot[7:] = [(1.9, 9, 5, 4), (2.16, 8, 4, 9), (2.27, 11, 3, 5), (2.72, 0, 0, 0), (T, 0, 0, 0)]
                else: lefts = [(.12, .44, "mag"), *moves]; pos[7:] = [(1.9, -.08, .2, 0), (2.16, -.08, .19, .05), (2.26, -.08, .21, -.04), (2.7, 0, 0, 0), (T, 0, 0, 0)]; rot[7:] = [(1.9, 8, 5, -16), (2.16, 7, 5, -18), (2.27, 11, 3, -13), (2.72, 0, 0, 0), (T, 0, 0, 0)]
            build(c, T, False, pos, rot, parts, lefts, rights, marks, (19, .72))
        elif c == "inspect": build(c, 3.8, False, [(0, 0, 0, 0), (.5, -.12, .14, .12), (1.3, -.14, .17, .1), (1.9, -.05, .12, .1), (2.4, .0, .16, .14), (3.1, .01, .15, .12), (3.55, 0, 0, 0), (3.8, 0, 0, 0)], [(0, 0, 0, 0), (.5, 10, 38, -26), (1.3, 13, 44, -31), (1.9, 7, 4, 10), (2.4, 9, -24, 38), (3.1, 12, -27, 42), (3.55, 0, 0, 0), (3.8, 0, 0, 0)], spring=(11, .78))
        elif c == "melee": build(c, .62, False, [(0, 0, 0, 0), (.13, .1, .05, .24), (.24, -.26, .08, -.55), (.32, -.25, .05, -.5), (.62, 0, 0, 0)], [(0, 0, 0, 0), (.13, 6, -14, 10), (.24, 4, 46, -24), (.32, 2, 44, -20), (.62, 0, 0, 0)], spring=(30, .8), markers=(("Hit", .23),))
        elif c == "land": build(c, .46, False, [(0, 0, 0, 0), (.1, 0, -.13, .03), (.26, 0, .015, 0), (.46, 0, 0, 0)], [(0, 0, 0, 0), (.1, -4, 0, 3), (.26, .8, 0, -.5), (.46, 0, 0, 0)])
        elif c in ("swing", "swing_back"): m = 1 if c == "swing" else -1; build(c, .56, False, [(0, 0, 0, 0), (.14, .22 * m, .3, .2), (.26, -.35 * m, -.05, -.5), (.34, -.55 * m, -.25, -.3), (.56, 0, 0, 0)], [(0, 0, 0, 0), (.14, 22, -34 * m, -30 * m), (.26, -62, 30 * m, 42 * m), (.34, -72, 52 * m, 55 * m), (.56, 0, 0, 0)], spring=(34, .85), markers=(("Hit", .25),))
    for kk, lim, say in (("reach", .02, "The {w} is out of reach by {v:.2f} studs. Move that point closer, or give hold with a smaller forward."), ("clip", .055, "The {w} goes {v:.2f} studs into the weapon. Look at the picture; move that point a little outward if it shows."), ("wrist", 88, "The {w} bends its wrist {v:.0f} degrees. Turn that point with rot, or give another style in hands.")):
        if worst[kk] > lim: notes.append(say.format(w=where_[kk], v=worst[kk]))
    for s_, S in shoulders.items():
        if S[2] < -.05 and S[1] > -.7 * -S[2] - .2: notes.append(f"The end of the {'right' if s_ > 0 else 'left'} arm can be seen at the edge of the screen.")
    # the picture: a tour through the clips
    obs = [o for c in (gun_name, arms_name) for o in bpy.data.collections[c].all_objects if o.type in ("MESH", "ARMATURE")]; tour = [c for c in ("equip", "idle", "fire", "reload_empty" if "reload_empty" in done else "reload", "walk", "sprint", "inspect", "swing", "melee") if c in done]; film, sheet, at, W, H = [], [], 0.0, 560, 340; still_ = args.get("film", True) is False
    for c in tour:
        n = done[c][0]; loops = 2 if c in ("walk", "sprint") else 1; every = 2 if c != "fire" else 1; fr = list(range(0, (15 if c == "idle" else n) + 1, every))[::1 if c != "inspect" else 2] if not still_ else []; some = {"equip": (.1, .3), "idle": (0,), "fire": (.15,), "reload_empty": (.17, .21, .37, .47, .54, .71, .76), "reload": (.22, .28, .47, .6, .69, .85), "walk": (.25,), "sprint": (.25,), "inspect": (.3, .75), "swing": (.25, .5), "melee": (.38,)}[c]; some = [round(x * n) for x in some]; need = sorted({*fr, *some}); px = dict(zip(need, _shoot(obs, ((arm_, arm_acts[c]), (gun_, gun_acts[c])), fps, need, lambda cam: _eye(None, cam), W, H))); sheet += [px[f] for f in some]
        for _ in range(loops if not still_ else 0):
            for f in fr: film.append((at + f / fps, px[f]))
            at += (fr[-1] + every) / fps
    c = tour[min(1, len(tour) - 1)]; P = np.array([F3 @ x for hand, hd in ((right, hold_r), (left, hold_l)) if hd for x in [R0 @ hd["P"] + t0]]); P = np.vstack([P + x for x in itertools.product((-.55, .55), repeat=3)]); sheet += [_shoot(obs, ((arm_, arm_acts[c]), (gun_, gun_acts[c])), fps, [0], lambda cam, w=w: _frame_on(cam, P, w, W, H), W, H)[0] for w in ((-1, -.25, .1), (1, -.3, .05), (.25, -1, .1))]
    out = {"weapon": gun_name, "arms": arms_name, "clips": made, "grips": {"right": styles.get("right") or ("grip" if gunlike else "fist"), "left": "support" if hold_l and not two else (styles.get("left") or ("under" if gunlike else "fist")) if two else "free"}, "hold": {"right": round(float(hold[0] + sight[0]), 2), "up": round(float(hold[1] + sight[1]), 2), "forward": round(float(-(hold[2] + G[2])), 2)}, "checks": {"out_of_reach": round(worst["reach"], 3), "deepest_in_weapon": round(worst["clip"], 3), "most_wrist_bend": round(worst["wrist"])}, **({"notes": notes} if notes else {}), "sheet": _wall([p[::2, ::2] for p in sheet] if len(sheet) > 24 else sheet, 4), "seconds": round(at, 2)}
    if film: out["film"] = [{"at": round(a, 4), "png": p} for (a, _), p in zip(film, _small([p for _, p in film]))]
    out["took"] = round(time.time() - began, 1); return out

# ---- any rig: creatures that walk by themselves, character moves on your own model, and poses by hand
MOVES = ("idle", "walk", "trot", "run", "attack", "swim", "slither", "fly")
def _legs(sk):  # the legs of a creature, the front ones first
    out = []
    for n in sk.names:
        m = re.match(r"(.*?)(Left|Right)Upper$", n)
        if m and m[1] + m[2] + "Lower" in sk.i: lo = m[1] + m[2] + "Lower"; ft = m[1] + m[2] + "Foot"; out.append({"side": 1 if m[2] == "Right" else -1, "bones": (n, lo, ft), "limb": _Limb(sk, n, lo, ft) if ft in sk.i else None, "at": sk.bones[sk.i[n]]["at"]})
    out = [x for x in out if x["limb"]]; rows = {s: sorted((x for x in out if x["side"] == s), key=lambda x: x["at"][2]) for s in (1, -1)}
    for s in rows:
        for i, x in enumerate(rows[s]): x["row"] = i
    return out, max(len(rows[1]), len(rows[-1]))
def _stand(sk, pose, legs, feet):  # puts every foot where it has to be. feet: one (place, turn) for every leg
    R, P = sk.solve(pose); far = 0.0
    for x, (T, r) in zip(legs, feet):
        a, b, c = x["bones"]; i = sk.i[a]; u = sk.up[i]; up = R[u] @ sk.bones[u]["turn"].T if u >= 0 else np.eye(3); L = x["limb"]; (r1, A), (r2, E), (r3, W), miss = L.go(P[i], T, r, up @ L.h, 0); far = max(far, miss); world = {a: (r1, A), b: (r2, E), c: (r3, W)}
        if u >= 0: world[sk.names[u]] = (up, P[u])
        pose.update({k: v for k, v in _locals(sk, {**world, **({sk.names[sk.up[u]]: (R[sk.up[u]] @ sk.bones[sk.up[u]]["turn"].T, P[sk.up[u]])} if u >= 0 and sk.up[u] >= 0 else {})}).items() if k in (a, b, c)})
    return far
def _gait(sk, move, speed, n_, strength, soles={}, calm=1.0):  # frames of a move that a creature makes by itself
    legs, rows = _legs(sk); names = sk.names; has = lambda w: [n for n in names if re.match(w + r"_?\d*$", n)]; base = sk.rest(); tails, wings, body = has("Tail"), [n for n in names if "Wing" in n], [n for n in names if re.match(r"Body\d+$", n)]; ears = [n for n in names if "Ear" in n or "Horn" in n or "Antenna" in n]; P0 = sk.solve(base)[1]; size = float(np.ptp(np.array([b["at"] for b in sk.bones] + [b["tip"] for b in sk.bones]), axis=0).max()); rad = math.radians; k = strength
    if move in ("walk", "trot", "run") and not legs: raise ValueError("This rig has no legs that can walk. For a fish or a snake use swim or slither, and for a character use from with an animation of animate_blender.")
    if move in ("swim", "slither") and not body: raise ValueError("Only a body like a fish or a snake can do that.")
    if move == "fly" and not wings: raise ValueError("This rig has no wings.")
    L = float(np.mean([x["limb"].L1 + x["limb"].L2 for x in legs])) if legs else size * .3; h = float(np.mean([x["limb"].A[1] - x["limb"].C[1] for x in legs])) if legs else size * .3; root, neck, head, chest = names[sk.up.index(-1)], next(iter(has("Neck")), None), next(iter(has("Head")), None), next(iter(has("Chest")), None); pace = math.sqrt(max(h, .2) / 1.2); info = {}
    T = {"idle": 4.0, "walk": (.95 if rows <= 2 else .8) * pace, "trot": .62 * pace, "run": .52 * pace if rows <= 2 else .5 * pace, "attack": .9 * max(.7, min(1.3, pace)), "swim": 1.1 * math.sqrt(max(size, .5) / 4), "slither": 1.5 * math.sqrt(max(size, .5) / 6), "fly": .62 * math.sqrt(max(size, .5) / 4)}[move] / speed; fps = 30; n = n_ or max(8, round(T * fps)); T = n / fps; loop = move != "attack"; duty = {"walk": .64, "trot": .46, "run": .34}.get(move, 1) if rows <= 2 else {"walk": .6, "trot": .55, "run": .5}.get(move, 1); go = {"walk": .78, "trot": .95, "run": 1.15}.get(move, 0) * h * k * (1 if rows <= 2 else .9); low = 0.0
    if go:  # how far the body has to sink, so the legs reach their steps
        for x in legs:
            l = x["limb"]; flat = math.hypot(abs(l.C[0] - l.A[0]), abs(l.C[2] - l.A[2]) + go / 2); need = math.sqrt(max(0, ((l.L1 + l.L2) * .985) ** 2 - flat ** 2)); low = max(low, (l.A[1] - l.C[1]) - need)
        if low > h * .22: go *= .75; low = h * .18
        info["ground_speed"] = round(go / (duty * T), 2)
    def phase(x):
        if rows == 1: return 0.0 if x["side"] > 0 else .5
        if rows == 2: back = x["row"] == 1; return {"walk": {(1, True): 0, (1, False): .25, (-1, True): .5, (-1, False): .75}, "trot": {(1, True): 0, (-1, False): 0, (-1, True): .5, (1, False): .5}, "run": {(1, True): 0, (-1, True): .12, (1, False): .5, (-1, False): .62}}[move][(x["side"], back)]
        return ((x["row"] % 2) * .5 + (x["side"] > 0) * .5 + x["row"] * .04) % 1
    frames, worst, slide = [], 0.0, 0.0
    for f in range(n + 1):
        t = f / n; w = math.tau * t; s, c = math.sin, math.cos; pose = {m: np.array(v, float) for m, v in base.items()}
        def add(name, *a):
            if name: pose[name] = pose[name] + np.array([*(rad(x) * k for x in a[:3]), *(list(a[3:]) + [0, 0, 0])[:3]])
        feet = [(x["limb"].C.copy(), np.eye(3)) for x in legs]
        if move == "idle":
            b = s(w * 1); add(root, .4 * b, .5 * s(w + 1), 0, 0, h * .012 * b - h * .02, 0); add(chest, -.9 * b, 0, 0); add(neck, 1.6 * s(w + .6), 5 * s(w + .4), 0); add(head, 1.5 * s(w * 2 + 1), 4 * s(w - .4), 2.2 * s(w + 2)); [add(x, 1.5 * s(w - i * .6), 7 * s(w - i * .7), 0) for i, x in enumerate(tails)]; [add(x, 0, 0, (4 if "Right" in x else -4) * s(w * 2)) for x in ears]; [add(x, 0, 0, (1 if "Right" in x else -1) * 2.5 * s(w - .5 * i)) for i, x in enumerate(wings)]
            for i, x in enumerate(body): add(x, 0, 5 * s(w - i * .6), 0)
        elif go:
            two = 1 if move == "run" and rows == 2 else 2; up = {"walk": .022, "trot": .045, "run": .1 if rows == 2 else .07}[move] * h; lift = up * c(two * w + {"walk": .9, "trot": .6, "run": 2.6 if rows == 2 else .5}[move]) * (1 if rows <= 2 else .35); roll = {"walk": 1.6, "trot": 1, "run": .8}[move]; pitch = 3.6 * s(w + .9) if two == 1 else .7 * s(2 * w)
            add(root, pitch - (5 if rows == 1 and move == "run" else 0), 3 * s(w) if rows == 1 else 1.3 * s(w), roll * s(w), 0, lift - low, 0); add(chest, -pitch * 1.7 if two == 1 else .5 * s(2 * w), -2.6 * s(w), -roll * .6 * s(w)); add(neck, -pitch * .6 + (2.4 if move == "walk" else 1.6) * s(two * w + 2), .8 * s(w), 0); add(head, pitch * .4 + 1.6 * s(two * w + .8), .8 * s(w), 0); [add(x, (2 + 1.2 * i) * s(two * w - .9 - i * .55), (4 + 2 * i) * s(w - i * .6), 0) for i, x in enumerate(tails)]; [add(x, 5 * s(two * w - 1.4), 0, 0) for x in ears]; [add(x, 0, 0, (1 if "Right" in x else -1) * 3 * s(two * w - .4 * i)) for i, x in enumerate(wings)]
            arms = [x for x in names if re.match(r"(Left|Right)Arm_?\d*$", x)]; [add(x, (1 if "Right" in x else -1) * (16 if x.endswith("1") or x.endswith("m") else 8) * s(w + math.pi), 0, 0) for x in arms]
            for i, x in enumerate(legs):
                C = x["limb"].C; p = (t + phase(x)) % 1
                if p < duty: q = p / duty; z, y, tilt = go * (q - .5), 0.0, 0.0; tilt = max(0, (q - .78) / .22) * -24 if rows <= 2 else 0
                else: q = (p - duty) / (1 - duty); e = q * q * (3 - 2 * q); over = 1 if rows > 2 else 1.06; z = go * (.5 - e) * (over if q < .8 else 1); y = h * ({"walk": .16, "trot": .22, "run": .3}[move] if rows <= 2 else .2) * s(math.pi * min(1, q * 1.02)) ** 1.1; tilt = (-24 * (1 - q) ** 2 - 20 * s(math.pi * q) + 10 * max(0, q - .7) / .3 * (1 - q) * 3) if rows <= 2 else 0
                feet[i] = (C + (0, max(y, 0) + (abs(s(rad(tilt))) * .18 * h * .5 if tilt else 0), z), _spin((rad(tilt), 0, 0)))
        elif move == "attack":
            q = lambda *ks: float(_flow([t], ks)[0, 0]); add(root, q((0, 0), (.3, -4), (.48, 7), (.62, 5), (1, 0)) * calm, 0, 0, 0, q((0, 0), (.3, -.16), (.48, -.05), (.7, -.06), (1, 0)) * h, q((0, 0), (.3, .08), (.48, -.24), (.62, -.22), (1, 0)) * h * calm); add(neck, q((0, 0), (.3, 26), (.47, -24), (.62, -16), (1, 0)), 0, 0); add(head, q((0, 0), (.3, 16), (.47, -14), (.62, 6), (1, 0)), 0, q((0, 0), (.47, 0), (.58, 9), (.7, -7), (1, 0))); [add(x, q((0, 0), (.3, -8), (.5, 12), (1, 0)), q((0, 0), (.3, 6), (.55, -9), (1, 0)), 0) for x in tails]; add(chest, q((0, 0), (.3, -5), (.48, 6), (1, 0)) * calm, 0, 0)
            for i, x in enumerate(legs):
                if x["row"] == 0 and rows > 1: up_ = q((0, 0), (.22, 0), (.38, .5), (.5, 0), (1, 0)) * h * (1 if x["side"] > 0 or rows > 2 else .35); ahead = q((0, 0), (.22, 0), (.48, -.24), (.72, -.24), (1, 0)) * h; feet[i] = (x["limb"].C + (0, up_ + (.1 * h * s(math.pi * (t - .72) / .28) if t > .72 else 0), ahead), np.eye(3))
        elif move in ("swim", "slither"):
            chain = sorted((m for m in body if int(m[4:]) > 0), key=lambda m: int(m[4:])); mid = int(root[4:]) if root[4:].isdigit() else 0; m = len(chain) + 1; ahead = math.tau * (.75 if move == "swim" else 1.25) / m
            for i, x in enumerate(chain): far = (i + 1) / m; add(x, 0, (7 + 20 * far if move == "swim" else 26) * s(w - i * ahead) * (.35 if x == root else 1) * (1 if int(x[4:]) >= mid else -1), 0)
            add(head, 0, (-6 if move == "swim" else -18) * s(w - (-1) * ahead) * 1, 0); [add(x, 0, 0, (1 if "Right" in x else -1) * 16 * s(w - .6)) for x in names if "Fin" in x]
        elif move == "fly":
            for x in wings: m = int((re.search(r"_(\d+)$", x) or [0, 1])[1]); d = 1 if "Right" in x else -1; add(x, 0 if m > 1 else 5 * c(w), 0, d * ((34 if m == 1 else 17) * s(w - (m - 1) * .75) + (8 if m == 1 else -4)))
            add(root, 2 * s(w + 1), 0, 0, 0, -h * .14 * s(w - .5), 0); add(neck, -2.5 * s(w + .4), 0, 0); [add(x, 5 * s(w - 1 - i * .5), 0, 0) for i, x in enumerate(tails)]
            for i, x in enumerate(legs): back = 1 if x["row"] else -1; feet[i] = (x["limb"].C + (0, h * (.3 + .02 * s(w)), h * .18 * back), _spin((rad(-25), 0, 0)))
        if legs:
            if move == "fly": feet = [(T_ + (0, -h * .14 * s(w - .5), 0), r) for T_, r in feet]
            for i, x in enumerate(legs):  # a foot that rolls stays on the floor, also with its toes
                q = soles.get(x['bones'][2])
                if q is not None and move != "fly": feet[i] = (feet[i][0] + (0, max(0, q[:, 1].min() - (q @ feet[i][1].T)[:, 1].min() - (feet[i][0][1] - x['limb'].C[1])), 0), feet[i][1])
            worst = max(worst, _stand(sk, pose, legs, feet))
        frames.append({m: tuple(v) for m, v in pose.items()})
    if move == "attack" and worst > h * .02 and calm > .3: return _gait(sk, move, speed, n_, strength, soles, calm * .7)  # the legs can't follow that far
    marks = [{"name": "Hit", "time": round(.48 * T, 3)}] if move == "attack" else [{"name": "Step", "time": round(((1 - phase(x)) % 1) * T, 3)} for x in legs] if go and rows <= 2 else []
    return frames, loop, sorted(marks, key=lambda m: m["time"]), worst, info
def _soles(sk, home, legs):  # the points of every foot, seen from its ankle
    out = {x["bones"][2]: [] for x in legs}
    for o in home.all_objects:
        if o.type != "MESH": continue
        g = {x.index: x.name for x in o.vertex_groups if x.name in out}
        for v in o.data.vertices if g else ():
            for y in v.groups:
                if y.group in g and y.weight > .5: out[g[y.group]].append(F3.T @ np.array(v.co) - sk.bones[sk.i[g[y.group]]]["at"])
    return {k: np.array(v) for k, v in out.items() if v}
def _bent(ob, sk, frames, home):  # does the skin stay whole in this move, and does anything sink into the floor?
    worst, low, torn = 1.0, 0.0, 0; floor = min((min(x.co[2] for x in o.data.vertices) for o in home.all_objects if o.type == "MESH" and len(o.data.vertices)), default=0); some = [frames[i] for i in np.unique(np.linspace(0, len(frames) - 1, 9).astype(int))]
    for o in home.all_objects:
        if o.type != "MESH" or not len(o.data.edges): continue
        v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3) @ F3.T; w = np.zeros((len(v), len(sk.names))); g = {x.index: sk.i[x.name] for x in o.vertex_groups if x.name in sk.i}; e = np.empty(len(o.data.edges) * 2, np.int64); o.data.edges.foreach_get("vertices", e); e = e.reshape(-1, 2); long = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); real = long > np.percentile(long, 20) * .5
        for x in o.data.vertices:
            for y in x.groups:
                if y.group in g: w[x.index, g[y.group]] = y.weight
        for p in some: q = sk.bend(v, w, *sk.solve(p)); k = np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1)[real] / long[real]; worst = max(worst, float(np.percentile(k, 99.8))); torn = max(torn, float((k > 2.3).mean())); low = min(low, float(q[:, 1].min() - floor))
    return worst, torn, low
def animate_rig(args):  # the tool animate_rig
    began = time.time(); ob = _rigged(args.get("model")); sk = Skel.load(ob); home = next(c for c in ob.users_collection); model = args.get("model") or home.name; name = str(args.get("name") or args.get("move") or args.get("from") or "")[:60]; fps, notes, info, marks, worst = 30, [], {}, [dict(m) for m in args.get("markers") or []], 0.0
    if not name: raise ValueError("Give the clip a name.")
    move, source, keys = args.get("move"), args.get("from"), args.get("keys"); legs, rows = _legs(sk); human = "LeftUpperArm" in sk.i and "UpperTorso" in sk.i or "Left Arm" in sk.i and "Torso" in sk.i; loop = args.get("looped")
    if sum(map(bool, (move, source, keys))) != 1: raise ValueError("Give one of these: move for a creature, from for a character animation, or keys for your own poses.")
    if move:
        if move not in MOVES: raise ValueError(f"move is one of {', '.join(MOVES)}.")
        if human: raise ValueError("This is a character. Make the move with animate_blender, then call animate_rig with from and the name of that animation. It fits on this rig.")
        frames, loop, steps, worst, info = _gait(sk, move, float(args.get("speed") or 1), None, float(args.get("strength") or 1), _soles(sk, home, legs)); marks += steps
    elif source:
        act = _find(source); conf = json.loads(act["roshift_keys"]); kind_ = conf.get("rig", "R15")
        if not human or (kind_ == "R6") != ("Torso" in sk.i): raise ValueError(f"{source} is made for {kind_}, and {model} is {sk.kind}. Make it with the rig that fits.")
        read = _reader(act, _rig(kind_)[0]); f0 = act["roshift_fps"]; n = max(2, round(act["roshift_frames"] / f0 * fps)); loop = conf["looped"]; hip = {"R15": ("LowerTorso", "LeftFoot"), "R6": ("Torso", "Left Leg")}[kind_]; mine = sk.bones[sk.i[hip[0]]]["at"][1] - min(b["tip"][1] for b in sk.bones); scale = mine / (2.35 if kind_ == "R15" else 3.0); frames = []
        for f in range(n + 1): frames.append({p: (*v[:3], *(x * scale for x in v[3:])) for p, v in read(f / n * act["roshift_frames"]).items() if p in sk.i})
        marks += conf["markers"]
    else:
        keys = sorted(({**k, "time": float(k["time"])} for k in keys), key=lambda k: k["time"]); unknown = {b for k in keys for b in {**(k.get("bones") or {}), **(k.get("reach") or {})} if b not in sk.i}
        if unknown: raise ValueError(f"There are no bones called {', '.join(sorted(unknown))}. There are: {', '.join(sk.names)}.")
        if keys[0]["time"] > 0: keys.insert(0, {"time": 0.0})
        if len(keys) < 2: raise ValueError("Give at least two keys.")
        loop = bool(loop); n = max(2, round(keys[-1]["time"] * fps)); end = keys[-1]["time"]; t = np.linspace(0, end, n + 1); base = {m: np.zeros(6) for m in sk.names} if human else {m: np.array(v, float) for m, v in sk.rest().items()}; tracks = {}
        for b in {b for k in keys for b in (k.get("bones") or {})}:
            ks = [(k["time"], *(list(map(float, k["bones"][b])) + [0] * 6)[:6]) for k in keys if b in (k.get("bones") or {})]
            if ks[0][0] > 0: ks.insert(0, (0.0, *([0] * 6)))
            if loop: ks = [x for x in ks if x[0] < end - 1e-6] + [(end, *ks[0][1:])]; d = ks[-2] if len(ks) > 2 else ks[0]; u = ks[1]; v = _flow(t, [(d[0] - end, *d[1:]), *ks, (end + u[0], *u[1:])] if len(ks) > 2 else ks)
            else: v = _flow(t, ks)
            tracks[b] = v
            hold = [k["time"] for k in keys if k.get("ease") == "hold"]
            for a in hold: z = next((k["time"] for k in keys if k["time"] > a), end); pick = (t >= a) & (t < z - 1e-6); v[pick] = v[int(np.searchsorted(t, a))]
        loose = args.get("loose"); loose = [x for x in sk.names if re.match(r".*(Tail|Ear|Antenna|Hair|Cape|Strap|Rope)", x)] if loose is None else loose; frames = [{m: v.copy() for m, v in base.items()} for _ in t]
        for b, v in tracks.items():
            if b in loose: v = _spring(v, 13, .45, fps, loop)
            for f in range(n + 1): frames[f][b][:3] += np.radians(v[f, :3]); frames[f][b][3:] += v[f, 3:]
        ends = {x["bones"][2]: x for x in legs}; limbs = dict(ends)
        for s in ("Left", "Right"):
            for a, b, c, pole in ((s + "UpperLeg", s + "LowerLeg", s + "Foot", (0, 0, -1)), (s + "UpperArm", s + "LowerArm", s + "Hand", (0, 0, 1))):
                if all(x in sk.i for x in (a, b, c)): limbs[c] = {"bones": (a, b, c), "limb": _Limb(sk, a, b, c, pole)}
        touched = {b for k in keys for b in (k.get("bones") or {})}; asked = {b for k in keys for b in (k.get("reach") or {})}; wrong = [b for b in asked if b not in limbs]
        if wrong: raise ValueError(f"reach works for the end of a leg or an arm: {', '.join(limbs) or 'this rig has none'}. Not for {', '.join(wrong)}.")
        plant = args.get("plant", True); use = [c for c, x in limbs.items() if c in asked or (plant and c in ends and not touched & set(x["bones"]))]; goal = {c: _flow(t, [(k["time"], *map(float, k["reach"][c])) for k in keys if c in (k.get("reach") or {})] if c in asked else [(0.0, 0, 0, 0)]) for c in use}
        if use:
            for f in range(n + 1): worst = max(worst, _stand(sk, frames[f], [limbs[c] for c in use], [(limbs[c]["limb"].C + goal[c][f], sk.solve(frames[f])[0][sk.i[c]] @ sk.bones[sk.i[c]]["turn"].T if c not in ends else np.eye(3)) for c in use]))
        frames = [{m: tuple(v) for m, v in p.items()} for p in frames]
    n = len(frames) - 1; conf = {"fps": fps, "looped": bool(loop), "priority": args.get("priority") or ("Idle" if move == "idle" else "Movement" if loop else "Action"), "markers": marks, **({"speed": info["ground_speed"]} if info.get("ground_speed") else {})}; act = _keep_clip(name, sk, ob, frames, conf)
    wide, torn, low = _bent(ob, sk, frames, home) if sk.kind != "mechanical" else (1.0, 0.0, 0.0); most = {m: max(float(np.degrees(np.linalg.norm(np.array(p.get(m, (0,) * 6)[:3]) - np.array(frames[0].get(m, (0,) * 6)[:3])))) for p in frames) for m in sk.names}; moving = [m for m, x in most.items() if x > 1]; seam = max((float(np.abs(np.array(frames[0].get(m, (0,) * 6)) - np.array(frames[-1].get(m, (0,) * 6))).max()) for m in sk.names), default=0) if loop else 0; H = float(np.ptp(np.array([b["at"][1] for b in sk.bones] + [b["tip"][1] for b in sk.bones])))
    if worst > H * .03: notes.append(f"A leg or an arm is {worst:.2f} studs too short for where it has to be. Make the step smaller or bring the body closer.")
    if torn > .004: notes.append(f"The skin stretches a lot in this move ({wide:.1f} times in places). Turn those joints less, or spread the turn over more bones.")
    if low < -H * .06 and not human: notes.append(f"Something goes {-low:.2f} studs under the floor.")
    if seam > .01: notes.append("The end doesn't flow into the start, so the loop jumps.")
    if not moving and not any(abs(x) > .02 for p in frames for v in p.values() for x in v[3:]): notes.append("Nothing moves. The angles are in degrees.")
    meshes = [o for o in home.all_objects if o.type == "MESH"]; pts = []
    for f in np.unique(np.linspace(0, n, 7).astype(int)):
        R, P = sk.solve(frames[f]); pts += [F3 @ p for p in P] + [F3 @ (P[i] + R[i] @ b["turn"].T @ (b["tip"] - b["at"])) for i, b in enumerate(sk.bones)]
    v = np.vstack([np.array([x.co for x in o.data.vertices]) for o in meshes]); pts = np.vstack((np.array(pts), [v.min(0), v.max(0)])); w, h_ = 420, 380; every = 1 if n < 24 else 2; fr = list(range(0, n + (not loop), every)); some = sorted(set(np.linspace(0, n if not loop else n * 7 / 8, 8).round().astype(int).tolist())); film = args.get("film", True) is not False; need = sorted({*some, *(fr if film else [])}); floor = float(np.ptp(pts, 0).max()) * 1.2; shots = [dict(zip(need, _shoot([ob, *meshes], ((ob, act),), fps, need, lambda cam, way=way: _frame_on(cam, pts, way, w, h_), w, h_, 0))) for way in ((-.75, -1, .38), (-1, 0, .08))]
    out = {"name": name, "model": model, "seconds": round(n / fps, 2), "looped": conf["looped"], "moving_bones": len(moving), **info, "checks": {"skin_stretch": round(wide, 2), "out_of_reach": round(worst, 3), "under_floor": round(-low, 2)}, **({"markers": [f"{m['name']} {m['time']}" for m in marks]} if marks else {}), **({"notes": notes} if notes else {}), "sheet": _wall([np.hstack((shots[0][f], shots[1][f])) for f in some], 2 if w > 500 else 4)}
    if film: out["film"] = [{"at": round(f / fps, 4), "png": p} for f, p in zip(fr, _small([np.hstack((shots[0][f], shots[1][f])) for f in fr]))]
    out["took"] = round(time.time() - began, 1); return out

def _calm(job):
    def go(args): _back(); return job(args)
    return go
JOBS = {"run": _calm(run), "look": _calm(look), "send": _calm(send), "texture": _calm(textures), "maps": _calm(maps), "bake_skin": _calm(bake_skin), "check": _calm(check), "export": _calm(export), "rig": _calm(rig), "animate_fps": _calm(animate_fps), "clips": _calm(clips), "rig_send": _calm(rig_send), "animate_rig": _calm(animate_rig), "animate": animate, "bake": bake}


# ---------------------------------------------------------------- the connection. Blender calls Roshift, so nothing on this computer has to be opened
class Link:
    def __init__(self):
        self.id, self.state, self.jobs, self.off, self.seen, self.conf = str(uuid.uuid4()), "looking", queue.Queue(), False, 0, {}
    def settings(self):
        t = os.stat(SETTINGS).st_mtime_ns
        if t != self.seen:
            with open(SETTINGS, encoding="utf8") as f: self.conf = json.load(f)
            self.seen = t
        return self.conf
    def post(self, path, data, wait=40):
        c, nonce, body = self.settings(), secrets.token_hex(16), json.dumps({"id": self.id, **data}).encode()
        sign = lambda kind, what: hmac.new(c["key"].encode(), f"{kind}\n{nonce}\n".encode() + what, hashlib.sha256).hexdigest()
        q = urllib.request.Request(f"http://127.0.0.1:{int(c['port'])}{path}", body, {"Content-Type": "application/json", "X-Roshift": "blender", "X-Roshift-Nonce": nonce, "X-Roshift-Sign": sign(path, body)})
        with self.web.open(q, timeout=wait) as r:
            got = r.read()
            if not hmac.compare_digest(r.headers.get("X-Roshift-Sign") or "", sign("reply", got)): raise OSError("That isn't Roshift.")  # another program on the same port
            return json.loads(got)
    web = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    def listen(self):
        while not self.off:
            try:
                r = self.post("/blender/poll", {"pid": os.getpid(), "version": bpy.app.version_string, "file": os.path.basename(FILE[0]), "fresh": self.state != "on"}); self.state = "paused" if r.get("paused") else "on"
                for c in r.get("calls", []): self.jobs.put(c)
                if r.get("paused"): time.sleep(2)
            except Exception: self.state = "looking"; time.sleep(2)
    def answer(self, job, ok, result):
        for t in range(3):
            try: return self.post("/blender/result", {"call": job["call"], "ok": ok, **({"result": result} if ok else {"error": result})}, 60)
            except Exception: time.sleep(t + 1)
    def tick(self):  # Blender only lets its main thread build
        if self.off: return None
        FILE[0] = bpy.data.filepath
        try: job = self.jobs.get_nowait()
        except queue.Empty: return .1
        if self.state == "on":
            try: ok, result = True, JOBS[job["tool"]](job.get("args") or {})
            except (Blocked, ValueError, SyntaxError) as e: ok, result = False, f"{e.msg} on line {e.lineno}" if isinstance(e, SyntaxError) else str(e)
            except Exception as e: ok, result = False, f"{type(e).__name__}: {e}"; traceback.print_exc()
            threading.Thread(target=self.answer, args=(job, ok, result), daemon=True).start()
        return .02
FILE = [""]
class VIEW3D_PT_roshift(bpy.types.Panel):
    bl_label, bl_idname, bl_space_type, bl_region_type, bl_category = "Roshift", "VIEW3D_PT_roshift", "VIEW_3D", "UI", "Roshift"
    def draw(self, context):
        s = link.state; self.layout.label(text={"on": "Connected to Roshift", "paused": "Disconnected in Roshift"}.get(s, "Open the Roshift app to connect"), icon="CHECKMARK" if s == "on" else "UNLINKED")
link = Link()
def bye():
    link.off = True
    with contextlib.suppress(Exception): link.post("/blender/bye", {}, 1)
def register():
    if bpy.app.background and not os.environ.get("ROSHIFT_TEST") or MARK in sys.modules: return  # it can be started two ways, but once is enough
    sys.modules[MARK] = types.ModuleType(MARK); sys.modules[MARK].link = link; bpy.utils.register_class(VIEW3D_PT_roshift)
    threading.Thread(target=link.listen, daemon=True).start(); bpy.app.timers.register(link.tick, first_interval=.5, persistent=True); atexit.register(bye)
def unregister():
    if getattr(sys.modules.get(MARK), "link", None) is link: del sys.modules[MARK]; bye(); bpy.utils.unregister_class(VIEW3D_PT_roshift)
if __name__ == "__main__": register()
