import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib import *
want = sys.argv[sys.argv.index('--')+1:]
C1, C2, LN = rgb(0xfcf1de), rgb(0xf0dcbf), rgb(0xbd946c)
TILT = math.radians(18); O = np.array([0, 6.62, -.08])
def tilt(p):      # lean back: the front goes up
    y, z = p[:, 1]*math.cos(TILT)+p[:, 2]*math.sin(TILT), -p[:, 1]*math.sin(TILT)+p[:, 2]*math.cos(TILT); return (np.stack([p[:, 0], y, z], 1)+O).astype(f4)
def hat():
    ms = []; n = 46
    pr = spline([(1.24, -.26, 0), (1.39, -.305, 0), (1.51, -.21, 0), (1.55, .02, 0), (1.51, .23, 0), (1.42, .31, 0), (1.30, .28, 0)], 60)
    def band(u, v):
        r = np.interp(v, np.linspace(0, 1, 60), pr[:, 0]); Y = np.interp(v, np.linspace(0, 1, 60), pr[:, 1]); a = u*2*np.pi+np.pi; k = np.cos(a*n); r = r + .032*(np.sign(k)*np.abs(k)**.6-1) + .012*np.sin(a*3+1); return [np.sin(a)*r, Y+.012*np.sin(a*5), np.cos(a)*r*.95]
    q, g, u, v = sheet(band, 46*20, 60); c = mix(C1, C2, .9*ss(-np.cos(u*2*np.pi*n), .1, 1)); c = mix(c, LN, .55*ss(-np.cos(u*2*np.pi*n), .82, 1)); c = mix(c, C2, .5*ss(v, .25, 0)); ms.append((q, g, c, gridlow(46*20, 60, ribs(46*20, 46), rows(60, 0, .14, .3, .5, .7, .86, 1))))
    NC = 9; dome = spline([(1.42, .14, 0), (1.445, .38, 0), (1.38, .70, 0), (1.18, 1.02, 0), (.84, 1.25, 0), (.44, 1.37, 0), (.10, 1.40, 0), (.0, 1.40, 0)], 200)
    L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(dome[:, 0]), np.diff(dome[:, 1])))]); V = np.linspace(0, L[-1], 200)
    N = np.stack([-np.gradient(dome[:, 1], L), np.gradient(dome[:, 0], L)], 1); N = -N/np.linalg.norm(N, axis=1)[:, None]
    store = {}
    def top(u, v):
        s = v*L[-1]; r = np.interp(s, V, np.interp(V, L, dome[:, 0])); Y = np.interp(s, V, np.interp(V, L, dome[:, 1])); nr = np.interp(s, V, np.interp(V, L, N[:, 0])); ny = np.interp(s, V, np.interp(V, L, N[:, 1])); a = u*2*np.pi+np.pi
        col = (u*NC + .5) % 1 - .5; w = col*2*np.pi/NC*np.maximum(r, .25)      # sideways from the middle of a cable, in units
        cw = .185*np.clip(r/1.0, .35, 1); q = w/cw; ph = s*2*np.pi/.62; h = np.zeros_like(q); line = np.zeros_like(q)
        for k in (0, 1):      # two ropes winding round each other
            m = .47*np.sin(ph+k*np.pi); up = np.cos(ph+k*np.pi); e = 1-((q-m)/.56)**2; hh = np.where(e > 0, np.sqrt(np.maximum(e, 0))*(1+.42*up), 0); line = np.where(hh > h, ss(np.abs((q-m)/.56), .72, 1), line); h = np.maximum(h, hh)
        ins = ss(np.abs(q), 1.22, 1.0); purl = .35*(.5+.5*np.cos(w*2*np.pi/.115))*ss(np.abs(q), 1.2, 1.4); fade = ss(s, L[-1], L[-1]-.55)*.9+.1
        lift = (.10*h*ins + .028*purl)*fade + .05*np.sin(np.pi*np.clip(s/L[-1], 0, 1)); store['a'] = (h*ins, line*ins, purl, np.abs(q), fade); R = r+nr*lift
        return [np.sin(a)*R, Y+ny*lift, np.cos(a)*R*.95]
    q, g, u, v = sheet(top, 1080, 260); h, line, purl, aq, fade = [np.ravel(x) for x in store['a']]
    c = mix(C1, C2, .75*ss(h, .55, .05)); c = mix(c, LN, .70*line*(h > .02)*fade); c = mix(c, LN, .45*ss(np.abs(aq-1.12), .13, .02)*fade); c = mix(c, C1, .5*ss(h, .8, 1.3)); mid = np.arange(9)[:, None]*120; ms.append((q, g, c, gridlow(1080, 260, np.unique(((mid+np.array([-60, -44, -31, -22, -11, 0, 11, 22, 31, 44])) % 1080).ravel()), rows(260, *np.linspace(0, .9, 17), .96, 1))))
    lo, hh = (-.62, 1.20, -.62), .016; P = grid(lo, (.62, 2.2, .62), hh); d = ell(P, (0, 1.64, 0), (.36, .29, .36)); rr = np.random.default_rng(4); n2 = 74
    e0 = np.full(d.shape, 9, f4)
    for i in range(n2):
        y = 1-2*(i+.5)/n2; a = i*2.39996; k = math.sqrt(1-y*y); e = ell(P, (math.sin(a)*k*.38, 1.64+y*.31, math.cos(a)*k*.38), (.105, .10, .105)); e0 = smin(e0, e, .012)
    d = np.minimum(d, e0); p, f = surface(d, lo, hh); q = np.linalg.norm((p-np.array([0, 1.64, 0]))/np.array([.48, .41, .48]), axis=1); c = mix(np.tile(C1, (len(p), 1)), LN, .75*ss(q, .97, .82)); ms.append((p, f, c, dec(1000)))
    p, f, c, M, _ = join(*ms); p = tilt(p)
    a = math.radians(40); lo, hh = (-.2, -.17, -.07), .012; P = grid(lo, (.2, .17, .07), hh); q, g = surface(rbox(P, (0, 0, 0), (.155, .115, .035), .03), lo, hh); T1, T2 = rgb(0xb5703f), rgb(0x7a4526)
    st = np.minimum(np.abs(np.abs(q[:, 0])-.125), np.abs(np.abs(q[:, 1])-.085)); cc = mix(np.tile(T1, (len(q), 1)), T2, .8*ss(st, .012, .003)*(np.abs(q[:, 0]) < .13)*(np.abs(q[:, 1]) < .09)+.6*ss(np.maximum(np.abs(q[:, 0])-.155, np.abs(q[:, 1])-.115), -.02, 0))
    R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); q = (q @ R.T + np.array([math.sin(a)*1.535, .02, math.cos(a)*1.535*.95])); P, F, C, m2, _ = join((p, f, c, {}), (tilt(q), g, cc, dec(60))); save('hat', P, F, C, M+m2[1:])

