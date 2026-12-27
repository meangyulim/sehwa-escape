import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib import *
# X = (px-332)/100, Y = (900-py)/100
want = sys.argv[sys.argv.index('--')+1:]
SKIN, SKIN2 = rgb(0xffd6bd), rgb(0xf2a183); GOLD, GOLD2 = rgb(0xf3c04e), rgb(0xb97f24)
COAT, COAT2, CLINE = rgb(0xfdf3e9), rgb(0xe6d3c8), rgb(0xb89a8c)
YS = [1.8, 2.1, 3.0, 3.6, 4.1, 4.6, 4.95, 5.18, 5.36, 5.6]; CW = [1.40, 1.37, 1.16, 1.02, .93, .89, .80, .66, .46, .30]; CD = [1.04, 1.02, .88, .79, .72, .69, .62, .50, .38, .28]
def col(x, y, z, o=0.):
    W, D = np.interp(y, YS, CW).astype(f4)+o, np.interp(y, YS, CD).astype(f4)+o; return (np.sqrt((x/W)**2+(z/D)**2)-1)*np.minimum(W, D)*.92
ARM = {-1: [(-.60, 4.96, -.02), (-1.02, 4.62, -.04), (-1.24, 4.32, .16), (-1.24, 4.42, .60), (-1.17, 4.58, .86)], 1: [(.60, 4.96, -.02), (1.00, 4.62, -.08), (1.17, 4.24, .04), (1.05, 4.00, .36), (.93, 3.86, .56)]}
def head():
    lo, h = (-1.45, 4.7, -1.4), .022; P = grid(lo, (1.45, 8.2, 1.35), h)
    d = smin(ell(P, (0, 6.52, .06), (1.07, .97, .96)), ell(P, (0, 7.02, -.11), (1.17, 1.18, 1.09)), .35); d = smin(d, ell(P, (0, 6.13, 1.0), (.04, .03, .035)), .07); d2, _ = cap(P, (0, 5.8, -.08), (0, 4.7, -.08), .23, .26); d = smin(d, d2, .10)
    e = ell(rot(P, (1.13, 6.24, .16), 2, -10), (1.13, 6.24, .16), (.19, .27, .15)); e = smax(e, -ell(P, (1.20, 6.27, .31), (.105, .16, .09)), .04); d = smin(d, e, .04)
    p, f = surface(d, lo, h); c = np.tile(SKIN, (len(p), 1)); c = mix(c, SKIN2, .5*ss(p[:, 1], 5.86, 5.5)*ss(p[:, 2], 1.0, .2)+.7*ss(p[:, 1], 5.58, 5.42)); c = mix(c, SKIN2, .7*ss(np.abs(p[:, 0]), 1.08, 1.16)*ss(np.hypot(p[:, 1]-6.26, p[:, 0]-1.2), .16, .06)*(p[:, 0] > 0)); c = mix(c, SKIN2, .55*ss(np.hypot(p[:, 0]/.16, (p[:, 1]-6.13)/.09), 1, .2)*(p[:, 2] > .9)*0)
    ms = [(p, f, c, dict(dec(1900), cyl=True, top=7.3), 'face.png', shine(p, (-1.10, 5.70, 1.10, 7.10), .22, .3))]
    for s in (1,): lo, h = (1.17-.12, 5.92, .20), .008; P = grid(lo, (1.17+.12, 6.16, .44), h); p, f = surface(ell(P, (1.17, 6.04, .315), (.066, .066, .066)), lo, h); ms.append((p, f, mix(np.tile(GOLD, (len(p), 1)), GOLD2, .7*ss(p[:, 1], 6.07, 6.01)), dec(90)))
    save('head', *join(*ms))
