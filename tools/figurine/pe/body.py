import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib import *
# X = (px-312)/100, Y = (900-py)/100
want = sys.argv[sys.argv.index('--')+1:]
SKIN, SKIN2, CREASE = rgb(0xffd2ab), rgb(0xeca276), rgb(0xc67a55); K1, K2, K3 = rgb(0x5a4e52), rgb(0x40363b), rgb(0x282126); WH, WH2 = rgb(0xfffaf2), rgb(0xe0d4cf)
YS = [3.3, 3.45, 3.7, 4.1, 4.6, 5.0, 5.25, 5.45, 5.60, 5.75]; CW = [.93, .92, .87, .83, .81, .79, .72, .56, .38, .28]; CD = [.70, .70, .66, .63, .62, .60, .54, .44, .33, .26]
def col(x, y, z, o=0.): W, D = np.interp(y, YS, CW).astype(f4)+o, np.interp(y, YS, CD).astype(f4)+o; return (np.sqrt((x/W)**2+(z/D)**2)-1)*np.minimum(W, D)*.93
BALL, BR = np.array([1.12, 4.18, .60]), .48
def head():
    lo, h = (-1.45, 4.9, -1.4), .022; P = grid(lo, (1.45, 8.3, 1.35), h)
    d = smin(ell(P, (0, 6.65, .05), (.99, .90, .93)), ell(P, (0, 7.05, -.12), (1.10, 1.08, 1.06)), .35); d = smin(d, ell(P, (0, 6.42, .05), (.88, .65, .80)), .2); d = smin(d, ell(P, (0, 6.37, .97), (.045, .03, .035)), .07); d2, _ = cap(P, (0, 5.95, -.06), (0, 4.9, -.06), .27, .30); d = smin(d, d2, .08); e0 = np.full(d.shape, 9, f4)
    for s in (-1, 1): Q = rot(P, (s*1.08, 6.40, .02), 1, s*24); e = ell(Q, (s*1.10, 6.40, .02), (.20, .31, .13)); e = smax(e, -ell(Q, (s*1.13, 6.42, .15), (.115, .195, .085)), .035); e0 = np.minimum(e0, e); d = smin(d, e, .045)
    p, f = surface(d, lo, h); X, Y, Z = p.T; c = np.tile(SKIN, (len(p), 1)); c = mix(c, SKIN2, .5*ss(Y, 6.05, 5.7)*ss(Z, 1.0, .2)+.75*ss(Y, 5.80, 5.62)); er = np.hypot((np.abs(X)-1.15)/.115, (Y-6.41)/.19); c = mix(c, SKIN2, .85*ss(er, 1.1, .55)*(np.abs(X) > 1.0)*(Z > .02)); c = mix(c, CREASE, .55*np.clip(bend(d, p, lo, h)*1.1-.1, 0, 1)*(np.abs(X) > .95))
    save('head', *join((p, f, c, dict(dec(2100), cyl=True, top=7.35), 'face.png', shine(p, (-.97, 5.90, .98, 7.10), .22, .3))))
