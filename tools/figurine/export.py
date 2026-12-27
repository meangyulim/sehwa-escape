# FIG=chem blender -b --python export.py -- OUTDIR [height mm] : the full sculpt, for making a real figure
#   NAME.blend  every part as its own object at full detail, 1 unit = 1 mm, colours on the points, the stand, lights and a camera
#   NAME.glb    a lighter copy with colours, to look at or hand on (the .stl is made from the .blend by solid.py)
# needs FIG/parts/*.npz (sculpt.sh) and FIG/stand.json + stand.png (stand.mjs)
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); FIG = os.environ.get('FIG', 'geo'); D = f'{HERE}/{FIG}'
import bpy, bmesh, json, math, time, numpy as np
from mathutils import Vector, kdtree, Matrix
from lib import CFG
A = sys.argv[sys.argv.index('--')+1:]; OUT = A[0]; MM = float(A[1]) if len(A) > 1 else 100.; T0 = time.time(); NAME = {'chem': '화학', 'pe': '체육', 'geo': '지리'}[FIG]; STL_TRIS = 560000
SHARP = {'case': 1., 'sweater': .75, 'coat': .3, 'shoes': .8, 'arms': .8}      # colours sit on the points: parts with small coloured shapes keep at least this share of them in the .glb
def say(*a): print('EXPORT', f'{time.time()-T0:.0f}s', FIG, *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.unit_settings.system = 'METRIC'; S.unit_settings.scale_length = .001; S.unit_settings.length_unit = 'MILLIMETERS'
os.makedirs(OUT, exist_ok=True)
# the same proportions as in the game: glb.py shortens the legs and enlarges the figure, not the friends at its feet
src = open(HERE+'/glb.py', encoding='utf-8').read(); i = src.index('TUCK = {'); TUCK = eval(src[i+7:src.index('}', i)+1])[FIG]; STILL = ('yeti', 'hachi', 'daisy')
def place(p, name):
    y0, y1, k, up = TUCK; p = p.astype('f8').copy(); s = name in STILL; p[:, 1] -= 0 if s else (1-k)*np.clip(p[:, 1]-y0, 0, y1-y0); return p*.138*(1 if s else up)
parts = {n: np.load(f'{D}/parts/{n}.npz') for n in CFG['res']}; top = max(place(z['p'], n)[:, 1].max() for n, z in parts.items()); SINK = .4; K = (MM+SINK)/(top+.075)      # mm: everything stands a little in the stand, so that it holds
def world(p): return np.stack([p[:, 0], -p[:, 2], p[:, 1]+.075], 1)*K      # doll units, y up -> mm, z up, the stand's underside at 0
def specks(p, f):
    """crumbs that the surfacing leaves beside a piece"""
    L = np.arange(len(p))
    while True:
        m = L[f].min(1); N = L.copy(); [np.minimum.at(N, f[:, i], m) for i in range(3)]; N = N[N]
        if (N == L).all(): break
        L = N
    r = L[f[:, 0]]; u, n = np.unique(r, return_counts=True); return f if len(u) == 1 else f[np.isin(r, u[n >= 60])]
def srgb(c): return np.clip(c, 0, 1)
# ---- the drawn features (face, shirt front, the friends' faces) go onto the points: the mesh is cut finer just where the drawing has edges
def picture(f):
    im = bpy.data.images.load(f'{D}/{f}'); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w*h*4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)
def look(im, uv):
    h, w = im.shape[:2]; x, y = np.clip(uv[:, 0]*w-.5, 0, w-1.001), np.clip(uv[:, 1]*h-.5, 0, h-1.001); a, b = x.astype(int), y.astype(int); u, v = (x-a)[:, None], (y-b)[:, None]; g = (im[b, a]*(1-u)+im[b, a+1]*u)*(1-v)+(im[b+1, a]*(1-u)+im[b+1, a+1]*u)*v
    out = (uv[:, 0] < 0) | (uv[:, 0] > 1) | (uv[:, 1] < 0) | (uv[:, 1] > 1); g[out, 3] = 0; return g
def edgy(im, r=5):
    p = im.copy(); p[..., :3] *= p[..., 3:]; hi, lo = p.copy(), p.copy()
    for ax in (0, 1):
        H, L = hi.copy(), lo.copy()
        for s in range(-r, r+1): H = np.maximum(H, np.roll(hi, s, ax)); L = np.minimum(L, np.roll(lo, s, ax))
        hi, lo = H, L
    return (hi-lo).max(-1) > .10