def knit():
    G1, G2, G3 = rgb(0x93a87c), rgb(0x728a60), rgb(0x4c6142); n = 44; ys = [3.86, 4.1, 4.6, 5.0, 5.2, 5.33, 5.42]; W = [.70, .74, .78, .70, .54, .36, .30]; D = [.56, .59, .60, .52, .43, .33, .29]
    def fn(u, v): Y = 3.86+1.56*v; a = u*2*np.pi+np.pi; k = np.cos(u*2*np.pi*n); r = .016*(np.sign(k)*np.abs(k)**.6-1); return [np.sin(a)*(np.interp(Y, ys, W)+r), Y, np.cos(a)*(np.interp(Y, ys, D)+r)]
    def cl(q, u, v): k = np.cos(u*2*np.pi*n); return mix(mix(mix(G1, G2, .35+.2*noise(q, 5)), G3, .75*ss(-k, .2, 1)), G3, .4*ss(v, .12, 0))
    ms = [skin(fn, 44*12, 90, ribs(44*12, 44, 1), rows(90, 0, .3, .55, .75, .86, .94, 1), cl, out=(0, 4.6, 0))]
    ms.append(lathe([(.30, 5.28), (.375, 5.29), (.385, 5.38), (.36, 5.47), (.27, 5.49), (.2, 5.44)], 28*12, 26, 28, (0, .2, .45, .7, .88, 1), lambda q, u, v: mix(mix(G1, G2, .3), G3, .7*ss(-np.cos(u*2*np.pi*28), .2, 1)), .96))
    # belt with a gold buckle, and the necklace with its bow
    K1, K2 = rgb(0x4a3a38), rgb(0x2b2022); ms.append(lathe([(.62, 3.74), (.735, 3.75), (.75, 3.84), (.735, 3.94), (.62, 3.95)], 240, 24, 30, (0, .2, .5, .8, 1), lambda q, u, v: mix(np.tile(K1, (len(q), 1)), K2, .7*ss(np.abs(np.abs(q[:, 1]-3.845)-.075), .02, .006)), .80))
    lo, h = (-.35, 3.62, .40), .010; P = grid(lo, (.35, 5.45, .86), h); x, y, z = P; o = smax(rbox(P, (0, 3.845, .60), (.175, .135, .05), .04), -rbox(P, (.0, 3.845, .60), (.115, .078, .2), .03), .012); b, _ = cap(P, (-.12, 3.845, .635), (.10, 3.845, .635), .02, .02); o = np.minimum(o, b)
    fz = lambda X, Y: np.interp(Y, ys, D)*np.sqrt(np.maximum(0, 1-(X/np.interp(Y, ys, W))**2)); chn = [np.array([X, 4.98+.38*(abs(X)/.30)**1.25, fz(X, 4.98+.38*(abs(X)/.30)**1.25)+.012]) for X in np.linspace(-.285, .285, 21)]; e, _ = chain(P, np.array(chn), lambda t: .013); o = np.minimum(o, e)
    for s in (-1, 1):
        a = np.linspace(0, 2*np.pi, 16); lp = np.array([[s*(.095-.085*math.cos(t)), 4.955+.052*math.sin(t), .550+.01*math.sin(t)] for t in a]); e, _ = chain(P, lp, lambda t: .019); o = np.minimum(o, e); e, _ = cap(P, (s*.012, 4.945, .562), (s*.052, 4.835, .575), .020, .013); o = np.minimum(o, e)
    e, _ = cap(P, (0, 4.955, .568), (0, 4.955, .568), .03, .03); o = np.minimum(o, e); p, f = surface(o, lo, h); ms.append((p, f, mix(np.tile(GOLD, (len(p), 1)), GOLD2, .55*ss(noise(p, 14), .1, 1)), dec(900))); save('knit', *join(*ms))
