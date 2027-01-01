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
    for p in pieces:
        for o in (p if isinstance(p, (list, tuple)) else [p]): o["roshift_part"] = name
    return pieces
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
        near, second, who = s.one * 9, s.one * 9, np.zeros((s.n, s.n), np.int32)
        for b in (-1, 0, 1):
            for a in (-1, 0, 1):
                u, v = (i + a) % cx, (j + b) % cy; d = np.hypot(i + a + px[v, u] - x, j + b + py[v, u] - y); closer = d < near; second = np.where(closer, near, np.minimum(second, d)); who = np.where(closer, v * cx + u, who); near = np.where(closer, d, near)
        return near, second - near, who, shade.ravel()[who]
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
    def soft(s, a, size):  # blurs, and still repeats
        k = np.fft.fftfreq(s.n); w = np.exp(-2 * (math.pi * size * s.n) ** 2 * k * k).astype(np.float32); return np.fft.irfft2(np.fft.rfft2(a) * w[:, None] * w[None, :s.n // 2 + 1], (s.n, s.n)).astype(np.float32)
def _step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def _mix(a, b, t): t = t[..., None] if np.ndim(t) == 2 and max(np.ndim(a), np.ndim(b)) > 2 else t; return a + (b - a) * t
def _shade(c, k): return c * k[..., None]
def _hue(d, c, r, amount):  # a little warmer or colder for each piece
    return c * (1 + (r[..., None] - .5) * amount * np.array((1.0, .55, .3), np.float32))

# every one gives back: height 0 to 1, colour, roughness, metal, and sometimes glow
def _t_brick(d, a, b):
    in_, r, fx, fy, row = d.blocks(20, 8, .0055, .5, d.bend(.0028, 12)); g, f = d.noise(40, 4), d.noise(10, 3); top = _step(0, .0045, in_ + (g - .5) * .002); h = top * (.74 + r * .2) + g * .1 * top + (1 - top) * (.24 + g * .16)
    c = _hue(d, _shade(a[None, None], .78 + .38 * r + (g - .5) * .24 + (f - .5) * .14), r, .2); return h, _mix(_shade(b[None, None], .82 + g * .3), c, top), .8 + g * .15, 0
def _t_stone_wall(d, a, b):
    in_, r, fx, fy, row = d.blocks(9, 4, .004, "any", d.bend(.016, 7), .5); g, f, k = d.noise(24, 5), d.noise(6, 4), d.noise(9, 5); top = _step(0, .011, in_ + (g - .5) * .004); h = top * (.56 + r * .22) + (g * .14 + k * .2) * top + (1 - top) * .16
    return h, _mix(_shade(b[None, None], .8 + g * .3), _hue(d, _shade(a[None, None], .72 + r * .36 + (g - .5) * .28 + (k - .5) * .28), f, .16), top), .84 + g * .12, 0
def _t_cobble(d, a, b):
    near, edge, who, r = d.spots(9, 9, .75, d.bend(.012, 10)); g = d.noise(30, 4); top = _step(.03, .2, edge); h = top * (.95 - near * .55 + r * .12) + g * .07; return h, _mix(_shade(b[None, None], .75 + g * .35), _hue(d, _shade(a[None, None], .68 + r * .5 + (g - .5) * .25), r, .16), top), .72 + g * .2, 0
def _t_planks(d, a, b):
    in_, r, fx, fy, row = d.blocks(8, 1, .006, "any"); s2 = d.rng.random(8, np.float32)[row]; y = d.y * 8; g = d.noise(5, 5, .6, 14); fine = d.noise(10, 3, .6, 22); gx = (d.x + s2) % 1; ring = np.sin((y + g * 1.7 + s2 * 9) * 11) * .5 + .5; top = _step(0, .004, np.minimum(fy, 1 - fy) / 8 - .003) * _step(0, .002, np.minimum(fx, 1 - fx) - .0015)
    h = top * (.72 + s2 * .12 + fine * .1 + ring * .06); return h, _mix(b[None, None], _hue(d, _shade(a[None, None], .72 + s2 * .36 + (g - .5) * .3 + (ring - .5) * .12 + (fine - .5) * .22), s2, .14), top), .62 + fine * .24, 0
def _t_wood(d, a, b):
    x = d.x; y = d.y * 6 + (d.noise(2, 3, .5, 2) - .5) * 1.5; fine = d.noise(7, 4, .62, 30); long = d.noise(2, 3, .6, 12); kx, ky = (d.rng.random(2) * .6 + .2); dx, dy = (x - kx), (d.y - ky); dx -= np.round(dx); dy -= np.round(dy); knot = np.exp(-((dx * 7) ** 2 + (dy * 15) ** 2)); eye = np.exp(-((dx * 26) ** 2 + (dy * 40) ** 2)); w = np.sin((y + knot * 1.6 * np.sign(dy)) * math.tau) * .5 + .5; ring = _step(.35, 1, w) * (.55 + long * .45)
    dark = np.clip(ring * .6 + (1 - fine) * .24 + eye * .9, 0, 1); return .6 + fine * .18 - ring * .14 - eye * .2, _shade(_mix(a[None, None], b[None, None], dark), .9 + long * .14 + (fine - .5) * .12), .52 + (1 - fine) * .2, 0
def _t_bark(d, a, b):
    x, y = d.bend(.05, 4); near, edge, who, r = d.spots(4, 15, 1, (x, y)); g = d.noise(16, 5, .55, 3); top = _step(.02, .4, edge); h = top * .7 + g * .3; return h, _mix(b[None, None], _shade(a[None, None], .66 + g * .55 + r * .14), top), .9 + g * .08, 0
def _t_shingles(d, a, b):
    in_, r, fx, fy, row = d.blocks(12, 12, .005, .5, None, .35); g, f = d.noise(9, 4, .6, .2), d.noise(5, 3); side = _step(0, .004, np.minimum(fx, 1 - fx) / 14 - .0012); lift = (1 - fy); h = side * (.16 + lift * .66 + r * .1) + g * .07
    return h, _hue(d, _shade(_mix(b[None, None], a[None, None], side * (.35 + .65 * _step(0, .1, 1 - fy))), .66 + r * .44 + (g - .5) * .24 + (f - .5) * .14), r, .12), .8 + g * .15, 0
def _t_roof_tiles(d, a, b):
    rows, cols = 8, 10; g, f = d.noise(26, 4), d.noise(5, 3); h, c, dark = d.one * -1, d.one * 0, d.one * 0
    for k in (1, 0): # the row above lies over the one below, and each one ends round
        y = d.y * rows; row = np.floor(y).astype(np.int32) + k; fx = (d.x * cols) % 1; col = np.floor(d.x * cols).astype(np.int32); r = d.rng.random((rows, cols), np.float32)[row % rows, col]; low = row - .16 * np.sqrt(np.clip(1 - (fx * 2 - 1) ** 2, 0, 1)); v = y - low; arch = np.sqrt(np.clip(1 - ((fx * 2 - 1) / .97) ** 2, 0, 1)); up = np.where(v >= 0, arch * .5 + .42 * (1 - v / 1.25) + r * .05, -1); hit = up > h; h = np.where(hit, up, h); c = np.where(hit, r, c); dark = np.where(hit, _step(0, .4, arch) * _step(1.16, .93, v), dark)
    return np.clip(h, 0, 1) + g * .04, _hue(d, _shade(_mix(b[None, None], a[None, None], dark), .8 + c * .32 + (g - .5) * .2 + (f - .5) * .18), c, .18), .72 + g * .2, 0
def _t_plaster(d, a, b):
    g, f, big, k = d.noise(60, 3), d.noise(14, 4), d.noise(3, 4), d.noise(5, 3, .6, .7); h = .4 + (f - .5) * .34 + (g - .5) * .2 + (k - .5) * .3; return h, _shade(_mix(a[None, None], b[None, None], np.clip((big - .45) * .55, 0, 1)), .95 + (g - .5) * .05 + (f - .5) * .05), .86 + g * .1, 0
def _t_concrete(d, a, b):
    g, f, big = d.noise(60, 3), d.noise(9, 5), d.noise(3, 5); near, edge, who, r = d.spots(26, 26, 1); hole = _step(.16, .07, near) * (r > .78); return .7 + (f - .5) * .16 + (g - .5) * .1 - hole * .55, _shade(_mix(a[None, None], b[None, None], np.clip(big * .7, 0, 1)), .88 + g * .14 + (f - .5) * .14 - hole * .3), .82 + g * .14, 0
def _t_tiles(d, a, b):
    in_, r, fx, fy, row = d.blocks(6, 6, .008, 0); g, f = d.noise(30, 3), d.noise(5, 4); top = _step(0, .005, in_); return top * .8 + g * .02 + (1 - top) * .3, _mix(_shade(b[None, None], .85 + g * .25), _shade(a[None, None], .9 + r * .12 + (f - .5) * .08), top), np.where(top > .5, .14 + f * .1, .8), 0
def _t_marble(d, a, b):
    x, y = d.bend(.34, 3, 5); v = np.abs(np.sin((x * 2 + y * 3) * math.pi)); thin = np.exp(-v * 14); v2 = np.abs(d.noise(4, 6) - .5) * 2; vein = np.clip(thin * .8 + np.exp(-v2 * 24) * .5, 0, 1); f = d.noise(3, 4); return .5 - vein * .06, _mix(_shade(a[None, None], .94 + f * .08), b[None, None], vein * .75), .16 + vein * .12, 0
def _t_rock(d, a, b):
    near, edge, who, r = d.spots(5, 5, 1, d.bend(.11, 5, 5)); g, f = d.noise(6, 6, .55), d.noise(30, 4); crack = _step(.09, 0, edge); h = .3 + g * .62 + r * .12 - crack * .3; return h, _shade(_mix(b[None, None], a[None, None], np.clip(g * 1.1 - crack * .5, 0, 1)), .8 + f * .3 + (r - .5) * .16), .86 + f * .12, 0
def _t_dirt(d, a, b):
    g, f, k = d.noise(7, 6, .6), d.noise(50, 3), d.noise(16, 4); s, r, _ = d.stamp(13, lambda p, q, w: (1 - np.hypot(p, q * (1.2 + w)) / (.1 + w * .24)) * (w > .25), 1); on = _step(0, .12, s); h = g * .34 + k * .2 + f * .1 + on * (.16 + .3 * np.clip(s, 0, 1)); grey = np.array((.55, .52, .48), np.float32)[None, None] * .5 + a[None, None] * .5
    return h, _mix(_shade(_mix(b[None, None], a[None, None], g * .6 + k * .4), .82 + f * .32), _shade(grey, .72 + r * .36 + (f - .5) * .2), on), .92 - on * .14, 0
def _t_sand(d, a, b):
    x, y = d.bend(.09, 4, 3); w = (np.sin((y * 13) * math.tau) * .5 + .5) ** 1.5; g, big = d.noise(d.n // 5, 2), d.noise(3, 4); return w * .55 + g * .2 + big * .2, _mix(b[None, None], a[None, None], np.clip(.35 + w * .4 + big * .3, 0, 1)) * (.88 + g * .2)[..., None], .92, 0
def _t_grass(d, a, b):
    big, g = d.noise(3, 3), d.noise(30, 3); h, c = d.one * 0, d.one * .5
    for k in range(5):
        s, r, _ = d.stamp(17, lambda p, q, w: (1 - (p / 1.25) ** 2) * _step(.1, .02, np.abs(q + p * p * .22 * (w - .5)) + np.abs(p) * .05), 1); up = np.where(s > 0, s * .75 + k * .05, 0); hit = up > h; c = np.where(hit, r, c); h = np.maximum(h, up)
    return np.clip(h, 0, 1), _hue(d, _shade(_mix(b[None, None], a[None, None], np.clip(h * 1.15, 0, 1)), .72 + c * .4 + (big - .5) * .2 + (g - .5) * .1), c, .3), .86, 0
def _t_leaves(d, a, b):
    h, c, v, g = d.one * 0, d.one * .3, d.one * 0, d.noise(4, 3)
    for k in range(4):
        s, r, q = d.stamp(9, lambda p, q, w: np.where((np.abs(p) < 1) & (np.abs(q) < .46 * (1 - p * p) * (1 - p * .25)), 1 - np.abs(p) * .5 - np.abs(q) * .3, -1), 1.35); up = np.where(s > 0, s * .62 + k * .1, 0); hit = up > h; c = np.where(hit, r, c); v = np.where(hit, _step(.05, .015, np.abs(q)), v); h = np.maximum(h, up)
    return np.clip(h, 0, 1) - v * .05, _hue(d, _shade(_mix(b[None, None], a[None, None], np.clip(h * 1.3 - .12, 0, 1)), .68 + c * .46 + v * .16 + (g - .5) * .16), c, .3), .68, 0
def _t_fabric(d, a, b):
    n = 48; u, v = np.sin(d.x * n * math.tau), np.sin(d.y * n * math.tau); over = np.sin(d.x * n * math.pi) * np.sin(d.y * n * math.pi) > 0; h = np.where(over, np.abs(u), np.abs(v)); g = d.noise(7, 4); return h * .8, _shade(_mix(a[None, None], b[None, None], np.where(over, .12, .42)), .84 + h * .16 + (g - .5) * .14), .94, 0
def _t_leather(d, a, b):
    near, edge, who, r = d.spots(56, 56, 1, d.bend(.012, 20)); g = d.noise(5, 4); top = _step(0, .34, edge); return top * .7 + g * .16, _mix(b[None, None], _shade(a[None, None], .86 + g * .22 + r * .05), .6 + top * .4), .46 + (1 - top) * .3 + g * .1, 0
def _t_metal(d, a, b):
    g, f = d.noise(3, 4, .7, 70), d.noise(4, 4); return .5 + (g - .5) * .3, _shade(_mix(a[None, None], b[None, None], np.clip(f * .3, 0, 1)), .88 + g * .2), .3 + g * .16 + f * .12, .92
def _t_painted_metal(d, a, b):
    g, f = d.noise(7, 6, .6), d.noise(40, 3); chip = _step(.8, .85, g + (f - .5) * .1); rim = _step(.75, .81, g + (f - .5) * .1) - chip; rust = np.array((.36, .19, .1), np.float32)[None, None]; return .62 + (f - .5) * .05 - chip * .3, _mix(_mix(_shade(a[None, None], .92 + f * .12 + (g - .5) * .1), rust, rim * .6), _shade(b[None, None], .75 + f * .4), chip), .38 + f * .1 + rim * .4 + chip * .14, chip * .8
def _t_rust(d, a, b):
    g, f, h2 = d.noise(5, 6, .6), d.noise(44, 4), d.noise(12, 5); return .35 + h2 * .4 + f * .2, _shade(_mix(b[None, None], a[None, None], np.clip(g * 1.15 - .1, 0, 1)), .68 + f * .4 + (h2 - .5) * .34), .84 + f * .14, _step(.3, .1, g) * .5
def _t_diamond_plate(d, a, b):
    n = 10; u, v = d.x * n, d.y * n; i = (np.floor(u) + np.floor(v)).astype(int) % 2; p, q = u % 1 - .5, v % 1 - .5; s = np.where(i == 0, p + q, p - q) * .7071; t = np.where(i == 0, p - q, p + q) * .7071; k = _step(1, .72, np.hypot(s / .46, t / .15)); g = d.noise(5, 5); f = d.noise(60, 2); return .25 + k * .65, _shade(_mix(b[None, None], a[None, None], .45 + k * .55), .82 + g * .22 + f * .08), .34 + g * .2 - k * .08, .9
def _t_corrugated(d, a, b):
    w = np.sin(d.x * 10 * math.tau) * .5 + .5; g, f = d.noise(5, 5, .55, .35), d.noise(40, 3); return w * .9, _shade(_mix(a[None, None], b[None, None], np.clip(_step(.62, .95, g) * .8, 0, 1)), .8 + w * .16 + f * .1), .42 + g * .22, .75 - _step(.62, .95, g) * .5
def _t_asphalt(d, a, b):
    near, edge, who, r = d.spots(70, 70, 1); g, f = d.noise(4, 4), d.noise(40, 3); p = _step(.55, .2, near); return p * .5 + f * .3, _shade(_mix(a[None, None], b[None, None], p * r * .7), .78 + g * .24 + f * .16), .88, 0
def _t_snow(d, a, b):
    g, f, big = d.noise(9, 5), d.noise(70, 2), d.noise(3, 3); return big * .5 + g * .35 + f * .08, _mix(b[None, None], a[None, None], np.clip(.35 + big * .4 + g * .4, 0, 1)), .72 - (f > .93) * .4, 0
def _t_ice(d, a, b):
    near, edge, who, r = d.spots(4, 4, 1, d.bend(.1, 5, 4)); crack = np.exp(-edge * 34); g = d.noise(4, 6); f = d.noise(26, 3); return .5 + g * .1 - crack * .12, _mix(_mix(b[None, None], a[None, None], g), np.ones(3, np.float32)[None, None], np.clip(crack * .75 + _step(.8, 1, f) * .16, 0, 1)), .1 + crack * .3 + f * .08, 0
def _t_lava(d, a, b):
    near, edge, who, r = d.spots(5, 5, 1, d.bend(.12, 5, 5)); g = d.noise(10, 5); hot = _step(.17, .0, edge + (g - .5) * .1); crust = 1 - hot; hot2 = hot ** 2; return crust * (.55 + g * .4), _mix(_shade(b[None, None], .6 + g * .8), _mix(a[None, None], np.array((1, .86, .35), np.float32)[None, None], hot2 * .75), hot), .5 + crust * .42, 0, hot
def _t_thatch(d, a, b):
    y = d.y * 5; fy = y % 1; g = d.noise(46, 4, .65, .1); f = d.noise(6, 4); edge = _step(0, .07, 1 - fy + (g - .5) * .12); return g * .5 + (1 - fy) * .45, _shade(_mix(b[None, None], a[None, None], np.clip(g * .75 + .25 * edge, 0, 1)), .68 + (1 - fy) * .2 + edge * .12 + (f - .5) * .2), .95, 0
def _t_scales(d, a, b):
    n = 12; h, sh, e = d.one * -1, d.one * 0, d.one * 0
    for k in (0, 1):
        v = d.y * n + k * .5; u = d.x * n + k * .5; j, i = np.floor(v).astype(int), np.floor(u).astype(int); fx, fy = u % 1 - .5, v % 1; r = np.hypot(fx * 1.02, (fy - .62)); up = np.where(r < .52, 1 - fy * .9, -1) * 1.0; s = d.rng.random((n, n), np.float32)[j % n, i % n]; sh = np.where(up > h, s, sh); e = np.where(up > h, r / .52, e); h = np.maximum(h, up)
    g = d.noise(24, 3); return np.clip(h, 0, 1), _shade(_mix(a[None, None], b[None, None], _step(.55, 1, e) * .8), .78 + sh * .34 + (g - .5) * .14), .42 + g * .12, 0
def _t_panel(d, a, b):
    in_, r, fx, fy, row = d.blocks(4, 3, .006, "any", None, .45); in2, r2, *_ = d.blocks(8, 6, .004, "any", None, .5); g = d.noise(30, 3); f = d.noise(4, 5); top = _step(0, .004, in_); small = _step(0, .003, in2) * (r > .55) + (r <= .55); bolt = _step(.0075, .004, np.hypot((fx * .33) % .29 - .02, (fy * .25) % .21 - .02)); return top * (.5 + r * .2) * (.75 + .25 * small) + bolt * .12, _shade(_mix(b[None, None], a[None, None], top * (.55 + .45 * small)), .84 + r * .2 + (f - .5) * .1 + g * .05), .4 + g * .14 + (f - .5) * .14, .55
# name: how it is drawn, colour, second colour (joints, gaps, veins or shadows), studs before it repeats, how deep it is in studs, does it have a grain, the Roblox material
LOOKS = {"brick": (_t_brick, "#a5523c", "#b8afa3", 8, .09, 0, "Brick"), "stone_wall": (_t_stone_wall, "#8d8a84", "#5e5a54", 9, .22, 0, "Slate"), "cobble": (_t_cobble, "#85827d", "#4b4843", 8, .2, 0, "Cobblestone"), "planks": (_t_planks, "#a3764a", "#33241a", 8, .09, 1, "WoodPlanks"), "wood": (_t_wood, "#a87a4c", "#6b4527", 5, .03, 1, "Wood"), "bark": (_t_bark, "#6b5140", "#2c2019", 5, .26, 1, "Wood"),
    "shingles": (_t_shingles, "#5d6470", "#22252c", 9, .16, 0, "Slate"), "roof_tiles": (_t_roof_tiles, "#b45a3a", "#4d2217", 9, .3, 0, "Brick"), "thatch": (_t_thatch, "#c9a562", "#5f4526", 9, .24, 0, "Fabric"), "plaster": (_t_plaster, "#e6dccb", "#bdae98", 10, .05, 0, "Concrete"), "concrete": (_t_concrete, "#a2a29e", "#7e7e7b", 12, .05, 0, "Concrete"), "tiles": (_t_tiles, "#e4e8ea", "#8e9296", 6, .05, 0, "Marble"), "marble": (_t_marble, "#ece9e4", "#7d7a7c", 12, .01, 0, "Marble"),
    "rock": (_t_rock, "#8a857d", "#4a4742", 11, .5, 0, "Slate"), "dirt": (_t_dirt, "#7b583b", "#4a3322", 9, .14, 0, "Ground"), "sand": (_t_sand, "#dcc08c", "#b8955f", 9, .12, 0, "Sand"), "grass": (_t_grass, "#6fa63c", "#2c5120", 7, .22, 0, "Grass"), "leaves": (_t_leaves, "#5f9a3a", "#1f3d18", 6, .4, 0, "LeafyGrass"), "snow": (_t_snow, "#f7fafd", "#cddbea", 12, .16, 0, "Snow"), "ice": (_t_ice, "#c4e6f4", "#6fb2d2", 11, .04, 0, "Ice"), "lava": (_t_lava, "#ff5a14", "#231a19", 10, .4, 0, "Basalt"),
    "fabric": (_t_fabric, "#8a3b45", "#5d232c", 2.4, .02, 0, "Fabric"), "leather": (_t_leather, "#6d4128", "#321a10", 3, .025, 0, "Fabric"), "metal": (_t_metal, "#b9bec5", "#8a9099", 6, .008, 1, "Metal"), "painted_metal": (_t_painted_metal, "#3f6fa6", "#8f959b", 7, .015, 0, "Metal"), "rust": (_t_rust, "#a8562a", "#4b2a1d", 7, .05, 0, "CorrodedMetal"), "diamond_plate": (_t_diamond_plate, "#aeb4bb", "#7b8189", 4, .05, 0, "DiamondPlate"), "corrugated": (_t_corrugated, "#a3abb0", "#8a5a3c", 7, .22, 0, "Metal"),
    "asphalt": (_t_asphalt, "#4a4b4f", "#8a8a88", 8, .04, 0, "Asphalt"), "scales": (_t_scales, "#4f8a52", "#1d3a24", 5, .12, 0, "SmoothPlastic"), "panel": (_t_panel, "#c3c9d2", "#4a515d", 10, .05, 0, "Metal")}
ON_TOP = ("moss", "dirt", "snow", "rust", "cracks", "scratches", "stains", "chips", "wet")
def _top(d, what, amount, color, m):  # something more on top of it
    h, c, ro, me = m; k = max(0, min(1, amount)); g, f = d.noise(5, 6, .58), d.noise(44, 3); low = 1 - h; col = lambda x: np.array([_screen(v) for v in _rgb(color or x)], np.float32)[None, None]
    if what in ("moss", "dirt", "snow", "rust"):
        t = _step(1.06 - k, 1.24 - k, g * .62 + (h if what == "snow" else low) * (.38 if what in ("moss", "dirt") else .14) + (f - .5) * .12 + .12); skin = {"moss": "#5b7a34", "dirt": "#54412f", "snow": "#f4f8fc", "rust": "#8c4a25"}[what]
        return h * (1 - t * .5) + t * (.55 if what in ("moss", "snow") else .3) * (.7 + f * .4), _mix(c, _shade(col(skin), .74 + f * .42 + (g - .5) * .2), t * (.92 if what != "dirt" else .75)), _mix(ro, .94 if what != "snow" else .74, t), me * (1 - t)
    if what == "cracks":
        near, edge, who, r = d.spots(3 + round(k * 4), None, 1, d.bend(.16, 6, 5)); t = _step(.02 + k * .03, 0, edge) * _step(.75 - k * .6, .95 - k * .6, d.noise(3, 3)); return h - t * .6, _mix(c, c * .28 if not color else np.broadcast_to(col("#222"), c.shape), t * .9), ro, me
    if what == "scratches":
        a = d.noise(5, 3, .7, 60); b = d.noise(4, 3, .7, .02); t = _step(1.02 - k * .16, 1.04 - k * .12, np.maximum(a, b)) * _step(.4, .7, g); return h - t * .15, _mix(c, np.clip(c * 1.5 + .12, 0, 1) if not color else np.broadcast_to(col("#ddd"), c.shape), t * .7), ro + t * .1, me
    if what == "stains":
        t = np.clip(d.noise(16, 4, .6, .12) * 1.4 - (1 - k) * 1.05, 0, 1) * (.55 + g * .45); return h, _mix(c, c * (col("#4a4038") * .9 + .12), t), ro + t * .06, me
    if what == "chips":
        t = _step(1.0 - k * .45, 1.04 - k * .45, g + (f - .5) * .16); return h - t * .3, _mix(c, _shade(col("#9a8f80"), .7 + f * .5), t), _mix(ro, .85, t), me * (1 - t)
    if what == "wet": t = _step(.35 - k * .1, .8 - k * .35, low * .6 + g * .5); return h * (1 - t * .25), c * (1 - t * .45)[..., None], _mix(ro, .07, t), me
    raise ValueError(f"{what} can't go on top. These can: {', '.join(ON_TOP)}.")
def _pictures(look, color, color2, n, seed, basic, tile, deep, wear, top):  # the pictures: colour, bumps, roughness, metal and glow
    d = _Draw(n, seed); a, b = (np.array([_screen(v) for v in _rgb(x)], np.float32) for x in (color, color2)); h, c, ro, me, *glow = LOOKS[look][0](d, a, b); c = np.broadcast_to(c, (n, n, 3)).astype(np.float32); ro, me = (np.broadcast_to(np.asarray(x, np.float32), (n, n)) for x in (ro, me))
    for t in top: h, c, ro, me = _top(d, t["what"], t.get("amount", .5), t.get("color"), (h, c, ro, me))
    h = np.clip(np.nan_to_num(h), 0, 1).astype(np.float32); near = d.soft(h, .006); wide = d.soft(h, .03)
    calm = .25 if look in ("plaster", "concrete", "sand", "snow") else 1; wear *= max(calm, .5)  # soft dents there, not dark spots that look like mould
    if wear: g = d.noise(3, 5); f = d.noise(30, 3); c = c * (1 - wear * .5 * np.clip((1 - g) * .7 + (wide - h) * 1.4, 0, 1))[..., None]; c = _mix(c, np.clip(c * 1.35 + .05, 0, 1), np.clip((h - wide) * 3.2 - f * .5, 0, 1) * wear * .8); ro = ro + (g - .5) * .24 * wear
    step = 1 / n * tile; big = d.soft(h, .0012) if n > 400 else h; dx, dy = ((np.roll(big, -1, k) - np.roll(big, 1, k)) / (2 * step) * deep for k in (1, 0))
    if basic: # one picture. The light is painted in, soft and clean, because nothing else gives it shape
        flat = d.soft(np.stack([c[..., i] for i in range(3)], -1).mean(-1), .004)[..., None] / np.maximum(c.mean(-1, keepdims=True), .02); c = _mix(c, c * flat, .55); c = c * np.clip(1 + (-dx * .35 - dy * .6) * .35, .62, 1.3)[..., None] * (1 - np.clip(wide - h, 0, 1) * .45)[..., None]; return {"color": np.clip(c, 0, 1), **({"glow": np.repeat(np.clip(glow[0], 0, 1)[..., None], 3, 2)} if glow else {})}
    c = c * (1 - np.clip((near - h) * 1.1 + (wide - h) * .55, 0, .6) * calm)[..., None]; long = np.sqrt(dx * dx + dy * dy + 1); out = {"color": np.clip(c, 0, 1), "normal": np.stack((-dx / long, -dy / long, 1 / long), -1) * .5 + .5, "rough": np.repeat(np.clip(ro, .04, 1)[..., None], 3, 2)}
    if me.max() > .02: out["metal"] = np.repeat(np.clip(me, 0, 1)[..., None], 3, 2)
    if glow: out["glow"] = np.repeat(np.clip(glow[0], 0, 1)[..., None], 3, 2)
    return out
UV = "Roshift UV"
def texture(m, look="brick", color=None, color2=None, quality="high", tile=None, wear=.25, bump=1.0, top=(), turn=0, seed=1, size=None):
    """Puts a texture on a material, on every piece that has it. look: brick, stone_wall, cobble, planks, wood, bark, shingles, roof_tiles, thatch, plaster, concrete, tiles, marble, rock, dirt, sand, grass, leaves, snow, ice, lava, fabric, leather, metal, painted_metal, rust, diamond_plate, corrugated, asphalt, scales or panel. None takes it off. quality "high" has bumps and shine, "basic" is one clean picture. tile: studs before it repeats. top: what lies on it, like [("moss", .4)]. turn: 90 turns it."""
    if isinstance(m, str): m = bpy.data.materials.get(m) or mat(m)
    old = _conf(m)
    if look is None:
        if old: _strip(m); base = _principled(m).inputs["Base Color"]; base.default_value = [*list(m.diffuse_color)[:3], 1]
        return m
    if look not in LOOKS: raise ValueError(f"There is no texture called {look}. These exist: {', '.join(LOOKS)}.")
    if quality not in ("high", "basic"): raise ValueError('quality has to be "high" or "basic".')
    _, a, b, t, deep, grain, roblox = LOOKS[look]; on = []
    for x in ([top] if isinstance(top, (str, dict)) else top or ()):
        x = {"what": x} if isinstance(x, str) else dict(x) if isinstance(x, dict) else dict(zip(("what", "amount", "color"), x))
        if x.get("what") not in ON_TOP: raise ValueError(f"{x.get('what')} can't go on top. These can: {', '.join(ON_TOP)}.")
        on.append(x)
    hexed = lambda x: "#" + "".join(f"{round(_screen(v) * 255):02x}" for v in _rgb(x)); n = int(size) if size in (256, 512, 1024) else 1024 if quality == "high" else 512
    want = {"look": look, "color": hexed(color or a), "color2": hexed(color2 or b), "quality": quality, "tile": max(.25, float(tile or t)), "wear": max(0, min(1, float(wear))), "bump": max(0, min(3, float(bump))), "top": on, "turn": float(turn), "seed": int(seed), "size": n}
    if old and {k: v for k, v in old.items() if k != "maps"} == want and all(bpy.data.images.get(x) for x in old["maps"].values()): return m
    made = _pictures(look, want["color"], want["color2"], n, want["seed"], quality == "basic", want["tile"], deep * want["bump"], want["wear"], on); _strip(m)
    if not m.use_nodes: m.use_nodes = True
    p, t = _principled(m), m.node_tree; maps = {}
    if not p: raise ValueError(f"{m.name} has no Principled BSDF, so a texture can't go on it. Make a new material with rs.mat.")
    def add(kind, x, y): k = t.nodes.new(kind); k.name = "Roshift"; k["roshift"] = True; k.location = (x, y); return k
    where = add("ShaderNodeUVMap", -900, 0); where.uv_map = UV
    def slot(*names): return next((p.inputs[x] for x in names if x in p.inputs), None)
    for i, (k, px) in enumerate(made.items()):
        im = bpy.data.images.new(f"{m.name} {k}", n, n, alpha=False); im["roshift"] = True
        if k != "color": im.colorspace_settings.name = "Non-Color"
        full = np.ones((n, n, 4), np.float32); full[..., :3] = px; im.pixels.foreach_set(full.ravel()); im.update(); im.pack(); maps[k] = im.name
        pic = add("ShaderNodeTexImage", -620, 320 - i * 290); pic.image = im; t.links.new(where.outputs[0], pic.inputs[0])
        if k == "normal": bend = add("ShaderNodeNormalMap", -300, 320 - i * 290); bend.uv_map = UV; t.links.new(pic.outputs[0], bend.inputs["Color"]); t.links.new(bend.outputs[0], p.inputs["Normal"])
        else:
            to = {"color": slot("Base Color"), "rough": slot("Roughness"), "metal": slot("Metallic"), "glow": slot("Emission Strength")}[k]; t.links.new(pic.outputs[0], to)
            if k == "color": t.nodes.active = pic
            if k == "glow" and slot("Emission Color", "Emission"): t.links.new(next(x for x in t.nodes if x.type == "TEX_IMAGE" and x.image.name == maps["color"]).outputs[0], slot("Emission Color", "Emission"))
    if "rough" not in made: slot("Roughness").default_value = .85; slot("Metallic").default_value = 0
    c = made["color"].reshape(-1, 3).mean(0); m.diffuse_color = [*(_linear(float(x)) for x in c), 1]; m.roughness, m.metallic = .7, 0; m["roblox"] = roblox; m["roshift_texture"] = json.dumps({**want, "maps": maps}); return m
def _conf(m):
    try: return json.loads(m["roshift_texture"]) if m and "roshift_texture" in m else None
    except Exception: return None
def _strip(m):  # takes our own texture off again
    old = _conf(m)
    if m.use_nodes and m.node_tree:
        for x in [x for x in m.node_tree.nodes if x.get("roshift")]: m.node_tree.nodes.remove(x)
    if old:
        del m["roshift_texture"]
        for x in old.get("maps", {}).values():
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
def _axis(o):  # the long side of a piece, for wood and brushed metal
    s = sorted(((o.dimensions[i], i) for i in range(3)), reverse=True); return np.array(o.matrix_world.col[s[0][1]][:3], np.float64) if s[0][0] > s[1][0] * 1.25 else None
def _wrap(p, conf, name, long):  # where every corner of every triangle lies on the picture. p: triangles, their 3 corners, x y z
    e = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); area = np.linalg.norm(e, axis=1); n = e / np.maximum(area, 1e-12)[:, None]; grain = LOOKS[conf["look"]][5]; tile = conf["tile"]; total = max(area.sum(), 1e-9); out = np.zeros((len(p), 3, 2)); done = np.zeros(len(p), bool)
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
    return {"material": m.name, "maps": {k: _png(x) for k, x in found.items()}, "tile": c.get("tile"), "look": c.get("look"), "roblox": m.get("roblox") or _read(m)["material"], "color": _read(m)["color"]}
def textures(args):  # the tool texture_blender
    done = {}
    for x in args["items"]:
        name = x.pop("material"); m = bpy.data.materials.get(name)
        if not m: raise ValueError(f"There is no material called {name}. These are in the model: {', '.join(info().get('materials', [])) or 'none yet'}.")
        if x.get("look") == "none": x = {"look": None}
        texture(m, **x); c = _conf(m); done[name] = {k: c[k] for k in ("look", "quality", "tile", "size")} if c else "plain again"
    _dress()
    with contextlib.suppress(Exception), _stage(): bpy.ops.ed.undo_push(message="Roshift")
    with contextlib.suppress(Exception): _show()
    return {"textured": done, "still_plain": [x for x in info().get("materials", []) if not _maps(bpy.data.materials[x])]}


HELP = [start, mat, texture, box, cyl, lathe, ball, tube, plate, cut, copy, mirror, row, ring, rough, part, move, light]
rs = types.SimpleNamespace(**{f.__name__: f for f in HELP}, smooth=_smooth, info=lambda: info())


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
    if len(mats) < 3 and len(found) > 3: notes.append("It has fewer than 3 materials, so it can look plain. Give trim, metal and dark parts their own.")
    bare = [o.name for o in found if not any(s.material for s in o.material_slots)]
    if bare: notes.append(f"No material yet: {', '.join(bare[:10])}.")
    if out["triangles"] > 60000: notes.append("That is a lot of triangles for a game. Use fewer sides, bevel segments or detail.")
    if notes: out["notes"] = notes
    return out


# ---------------------------------------------------------------- running code. It can build, but it can't reach files, the internet or other programs
MODULES = {"bpy", "bmesh", "mathutils", "math", "random", "colorsys", "itertools", "functools", "rs"}
BAD_NAMES = {"open", "exec", "eval", "compile", "input", "globals", "locals", "vars", "breakpoint", "memoryview", "exit", "quit", "help", "delattr"}
BAD_PARTS = {"utils", "app", "path", "preferences", "libraries", "texts", "driver_add", "drivers", "animation_data_create", "expression", "save", "save_render", "save_as", "load", "msgbus", "as_module", "write", "script", "script_directories", "filepath", "filepath_raw", "directory", "use_scripts", "window_manager", "sounds", "movieclips", "volumes", "cache_files", "batch_remove", "user_map", "orphans_purge", "f_globals", "gi_frame", "tb_frame", "gi_code", "f_builtins", "f_back", "ag_frame", "cr_frame"}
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
    r = _kept.pop("result", None); result = {"printed": out.getvalue()[:12000]}
    if r is not None: result["result"] = r if isinstance(r, (str, int, float, bool)) else str(r)[:4000]
    with contextlib.suppress(ValueError):
        x = info(); x.pop("objects"); result.update(x)
    with contextlib.suppress(Exception): _dress()
    with contextlib.suppress(Exception): _show()
    return result
def _yours():  # everything Roshift didn't make. A new file's cube, light and camera don't count
    mine = {o.name for c in bpy.data.collections if c.get("roshift") or c.get("roshift_anim") for o in c.all_objects}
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
        if n.type == "BACKGROUND": n.inputs[0].default_value = (.5, .57, .68, 1); n.inputs[1].default_value = .75
    for at, power, tint in (((.75, -.55, .8), 3.2, (1, .93, .82)), ((-.8, .5, .45), .9, (.75, .85, 1))):
        l = bpy.data.lights.new("Roshift Look", "SUN"); l.energy, l.color, l.angle = power, tint, .05; o = extra(bpy.data.objects.new("Roshift Look", l)); o.rotation_euler = Vector(at).to_track_quat("Z", "Y").to_euler()
    return w
def look(args):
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
        if len(views) == 4 and .5 < high.z - low.z < 60: # a player next to it, so sizes can be judged
            grey = bpy.data.materials.new("Roshift Player"); grey.diffuse_color = (.35, .45, .6, 1)
            for n, sx, sy, sz, x, z in (("legs", 1.9, .9, 2, 0, 1), ("body", 2, 1, 2, 0, 3), ("head", 1.2, 1.2, 1, 0, 4.5), ("arm", .9, .9, 2, 1.5, 3), ("arm", .9, .9, 2, -1.5, 3)):
                me = bpy.data.meshes.new("Roshift Player"); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((high.x + 3.2 + x, mid.y, low.z + z)) @ Matrix.Diagonal((sx, sy, sz, 1))); bm.to_mesh(me); bm.free(); me.materials.append(grey); extra(bpy.data.objects.new("Roshift Player", me))
        cam = extra(bpy.data.objects.new("Roshift Look", bpy.data.cameras.new("Roshift Look"))); cam.data.lens = 45; cam.data.clip_end = size * 40 + 100; cam.data.clip_start = .02; scene.camera = cam
        w, h = (960, 720) if len(views) == 1 else (640, 480); corners = [x.evaluated_get(dg).matrix_world @ Vector(c) - mid for x in found for c in x.evaluated_get(dg).bound_box]; man = [o.matrix_world @ Vector(c) - mid for o in made if o.type == 'MESH' for c in o.data.vertices for c in [c.co]]; r = scene.render; skin = _nice(scene, extra, size) if skin else None; world = skin; r.engine = r.engine if skin else "BLENDER_WORKBENCH"; r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = w, h, 100, True; r.image_settings.file_format = "PNG"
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
    return {"png": png, "width": w, "height": h, "views": "Top left: front corner. Top right: back corner. Bottom left: right side. Bottom right: from above. The blue-grey figure is a 5 stud tall player for scale, not part of the model." if len(views) == 4 else views[0], **{k: v for k, v in info(args.get("objects")).items() if k != "objects"}}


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
    return {"name": args.get("name") or _now["name"] or "Model", "meshes": out, "size": np.round((high - low) * k, 2).tolist(), "triangles": sum(len(x["f"]) for x in out), "lights": [{**x, "name": re.sub(r"\.\d+$", "", o.name), "part": o.get("roshift_part", ""), "position": np.round((FLIP @ np.array(o.matrix_world.translation) - base) * k, 3).tolist(), "range": min(60, x["range"] * k)} for o, x in _lights(args.get("objects"))], "zero": np.round(-base * k, 3).tolist(), "notes": notes}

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

def _calm(job):
    def go(args): _back(); return job(args)
    return go
JOBS = {"run": _calm(run), "look": _calm(look), "send": _calm(send), "texture": _calm(textures), "maps": _calm(maps), "animate": animate, "bake": bake}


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