SL = {-1: [(-.56, 5.24, -.02), (-.86, 5.02, -.01), (-1.10, 4.76, .02)], 1: [(.56, 5.24, -.02), (.90, 5.04, -.05), (1.20, 4.78, -.06)]}
AX = ([3.3, 4.45, 4.62, 4.80, 5.05, 5.35, 5.60], [9, 1.02, .82, .72, .635, .575, .545])
def region(x, y, z): return np.maximum((np.abs(x)-np.interp(y, *AX))*.9, np.where(z > 0, (y-5.20-1.04*np.abs(x))*.7, y-5.50+.25*np.maximum(0, .3-np.abs(x))))
def shirt():
    B1, B2, B3 = rgb(0x2f56d8), rgb(0x2243b4), rgb(0x182f86); lo, h = (-1.62, 3.25, -.92), .0165; P = grid(lo, (1.62, 5.85, .95), h); x, y, z = P
    fold = .022*np.sin(y*8+2.2*np.sin(x*2.6+.6)+x*2)*ss(y, 4.25, 3.75)*ss(z, -.2, .3); body = col(x, y, z); arm = np.full(x.shape, 9, f4); T = np.zeros_like(arm)
    for s in (-1, 1): e, t = chain(P, spline(SL[s], 12), lambda t: .275+.045*t); e = e-.014*np.sin(t*22+x*4)*ss(t, .3, .45)*ss(t, .95, .8); ax = np.array(SL[s][2])-np.array(SL[s][1]); ax /= np.linalg.norm(ax); cut = sum((P[i]-SL[s][2][i])*ax[i] for i in range(3)); e = smax(e, cut, .035); e = smax(e, -np.where(cut > -.12, e+.055, 9), .02); arm = np.minimum(arm, e)
    tee = smin(smax(body+.02, y-5.66, .04), arm, .10); neck = smax(smax(np.abs(np.sqrt((x/.375)**2+((z+.03)/.355)**2)-1)*.36-.04, np.abs(y-5.60-.10*z*-1)-.07, .03), -9*np.ones_like(x), .01); tee = np.minimum(tee, neck); tee = smax(tee, 4.0-y, .02)
    rg = region(x, y, z).astype(f4); jer = smax(body-.035-fold, rg, .035); jer = smax(jer, 3.46-y, .035); jer = smax(jer, -np.where(y < 4.0, body+.07, 9), .02); d = np.minimum(tee, jer); p, f = surface(d, lo, h); X, Y, Z = p.T; t, j = at(tee, p, lo, h), at(jer, p, lo, h); isj = j < t; R = region(X, Y, Z); ho = bend(d, p, lo, h)
    c = mix(np.tile(K1, (len(p), 1)), K2, .45+.25*noise(p, 4)+.35*np.clip(ho, 0, 1)); c = mix(c, K3, .8*np.clip(ho*1.3-.1, 0, 1))
    for s in (-1, 1): ax = np.array(SL[s][2])-np.array(SL[s][1]); ax /= np.linalg.norm(ax); g = (p-np.array(SL[s][2])) @ ax; c = mix(c, K3, .7*ss(np.abs(g+.11), .016, .005)*(np.sign(X) == s)*(np.abs(X) > .8))
    b = mix(np.tile(B1, (len(p), 1)), B2, .30+.25*noise(p, 3)+.5*np.clip(ho*1.2, 0, 1)); b = mix(b, B3, .55*np.clip(-np.sin(Y*8+2.2*np.sin(X*2.6+.6)+X*2)-.45, 0, 1)*ss(Y, 4.2, 3.8)*(Z > 0)); a = np.degrees(np.arctan2(np.abs(X)/np.interp(Y, YS, CW), Z/np.interp(Y, YS, CD))); st = np.abs(a-66)
    b = mix(b, WH, ss(st, 6.2, 5.2)*(Y < 4.66)); b = mix(b, B3, .8*ss(np.abs(st-6.3), 1.1, .3)*(Y < 4.6)); b = mix(b, WH, ss(R, -.108, -.096)); b = mix(b, B3, .7*ss(np.abs(R+.112), .014, .004)); b = mix(b, WH2, .45*ss(R, -.03, 0)); b = mix(b, B3, .45*ss(np.abs(Y-3.56), .014, .004)); c = mix(c, b, ss(t-j, -.012, .012)); c = np.where(((Y < 4.0) & (at(body, p, lo, h) < -.04))[:, None], K3, c)
    q = shine(p, (-.585, 4.02, .615, 5.17), .2, .25); q[:, 2] *= isj*ss(facing(p, f), .1, .3); save('shirt', *join((p, f, c, dec(4200), 'shirt.png', q)))