LAP = {-1: [(-.17, 5.50), (-.40, 5.38), (-.53, 5.15), (-.36, 5.10), (-.53, 4.99), (-.40, 4.66), (-.29, 4.18), (-.27, 5.0)], 1: [(.17, 5.50), (.40, 5.38), (.53, 5.15), (.36, 5.10), (.53, 4.99), (.40, 4.66), (.29, 4.18), (.27, 5.0)]}
def coat():
    lo, h = (-1.62, 1.95, -1.25), .0185; P = grid(lo, (1.62, 5.75, 1.25), h); x, y, z = P; flare = ss(y, 3.8, 2.2)*.045*np.sin(np.arctan2(x, z)*7+.6)+ss(y, 3.6, 2.2)*.03*np.sin(np.arctan2(x, z)*13)
    body = col(x, y, z)-flare; arm = np.full(x.shape, 9, f4); tt = np.zeros_like(arm)
    for s in (-1, 1): e, t = chain(P, spline(ARM[s], 16), lambda t: .275-.03*t); e = e-.016*np.sin(np.clip(t, 0, 1)*24+s)*ss(t, .22, .34)*ss(t, .80, .62)*ss(e, .12, .02); m = e < arm; arm = np.where(m, e, arm); tt = np.where(m, t, tt)
    d = smin(body, arm, .13); d = smax(d, y-5.42, .08); hole = body+.075; d = smax(d, -np.where(y < 5.3, hole, 9), .02); sl = arm+.05; d = smax(d, -np.where(tt > .93, sl, 9), .02)
    xo = np.interp(y, [2.0, 3.0, 4.0, 4.8, 5.15, 5.45], [.50, .37, .285, .275, .25, .17]).astype(f4); d = smax(d, -smax(np.abs(x)-xo, -z, .02), .035); hem = 2.10+.05*ss(np.abs(x), .5, 1.2)*ss(z, 0, .5); d = smax(d, hem-y, .035); shell = d
    lap = np.full(x.shape, 9, f4); front = z > .05
    for s in (-1, 1): q = poly(x, y, LAP[s]); lap = np.minimum(lap, np.where(front, q, 9))
    d = smin(d, smax(smax(col(x, y, z)-.062, -(col(x, y, z)+.02), .02), lap, .022), .008)
    ring = smax(smax(np.abs(np.sqrt((x/.45)**2+(z/.40)**2)-1)*.42-.045, np.abs(y-5.40+.18*z)-.10, .04), z-.30, .03); d = np.minimum(d, ring)
    pk, seam = np.full(x.shape, 9, f4), np.full(x.shape, 9, f4)
    for s, out in ((-1, .05), (1, .19)):      # patch pockets; the hand fills one of them
        px, py = s*.80, 3.06; q = rbox([x-px+s*.10*(y-py)*-1, y-py, z*0], (0, 0, 0), (.31, .36, 1), .09); full = out*np.clip(1-((x-px)/.42)**2, 0, 1)*ss(y, 2.65, 3.25); k = smax(smax(body-.040-full, -(body+.02), .02), np.where(front, q, 9), .02); d = np.minimum(d, k); pk = np.minimum(pk, np.where(front, q, 9)); seam = np.minimum(seam, np.where(front & (q < .02), np.abs(y-(py+.24)), 9))
    p, f = surface(d, lo, h); X, Y, Z = p.T; b, a, hl = (at(v, p, lo, h) for v in (body, arm, hole)); L = np.where(Z > .05, np.minimum(poly(X, Y, LAP[-1]), poly(X, Y, LAP[1])), 9); k, sm = 9, 9
    for s in (-1, 1): q = np.where(Z > .05, rbox([X-s*.80-s*.10*(Y-3.06), Y-3.06, Z*0], (0, 0, 0), (.31, .36, 1), .09), 9); k = np.minimum(k, q); sm = np.minimum(sm, np.where(q < .01, np.abs(Y-3.30), 9)); nz = ss(facing(p, f), .05, .4); ho = bend(d, p, lo, h); inside = (b < -.045) & (a > -.03) & (Y < 5.2) & (L > .02)
    c = mix(np.tile(COAT, (len(p), 1)), COAT2, .30+.22*noise(p, 3.2)+.35*ss(Y, 2.7, 2.1)); c = mix(c, COAT2, .8*np.clip(ho*1.6, 0, 1)); c = mix(c, CLINE, .85*ss(np.abs(L), .030, .010)*(Z > .1)*(b > -.03)*nz); c = mix(c, CLINE, .75*ss(np.abs(k), .034, .010)*(b > -.02)*nz); c = mix(c, CLINE, .5*ss(sm, .020, .006)*(b > -.02)); c = mix(c, CLINE, .35*ss(np.abs(Y-2.22), .014, .004)*(b > -.03)); c = np.where(inside[:, None], mix(COAT2, CLINE, .45+.3*ss(Y, 3, 5)), c)
    ms = [(p, f, c, dec(5200))]
    for s in (-1, 1):      # turned-back cuffs
        a = spline(ARM[s], 40); q, u = a[-6], a[-1]; u = u+(u-q)*.35; lo, h = tuple(np.minimum(q, u)-.42), .015; P = grid(lo, tuple(np.maximum(q, u)+.42), h); d = tube(P, q-(u-q)*.12, u, .312, .045); d = smax(d, -tube(P, q+(u-q)*.55, u+(u-q)*.6, .225, .03), .03); p, f = surface(d, lo, h); ax = (u-q)/np.linalg.norm(u-q); g = (p-q) @ ax; rr = np.linalg.norm(p-q-g[:, None]*ax, axis=1); c = mix(np.tile(COAT, (len(p), 1)), COAT2, .25+.2*noise(p, 6)); c = mix(c, CLINE, .6*ss(np.abs(g-np.linalg.norm(u-q)*.80), .018, .006)*(rr > .25)); c = mix(c, CLINE, .75*ss(rr, .26, .2)); ms.append((p, f, c, dec(420)))
    for px, k1, k2 in ((-.84, rgb(0x5c80b8), rgb(0x34507f)), (-.685, rgb(0xb79ade), rgb(0x8465ad))):      # pens
        zz = float(np.interp(3.3, YS, CD))*math.sqrt(max(0, 1-(px/float(np.interp(3.3, YS, CW)))**2))+.045; a, b = (px-.02, 3.15, zz), (px+.02, 3.57, zz-.03); lo, h = (px-.12, 3.05, zz-.13), .010; P = grid(lo, (px+.12, 3.68, zz+.13), h); e, _ = cap(P, a, b, .058, .058); e = np.minimum(e, rbox(P, (px+.018, 3.47, zz+.045), (.014, .09, .025), .01)); p, f = surface(e, lo, h); ms.append((p, f, mix(mix(np.tile(k1, (len(p), 1)), k2, .5*ss(p[:, 0]-px, 0, .05)), rgb(0xffffff), .55*ss(np.abs(p[:, 0]-px+.028), .012, .004)*(p[:, 2] > zz)), dec(130)))
    save('coat', *join(*ms))
