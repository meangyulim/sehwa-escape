# Axes: x right, y up, z to the viewer. 1 unit = 100 px of the 620x1000 card: X=(px-312)/100, Y=(880-py)/100.
import math, os, numpy as np
import openvdb as vdb
f4 = np.float32
HERE = os.path.dirname(os.path.abspath(__file__))
def grid(lo, hi, h):
    ax = [(lo[i] + h*np.arange(int(math.ceil((hi[i]-lo[i])/h))+1)).astype(f4) for i in range(3)]
    return np.meshgrid(*ax, indexing='ij')
def smin(a, b, k):
    h = np.clip(.5 + .5*(b-a)/k, 0, 1); return b + (a-b)*h - k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def ss(x, a, b): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def ell(P, c, r):
    q = [(P[i]-c[i]) for i in range(3)]
    k0 = np.sqrt(sum((q[i]/r[i])**2 for i in range(3))); k1 = np.sqrt(sum((q[i]/r[i]**2)**2 for i in range(3)))
    return k0*(k0-1)/np.maximum(k1, 1e-6)
def cap(P, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); d = b-a
    t = np.clip(sum((P[i]-a[i])*d[i] for i in range(3))/max(d@d, 1e-9), 0, 1)
    return np.sqrt(sum((P[i]-a[i]-t*d[i])**2 for i in range(3))) - (ra + (rb-ra)*t), t
def rbox(P, c, half, r):
    q = [np.abs(P[i]-c[i])-half[i]+r for i in range(3)]
    return np.sqrt(sum(np.maximum(v, 0)**2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def rot(P, c, ax, deg):
    a = math.radians(deg); s, k = math.sin(a), math.cos(a); q = [P[i]-c[i] for i in range(3)]; i, j = [(1, 2), (2, 0), (0, 1)][ax]
    o = list(q); o[i] = k*q[i]+s*q[j]; o[j] = -s*q[i]+k*q[j]; return [o[m]+c[m] for m in range(3)]
def spline(pts, n):
    p = np.array(pts, float); p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); m = len(p)-3; out = []
    for u in np.linspace(0, m, n):
        i = min(int(u), m-1); t = u-i; a, b, c, d = p[i:i+4]
        out.append(.5*(2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t**3))
    return np.array(out)
def chain(P, pts, rad):
    """distance to a tube along pts; also the place along it 0..1"""
    n = len(pts); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); L /= L[-1]
    best = np.full(P[0].shape, 1e9, f4); at = np.zeros(P[0].shape, f4)
    for i in range(n-1):
        d, t = cap(P, pts[i], pts[i+1], rad(L[i]), rad(L[i+1])); m = d < best; best = np.where(m, d, best); at = np.where(m, L[i]+(L[i+1]-L[i])*t, at)
    return best, at
def surface(d, lo, h):
    g = vdb.FloatGrid(9.0); g.copyFromArray(np.ascontiguousarray(d.astype(f4)))
    p, t, q = g.convertToPolygons(0.0, 0.0); p = p*h + np.array(lo)
    q = q.astype(np.int64); return p.astype(f4), np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
def pick(d, p, lo, h):
    """value of a grid at the points, blended between the cells"""
    q = (p-np.array(lo))/h; i = np.clip(np.floor(q).astype(int), 0, np.array(d.shape)-2); t = q-i; o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + d[i[:, 0]+a, i[:, 1]+b, i[:, 2]+c]*(t[:, 0] if a else 1-t[:, 0])*(t[:, 1] if b else 1-t[:, 1])*(t[:, 2] if c else 1-t[:, 2])
    return o
def sheet(fn, nu, nv, closeu=True):
    """a heightfield skin: fn(u 0..1, v 0..1) -> x,y,z"""
    u, v = np.meshgrid(np.arange(nu)/(nu if closeu else nu-1), np.linspace(0, 1, nv), indexing='ij')
    p = np.stack(fn(u, v), -1).reshape(-1, 3); i, j = np.meshgrid(np.arange(nu if closeu else nu-1), np.arange(nv-1), indexing='ij'); i, j = i.ravel(), j.ravel(); k = (i+1) % nu
    a, b, c, d = i*nv+j, k*nv+j, k*nv+j+1, i*nv+j+1
    return p.astype(f4), np.vstack([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]), u.ravel(), v.ravel()
