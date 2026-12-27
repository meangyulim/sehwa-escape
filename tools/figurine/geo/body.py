import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib import *
want = sys.argv[sys.argv.index('--')+1:]
SKIN, SKIN2 = rgb(0xffdcc2), rgb(0xf3b093)
CREAM, CREAM2, PINK, PINK2, PLINE = rgb(0xfff0dc), rgb(0xe8cfae), rgb(0xf09db0), rgb(0xd97a92), rgb(0xb8566e)
GLOBE, GR = np.array([0, 3.42, 1.42]), .60

def head():
    lo, h = (-1.45, 4.85, -1.35), .022; P = grid(lo, (1.45, 7.4, 1.35), h)
    d = smin(ell(P, (0, 6.0, .06), (.955, .975, .95)), ell(P, (0, 6.35, -.12), (1.12, 1.0, 1.08)), .35)
    d = smin(d, ell(P, (0, 5.72, 1.0), (.04, .03, .035)), .07)
    d2, _ = cap(P, (0, 5.3, -.08), (0, 4.3, -.08), .27, .29); d = smin(d, d2, .12)
    p, f = surface(d, lo, h); c = np.tile(SKIN, (len(p), 1))
    c = mix(c, SKIN2, .55*ss(p[:, 1], 5.35, 5.0)*ss(p[:, 2], 1.0, .2) + .75*ss(p[:, 1], 5.06, 4.9))
    save('head', *join((p, f, c, dict(dec(1800), cyl=True), 'face.png', shine(p, (-1.12, 4.95, 1.13, 6.8), .25, .3))))