def finer(p, f, c, q, im, px=2.6):
    """edges longer than px pixels of the drawing are halved where the drawing changes; both sides of an edge agree, so no cracks"""
    E = edgy(im)[..., None].astype('f4').repeat(4, -1); h, w = im.shape[:2]
    for _ in range(6):
        tri = q[f]; mid = tri[..., :2].mean(1); on = (tri[..., 2].max(1) > .05) & ((look(E, mid)[:, 0] > 0) | (np.stack([look(E, tri[:, k, :2])[:, 0] for k in range(3)], 1) > 0).any(1))
        e = np.sort(np.stack([f, np.roll(f, -1, 1)], -1), -1); key = e[..., 0].astype('i8')*len(p)+e[..., 1]; u, inv = np.unique(key.ravel(), return_inverse=True); inv = inv.reshape(-1, 3); a, b = (u//len(p)).astype(int), (u % len(p)).astype(int); long_ = np.hypot((q[a, 0]-q[b, 0])*w, (q[a, 1]-q[b, 1])*h) > px; want = np.zeros(len(u), bool); want[inv[on].ravel()] = True; cut = want & long_
        if not cut.any(): break
        idx = np.full(len(u), -1); idx[cut] = len(p)+np.arange(cut.sum()); a, b = a[cut], b[cut]; p, c, q = (np.vstack([x, (x[a]+x[b])/2]) for x in (p, c, q)); m = idx[inv]; n = (m >= 0).sum(1); new = [f[n == 0]]
        for k in range(3):      # turn each cut triangle so that its case is always the same one
            g, M = np.roll(f, -k, 1), np.roll(m, -k, 1); one = (n == 1) & (M[:, 0] >= 0); two = (n == 2) & (M[:, 2] < 0); G, X = g[one], M[one]; new += [np.stack([G[:, 0], X[:, 0], G[:, 2]], 1), np.stack([X[:, 0], G[:, 1], G[:, 2]], 1)]
            G, X = g[two], M[two]; new += [np.stack([X[:, 0], G[:, 1], X[:, 1]], 1), np.stack([G[:, 0], X[:, 0], X[:, 1]], 1), np.stack([G[:, 0], X[:, 1], G[:, 2]], 1)]
        G, X = f[n == 3], m[n == 3]; new += [np.stack([G[:, 0], X[:, 0], X[:, 2]], 1), np.stack([X[:, 0], G[:, 1], X[:, 1]], 1), np.stack([X[:, 2], X[:, 1], G[:, 2]], 1), X]; f = np.vstack(new)
    return p, f, c, q
def paint(c, q, im): g = look(im, q[:, :2]); a = (g[:, 3]*q[:, 2])[:, None]; return c*(1-a)+g[:, :3]*a
# ---- meshes
def mk(name, p, f, c, coll):
    me = bpy.data.meshes.new(name); me.vertices.add(len(p)); me.vertices.foreach_set('co', p.astype('f4').ravel()); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f))*3); me.update(); me.validate(); me.shade_smooth()
    at = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); at.data.foreach_set('color_srgb', np.hstack([srgb(c), np.ones((len(c), 1))]).astype('f4').ravel()); me.color_attributes.active_color = at; me.color_attributes.render_color_index = 0; me.materials.append(MAT); o = bpy.data.objects.new(name, me); coll.objects.link(o); return o
def arr(me): p = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', p); me.calc_loop_triangles(); f = np.empty(len(me.loop_triangles)*3, 'i4'); me.loop_triangles.foreach_get('vertices', f); return p.reshape(-1, 3), f.reshape(-1, 3)
def close(p, f):
    """rims are closed with a lid, so that each piece is a solid; faces look outward. returns points, faces, how many rims, still open edges"""
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1); k = e[:, 0].astype('i8')*len(p)+e[:, 1]; u, n = np.unique(k, return_counts=True); rims = int((n == 1).sum())
    if rims or (n > 2).any():
        bm = bmesh.new(); me = bpy.data.meshes.new('t'); me.from_pydata(p.tolist(), [], f.tolist()); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); r = bmesh.ops.holes_fill(bm, edges=[x for x in bm.edges if x.is_boundary], sides=0)['faces']; bmesh.ops.triangulate(bm, faces=r); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); left = sum(1 for x in bm.edges if not x.is_manifold); bm.to_mesh(me); bm.free(); p2, f2 = arr(me); bpy.data.meshes.remove(me)
    else: p2, f2, left = p, f, 0
    a, b, c = (p2[f2[:, i]].astype('f8') for i in range(3)); return p2, (f2 if (np.cross(a, b)*c).sum() >= 0 else f2[:, ::-1]), rims, left