def join(*ms):
    """pieces: (points, faces, colours, how it is made light[, picture, where on it]) -> one part"""
    P, F, C, M, Q, n = [], [], [], [], [], 0
    for p, f, c, how, *pic in ms:
        P.append(p); F.append(f+n); C.append(np.broadcast_to(np.asarray(c, f4), (len(p), 3))); M.append(dict(how, n=len(p), m=len(f), **({'img': pic[0]} if pic else {}))); Q.append(pic[1] if pic else np.zeros((len(p), 3), f4)); n += len(p)
    return np.vstack(P), np.vstack(F), np.vstack(C), M, np.vstack(Q)
def shine(p, rect, z0, z1):
    """a picture thrown on the front: place on it, and how strongly (none past z0)"""
    x0, y0, x1, y1 = rect; return np.stack([(p[:, 0]-x0)/(x1-x0), (p[:, 1]-y0)/(y1-y0), ss(p[:, 2], z0, z1)], 1).astype(f4)
def dec(tris): return dict(kind='dec', tris=tris)
def gridlow(A, B, ia, ib, wa=True, wb=False, flip=False): return dict(kind='grid', A=int(A), B=int(B), ia=[int(i) for i in ia], ib=[int(i) for i in ib], wa=bool(wa), wb=bool(wb), flip=bool(flip))
def ribs(nu, n, per=2): return np.unique(np.round(np.arange(n*per)*nu/(n*per)).astype(int))
def rows(nv, *at): return np.unique(np.round(np.array(at)*(nv-1)).astype(int))
def along(p, pts):
    """nearest place 0..1 along a line, and how far from it"""
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); L /= L[-1]; best = np.full(len(p), 1e9); at = np.zeros(len(p))
    for i in range(len(pts)-1): d = pts[i+1]-pts[i]; t = np.clip((p-pts[i]) @ d/(d@d), 0, 1); e = np.linalg.norm(p-pts[i]-t[:, None]*d, axis=1); m = e < best; best[m] = e[m]; at[m] = (L[i]+(L[i+1]-L[i])*t)[m]
    return at, best
def rgb(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], f4)/255
def mix(a, b, t): t = np.asarray(t, f4)[..., None]; return np.asarray(a, f4)*(1-t) + np.asarray(b, f4)*t
def noise(p, f, seed=0):
    r = np.random.default_rng(seed); s = 0
    for _ in range(7): d = r.normal(size=3); d /= np.linalg.norm(d); s = s + np.sin(p @ d*f*r.uniform(.6, 1.5) + r.uniform(0, 6.28))
    return s/3.2
FIG = os.environ.get('FIG', 'geo'); DIR = f'{HERE}/{FIG}'
# head: how much bigger than drawn, about which point; grow: parts and the heights it fades in between; roll: head leaning, degrees; shift: where the body stands; size: units -> the game's doll
CFG = {
 'geo': dict(head=1.30, neck=(0, 5.0, -.05), grow={'hat': (4.1, 5.3), 'hair': (4.1, 5.3), 'head': (4.7, 5.0)}, roll=0, size=.138, res={'head': 1.75, 'hat': .95, 'hair': .72, 'sweater': .85, 'hands': 1.05, 'legs': .8, 'skirt': .7, 'globe': 1.0, 'bread': .8, 'case': .95}),
 'chem': dict(head=1.27, neck=(0, 5.5, -.05), grow={'hair': (4.3, 5.8), 'fringe': (4.3, 5.8), 'head': (5.2, 5.5)}, roll=2.2, size=.138, shift={k: (0, .07 if k in ('head', 'hair', 'fringe') else 0, -.34) for k in ('head', 'hair', 'fringe', 'knit', 'coat', 'hands', 'flask', 'pants', 'shoes')}, res={'head': 1.7, 'hair': .92, 'fringe': 1.0, 'knit': .95, 'coat': .78, 'hands': 1.0, 'flask': 1.05, 'pants': .5, 'shoes': .7, 'yeti': .8, 'hachi': 1.5, 'daisy': .8}),
 'pe': dict(head=1.27, neck=(0, 5.65, -.05), grow={'hair': (5.4, 5.7), 'head': (5.4, 5.7)}, roll=0, size=.138, res={'head': 1.7, 'hair': .85, 'shirt': 1.4, 'arms': .95, 'ball': 1.1, 'shorts': .7, 'legs': .75, 'shoes': 1.0}),
}[FIG]
def grow(p):
    k = np.array(CFG['neck']); q = (p-k)*CFG['head']; r = math.radians(CFG['roll']); return (np.stack([q[:, 0]*math.cos(r)-q[:, 1]*math.sin(r), q[:, 0]*math.sin(r)+q[:, 1]*math.cos(r), q[:, 2]], 1)+k-[0, .02, 0]).astype(f4)