def sweater():
    lo, h = (-1.85, 2.1, -1.1), .024; P = grid(lo, (1.85, 5.1, 1.35), h); x, y, z = P
    ys = [2.2, 2.35, 2.6, 3.1, 3.6, 4.1, 4.45, 4.7, 4.85]; W = np.interp(y, ys, [1.12, 1.22, 1.27, 1.2, 1.06, .92, .74, .52, .44]).astype(f4); D = np.interp(y, ys, [.84, .92, .95, .92, .84, .72, .6, .48, .42]).astype(f4)
    q = np.sqrt((x/W)**2 + ((z-.02)/D)**2); d = (q-1)*np.minimum(W, D)*.9; d = smax(d, y-4.72, .12); d = smax(d, 2.32-y, .1); torso = d; at = np.zeros_like(d); arm = np.full_like(d, 9)
    for s in (-1, 1):
        a = spline([(s*.62, 4.36, 0), (s*1.02, 4.02, -.02), (s*1.24, 3.45, .08), (s*1.13, 3.08, .55), (s*.92, 3.05, 1.02)], 14)
        e, t = chain(P, a, lambda t: .33 + .10*math.sin(math.pi*min(1, t*1.02)) - .06*max(0, (t-.86)/.14))
        e = e - .022*np.sin(t*34)*ss(t, .5, .62)*ss(t, .98, .85)*(.5+.5*ss(z, 0, .6))                        # rolls of loose knit
        arm = np.minimum(arm, e); at = np.where(e < 8.9, np.where(np.sign(x) == s, t, at), at)
    d = smin(torso, arm, .16); d -= .018*np.sin(y*9 + 1.4*np.sin(x*3.1))*ss(y, 2.6, 2.75)*ss(y, 3.5, 2.9)     # soft folds above the hem
    p, f = surface(d, lo, h)
    t, far = np.zeros(len(p)), np.full(len(p), 9.)
    for sg in (-1, 1):
        a = spline([(sg*.62, 4.36, 0), (sg*1.02, 4.02, -.02), (sg*1.24, 3.45, .08), (sg*1.13, 3.08, .55), (sg*.92, 3.05, 1.02)], 90); tt, e = along(p, a); m = e < far; t[m] = tt[m]; far[m] = e[m]
    on = pick(np.clip(arm, -1, 1), p, lo, h) < pick(np.clip(torso, -1, 1), p, lo, h)
    bodyS = (p[:, 1]-2.62)/.27; armS = t*2.55/.27+.9; w = np.where(on, armS, bodyS); fr = w % 2; edge = np.minimum(np.abs(fr-1), np.minimum(fr, 2-fr))*.27
    c = np.where((fr < 1)[:, None], CREAM, PINK); c = mix(c, np.where((fr < 1)[:, None], CREAM2, PINK2), .25+.25*noise(p, 9))
    c = mix(c, PLINE, .30*ss(edge, .022, 0))
    kn = np.cos(np.where(on, p[:, 2]*0+np.arctan2(p[:, 1]-3.2, p[:, 0])*40, np.arctan2(p[:, 0], p[:, 2])*70)); c = c*(1-.022*ss(kn, .2, 1))[:, None]
    body = (p, f, c, dec(3400))
    def rib(prof, n, amp, zs, m4=None, nu=720):      # ribbed bands
        pr = spline([(a, b, 0) for a, b in prof], 26)
        def fn(u, v):
            r = np.interp(v, np.linspace(0, 1, 26), pr[:, 0]); Y = np.interp(v, np.linspace(0, 1, 26), pr[:, 1]); a = u*2*np.pi+np.pi; k = np.cos(u*2*np.pi*n); e = np.sin(np.pi*np.clip(v*1.0, 0, 1))**.5; r = r + amp*(np.sign(k)*np.abs(k)**.6-1)*e
            return [np.sin(a)*r, Y, np.cos(a)*r*zs]
        q, g, u, v = sheet(fn, nu, 26); k = np.cos(u*2*np.pi*n); col = mix(PINK, PLINE, .55*ss(-k, .1, 1)); col = mix(col, PINK2, .25*ss(v, .4, 0))
        if m4 is not None: q = (q @ m4[0].T + m4[1]).astype(f4)
        return q, g, col, gridlow(nu, 26, ribs(nu, n), rows(26, .02, .2, .45, .7, .88, 1))
    ms = [body, rib([(1.08, 2.22), (1.27, 2.24), (1.315, 2.36), (1.30, 2.52), (1.2, 2.6)], 34, .035, .77), rib([(.47, 4.62), (.585, 4.63), (.60, 4.76), (.55, 4.90), (.42, 4.93), (.36, 4.86)], 24, .025, .92)]
    for s in (-1, 1):
        ax = np.array([-s*.62, .02, .68]); ax /= np.linalg.norm(ax); e1 = np.cross(ax, [0, 1, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, ax); M = np.stack([e1, ax, e2], 1)
        ms.append(rib([(.27, -.2), (.345, -.17), (.355, 0), (.33, .15), (.24, .19), (.18, .13)], 16, .024, 1, (M, np.array([s*.86, 3.06, 1.12])), 360))
    save('sweater', *join(*ms))

def hands():
    ms = []
    for s in (-1, 1):
        lo, h = ((-1.15 if s < 0 else .05), 2.65, .95), .013; P = grid(lo, (lo[0]+1.1, 3.75, 2.25), h); R = GR+.075
        d = ell(P, (s*.70, 3.12, 1.42), (.19, .27, .25))
        for i, (el, a1) in enumerate([(.02, .52), (-.20, .42), (-.42, .44), (-.63, .56)]):
            a = [(GLOBE + np.array([s*math.sin(z)*math.cos(el), math.sin(el), math.cos(z)*math.cos(el)])*R*k) for z, k in ((1.45, 1.0), (1.05, 1.03), (a1+.18, 1.02), (a1, 1.0))]
            e, _ = chain(P, spline(a, 8), lambda t: .098-.014*t); d = smin(d, e, .035)
        a = [(s*.66, 3.28, 1.35), (s*.60, 3.52, 1.52), (s*.50, 3.70, 1.74)]; e, _ = chain(P, spline(a, 6), lambda t: .10-.012*t); d = smin(d, e, .06)
        e, _ = cap(P, (s*.84, 3.07, 1.16), (s*.70, 3.12, 1.40), .2, .2); d = smin(d, e, .06)
        p, f = surface(d, lo, h); I = tuple(np.clip(np.rint((p[:, k]-lo[k])/h).astype(int), 1, d.shape[k]-2) for k in range(3))
        lap = sum(d[tuple(I[m]+(1 if m == k else 0) for m in range(3))] + d[tuple(I[m]-(1 if m == k else 0) for m in range(3))] for k in range(3)) - 6*d[I]
        c = mix(np.tile(SKIN, (len(p), 1)), rgb(0xc9775c), np.clip(-lap/h*2.2, 0, 1)*.8); ms.append((p, f, c, dec(1250)))
    save('hands', *join(*ms))

def legs():
    ms = []
    for s in (-1, 1):
        X = s*.36; lo, h = (X-.42, .42, -.5), .02; P = grid(lo, (X+.42, 2.3, .5), h); d, _ = cap(P, (X, .5, 0), (X, 2.3, 0), .205, .27); p, f = surface(d, lo, h)
        ms.append((p, f, mix(np.tile(SKIN, (len(p), 1)), SKIN2, .7*ss(p[:, 1], 1.15, 1.6) + .3*ss(p[:, 1], 1.0, .85)), dec(140)))
        pr = spline([(.24, .40, 0), (.265, .55, 0), (.255, .75, 0), (.275, .90, 0), (.285, .98, 0), (.25, 1.02, 0), (.2, 1.0, 0)], 40)
        def fn(u, v):
            r = np.interp(v, np.linspace(0, 1, 40), pr[:, 0]); Y = np.interp(v, np.linspace(0, 1, 40), pr[:, 1]); a = u*2*np.pi; r = r + .011*np.cos(a*18) + .012*np.sin(Y*34)*(Y < .78); return [X+np.sin(a)*r, Y, np.cos(a)*r]
        q, g, u, v = sheet(fn, 288, 60); ms.append((q, g, mix(CREAM, CREAM2, .75*ss(-np.cos(u*2*np.pi*18), .2, 1)), gridlow(288, 60, ribs(288, 18, 1), rows(60, 0, .15, .35, .55, .75, .9, 1))))
        # loafer
        lo, h = (X-.5, -.02, -.55), .017; P = grid(lo, (X+.5, .75, 1.0), h); x, y, z = P; S1, S2, S3 = rgb(0x8a5140), rgb(0x5e3229), rgb(0x3b211c)
        up = smin(ell(P, (X+s*.02, .20, .38), (.325, .27, .47)), ell(P, (X, .26, -.06), (.29, .32, .36)), .14); up = smax(up, .07-y, .04)
        hole = ell(P, (X, .66, -.04), (.225, .30, .255)); up = smax(up, -hole, .05)
        sole = ell(P, (X+s*.015, .07, .20), (.35, .5, .68)); sole = smax(smax(sole, y-.115, .03), -y, .02)
        band = smax(np.abs(up)-.022, np.abs(z-.33-.25*(y-.3))-.10, .02); band = smax(band, .22-y, .03); apron, _ = cap(P, (0, 0, 0), (0, 0, 0), 1, 1)
        d = np.minimum(np.minimum(up, sole), band); p, f = surface(d, lo, h); I = tuple(np.clip(np.rint((p[:, k]-lo[k])/h).astype(int), 0, d.shape[k]-1) for k in range(3))
        c = np.tile(S1, (len(p), 1)); c = mix(c, S2, .5*ss(p[:, 1], .32, .1)); c = np.where((sole[I] < up[I]-.004)[:, None], S3, c); bb = band[I] < up[I]-.004; c = np.where(bb[:, None], rgb(0x9a5d48), c)
        rim = np.abs(np.hypot((p[:, 0]-X-s*.02)/.215, (p[:, 2]-.42)/.30)-1)*.24; c = mix(c, S3, .7*ss(rim, .024, .008)*(p[:, 1] > .25)*(p[:, 2] > .43)); c = mix(c, S3, .6*ss(np.abs(np.abs(p[:, 2]-.33-.25*(p[:, 1]-.3))-.10), .022, .006)*(p[:, 1] > .2)*(~(sole[I] < up[I]-.004)))
        c = mix(c, rgb(0xb98270), .35*ss(p[:, 1], .36, .46)*(p[:, 2] > .55)); ms.append((p, f, c, dec(900)))
    save('legs', *join(*ms))

def skirt():
    n = 15; B1, B2, B3 = rgb(0x6184bb), rgb(0x44659c), rgb(0x2f4a78); prof = spline([(1.0, 2.5, 0), (1.10, 2.2, 0), (1.22, 1.8, 0), (1.34, 1.45, 0)], 40)
    def fn(u, v):
        k = np.clip(v/.8, 0, 1); r = np.interp(k, np.linspace(0, 1, 40), prof[:, 0]); Y = np.interp(k, np.linspace(0, 1, 40), prof[:, 1]); b = ss(v, .8, .84); inn = ss(v, .84, 1.0); a = u*2*np.pi+np.pi; fr = (u*n) % 1
        saw = np.where(fr < .86, fr/.86, (1-fr)/.14); r = r + (.02+.10*k)*(saw-.6)*1.0 - .05*b; Y = Y - .02*np.cos(u*2*np.pi*n)*k - .03*b*(1-inn) + 0*inn; r = np.where(v > .8, np.interp(np.clip(1-(v-.84)/.16*.45, 0, 1), np.linspace(0, 1, 40), prof[:, 0])-.10*ss(v, .8, .85), r); Y = np.where(v > .84, 1.44+.45*inn, Y); return [np.sin(a)*r, Y, np.cos(a)*r*.80]
    q, g, u, v = sheet(fn, 900, 100); fr = (u*n) % 1; c = mix(B1, B2, .55*ss(fr, .5, 0)*1.0); c = mix(c, B3, .95*ss(np.minimum(fr, 1-fr), .05, .0)); c = np.where((v > .82)[:, None], B3*.7, c); c = mix(c, B2, .5*ss(v, .25, 0)); c = c*(1+.05*noise(q, 40)[:, None])
    c = mix(c, B3, .5*ss(np.abs(v-.755), .012, .004)); save('skirt', *join((q, g[:, ::-1], c, gridlow(900, 100, np.unique((np.arange(15)[:, None]*60+np.array([0, 26, 51])).ravel()), rows(100, 0, .27, .54, .8, .85, 1), True, False, True))))

for w in want: globals()[w]()
