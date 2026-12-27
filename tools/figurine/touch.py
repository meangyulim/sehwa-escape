# blender -b --python touch.py -- FILE.blend : which pieces do not touch the rest? every connected shell, tested against the others by surface distance
import sys, bpy, numpy as np, bmesh
from mathutils.bvhtree import BVHTree
f = sys.argv[sys.argv.index('--')+1]; bpy.ops.wm.open_mainfile(filepath=f); P = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH' or 'picture' in o.name: continue
    me = o.data; n = len(me.vertices); p = np.empty(n*3, 'f4'); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles)*3, 'i4'); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3)
    L = np.arange(n)
    while True:
        m = L[t].min(1); N = L.copy(); [np.minimum.at(N, t[:, i], m) for i in range(3)]; N = N[N]
        if (N == L).all(): break
        L = N
    r = L[t[:, 0]]; u, c = np.unique(r, return_counts=True); print('LOOK', o.name, len(u), 'shells')
    for k, cnt in zip(u, c):
        T = t[r == k]; v, inv = np.unique(T, return_inverse=True); P.append((o.name, p[v], inv.reshape(-1, 3)))
print('LOOK all', len(P)); B = [BVHTree.FromPolygons(q[::1].tolist(), T.tolist()) if len(T) < 60000 else BVHTree.FromPolygons(q.tolist(), T.tolist()) for _, q, T in P]; lo = np.array([q.min(0) for _, q, _ in P]); hi = np.array([q.max(0) for _, q, _ in P]); par = list(range(len(P)))
def root(i):
    while par[i] != i: i = par[i]
    return i
for i in range(len(P)):
    for j in range(i):
        if root(i) != root(j) and (lo[i] < hi[j]).all() and (lo[j] < hi[i]).all() and B[i].overlap(B[j]): par[root(i)] = root(j)
G = {}
for i in range(len(P)): G.setdefault(root(i), []).append(i)
main = max(G.values(), key=lambda g: sum(len(P[i][2]) for i in g)); print('LOOK groups', len(G), 'main holds', len(main))
for g in G.values():
    if g is main: continue
    q = np.vstack([P[i][1] for i in g]); near = min((float(np.min([ (B[j].find_nearest(v)[3] or 9e9) for v in q[::max(1, len(q)//400)].tolist()])), P[j][0]) for j in main); print('LOOSE', sorted({P[i][0] for i in g}), len(g), 'shells, size', (q.max(0)-q.min(0)).round(2).tolist(), 'at', q.mean(0).round(1).tolist(), 'gap to', near[1], round(near[0], 3), 'mm')
