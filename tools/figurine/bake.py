# blender -b --python bake.py -- N : light meshes, one shared picture (colour + soft shade), one normal picture
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); HERE += '/'+os.environ.get('FIG', 'geo')
import bpy, bmesh, numpy as np, math, time
ARG = sys.argv[sys.argv.index('--')+1:]; MODE, N = ARG[0], int(ARG[1]); WHO, OF = (int(ARG[2]), int(ARG[3])) if len(ARG) > 3 else (0, 1); T0 = time.time(); S = bpy.context.scene
def say(*a): print('STEP', f'{time.time()-T0:.0f}s', *a, flush=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def lin(c): return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def mk(name, p, f):
    me = bpy.data.meshes.new(name); me.vertices.add(len(p)); me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype('f4').ravel()); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f))*3); me.update(); me.validate(); me.shade_smooth(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
def emit(face=None):
    m = bpy.data.materials.new('hi'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; t.links.new(e.outputs[0], out.inputs[0])
    if not face: t.links.new(a.outputs['Color'], e.inputs[0]); return m
    i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{HERE}/{face}'); i.extension = 'CLIP'; q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = 'proj'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; t.links.new(q.outputs[0], i.inputs[0]); w = t.nodes.new('ShaderNodeVertexColor'); w.layer_name = 'w'; mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; t.links.new(i.outputs['Alpha'], mu.inputs[0]); t.links.new(w.outputs['Color'], mu.inputs[1]); t.links.new(mu.outputs[0], x.inputs['Factor']); t.links.new(a.outputs['Color'], x.inputs['A']); t.links.new(i.outputs['Color'], x.inputs['B']); t.links.new(x.outputs['Result'], e.inputs[0]); return m
def sel(*os_):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
import json
from lib import CFG
PARTS = CFG['res']; hi, lo = [], []
for n, scale in PARTS.items():
    z = np.load(f'{HERE}/parts/{n}.npz'); q = np.load(f'{HERE}/light/{n}.npz'); P, F, C = z['p'], z['f'], z['c']; v0 = f0 = 0
    for k, M in enumerate(json.loads(str(z['meta']))):
        p, c, f = P[v0:v0+M['n']], C[v0:v0+M['n']], F[f0:f0+M['m']]-v0; v0 += M['n']; f0 += M['m']; o = mk(f'{n}{k}_hi', p, f); at = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.hstack([lin(c), np.ones((len(c), 1))]).astype('f4').ravel())
        if 'img' in M:
            U = z['q'][v0-M['n']:v0]; uv = o.data.uv_layers.new(name='proj'); uv.data.foreach_set('uv', U[f.ravel(), :2].astype('f4').ravel()); wt = o.data.color_attributes.new('w', 'FLOAT_COLOR', 'POINT'); wt.data.foreach_set('color', np.repeat(U[:, 2:], 4, 1).astype('f4').ravel())
        o.data.materials.append(emit(M.get('img'))); o.hide_render = True; hi.append(o); g = mk(f'{n}{k}', q[f'p{k}'], q[f'f{k}']); assert len(g.data.polygons) == len(q[f'f{k}']), (n, k); g['part'] = n; lay = g.data.uv_layers.new(name='uv'); lay.data.foreach_set('uv', (q[f'u{k}']*scale*.1).ravel()); lo.append(g)
LO = lo; say('loaded', len(lo))
# one picture for everything
if MODE == 'pack':
    sel(*LO); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0045, shape_method=os.environ.get('PACK', 'AABB')); bpy.ops.object.mode_set(mode='OBJECT'); np.savez(HERE+'/pack.npz', *[np.array([d.uv[:] for d in g.data.uv_layers['uv'].data], 'f4') for g in LO]); say('packed')
    os._exit(0)
q = np.load(HERE+'/pack.npz')
for i, g in enumerate(LO): g.data.uv_layers['uv'].data.foreach_set('uv', q[f'arr_{i}'].ravel())
def img(name, col): i = bpy.data.images.new(name, N, N, alpha=True, float_buffer=False); i.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; return i
def clear(i): i.generated_color = (0, 0, 0, 0); return i
I = {'col': img('col', True), 'nrm': img('nrm', False), 'ao': img('ao', False)}
for i in I.values(): i.pixels.foreach_set(np.zeros(N*N*4, 'f4'))
m = bpy.data.materials.new('lo'); m.use_nodes = True; tx = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = tx
for o in LO: o.data.materials.clear(); o.data.materials.append(m)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 1; S.render.threads_mode = 'FIXED'; S.render.threads = 4; b = S.render.bake; b.margin = 3; b.use_clear = False; b.use_selected_to_active = True
for o in lo: o.hide_render = True
for H, L in ([] if MODE != 'hi' else sorted(zip(hi, lo), key=lambda t: -len(t[0].data.vertices))[WHO::OF]):
    H.hide_render = L.hide_render = False; b.cage_extrusion = .05; b.max_ray_distance = .16
    for kind, im in (('EMIT', 'col'), ('NORMAL', 'nrm')): tx.image = I[im]; sel(L, H); bpy.ops.object.bake(type=kind)
    H.hide_render = L.hide_render = True
say('colour and normals')
if MODE == 'ao':
    for o in LO: o.hide_render = False
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=2.69, depth=.4, location=(0, 0, -.2)); base = bpy.context.object; b.use_selected_to_active = False; w = bpy.data.worlds.new('w'); S.world = w; w.light_settings.distance = 1.1; S.cycles.samples = 32; b.margin = 8; tx.image = I['ao']; sel(*LO); bpy.ops.object.bake(type='AO'); say('shade')
for k, i in ([('ao', I['ao'])] if MODE == 'ao' else [('col', I['col']), ('nrm', I['nrm'])]): i.filepath_raw = f'{HERE}/bake-{k}{WHO}.png'; i.file_format = 'PNG'; i.save()
if MODE != 'ao': os._exit(0)
P, NR, UVs, F, base_i = [], [], [], [], 0
for g in lo:
    me = g.data; L = len(me.loops); vi = np.empty(L, 'i4'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', co); nn = np.empty(L*3, 'f4'); me.corner_normals.foreach_get('vector', nn); uv = np.empty(L*2, 'f4'); me.uv_layers['uv'].data.foreach_get('uv', uv)
    c = co.reshape(-1, 3)[vi]; k = nn.reshape(-1, 3); P.append(np.stack([c[:, 0], c[:, 2], -c[:, 1]], 1)); NR.append(np.stack([k[:, 0], k[:, 2], -k[:, 1]], 1)); UVs.append(uv.reshape(-1, 2)); F.append(L//3)
np.savez(HERE+'/low.npz', p=np.vstack(P), n=np.vstack(NR), uv=np.vstack(UVs), parts=np.array(F), names=np.array([g['part'] for g in lo])); say('TOTAL tris', sum(F))