def near(P, C, q):
    t = kdtree.KDTree(len(P)); [t.insert(v, i) for i, v in enumerate(P.tolist())]; t.balance(); return C[[t.find(v)[1] for v in q.tolist()]]
def fewer(p, f, ratio):
    if ratio >= .98: return p, f
    me = bpy.data.meshes.new('d'); me.vertices.add(len(p)); me.vertices.foreach_set('co', p.astype('f4').ravel()); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f))*3); me.update(); me.validate(); o = bpy.data.objects.new('d', me); S.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = arr(e.to_mesh()); e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return r
MAT = bpy.data.materials.new('painted'); MAT.use_nodes = True; B = MAT.node_tree.nodes['Principled BSDF']; B.inputs['Roughness'].default_value = .6; v = MAT.node_tree.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; MAT.node_tree.links.new(v.outputs['Color'], B.inputs['Base Color'])
full = bpy.data.collections.new(NAME); S.collection.children.link(full); light = bpy.data.collections.new('light'); S.collection.children.link(light)
w = {n: len(z['f'])**.62 for n, z in parts.items()}; tot = sum(w.values()); report = {}
for n, z in parts.items():
    P, F, C, Q = z['p'], z['f'], z['c'], z['q']; v0 = f0 = nv = nl = ns = 0; big, small, stl = [], [], []; ratio = min(1, STL_TRIS*w[n]/tot/len(F)); rims = left = 0; thin = []
    for M in json.loads(str(z['meta'])):
        s = slice(v0, v0+M['n']); p, c, q, f = P[s], C[s], Q[s], F[f0:f0+M['m']]-v0; v0 += M['n']; f0 += M['m']; p = world(place(p, n))-[0, 0, SINK]; f = specks(p, f); im = picture(M['img']) if 'img' in M else None
        if im is not None: p1, f1, c1, q1 = finer(p, f, c, q, im); c1 = paint(c1, q1, im)
        else: p1, f1, c1 = p, f, c
        pc, fc, r, l = close(p1, f1); rims += r > 0; left += l; cc = c1 if len(pc) == len(p1) and r == 0 else near(p1, c1, pc); big.append((pc, fc+nv, cc)); nv += len(pc)
        ps, fs = fewer(*(close(p, f)[:2]), ratio); a, b, c_ = (ps[fs[:, i]].astype('f8') for i in range(3)); stl.append((ps, fs+ns)); ns += len(ps)
        V = abs((np.cross(a, b)*c_).sum())/6; thin.append(2*V/max(1e-9, np.linalg.norm(np.cross(b-a, c_-a), axis=1).sum()/2)); more = im is None and SHARP.get(n, 0) > ratio
        if more: ps, fs = fewer(pc, fc, SHARP[n])
        if im is None: small.append((ps, fs+nl, near(p1, c1, ps))); nl += len(ps)
        else: small.append((pc, fc+nl, cc)); nl += len(pc)
    j = lambda L: [np.vstack([x[i] for x in L]) for i in range(len(L[0]))]; mk(n, *j(big), full); mk(n+'_light', *j(small), light); p, f = j(stl); mk(n+'_stl', p, f, np.ones((len(p), 3)), light); e = p.max(0)-p.min(0); report[n] = dict(pieces=len(big), full=sum(len(x[1]) for x in big), light=sum(len(x[1]) for x in small), stl=len(f), lids=int(rims), open_edges=int(left), thinnest_mm=round(float(min(thin)), 2), size_mm=[round(float(x), 1) for x in e]); say(n, report[n])