FL, FR = np.array([-.92, 4.02, 1.22]), 1.0      # the flask: middle of its floor
def hands():
    ms = []; lo, h = (-1.62, 4.35, .55), .013; P = grid(lo, (-.55, 5.45, 1.62), h); N = np.array([FL[0], 0, FL[2]]); R = .165
    d, _ = cap(P, (-1.19, 4.52, .80), (-1.17, 4.80, 1.04), .165, .16); d = smin(d, ell(P, (-1.14, 4.93, 1.13), (.17, .25, .22)), .09)
    for i, (Y, a1) in enumerate([(5.11, .10), (4.985, .02), (4.86, .06), (4.745, .22)]):
        a = [np.array([N[0]+math.sin(t)*(R+k), Y+e, N[2]+math.cos(t)*(R+k)]) for t, k, e in ((-1.75, .10, .0), (-1.1, .09, .01), (-.45, .075, 0), (a1+.35, .06, -.01))]; e, _ = chain(P, spline(a, 20), lambda t: .086-.010*t); d = smin(d, e, .042)
    a = [(-1.10, 5.05, 1.02), (-1.00, 5.16, 1.00), (-.84, 5.18, 1.03), (-.76, 5.12, 1.12)]; e, _ = chain(P, spline(a, 7), lambda t: .085-.012*t); d = smin(d, e, .05); p, f = surface(d, lo, h); ms.append((p, f, mix(np.tile(SKIN, (len(p), 1)), rgb(0xc9775c), np.clip(bend(d, p, lo, h)*1.6-.10, 0, 1)*.9), dec(1500)))
    lo, h = (.45, 3.1, .2), .015; P = grid(lo, (1.25, 4.1, 1.1), h); d, _ = cap(P, (.95, 3.90, .52), (.84, 3.50, .55), .155, .14); d = smin(d, ell(P, (.81, 3.28, .53), (.18, .22, .10)), .08); p, f = surface(d, lo, h); ms.append((p, f, mix(np.tile(SKIN, (len(p), 1)), SKIN2, .6*ss(p[:, 1], 3.5, 3.36)+.4*ss(p[:, 1], 3.72, 3.85)), dec(260))); save('hands', *join(*ms))