def save(name, p, f, c, meta, q=None):
    if name in CFG['grow']: k = ss(p[:, 1], *CFG['grow'][name])[:, None]; p = p*(1-k)+grow(p)*k
    p = p+np.array(CFG.get('shift', {}).get(name, (0, 0, 0)))
    import json; os.makedirs(DIR+'/parts', exist_ok=True); np.savez(f'{DIR}/parts/{name}.npz', p=p.astype(f4), f=f.astype(np.int32), c=np.clip(c, 0, 1).astype(f4), q=np.zeros((len(p), 3), f4) if q is None else q, meta=json.dumps(meta)); print('PART', name, len(p), len(f))
def poly(x, y, pts):
    """distance to a flat outline, less than nothing inside"""
    n = len(pts); e = np.full(x.shape, 1e9, f4); r = np.zeros(x.shape, bool)
    for i in range(n):
        (ax, ay), (bx, by) = pts[i], pts[(i+1) % n]; dx, dy = bx-ax, by-ay; t = np.clip(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-12), 0, 1); e = np.minimum(e, np.hypot(x-ax-t*dx, y-ay-t*dy))
        if ay != by: r ^= ((ay > y) != (by > y)) & (x < dx*(y-ay)/dy+ax)
    return np.where(r, -e, e)
def tube(P, a, b, r, k=.03):
    """a round bar with flat ends"""
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b-a); d = (b-a)/L; s = sum((P[i]-a[i])*d[i] for i in range(3)); q = np.sqrt(np.maximum(sum((P[i]-a[i]-s*d[i])**2 for i in range(3)), 0)); return smax(q-r, np.abs(s-L/2)-L/2, k)
def at(d, p, lo, h): return pick(np.clip(d, -1, 1), p, lo, h)
def bend(d, p, lo, h, k=1.8):
    """hollows are over 0, ridges under"""
    d = np.clip(d, -1, 1); return -sum(pick(d, p+np.eye(3)[i]*s*h*k, lo, h) for i in range(3) for s in (-1, 1))/(h*k*k)
def facing(p, f, i=2):
    """how far each point looks along an axis"""
    n = np.zeros((len(p), 3)); m = np.cross(p[f[:, 1]]-p[f[:, 0]], p[f[:, 2]]-p[f[:, 0]]); [np.add.at(n, f[:, k], m) for k in range(3)]; return n[:, i]/np.maximum(np.linalg.norm(n, axis=1), 1e-9)
def skin(fn, nu, nv, ia, ib, col, out=None, closeu=True, k=None):
    """a sheet as a finished piece; out: a point it faces away from; col(points, u, v) -> colours"""
    q, g, u, v = sheet(fn, nu, nv, closeu); flip = False
    if out is not None: a, b, c = (q[g[:, i]] for i in range(3)); n = np.cross(b-a, c-a); flip = bool((n*((a+b+c)/3-np.array(out))).sum() < 0)
    c = col(q, u, v) if callable(col) else np.tile(np.asarray(col, f4), (len(q), 1)); return (q, g[:, ::-1] if flip else g, c, gridlow(nu, nv, ia, ib, closeu, False, flip))