# ---- hair: wide overlapping locks that all bend on the same waves ----
H1, H2, H3, H4 = rgb(0x5f4340), rgb(0x3f2a2a), rgb(0x86645c), rgb(0x2a1b1c)
WAVE = 1.50
def lock(pts, w, th, out, seed=0, tip=.55, wave=1.0, rows=120, seg=96, root=.75, curl=0.0):
    """pts: middle line; w: half width; th: half thickness; out: point the lock faces away from"""
    c = spline(pts, rows); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); t = L/L[-1]
    T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; o = np.stack([c[:, 0]-out[0], np.zeros(rows), c[:, 2]-out[1]], 1); N = o-(o*T).sum(1)[:, None]*T; N /= np.linalg.norm(N, axis=1)[:, None]; B = np.cross(T, N)
    amp = wave*.215*ss(c[:, 1], 6.2, 4.6); ph = 2*np.pi*(c[:, 1]-5.62)/WAVE; sx = np.sign(c[:, 0]+1e-6); c = c + (B*(np.sin(ph)*amp*sx)[:, None]*-1) + N*(np.cos(ph)*amp*.55)[:, None]
    T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = N-(N*T).sum(1)[:, None]*T; N /= np.linalg.norm(N, axis=1)[:, None]; B = np.cross(T, N)
    W = w*(root+(1-root)*ss(t, 0, .25))*np.sqrt(np.clip(1-ss(t, tip, 1.0)**1.4*.995, .0, 1)); H = th*(.8+.2*ss(t, 0, .2))*np.sqrt(np.clip(1-ss(t, tip+.1, 1.0)*.99, 0, 1)); W[-1] = H[-1] = 1e-3
    a = np.arange(seg)/seg*2*np.pi; ca, sa = np.cos(a), np.sin(a); rng = np.random.default_rng(seed); k1, k2 = rng.uniform(0, 6), rng.uniform(0, 6)
    q = ca; ridge = .5*np.cos(q*7.5+k1)+.35*np.cos(q*13+k2); lift = np.where(sa > 0, sa**.8, 0)
    P = c[:, None, :] + B[:, None, :]*(W[:, None]*ca[None, :])[..., None] + N[:, None, :]*((H[:, None]*(np.where(sa > 0, np.abs(sa)**.85, -.55*np.abs(sa)))[None, :]) + .16*H[:, None]*(ridge*lift)[None, :])[..., None]
    i, j = np.meshgrid(np.arange(rows-1), np.arange(seg), indexing='ij'); i, j = i.ravel(), j.ravel(); k = (j+1) % seg; A, Bb, Cc, D = i*seg+j, i*seg+k, (i+1)*seg+k, (i+1)*seg+j
    f = np.vstack([np.stack([A, Bb, Cc], 1), np.stack([A, Cc, D], 1)]); tt = np.repeat(t, seg); r2 = np.tile(ridge, rows); ed = np.tile(np.abs(ca), rows); yy = P.reshape(-1, 3)[:, 1]
    col = mix(H1, H2, .75*ss(r2, .0, -.75)); col = mix(col, H4, .85*ss(ed, .80, .99)); sh = np.sin(2*np.pi*(yy-5.62)/WAVE+1.0); col = mix(col, H3, .85*ss(sh, .1, .95)*ss(r2, -.3, .6)*ss(ed, .95, .5)); col = mix(col, H2, .5*ss(tt, .15, 0))
    return P.reshape(-1, 3).astype(f4), f[:, ::-1], col, gridlow(rows, seg, np.round(np.linspace(0, 1, 18)**.95*(rows-1)), [0, 9, 24, 39, 48, 72], False, True, False)