def flask():
    G1, G2, G3, W = rgb(0xf3f1f1), rgb(0xd2d3da), rgb(0xa9a7b3), rgb(0xffffff); P1, P2, P3 = rgb(0xf889b2), rgb(0xe45c90), rgb(0xffb4cd)
    prof = [(0, 0), (.36, 0), (.45, .04), (.462, .12), (.40, .30), (.30, .54), (.205, .76), (.155, .90), (.143, 1.05), (.143, 1.20), (.20, 1.235), (.205, 1.29), (.15, 1.31), (.10, 1.27), (0, 1.26)]
    def cl(q, u, v):
        x, y, z = (q-FL).T; a = np.arctan2(x, z); c = mix(np.tile(G1, (len(q), 1)), G2, .5+.4*np.sin(a*2)); top = .585+.02*np.cos(a); liq = (y > .055) & (y < top); c = np.where(liq[:, None], mix(mix(P1, P2, .75*ss(y, .45, .08)), P2, .5*ss(np.abs(a), .7, 1.6)), c); c = mix(c, P3, .9*ss(np.abs(y-top+.035), .035, .012)*(y < top+.02)); c = mix(c, G3, .6*ss(np.abs(y-.048), .02, .006)); c = mix(c, G3, .7*ss(np.abs(y-1.225), .02, .008))
        r = np.hypot(x, z); c = mix(c, W, .85*ss(np.abs(x+.52*r), .040, .020)*(z > 0)*(y > .12)*(y < 1.0)); c = mix(c, W, .5*ss(np.abs(x-.70*r), .02, .008)*(z > 0)*(y > .5)*(y < .9))
        for k in (.21, .40): c = mix(c, W, ss(np.abs(y-k), .020, .011)*ss(np.abs(x-.02), .085, .075)*(z > 0))
        return np.where((y > 1.262)[:, None] & (r < .15)[:, None], G3, c)
    # the bubbles sit on the mouth and on one another: a real figure cannot hold them in the air
    ms = [lathe(prof, 200, 180, 26, (0, .13, .17, .20, .32, .5, .62, .7, .8, .86, .9, .94, 1), cl, 1.0, FL)]
    for x, y, z, r in ((-.01, 1.335, .0, .105), (.075, 1.475, .02, .086), (-.03, 1.560, .0, .076)):
        k = lathe([(0, -r), (r*.72, -r*.7), (r, 0), (r*.72, r*.7), (0, r)], 48, 30, 10, (0, .2, .4, .6, .8, 1), lambda q, u, v, o=FL+np.array([x, y, z]), r=r: mix(mix(np.tile(rgb(0xffa9c9), (len(q), 1)), rgb(0xe8729f), .8*ss((q[:, 1]-o[1])/r, .2, -1)), W, ss(np.linalg.norm((q-o)/r-np.array([-.36, .5, .76]), axis=1), .42, .24)), 1, FL+np.array([x, y, z])); ms.append(k)
    save('flask', *join(*ms))
FEET = {-1: -.72, 1: .46}
def pants():
    B1, B2, B3 = rgb(0x625558), rgb(0x4a3f44), rgb(0x2f272c); lo, h = (-1.35, .42, -.85), .022; P = grid(lo, (1.05, 4.0, .95), h); x, y, z = P; d = ell(P, (0, 3.45, 0), (.70, .80, .58)); leg = np.full(x.shape, 9, f4)
    for s in (-1, 1):
        X = FEET[s]; pts = spline([(s*.30, 3.3, 0), (s*.34+(X-s*.34)*.35, 2.3, .02), (s*.34+(X-s*.34)*.75, 1.3, .0), (X, .40, .0)], 14); L = 0; e = np.full(x.shape, 9, f4)
        cx = np.interp(y, pts[::-1, 1], pts[::-1, 0]).astype(f4); r = np.interp(y, [.4, 1.2, 2.2, 3.2], [.40, .355, .35, .36]).astype(f4); a = np.arctan2(x-cx, z); e = np.sqrt(((x-cx)/1.0)**2+(z/1.06)**2)-r-.030*np.exp(-(a/.16)**2)-.02*np.sin(a*5+y*3)*ss(y, 2.4, 1.2); e = smax(e, y-3.3, .3); leg = np.minimum(leg, e) if s > 0 else e
    d = smin(d, leg, .07); d = smax(d, .56-y, .03); d = smax(d, y-3.86, .03); d = smax(d, -np.where(y < .75, leg+.06, 9), .02); p, f = surface(d, lo, h); X, Y, Z = p.T; c = mix(np.tile(B1, (len(p), 1)), B2, .45+.3*noise(p, 3)); c = mix(c, B3, np.clip(bend(d, p, lo, h)*1.5, 0, 1)*.8)
    for s in (-1, 1): cx = np.interp(Y, [.4, 1.3, 2.3, 3.3], [FEET[s], s*.34+(FEET[s]-s*.34)*.75, s*.34+(FEET[s]-s*.34)*.35, s*.30]); c = mix(c, rgb(0x83757a), .7*ss(np.abs(X-cx), .035, .008)*(Z > .1)*ss(Y, 3.3, 2.9))
    c = mix(c, B3, .7*ss(np.abs(X), .018, .006)*(Y > 2.9)*(Z > .2)); c = mix(c, B3, .55*ss(np.abs(Y-.68), .016, .005)); c = np.where((at(leg, p, lo, h) < -.04)[:, None] & (Y < .75)[:, None], B3, c); save('pants', *join((p, f, c, dec(1900))))