def arms():
    ms = []; lo, h = (-2.05, 4.15, -.35), .0145; P = grid(lo, (-.85, 6.15, 1.05), h); d, _ = chain(P, spline([(-1.02, 4.84, .02), (-1.30, 4.58, .06), (-1.49, 4.60, .26), (-1.56, 4.90, .50), (-1.60, 5.16, .60)], 44), lambda t: .205-.015*t-.03*ss(t, .7, 1)); d = smin(d, ell(P, (-1.62, 5.36, .63), (.235, .245, .165)), .10)
    for a in ([(-1.72, 5.46, .63), (-1.80, 5.72, .64), (-1.87, 6.00, .63)], [(-1.53, 5.48, .63), (-1.49, 5.74, .64), (-1.44, 6.01, .63)]): e, _ = chain(P, spline(a, 10), lambda t: .092-.010*t); d = smin(d, e, .035)
    for a in ([(-1.77, 5.42, .72), (-1.79, 5.45, .82), (-1.75, 5.36, .87)], [(-1.66, 5.35, .76), (-1.68, 5.38, .84), (-1.65, 5.29, .87)]): e, _ = chain(P, spline(a, 8), lambda t: .080); d = smin(d, e, .022)
    e, _ = chain(P, spline([(-1.43, 5.30, .68), (-1.45, 5.40, .80), (-1.57, 5.43, .86)], 8), lambda t: .085-.012*t); d = smin(d, e, .022); p, f = surface(d, lo, h); c = mix(np.tile(SKIN, (len(p), 1)), SKIN2, .6*ss(p[:, 1], 4.62, 4.42)); ms.append((p, f, mix(c, CREASE, np.clip(bend(d, p, lo, h)*1.6-.14, 0, 1)*.85), dec(1700)))
    lo, h = (.75, 3.35, -.40), .0145; P = grid(lo, (2.05, 5.0, 1.35), h); d, _ = chain(P, spline([(1.10, 4.86, -.05), (1.42, 4.60, -.08), (1.70, 4.28, -.02), (1.76, 3.96, .24), (1.62, 3.74, .52)], 44), lambda t: .205-.015*t-.025*ss(t, .7, 1)); D = lambda az, ev, k=1.: BALL+np.array([math.sin(az)*math.cos(ev), math.sin(ev), math.cos(az)*math.cos(ev)])*(BR+.075)*k
    d = smin(d, ell(P, D(1.05, -.72, 1.02), (.21, .16, .22)), .12); d = smin(d, ell(P, D(.75, -.80, 1.03), (.2, .13, .2)), .08)
    for ev, a1 in ((-.42, .16), (-.68, .02), (-.94, -.12), (-1.18, -.25)): e, _ = chain(P, spline([D(.95, ev*.9-.08, 1.02), D(.62, ev, 1.03), D((.62+a1)/2, ev, 1.02), D(a1, ev, 1.0)], 14), lambda t: .098-.012*t); d = smin(d, e, .024)
    e, _ = chain(P, spline([D(1.25, -.50, 1.05), D(1.02, -.18, 1.04), D(.78, -.02, 1.0)], 10), lambda t: .098-.012*t); d = smin(d, e, .045); d = np.maximum(d, -(np.sqrt(sum((P[i]-BALL[i])**2 for i in range(3)))-BR+.02)); p, f = surface(d, lo, h); c = mix(np.tile(SKIN, (len(p), 1)), SKIN2, .5*ss(p[:, 1], 3.8, 3.5)); ms.append((p, f, mix(c, CREASE, np.clip(bend(d, p, lo, h)*1.6-.14, 0, 1)*.85), dec(1500))); save('arms', *join(*ms))