def hair():
    ms, lowr = [], []
    def add(*a, **k): ms.append(lock(*a, seed=len(ms), **k)); lowr.append(len(ms[-1][0]))
    # behind: from the hat down the back, in two layers
    def back(az, end, w, r0, th, flare=0.0, wave=1.0):
        s, c = math.sin(math.radians(az)), math.cos(math.radians(az)); R = lambda y: np.interp(y, [end, 4.2, 4.8, 5.4, 6.0, 6.7], [1.36+flare, 1.36+flare*.8, 1.27, 1.24, 1.26, 1.22])+r0
        add([(s*R(y), y, c*R(y)*np.interp(y, [end, 4.8, 6.7], [.80, .92, .98])-.06) for y in np.linspace(6.7, end, 8)], w, th, (0, -.05), wave=wave)
    for az in (180, 152, 208, 126, 234, 101, 259): back(az, 3.72, .46, -.10, .17, .02)
    back(180, 3.5, .40, .06, .15, .05)
    for az in (166, 194, 139, 221, 114, 246): back(az, 3.55+.1*(az % 3), .40, .03, .15, .06)
    for s in (-1, 1):
        m = lambda q: [(s*x, y, z) for x, y, z in q]
        add(m([(1.14, 6.8, .08), (1.22, 6.3, .04), (1.24, 5.8, -.04), (1.25, 5.3, -.02), (1.36, 4.75, .04), (1.46, 4.25, .10), (1.46, 3.70, .16)]), .36, .18, (0, -.05))
        add(m([(1.06, 6.8, .40), (1.13, 6.3, .28), (1.17, 5.85, .12), (1.15, 5.35, .16), (1.13, 4.9, .44), (1.16, 4.4, .72), (1.14, 4.0, .86), (1.02, 3.60, .94)]), .33, .18, (0, -.05))
        add(m([(.94, 6.8, .58), (1.03, 6.35, .44), (1.09, 5.9, .20), (1.05, 5.4, .22), (.95, 5.0, .56), (.84, 4.5, .86), (.84, 4.1, .98), (.62, 3.58, 1.10)]), .27, .17, (0, -.05), tip=.6)
        add(m([(1.0, 5.9, .10), (1.0, 5.4, .06), (.90, 5.0, .30), (.70, 4.6, .74), (.66, 4.2, .90), (.52, 3.9, .98)]), .15, .10, (0, -.05), tip=.5)
    F = dict(wave=0, tip=.45, root=.8)
    add([(.30, 7.15, .92), (.02, 6.80, 1.07), (-.32, 6.56, 1.05), (-.70, 6.38, .84), (-.98, 6.02, .50), (-1.08, 5.60, .24)], .185, .085, (0, 0), **F)
    add([(.08, 7.2, .92), (-.28, 6.90, 1.06), (-.64, 6.62, .93), (-.93, 6.28, .62), (-1.08, 5.80, .32), (-1.10, 5.3, .14)], .22, .10, (0, 0), **F)
    add([(-.22, 7.2, .92), (-.58, 6.92, .98), (-.88, 6.55, .74), (-1.08, 6.10, .42), (-1.15, 5.60, .18), (-1.14, 5.1, .10)], .24, .11, (0, 0), **F)
    add([(.52, 7.15, .90), (.70, 6.82, .92), (.86, 6.48, .76), (.99, 6.10, .48), (1.07, 5.68, .26)], .16, .08, (0, 0), **F)
    add([(.66, 7.2, .86), (.88, 6.86, .80), (1.03, 6.45, .56), (1.11, 5.98, .32), (1.13, 5.40, .14)], .22, .10, (0, 0), **F)
    # a cap that closes the scalp under the locks
    lo, h = (-1.4, 5.1, -1.4), .04; P = grid(lo, (1.4, 7.6, 1.4), h); d = ell(P, (0, 6.2, -.10), (1.225, 1.16, 1.14)); d = smax(d, P[2]-(.05+(P[1]-6.0)*1.05), .1); d = smax(d, 5.35-P[1], .1); p, f = surface(d, lo, h)
    ms.append((p, f, np.tile(H4, (len(p), 1)), dict(dec(300), uvk=.3))); save('hair', *join(*ms))
for w in want: globals()[w]()
