# blender -b --python light.py -- part... : a light mesh for every piece, laid out flat
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); HERE += '/'+os.environ.get('FIG', 'geo'); os.makedirs(HERE+'/light', exist_ok=True)
import bpy, bmesh, numpy as np, math, time
NAMES = sys.argv[sys.argv.index('--')+1:]; T0 = time.time(); S = bpy.context.scene
def say(*a): print('STEP', f'{time.time()-T0:.0f}s', *a, flush=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def lin(c): return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def mk(name, p, f):
    me = bpy.data.meshes.new(name); me.vertices.add(len(p)); me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype('f4').ravel()); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f))*3); me.update(); me.validate(); me.shade_smooth(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
def sel(*os_):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]

import json
def charts(me):
    """cut the skin into a few big flat pieces: by the way it faces once small bumps are smoothed away"""
    n = len(me.polygons); N = np.empty(n*3, 'f4'); me.polygons.foreach_get('normal', N); N = N.reshape(-1, 3).astype(float); A = np.empty(n, 'f4'); me.polygons.foreach_get('area', A); e = {}
    for p in me.polygons:
        for k in p.edge_keys: e.setdefault(k, []).append(p.index)
    E = np.array([v for v in e.values() if len(v) == 2]); M = N*A[:, None]
    for _ in range(9): Q = M.copy(); np.add.at(Q, E[:, 0], M[E[:, 1]]); np.add.at(Q, E[:, 1], M[E[:, 0]]); M = Q/np.maximum(np.linalg.norm(Q, axis=1)[:, None], 1e-12)*A[:, None]
    D = np.array([[0, -1, .15], [0, 1, .15], [1, 0, .15], [-1, 0, .15], [0, 0, 1.0], [0, 0, -1.0]]); D /= np.linalg.norm(D, axis=1)[:, None]; L = np.argmax(M @ D.T, axis=1); nb = [[] for _ in range(n)]
    for a, b in E: nb[a].append(b); nb[b].append(a)
    for _ in range(6):      # small patches join the neighbour they touch most
        comp = np.full(n, -1); c = 0; size = []
        for i in range(n):
            if comp[i] >= 0: continue
            st = [i]; comp[i] = c; k = 0
            while st:
                x = st.pop(); k += 1
                for y in nb[x]:
                    if comp[y] < 0 and L[y] == L[x]: comp[y] = c; st.append(y)
            size.append(k); c += 1
        size = np.array(size); small = size < max(8, n*.018); done = True
        for q in np.argsort(size):
            if not small[q]: continue
            v = {}
            for x in np.where(comp == q)[0]:
                for y in nb[x]:
                    if comp[y] != q: v[L[y]] = v.get(L[y], 0)+1
            if v: L[comp == q] = max(v, key=v.get); done = False
        if done: break
    comp = np.full(n, -1); c = 0
    for i in range(n):
        if comp[i] >= 0: continue
        st = [i]; comp[i] = c
        while st:
            x = st.pop()
            for y in nb[x]:
                if comp[y] < 0 and L[y] == L[x]: comp[y] = c; st.append(y)
        c += 1
    return comp, E
def cover(u):
    """share of the laid-out patch that lies on itself"""
    lo, hi = u.min((0, 1)), u.max((0, 1)); G = 160; q = (u-lo)/max(1e-9, (hi-lo).max())*G; N = np.zeros((G+2, G+2), int)
    for t in q:
        x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int); X, Y = np.meshgrid(np.arange(x0, x1+1)+.5, np.arange(y0, y1+1)+.5, indexing='ij'); d = (t[1, 0]-t[0, 0])*(t[2, 1]-t[0, 1])-(t[1, 1]-t[0, 1])*(t[2, 0]-t[0, 0])
        if abs(d) < 1e-9: continue
        a = ((t[1, 0]-X)*(t[2, 1]-Y)-(t[1, 1]-Y)*(t[2, 0]-X))/d; b = ((t[2, 0]-X)*(t[0, 1]-Y)-(t[2, 1]-Y)*(t[0, 0]-X))/d; N[x0:x1+1, y0:y1+1] += (a > 1e-6) & (b > 1e-6) & (1-a-b > 1e-6)
    return (N > 1).sum()/max(1, (N > 0).sum())