def ball():
    R1, R2, C1, C2, LN = rgb(0xd9533f), rgb(0xb53a2d), rgb(0xffe7c4), rgb(0xe9c394), rgb(0x54271f); ax = np.array([.60, .10, .79]); ax /= np.linalg.norm(ax); u0 = np.cross([0, 1, 0], ax); u0 /= np.linalg.norm(u0); v0 = np.cross(ax, u0); n = 8
    def ang(q): return (np.arctan2(q @ v0, q @ u0)/(2*np.pi)*n+.30) % n
    def seam(q): a = ang(q); s = np.abs(a-np.round(a))*2*np.pi/n*np.sqrt(np.maximum(0, 1-(q @ ax)**2)); return np.minimum(s, np.abs(q @ ax)*1.0)
    def fn(u, v): a = u*2*np.pi; e = (v-.5)*np.pi; q = np.stack([np.sin(a)*np.cos(e), np.sin(e), np.cos(a)*np.cos(e)], -1); r = BR-.016*ss(seam(q), .035, .008); return [q[..., i]*r+BALL[i] for i in range(3)]
    def cl(p, u, v): q = (p-BALL)/np.linalg.norm(p-BALL, axis=1)[:, None]; red = (np.floor(ang(q)).astype(int) % 2 == 0) ^ (q @ ax < 0); c = np.where(red[:, None], mix(R1, R2, .4+.3*noise(p, 12)), mix(C1, C2, .35+.3*noise(p, 12))); return mix(c, LN, .95*ss(seam(q), .034, .018))
    save('ball', *join(skin(fn, 480, 240, np.arange(0, 480, 20), rows(240, *np.linspace(0, 1, 15)), cl, out=BALL)))
def shorts():
    S1, S2 = rgb(0x9cc4f3), rgb(0x6c9ad6); lo, h = (-1.15, 2.3, -.80), .0175; P = grid(lo, (1.15, 3.75, .82), h); x, y, z = P; hip = ell(P, (0, 3.42, 0), (.86, .75, .65)); leg = np.full(x.shape, 9, f4); ax = np.abs(x)
    a = np.arctan2(ax-.47, z); r = np.interp(y, [2.4, 3.4], [1.0, .84]).astype(f4); e = (np.sqrt(((ax-.47)/(.52*r))**2+(z/(.62*r))**2)-1)*.52*r-.018*np.sin(a*5+y*4)*ss(y, 3.3, 2.6); leg = smax(e, y-3.4, .25); leg = smax(leg, .035-ax, .04); d = smin(hip, leg, .10); d = smax(d, 2.44-y, .03); d = smax(d, y-3.62, .03); d = smax(d, -np.where(y < 2.75, e+.065, 9), .02); p, f = surface(d, lo, h); X, Y, Z = p.T; A = np.degrees(np.arctan2(np.abs(X)-.47, Z)); inn = at(e, p, lo, h) < -.04
    c = mix(np.tile(K1, (len(p), 1)), K2, .45+.3*noise(p, 3)); c = mix(c, K3, .85*np.clip(bend(d, p, lo, h)*1.3-.05, 0, 1)); st = np.abs(A-54)-13; c = np.where((st < 0)[:, None], mix(S1, S2, .3+.2*noise(p, 5)), c); c = mix(c, K3, .8*ss(np.abs(st), 1.8, .6)); c = mix(c, K3, .6*ss(np.abs(Y-2.56), .015, .005)); c = mix(c, K3, .65*ss(np.abs(X), .018, .006)*(Y > 2.95)*(Z > 0)); c = np.where((inn & (Y < 2.8))[:, None], K3, c); save('shorts', *join((p, f, c, dec(1700))))
def legs():
    ms = []
    for s in (-1, 1):
        lo, h = (s*.60-.42, .55, -.42), .0165; P = grid(lo, (s*.60+.42, 2.85, .42), h); pts = spline([(s*.48, 2.9, 0), (s*.52, 2.3, .02), (s*.57, 1.80, .03), (s*.60, 1.45, -.02), (s*.62, 1.05, -.02), (s*.62, .55, 0)], 48); rad = lambda t: float(np.interp(t, [0, .25, .42, .60, .80, 1], [.31, .285, .255, .275, .20, .185])); d, _ = chain(P, pts, rad)
        if s < 0: d = d-.022*ss(P[1], 1.20, 1.23)
        p, f = surface(d, lo, h); Y = p[:, 1]; c = mix(np.tile(SKIN, (len(p), 1)), SKIN2, .6*ss(Y, 2.2, 2.5)+.35*ss(Y, 1.15, 1.0)+.22*ss(np.hypot(p[:, 0]-s*.56, Y-1.86), .16, .05)*(p[:, 2] > 0))
        if s < 0: k = mix(np.tile(K1, (len(p), 1)), K2, .5+.25*noise(p, 4)); k = mix(k, K3, .7*ss(np.abs(Y-1.30), .016, .005)); c = np.where((Y > 1.215)[:, None], k, c)
        ms.append((p, f, c, dec(520))); X = s*.62
        ms.append(lathe([(.215, .50), (.222, .70), (.225, .92), (.24, 1.0), (.222, 1.035), (.17, 1.02)], 20*12, 40, 20, (0, .3, .6, .75, .87, .95, 1), lambda q, u, v: mix(WH, WH2, .7*ss(-np.cos(u*2*np.pi*20), .2, 1)+.3*ss(np.abs(q[:, 1]-.93), .02, .006)), 1.0, (X, 0, -.01)))
    save('legs', *join(*ms))
