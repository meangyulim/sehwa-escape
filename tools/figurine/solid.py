# blender -b --python solid.py -- FILE.blend FILE.stl [voxel mm] [triangles] : every part grown together into one closed body, for a slicer (mm, no colour)
import sys, bpy, numpy as np, time
A = sys.argv[sys.argv.index('--')+1:]; V = float(A[2]) if len(A) > 2 else .10; N = int(A[3]) if len(A) > 3 else 590000; T0 = time.time(); bpy.ops.wm.open_mainfile(filepath=A[0]); S = bpy.context.scene
P, F, n = [], [], 0; dg = bpy.context.evaluated_depsgraph_get()
def arr(me): p = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', p); me.calc_loop_triangles(); f = np.empty(len(me.loop_triangles)*3, 'i4'); me.loop_triangles.foreach_get('vertices', f); return p.reshape(-1, 3), f.reshape(-1, 3)
for o in list(S.objects):
    if o.type == 'MESH' and 'picture' not in o.name: p, f = arr(o.data); P.append(p); F.append(f+n); n += len(p)
    bpy.data.objects.remove(o)
P, F = np.vstack(P), np.vstack(F); me = bpy.data.meshes.new('solid'); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.ravel()); me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F))*3); me.update(); o = bpy.data.objects.new('solid', me); S.collection.objects.link(o)
m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = V; m.adaptivity = 0; dg.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me2 = bpy.data.meshes.new_from_object(e); o.modifiers.clear(); o.data = me2; bpy.data.meshes.remove(me); print('SOLID', f'{time.time()-T0:.0f}s grown together', len(me2.polygons), 'faces', flush=True)
def shells(p, f):
    L = np.arange(len(p))
    while True:
        m = L[f].min(1); N_ = L.copy(); [np.minimum.at(N_, f[:, i], m) for i in range(3)]; N_ = N_[N_]
        if (N_ == L).all(): return L
        L = N_
p, f = arr(me2); L = shells(p, f); r = L[f[:, 0]]; u, c = np.unique(r, return_counts=True); big = u[c.argmax()]; loose = [(int(k), (p[np.unique(f[r == a])].max(0)-p[np.unique(f[r == a])].min(0)).round(2).tolist(), p[np.unique(f[r == a])].mean(0).round(1).tolist()) for a, k in zip(u, c) if a != big]; print('SOLID bodies', len(u), 'others', sorted(loose, reverse=True)[:12])
[print('SOLID LOST: a piece over 1 mm did not touch the rest', x) for x in loose if max(x[1]) > 1.0]
keep = f[r == big]; vid, inv = np.unique(keep, return_inverse=True); q = p[vid]; g = inv.reshape(-1, 3); me3 = bpy.data.meshes.new('one'); me3.vertices.add(len(q)); me3.vertices.foreach_set('co', q.ravel()); me3.loops.add(len(g)*3); me3.loops.foreach_set('vertex_index', g.ravel().astype('i4')); me3.polygons.add(len(g)); me3.polygons.foreach_set('loop_start', np.arange(len(g))*3); me3.update(); o.data = me3
m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, N/len(g)); me4 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me4; p, f = arr(me4)
e = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1); _, n = np.unique(e[:, 0].astype('i8')*len(p)+e[:, 1], return_counts=True); a, b, c = (p[f[:, i]].astype('f8') for i in range(3)); print('SOLID', f'{time.time()-T0:.0f}s', len(f), 'triangles, bodies', len(np.unique(shells(p, f)[f[:, 0]])), 'open edges', int((n == 1).sum()), 'edges shared by more than two', int((n > 2).sum()), 'volume cm3', round(float((np.cross(a, b)*c).sum()/6000), 2), 'size', (p.max(0)-p.min(0)).round(1).tolist())
o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.wm.stl_export(filepath=A[1], export_selected_objects=True, apply_modifiers=False, use_scene_unit=False, global_scale=1, forward_axis='Y', up_axis='Z')