def flat(g):
    me = g.data; n = len(me.polygons); comp, E = charts(me); keys = {k: i for i, k in enumerate(me.edge_keys)}; ek = {}
    for p in me.polygons:
        for k in p.edge_keys: ek.setdefault(k, []).append(p.index)
    ei = np.array([keys[k] for k, v in ek.items() if len(v) == 2]); C = np.empty(n*3, 'f4'); me.polygons.foreach_get('center', C); C = C.reshape(-1, 3); N = np.empty(n*3, 'f4'); me.polygons.foreach_get('normal', N); N = N.reshape(-1, 3); T3 = np.empty(n, 'f4'); me.polygons.foreach_get('area', T3); B = np.empty(n*6, 'f4')
    for turn in range(7):
        seam = np.zeros(len(me.edges), bool); seam[ei[comp[E[:, 0]] != comp[E[:, 1]]]] = True; me.edges.foreach_set('use_seam', seam); lay = me.uv_layers['uv'].data; lay.foreach_set('uv', np.full(n*6, -7, 'f4')); me.polygons.foreach_set('select', np.ones(n, bool)); me.update()
        sel(g); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0); bpy.ops.object.mode_set(mode='OBJECT'); lay = me.uv_layers['uv'].data; lay.foreach_get('uv', B); u = np.nan_to_num(B.reshape(n, 3, 2).astype(float), nan=-7, posinf=-7, neginf=-7)
        a = np.abs((u[:, 1, 0]-u[:, 0, 0])*(u[:, 2, 1]-u[:, 0, 1])-(u[:, 1, 1]-u[:, 0, 1])*(u[:, 2, 0]-u[:, 0, 0])); r = a/np.maximum(T3, 1e-9); med = np.median(r[r > 0]) if (r > 0).any() else 1; bad = []
        for c in np.unique(comp):
            m = comp == c
            if T3[m].sum() < 1e-5*T3.sum(): continue
            dead = ((u[m] == -7).all((1, 2)) | (r[m] < med*1e-3)); 
            if T3[m][dead].sum() > .04*T3[m].sum() or cover(u[m]) > .012: bad.append(c)
        if not bad: break
        for c in bad:      # cut in two: by place and by the way it faces
            i = np.where(comp == c)[0]
            if len(i) < 3: continue
            F = np.hstack([C[i]/max(1e-6, np.ptp(C[i], axis=0).max()), N[i]*.55]); k = F[[0, 0]].copy(); k[0] = F[np.argmax(((F-F.mean(0))**2).sum(1))]; k[1] = F[np.argmax(((F-k[0])**2).sum(1))]
            for _ in range(12): w = ((F-k[0])**2).sum(1) > ((F-k[1])**2).sum(1); k = np.stack([F[~w].mean(0) if (~w).any() else k[0], F[w].mean(0) if w.any() else k[1]])
            comp[i[w]] = comp.max()+1
    print('STEP flat turns', turn+1, 'patches', len(np.unique(comp)), 'still bad', [(int((comp == c).sum()), round(float(cover(u[comp == c])), 3), round(float(T3[comp == c].sum()/T3.sum()), 4), int((u[comp == c] == -7).all((1, 2)).sum())) for c in bad]); u[(u == -7).all((1, 2))] = 0; lay.foreach_set('uv', u.astype('f4').ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
for name in NAMES:
    z = np.load(f'{HERE}/parts/{name}.npz'); P, F = z['p'], z['f']; meta = json.loads(str(z['meta'])); v0 = f0 = 0; out = {}
    for k, M in enumerate(meta):
        p = P[v0:v0+M['n']]; f = F[f0:f0+M['m']]-v0; v0 += M['n']; f0 += M['m']
        if M['kind'] == 'grid':
            q = p.reshape(M['A'], M['B'], 3)[M['ia']][:, M['ib']]; na, nb = q.shape[:2]; la = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(q, -1, 0)-q, axis=2).mean(1))]); lb = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(q, -1, 1)-q, axis=2).mean(0))]); as_ = M.get('asp', 1); la, lb = la/as_**.5, lb*as_**.5; T, U = [], []      # hair: more of the picture across the strands than along them
            for i in range(na if M['wa'] else na-1):
                for j in range(nb if M['wb'] else nb-1):
                    i2, j2 = (i+1) % na, (j+1) % nb; V = [i*nb+j, i2*nb+j, i2*nb+j2, i*nb+j2]; W = [(la[i], lb[j]), (la[i+1], lb[j]), (la[i+1], lb[j+1]), (la[i], lb[j+1])]
                    for t in ((0, 1, 2), (0, 2, 3)):
                        t = t[::-1] if M['flip'] else t; a, b, c = [q.reshape(-1, 3)[V[x]] for x in t]
                        if np.linalg.norm(np.cross(b-a, c-a)) > 1e-5: T.append([V[x] for x in t]); U += [W[x] for x in t]
            lp, lf, lu = q.reshape(-1, 3), np.array(T), np.array(U)*M.get('uvk', 1)
        else:
            g = mk('g', p, f); d = g.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, M['tris']*float(os.environ.get('LITE', 1))/len(f)); sel(g); bpy.ops.object.modifier_apply(modifier='d'); me = g.data; me.uv_layers.new(name='uv')
            if not M.get('cyl'): flat(g)
            co = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', vi); lp = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); lf = vi.reshape(-1, 3); lu = np.empty(len(vi)*2, 'f4'); me.uv_layers['uv'].data.foreach_get('uv', lu); lu = lu.reshape(-1, 2)
            if M.get('cyl'): a = np.arctan2(lp[:, 0], lp[:, 2])[lf]; m = a.max(1)-a.min(1) > math.pi; a = np.where(m[:, None] & (a < 0), a+2*math.pi, a); a = np.sign(a)*np.where(np.abs(a) > 1.45, 1.45+(np.abs(a)-1.45)*.15, np.abs(a)) if not m.any() else np.where(np.abs(a) > 1.45, np.sign(a)*(1.45+(np.abs(a)-1.45)*.15), a); y = lp[:, 1][lf]; cy = M.get('top', 6.95); y = np.where(y > cy, cy+(y-cy)*.15, y); lu = np.stack([a*.95, y], -1).reshape(-1, 2)
            tri = lp[lf]; A3 = np.linalg.norm(np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]), axis=1).sum(); w = lu.reshape(-1, 3, 2); e1, e2 = w[:, 1]-w[:, 0], w[:, 2]-w[:, 0]; A2 = np.abs(e1[:, 0]*e2[:, 1]-e1[:, 1]*e2[:, 0]).sum(); lu = lu*(1 if M.get('cyl') else math.sqrt(A3/max(A2, 1e-9)))*M.get('uvk', 1); bpy.data.objects.remove(g)
        _, one = np.unique(np.sort(lf, axis=1), axis=0, return_index=True); one = np.sort(one); one = one[(lf[one][:, 0] != lf[one][:, 1]) & (lf[one][:, 1] != lf[one][:, 2]) & (lf[one][:, 0] != lf[one][:, 2])]; lf = lf[one]; lu = lu.reshape(-1, 3, 2)[one].reshape(-1, 2)      # the same face twice would push every later place along by one
        assert np.isfinite(lu).all() and np.abs(lu).max() < 1e4, (name, k)
        out[f'p{k}'], out[f'f{k}'], out[f'u{k}'] = lp.astype('f4'), lf.astype('i4'), lu.astype('f4')
    np.savez(f'{HERE}/light/{name}.npz', n=len(meta), **out); say(name, len(meta), 'pieces', sum(len(out[f'f{k}']) for k in range(len(meta))), 'tris')
