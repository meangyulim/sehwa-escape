# how sound the flat layout of each piece is: per island, share of area turned over and how uneven the stretch is
import sys, os, numpy as np
fig = sys.argv[1]
for n in sys.argv[2:]:
    q = np.load(f'{fig}/light/{n}.npz')
    for k in range(int(q['n'])):
        p, f, u = q[f'p{k}'], q[f'f{k}'], q[f'u{k}'].reshape(-1, 3, 2); a = np.linalg.norm(np.cross(p[f[:, 1]]-p[f[:, 0]], p[f[:, 2]]-p[f[:, 0]]), axis=1); e1, e2 = u[:, 1]-u[:, 0], u[:, 2]-u[:, 0]; s = e1[:, 0]*e2[:, 1]-e1[:, 1]*e2[:, 0]
        key = {}; par = list(range(len(f)))
        def find(x):
            while par[x] != x: par[x] = par[par[x]]; x = par[x]
            return x
        for i in range(len(f)):
            for j in range(3):
                kk = (int(f[i, j]), round(float(u[i, j, 0]), 4), round(float(u[i, j, 1]), 4))
                if kk in key: par[find(i)] = find(key[kk])
                else: key[kk] = i
        r = np.array([find(i) for i in range(len(f))]); bad = []
        for c in np.unique(r):
            m = r == c; g = np.sign(s[m].sum()); flip = (np.abs(s[m])*(s[m]*g < 0)).sum()/max(np.abs(s[m]).sum(), 1e-9); w = np.abs(s[m])/np.maximum(a[m], 1e-9); big = a[m] > np.median(a[m])*.2; lo, hi = np.percentile(w[big], [10, 90]) if big.any() else (1, 1)
            if m.sum() > 12 and (flip > .03 or hi/max(lo, 1e-9) > 12): bad.append((int(m.sum()), round(float(flip), 2), round(float(hi/max(lo, 1e-9)), 1)))
        print(n, k, 'islands', len(np.unique(r)), 'tris', len(f), 'BAD' if bad else 'ok', bad[:6])