def lathe(prof, nu, nv, na, ib, col, zs=1.0, move=(0, 0, 0), turn=None):
    pr = spline([(a, b, 0) for a, b in prof], nv); V = np.linspace(0, 1, nv)
    def fn(u, v):
        r = np.interp(v, V, pr[:, 0]).clip(0); a = u*2*np.pi+np.pi; p = np.stack([np.sin(a)*r, np.interp(v, V, pr[:, 1]), np.cos(a)*r*zs], -1); p = p if turn is None else p @ np.asarray(turn).T; return [p[..., i]+move[i] for i in range(3)]
    mid = np.array([0, np.mean([b for _, b in prof]), 0]); mid = mid if turn is None else np.asarray(turn) @ mid; return skin(fn, nu, nv, np.arange(na)*nu//na, rows(nv, *ib), col, out=mid+np.array(move))
def lock(pts, w, th, ctr, H, seed=0, tip=.55, amp=None, wl=1.4, ph0=0., root=.75, rise=.25, rows_=120, seg=96, low=18, sheen=None, ends=(0, 9, 24, 39, 48, 72), side=None, thin=None):
    """one lock of hair. pts: middle line; w, th: half width and thickness; ctr: what it lies round; amp(y): size of the wave; sheen(points): where light lies"""
    c = spline(pts, rows_); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); t = L/L[-1]; ctr = np.array(ctr, float)
    def frame(c):
        T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; o = c-np.stack([np.full(rows_, ctr[0]), np.minimum(c[:, 1], ctr[1]), np.full(rows_, ctr[2])], 1); N = o-(o*T).sum(1)[:, None]*T; N /= np.linalg.norm(N, axis=1)[:, None]; return T, N, np.cross(T, N)
    T, N, B = frame(c)
    if amp is not None: A = amp(c[:, 1]); ph = 2*np.pi*(c[:, 1]-ph0)/wl; sx = np.sign(c[:, 0]+1e-6) if side is None else side; c = c - B*(np.sin(ph)*A*sx)[:, None] + N*(np.cos(ph)*A*.55)[:, None]; T, N, B = frame(c)
    W = w*(root+(1-root)*ss(t, 0, rise))*np.sqrt(np.clip(1-ss(t, tip, 1.0)**1.4*.995, .0, 1)); Hh = th*(min(1, root+.2)+(1-min(1, root+.2))*ss(t, 0, rise))*np.sqrt(np.clip(1-ss(t, tip+.1, 1.0)*.99, 0, 1)); W = W if thin is None else W*np.interp(t, thin[0], thin[1]); W[-1] = Hh[-1] = 1e-3
    a = np.arange(seg)/seg*2*np.pi; ca, sa = np.cos(a), np.sin(a); rng = np.random.default_rng(seed); k1, k2 = rng.uniform(0, 6), rng.uniform(0, 6); ridge = .5*np.cos(ca*7.5+k1)+.35*np.cos(ca*13+k2); lift = np.where(sa > 0, np.abs(sa)**.8, 0)
    P = c[:, None, :] + B[:, None, :]*(W[:, None]*ca[None, :])[..., None] + N[:, None, :]*((Hh[:, None]*(np.where(sa > 0, np.abs(sa)**.85, -.55*np.abs(sa)))[None, :]) + .16*Hh[:, None]*(ridge*lift)[None, :])[..., None]
    i, j = np.meshgrid(np.arange(rows_-1), np.arange(seg), indexing='ij'); i, j = i.ravel(), j.ravel(); k = (j+1) % seg; a0, b0, c0, d0 = i*seg+j, i*seg+k, (i+1)*seg+k, (i+1)*seg+j; f = np.vstack([np.stack([a0, b0, c0], 1), np.stack([a0, c0, d0], 1)])
    tt = np.repeat(t, seg); r2 = np.tile(ridge, rows_); ed = np.tile(np.abs(ca), rows_); q = P.reshape(-1, 3); H1, H2, H3, H4 = H; col = mix(H1, H2, .75*ss(r2, .0, -.75)); col = mix(col, H4, .85*ss(ed, .80, .99))
    sh = ss(np.sin(2*np.pi*(q[:, 1]-ph0)/wl+1.0), .1, .95)*.85*(0 if amp is None else 1)
    if amp is not None: sh = sh*np.clip(amp(q[:, 1])/max(1e-6, amp(np.array([-9.]))[0]), 0, 1)
    if sheen is not None: sh = np.maximum(sh, sheen(q))
    col = mix(col, H3, sh*ss(r2, -.3, .6)*ss(ed, .95, .5)); col = mix(col, H2, .5*ss(tt, .12, 0)); return q.astype(f4), f[:, ::-1], col, gridlow(rows_, seg, np.round((np.linspace(0, 1, low)**.95 if np.ndim(low) == 0 else low)*(rows_-1)), ends, False, True, False)