def shoes():      # the toes point a little outward, as in the drawing
    ms = []; G1, G2, RED, RED2 = rgb(0xb6abaa), rgb(0x8f8484), rgb(0xd8483f), rgb(0xa92f2c)
    for s in (-1, 1):
        X = s*.72; yaw = -s*18; lo, h = (X-.75, -.02, -.70), .0145; G = grid(lo, (X+.75, 1.02, 1.20), h); Q = rot(G, (X, 0, 0), 1, -yaw); x, y, z = Q[0]-X, Q[1], Q[2]; L = [x, y, z]
        up = smin(ell(L, (s*.02, .27, .47), (.345, .285, .44)), ell(L, (0, .42, -.06), (.295, .43, .37)), .20); up = smin(up, ell(L, (0, .52, .16), (.21, .30, .26)), .12); up = smax(up, .14-y, .03); hole = ell(L, (0, 1.02, -.10), (.215, .42, .255)); up = smax(up, -hole, .035)
        out = (np.sqrt((x/(.355+.025*np.cos(z*3.2)))**2+((z-.20)/.71)**2)-1)*.36; wav = .235+.05*ss(z, -.1, -.42)+.02*ss(z, .4, .8); sole = smax(smax(out, y-wav, .045), -y, .025); sole = sole+.012*ss(np.abs(y-.115-.028*np.cos(z*5.5+.4)), .022, .006)
        ton = rbox(rot(L, (0, .74, .20), 0, 32), (0, .74, .20), (.145, .20, .05), .045); d = np.minimum(np.minimum(up, sole), ton); lac = np.full(d.shape, 9, f4)
        for i in range(4):
            zz, yy = .27+i*.095, .695-i*.062
            for a, b in (((-.155, yy-.035, zz), (.155, yy-.035, zz)),): e, _ = chain(L, spline([a, (0, yy+.028, zz+.02), b], 8), lambda t: .031); lac = np.minimum(lac, e)
        for q in (-1, 1): e, _ = chain(L, spline([(0, .735, .30), (q*.13, .79, .33), (q*.205, .70, .36), (q*.11, .685, .345), (0, .73, .305)], 14), lambda t: .027); lac = np.minimum(lac, e); e, _ = chain(L, spline([(0, .73, .31), (q*.10, .62, .43), (q*.17, .53, .50)], 8), lambda t: .024); lac = np.minimum(lac, e)
        d = np.minimum(d, lac); p, f = surface(d, lo, h); q = np.stack(rot([p[:, 0], p[:, 1], p[:, 2]], (X, 0, 0), 1, -yaw), 1)-[X, 0, 0]; xx, yy, zz = q.T; u, so, tg, lc = (at(v, p, lo, h) for v in (up, sole, ton, lac)); isS = so < np.minimum(np.minimum(u, tg), lc); isL = (lc < np.minimum(np.minimum(u, so), tg)-.001); isT = (tg < np.minimum(np.minimum(u, so), lc)-.001); isU = ~(isS | isL | isT)
        c = mix(np.tile(WH, (len(p), 1)), WH2, .25+.2*noise(p, 6)); lineF = lambda e, w=.016: ss(np.abs(e), w, w*.35)
        side = poly(zz, yy, [(-.36, .60), (.10, .66), (.30, .42), (.36, .24), (-.40, .24)]); toe = np.hypot(xx/.30, (zz-.80)/.40)-1; c = mix(c, G1, .85*lineF(side)*isU); c = mix(c, G1, .8*lineF(toe*.33)*isU*(zz > .3)*(yy > .2)); logo = poly(zz, yy, [(-.12, .36), (.10, .40), (.16, .50), (.02, .50), (.0, .46), (-.10, .46)]); c = mix(c, mix(WH2, G1, .35), .9*ss(logo, .008, -.008)*isU*(np.abs(xx) > .15)); c = mix(c, G2, .75*np.clip(bend(d, p, lo, h)*1.1-.1, 0, 1)); c = np.where(isL[:, None], mix(WH, WH2, .1), c); c = mix(c, WH2, .5*isT)
        cut = .115+.028*np.cos(zz*5.5+.4); c = np.where((isS & (yy < cut))[:, None], mix(RED, RED2, .5*ss(yy, .09, .0)), c); c = mix(c, G1, .6*lineF(yy-cut, .012)*isS); c = np.where((at(hole, p, lo, h) < .02)[:, None] & isU[:, None], mix(WH2, G1, .5), c); ms.append((p, f, c, dec(1750)))
    save('shoes', *join(*ms))