# ---- the stand: one solid, and the drawn name and floor laid on it
img = bpy.data.images.load(f'{D}/stand.png'); img.pack(); MS = bpy.data.materials.new('stand picture'); MS.use_nodes = True; t = MS.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; MS.node_tree.links.new(t.outputs[0], MS.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
solid, drawn = json.load(open(f'{D}/stand.json')); lin2 = lambda c: np.where(c <= .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4)-.055)
def get(s): return world(np.array(s['p'], 'f8').reshape(-1, 3)), np.array(s['f']).reshape(-1, 3), lin2(np.array(s['c'], 'f8').reshape(-1, 3))
def round_stand(seg=192, W=.35, B=.075):      # the game's stand has 34 sides; the same outline, round
    prof = [(1e-4, -B), (W-.014, -B), (W-.004, -B+.004), (W, -B+.012), (W, -.016), (W-.006, -.006), (W-.02, 0), (1e-4, 0)]; a = np.arange(seg)/seg*2*np.pi; p = np.concatenate([np.stack([np.sin(a)*r, np.full(seg, y), np.cos(a)*r*.9], 1) for r, y in prof]); i, j = (x.ravel() for x in np.meshgrid(np.arange(len(prof)-1), np.arange(seg), indexing='ij')); k = (j+1) % seg; return world(p), np.vstack([np.stack([i*seg+j, i*seg+k, (i+1)*seg+k], 1), np.stack([i*seg+j, (i+1)*seg+k, (i+1)*seg+j], 1)])
p, f, c = get(solid); pc, fc, r, l = close(*round_stand())
o = mk('stand', pc, fc, near(p, c, pc), full); o2 = o.copy(); o2.data = o.data.copy(); o2.name = 'stand_light'; light.objects.link(o2); o3 = o.copy(); o3.data = o.data.copy(); o3.name = 'stand_stl'; light.objects.link(o3); report['stand'] = dict(pieces=1, full=len(fc), open_edges=int(l), size_mm=[round(float(x), 1) for x in (pc.max(0)-pc.min(0))])
p, f, c = get(drawn); o = mk('stand_picture', p, f, c, full); o.data.materials.clear(); o.data.materials.append(MS); uv = o.data.uv_layers.new(name='UVMap'); vi = np.empty(len(o.data.loops), 'i4'); o.data.loops.foreach_get('vertex_index', vi); uv.data.foreach_set('uv', np.array(drawn['uv'], 'f4').reshape(-1, 2)[vi].ravel()); o2 = o.copy(); o2.data = o.data.copy(); o2.name = 'stand_picture_light'; light.objects.link(o2)
say('stand', report['stand'])
# ---- light files first, then the scene is left with the full one only
def pick_(end):
    for o in S.objects: o.select_set(o.name.endswith(end))
    bpy.context.view_layer.objects.active = [o for o in S.objects if o.name.endswith(end)][0]
for o in [o for o in light.objects if o.name.endswith('_stl')]: bpy.data.objects.remove(o)
for o in light.objects: o.data.transform(Matrix.Scale(.001, 4)); o.name = o.name
pick_('_light'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/{NAME}.glb', export_format='GLB', use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, export_tangents=False, export_animations=False)
for o in list(light.objects): bpy.data.objects.remove(o)
bpy.data.collections.remove(light); bpy.ops.outliner.orphans_purge(do_recursive=True)
W = bpy.data.worlds.new('w'); S.world = W; W.color = (.35, .37, .42)
for n, at, e, sz in (('key', (90, -150, 170), 90000, 90), ('fill', (-130, -110, 90), 35000, 120), ('back', (-40, 150, 150), 50000, 90)): l = bpy.data.lights.new(n, 'AREA'); l.energy = e; l.size = sz; o = bpy.data.objects.new(n, l); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector((0, 0, MM*.5))-o.location).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.cameras.new('camera'); cam.lens = 85; cam.clip_end = 5000; o = bpy.data.objects.new('camera', cam); S.collection.objects.link(o); o.location = (0, -MM*3.3, MM*.75); o.rotation_euler = (Vector((0, 0, MM*.5))-o.location).to_track_quat('-Z', 'Y').to_euler(); S.camera = o; S.render.resolution_x, S.render.resolution_y = 1000, 1300
bpy.context.preferences.filepaths.save_version = 0; bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{NAME}.blend', compress=True); json.dump(report, open(f'{D}/export-report.json', 'w'), indent=1)
say('done', sum(r['full'] for r in report.values()), 'triangles;', {x: round(os.path.getsize(f'{OUT}/{NAME}.{x}')/1e6, 1) for x in ('blend', 'glb')})
