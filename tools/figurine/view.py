# blender -b --python view.py -- out.png "hat,hair" [views] : look at the sculpt before it is made light
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, math
from mathutils import Vector
out, names = sys.argv[sys.argv.index('--')+1:][:2]; vs = (sys.argv[sys.argv.index('--')+3:] or ['f,l,r,b'])[0].split(',')
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), out)
S = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def lin(c): return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; nt.links.new(a.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .75
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from lib import DIR; import json
def pic(img):
    m = mat.copy(); t = m.node_tree; b = t.nodes['Principled BSDF']; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{DIR}/{img}'); i.extension = 'CLIP'; q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = 'proj'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; a = [k for k in t.nodes if k.type == 'VERTEX_COLOR'][0]; w = t.nodes.new('ShaderNodeVertexColor'); w.layer_name = 'w'; mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'
    t.links.new(q.outputs[0], i.inputs[0]); t.links.new(i.outputs['Alpha'], mu.inputs[0]); t.links.new(w.outputs['Color'], mu.inputs[1]); t.links.new(mu.outputs[0], x.inputs['Factor']); t.links.new(a.outputs['Color'], x.inputs['A']); t.links.new(i.outputs['Color'], x.inputs['B']); t.links.new(x.outputs['Result'], b.inputs['Base Color']); return m
for n in names.split(','):
    z = np.load(f'{DIR}/parts/{n}.npz'); v0 = f0 = 0
    for M in json.loads(str(z['meta'])):
        p, c, U, f = z['p'][v0:v0+M['n']], z['c'][v0:v0+M['n']], z['q'][v0:v0+M['n']], z['f'][f0:f0+M['m']]-v0; v0 += M['n']; f0 += M['m']
        me = bpy.data.meshes.new(n); me.vertices.add(len(p)); me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).ravel()); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f))*3); me.update()
        k = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); k.data.foreach_set('color', np.hstack([lin(c), np.ones((len(c), 1))]).astype('f4').ravel()); me.shade_smooth()
        if 'img' in M: uv = me.uv_layers.new(name='proj'); uv.data.foreach_set('uv', U[f.ravel(), :2].astype('f4').ravel()); k = me.color_attributes.new('w', 'FLOAT_COLOR', 'POINT'); k.data.foreach_set('color', np.repeat(U[:, 2:], 4, 1).astype('f4').ravel())
        me.materials.append(pic(M['img']) if 'img' in M else mat); me.materials[0].use_backface_culling = True; S.collection.objects.link(bpy.data.objects.new(n, me))
def sun(rot, e, col, ang=.3): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); o.rotation_euler = rot; S.collection.objects.link(o)
sun((math.radians(50), 0, math.radians(28)), 2.6, (1, .95, .88)); sun((math.radians(60), 0, math.radians(-140)), 1.2, (.75, .83, 1))
w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .58, .66, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75; S.world = w
S.render.engine = 'BLENDER_EEVEE'; S.view_settings.view_transform = 'Standard'; S.render.resolution_x, S.render.resolution_y = 560, 860; S.eevee.taa_render_samples = 12; S.eevee.use_raytracing = False
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam
V = {'f': (0, 4.6, 30, 19), 'l': (-38, 4.6, 30, 19), 'r': (38, 4.6, 30, 19), 'b': (180, 4.6, 30, 19), 's': (90, 4.6, 30, 19), 't': (-90, 4.6, 30, 19), 'F': (0, 6.9, 14, 17), 'L': (-35, 6.9, 14, 17), 'R': (35, 6.9, 14, 17), 'B': (180, 6.9, 14, 17), 'H': (0, 4.0, 13, 17), 'I': (-40, 4.0, 13, 17), 'J': (40, 4.0, 13, 17), 'D': (0, 1.0, 13, 17), 'S': (90, 6.6, 16, 17), 'Q': (150, 6.9, 14, 17), 'C': (0, 8.9, 9, 9), 'W': (0, 8.4, 9, 17), 'Z': (0, .6, 9, 26)}
for i, k in enumerate(vs):
    az, y, D, fov = V[k]; az = math.radians(az); t = Vector((0, 0, y)); cam.location = t+Vector((math.sin(az)*D, -math.cos(az)*D, D*(1.6 if k == 'W' else .55 if k == 'Z' else .09))); cam.rotation_euler = (t-cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov*1.25); S.render.filepath = f'{out[:-4]}-{i}.png'; bpy.ops.render.render(write_still=True)