H = (rgb(0x46362f), rgb(0x2d2220), rgb(0xa87c62), rgb(0x1c1412)); C, R = np.array([0, 7.10, -.10]), np.array([1.17, 1.22, 1.165])
def hair():
    """a two-block cut with a short parting: the hair rises on both sides of it, bows out and comes down close; hardly wider than the ears, left and right alike"""
    ms = []; rg = np.random.default_rng(5); unit = lambda *v: np.array(v, float)/np.linalg.norm(v)
    def slerp(a, b, t): w = math.acos(np.clip(a@b, -1, 1)); return (math.sin((1-t)*w)*a+math.sin(t*w)*b)/math.sin(w)
    def full(q, n=2.4): return q if q[1] <= 0 else q/(math.hypot(q[0], q[2])**n+q[1]**n)**(1/n)      # the crown a little squarer than a ball
    def back(q): return .115*float(ss(np.array(-q[2]), .28, .88))*math.exp(-((q[1]-.22)/.50)**2)      # a little fullness behind, none at the nape
    sheen = lambda q: ss(np.abs((q[:, 1]-C[1])/R[1]-.68-.09*np.sin(np.abs(q[:, 0])*6+.6)), .14, .03)*ss(q[:, 2], -.9, .2)*.7
    NY = lambda az: float(np.interp(abs(az), [0, 38, 48, 58, 68, 78, 90, 100, 111, 125, 140, 158, 180], [-.150, -.165, -.24, -.45, -.62, -.44, -.36, -.43, -.66, -.80, -.87, -.90, -.91]))
    def fall(az, ny, zr, w, th, out, bow=0., curl=0., tuck=.05, tip=.45, dip=.05, root=.4, low=13, seed=0):
        """az, ny: where it ends; zr: where on the parting it starts (front +, crown -); bow: how far it swings out on the way; curl: the turn of its end"""
        a = math.radians(az); k = math.sqrt(max(0, 1-ny*ny)); sg = np.sign(az) or 1; top = unit(-.035*sg if az % 180 else 0, 1, zr); m = unit(math.sin(a), .30, math.cos(a)); pts = []; e = np.array([math.sin(a)*k, ny, math.cos(a)*k])
        for t in (.004, .12, .26, .42, .58, .72, .84, .93, 1.0):
            if ny > .25 or abs(az) < 50: q = slerp(top, e, t)
            elif t < .55: q = slerp(top, m, t/.55)
            else: y = .2873+(ny-.2873)*(t-.55)/.45; w_ = math.sqrt(1-(y*(1 if y > 0 else float(np.interp(abs(az), [100, 150], [.70, 1.]))))**2); q = np.array([math.sin(a)*w_, y, math.cos(a)*w_])
            tw = bow*math.sin(math.pi*min(1, t*1.05))+curl*float(ss(np.array(t), .45, 1.)); q = np.array([q[0]*math.cos(tw)+q[2]*math.sin(tw), q[1], -q[0]*math.sin(tw)+q[2]*math.cos(tw)])
            pts.append(C+R*full(q)*(1+back(q)+out*math.sin(math.pi*min(1, t*1.1+.12))**.7-tuck*float(ss(np.array(t), .7, 1.))-dip*(1-float(ss(np.array(t), 0, .2)))))
        ms.append(lock(pts, w, th, C, H, seed=seed, tip=tip, root=root, rise=.35, rows_=90, low=low, sheen=sheen, thin=((0, .55, 1), (1, 1, .6))))
    def both(i, az, ny, zr, w, th, out, bow=0., curl=0., **o):
        for s in ((1,) if az % 180 == 0 else (-1, 1)): fall(s*az, ny, zr, w, th, out, bow*s, curl*s, seed=i, **o)
    for i, az in enumerate(np.arange(0, 181, 20.)): both(i, az, NY(az)+(.02 if az > 45 else .055), -.1, .30, .10, -.035, tuck=.03, tip=.75, dip=0, root=.12)      # under layer
    for i, (az, d, zr, bow, cu) in enumerate(((0, .015, .56, .10, -.17), (7, .0, .53, .10, .13), (17, .035, .48, .16, .14), (28, .0, .40, .26, .05), (39, .03, .32, .28, -.10), (49, .0, .24, .20, -.12))): both(20+i, az, NY(az)-d, zr, .20, .11, .022+.014*(i % 2), bow, cu, tip=.5)      # the fringe
    for i, (az, zr, bow, cu) in enumerate(((59, .18, .18, -.10), (70, .12, .14, -.12), (82, .06, .12, -.08), (97, -.02, .10, -.12), (112, -.10, -.14, .12), (128, -.16, -.20, .16), (145, -.22, -.24, .17), (163, -.26, -.22, .16), (180, -.28, .06, -.08))): both(40+i, az, NY(az)-rg.uniform(0, .04), zr, .245, .118, .008+.014*(i % 2), bow, cu, tip=.5)      # the sides and the back
    for i, (az, ny, zr, bow, cu) in enumerate(((14, .24, .50, .34, .10), (36, .13, .37, .42, -.14), (61, .02, .20, .26, -.14), (88, .06, .04, .20, -.14), (115, .0, -.12, -.22, .18), (140, -.10, -.22, -.30, .22), (165, -.16, -.26, -.30, .20))): both(60+i, az, ny, zr, .25, .125, .060, bow, cu, tuck=.03, tip=.42)      # a shorter layer over it
    for i, (az, ny, zr, bow, cu) in enumerate(((30, .54, .45, .30, -.10), (58, .48, .26, .32, -.14), (90, .42, .05, .22, -.12), (124, .38, -.13, -.26, .18), (155, .32, -.24, -.32, .20))): both(80+i, az, ny, zr, .225, .11, .085, bow, cu, tuck=.018, tip=.42, low=11)
    lo, h = (-1.45, 5.6, -1.5), .035; P = grid(lo, (1.45, 8.7, 1.4), h); d = ell(P, (0, 7.08, -.11), (1.135, 1.12, 1.095)); u = [(P[i]-C[i])/R[i] for i in range(3)]; rho = (np.hypot(u[0], u[2])**2.4+np.maximum(u[1], 0)**2.4)**(1/2.4); d = smin(d, smax(smax((rho-.99)*1.17, np.abs(P[0])-.13, .08), np.abs(P[2]+.06)-.50, .1), .05); d = smax(d, P[2]-(.10+(P[1]-6.72)*1.45), .12); d = smax(d, 6.12-P[1]+.25*np.clip(P[2]+.55, 0, 1), .08); p, f = surface(d, lo, h); ms.append((p, f, mix(np.tile(H[3], (len(p), 1)), H[1], ss(p[:, 1], 8.0, 8.2)), dict(dec(420), uvk=.3))); save('hair', *join(*ms))
for w in want: globals()[w]()
