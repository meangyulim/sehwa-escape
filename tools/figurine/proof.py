# blender -b --python proof.py -- FILE.glb|FILE.stl|FILE.blend out.png [front,quarter,side,back,face] : open an exported file afresh and draw it
import sys, bpy, math, os
from mathutils import Vector
f, out, *v = sys.argv[sys.argv.index('--')+1:]; views = (v[0] if v else 'front,quarter,side,back').split(','); ext = f.rsplit('.', 1)[1]; S = bpy.context.scene
if ext == 'blend': bpy.ops.wm.open_mainfile(filepath=f); S = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(S.objects) if o.type in ('LIGHT', 'CAMERA')]
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
    if ext == 'glb': bpy.ops.import_scene.gltf(filepath=f)
    else: bpy.ops.wm.stl_import(filepath=f); m = bpy.data.materials.new('grey'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.42, .44, .48, 1); [o.data.materials.append(m) for o in S.objects]
ob = [o for o in S.objects if o.type == 'MESH']; bpy.context.view_layer.update(); pts = [o.matrix_world @ Vector(c) for o in ob for c in o.bound_box]; lo = Vector(min(p[i] for p in pts) for i in range(3)); hi = Vector(max(p[i] for p in pts) for i in range(3)); H = hi.z-lo.z; mid = (lo+hi)/2; print('PROOF', os.path.basename(f), len(ob), 'objects', sum(len(o.data.polygons) for o in ob), 'faces, size', [round(x, 3) for x in hi-lo])
W = bpy.data.worlds.new('w2'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.30, .33, .40, 1); W.node_tree.nodes['Background'].inputs[1].default_value = 1.0
for at, e in (((.9, -1.5, 1.7), 2.6), ((-1.3, -1.1, .9), 1.1), ((-.4, 1.5, 1.5), 1.6)): l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.angle = .3; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; cam = bpy.data.objects.new('c', c); S.collection.objects.link(cam); S.camera = cam; c.clip_end = 100*H; c.clip_start = .001*H; r = S.render; r.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in type(r).bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'; r.resolution_x, r.resolution_y = 560, 760; S.view_settings.view_transform = 'Standard'
for i, n in enumerate(views):
    a = {'front': 0, 'quarter': -35, 'side': 90, 'back': 180, 'face': 0}[n]*math.pi/180; t = Vector((mid.x, mid.y, mid.z)) if n != 'face' else Vector((mid.x, mid.y, lo.z+H*.68)); c.ortho_scale = H*(1.08 if n != 'face' else .5); d = Vector((math.sin(a), -math.cos(a), .10)); cam.location = t+d*4*H; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); r.filepath = f'{out[:-4]}-{i}.png'; bpy.ops.render.render(write_still=True)