def shoes():
    ms = []; S1, S2, S3, SO = rgb(0xfaecdc), rgb(0xdcc3ab), rgb(0xa98a74), rgb(0x9a6c4c)
    for s in (-1, 1):
        X = FEET[s]; yaw = s*14; lo, h = (X-.62, -.02, -.65), .016; G = grid(lo, (X+.62, .8, 1.15), h); P = rot(G, (X, 0, 0), 1, -yaw); x, y, z = P
        up = smin(ell(P, (X+s*.02, .20, .42), (.30, .25, .47)), ell(P, (X, .26, -.06), (.27, .32, .36)), .14); up = smax(up, .07-y, .04); hole = ell(P, (X, .68, -.06), (.205, .32, .25)); up = smax(up, -hole, .04)
        sole = ell(P, (X+s*.015, .07, .22), (.325, .5, .69)); sole = smax(smax(sole, y-.105, .03), -y, .02); band = smax(np.abs(up)-.024, np.abs(z-.40-.30*(y-.3))-.085, .02); band = smax(band, .20-y, .03); d = np.minimum(np.minimum(up, sole), band)
        kz = .40; ky = .455; bar, _ = cap(P, (X-.13, ky-.045, kz+.02), (X+.13, ky-.045, kz+.02), .022, .022); b2 = bar
        for q in (-1, 1): e, _ = cap(P, (X+q*.14, ky-.055, kz+.02), (X+q*.14, ky-.055, kz+.02), .042, .042); b2 = np.minimum(b2, e)
        d = np.minimum(d, b2); an, _ = cap(P, (X, .30, -.10), (X, .95, -.05), .155, .17); d0 = np.minimum(d, an); p, f = surface(d0, lo, h); u, so, bn, bb, a, hh = (at(v, p, lo, h) for v in (up, sole, band, b2, an, hole)); pr = rot([p[:, 0], p[:, 1], p[:, 2]], (X, 0, 0), 1, -yaw)
        c = mix(np.tile(S1, (len(p), 1)), S2, .25+.4*ss(p[:, 1], .32, .12)); c = np.where((so < u-.004)[:, None], SO, c); c = np.where((bn < u-.004)[:, None] & (so > 0.004)[:, None], mix(S1, S2, .35), c); rim = np.abs(np.hypot((pr[0]-X-s*.02)/.205, (pr[2]-.46)/.30)-1)*.24; c = mix(c, S3, .75*ss(rim, .022, .007)*(p[:, 1] > .25)*(pr[2] > .50)); c = mix(c, S3, .55*ss(np.abs(np.abs(pr[2]-.40-.30*(p[:, 1]-.3))-.085), .020, .006)*(p[:, 1] > .2)*(so > u-.004)); c = np.where((a < np.minimum(u, bn)-.002)[:, None], mix(SKIN, SKIN2, .5), c); c = np.where((bb < np.minimum(np.minimum(u, so), bn)-.002)[:, None], GOLD, c); ms.append((p, f, c, dec(800)))
    save('shoes', *join(*ms))
for w in want: globals()[w]()
