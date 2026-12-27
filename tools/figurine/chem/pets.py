import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib import *
want = sys.argv[sys.argv.index('--')+1:]
def yeti():
    O = np.array([-.42, 0, 1.36]); W1, W2, W3, B1, B2 = rgb(0xfff6ec), rgb(0xe9d8cc), rgb(0xbfa69a), rgb(0xa0bce8), rgb(0x7c9cd2); lo, h = (-.82, -.02, -.68), .0135; P = grid(lo, (.82, 1.75, .78), h); x, y, z = P
    d = ell(P, (0, .74, 0), (.56, .70, .47)); fur = np.full(x.shape, 9, f4); n = 170
    def tuft(c, s, dn):      # a lock of wool lying downward
        q = tuple(slice(max(0, int((c[i]-s*1.9-lo[i])/h)), int((c[i]+s*1.9-lo[i])/h)+2) for i in range(3)); G = [v[q] for v in P]
        if G[0].size == 0: return
        a = np.array(c); e, _ = cap(G, a+np.array([0, s*.35, 0]), a+np.array(dn)*s*.35, s*.66, s*.46); fur[q] = smin(fur[q], e, .010)
    rg = np.random.default_rng(3)
    for i in range(n):
        v = 1-2*(i+.5)/n; a = i*2.39996; k = math.sqrt(1-v*v); D = np.array([math.sin(a)*k, v, math.cos(a)*k])
        if D[2] > .55 and -.12 < v < .72 and abs(D[0]) < .62: continue
        c = np.array([0, .74, 0])+D*[.555, .695, .465]; tuft(c, .105+.02*rg.random(), np.array([D[0]*.35, -.9, D[2]*.45]))
    for a in np.linspace(0, 2*np.pi, 26, endpoint=False): c = np.array([math.sin(a)*.405, .90+math.cos(a)*.335, .385-.05*math.sin(a)**2]); tuft(c, .085, np.array([math.sin(a)*.55, math.cos(a)*.6-.3, .35]))
    d = smin(d, fur, .02); limbs = np.full(x.shape, 9, f4)
    for s in (-1, 1):
        for c, r in (((s*.44, .53, .30), (.225, .165, .21)), ((s*.31, .20, .44), (.235, .195, .27))):
            e = ell(P, c, r); limbs = np.minimum(limbs, e); m = 34
            for i in range(m): v = 1-2*(i+.5)/m; a = i*2.39996; k = math.sqrt(1-v*v); D = np.array([math.sin(a)*k, v, math.cos(a)*k]); tuft(np.array(c)+D*r*.94, .066, np.array([D[0]*.5, -.75, D[2]*.6]))
    d = smin(smin(d, limbs, .03), fur, .012); d = smax(d, .012-y, .03); face = ell(P, (0, .90, .30), (.40, .335, .205)); horn = np.full(x.shape, 9, f4)
    for s in (-1, 1): e, t = chain(P, spline([(s*.30, 1.30, .02), (s*.44, 1.42, .03), (s*.50, 1.56, .04), (s*.43, 1.68, .05)], 14), lambda t: .115*(1-t**1.7)+.018); horn = np.minimum(horn, e+.006*np.cos(t*26))
    al = np.minimum(d, horn); fp, ff = surface(face, lo, h); k = (fp[ff][:, :, 2].mean(1) > .40) & (at(al, fp, lo, h)[ff].mean(1) > -.05); used, ff = np.unique(ff[k], return_inverse=True); fp = fp[used]; ff = ff.reshape(-1, 3)
    fc = mix(np.tile(B1, (len(fp), 1)), B2, .30*ss(fp[:, 1], .95, .6)+.1); fc = mix(fc, B2, .6*ss(at(d, fp, lo, h), .05, .0)); fq = shine(fp, ((250-294)/100, (905-842)/100+.02, (340-294)/100, (905-792)/100+.02), .36, .40)
    p, f = surface(al, lo, h); a, c0 = (at(v, p, lo, h) for v in (d, horn)); b = np.full(len(p), 9.); c = mix(np.tile(W1, (len(p), 1)), W2, .30+.35*ss(p[:, 1], .55, .05)); c = mix(c, W3, np.clip(bend(al, p, lo, h)*.95-.12, 0, 1)*.8); c = np.where(((b < a-.002) & (b < c0))[:, None], mix(B1, B2, .22*ss(p[:, 1], .95, .6)+.1), c); c = np.where((c0 < np.minimum(a, b)-.002)[:, None], mix(B1, B2, .15+.5*ss(p[:, 1], 1.55, 1.32)), c)
    save('yeti', *join((p+O.astype(f4), f, c, dec(2800)), (fp+O.astype(f4), ff, fc, dict(dec(170), uvk=2.1), 'yeti.png', fq)))      # the face is its own piece: it needs a sharper picture than the wool
def hachi():
    O = np.array([.93, 0, 1.34]); W1, W2, B1, B2, B3 = rgb(0xfff4e9), rgb(0xecd2c2), rgb(0x64a9e8), rgb(0x4187cd), rgb(0x2f6bb0); lo, h = (-.80, -.02, -.66), .0135; P = grid(lo, (.86, 1.82, .66), h); x, y, z = P
    head = ell(P, (0, 1.00, 0), (.705, .575, .545)); ears = np.full(x.shape, 9, f4)
    for s in (-1, 1): e, t = chain(P, spline([(s*.38, 1.24, -.02), (s*.45, 1.47, -.02), (s*.50, 1.68, -.02)], 14), lambda t: .29*(1-t)**.72+.05); q = rot(P, (s*.44, 1.4, -.02), 2, 0); e = np.maximum(e, smax(np.abs(z+.02)-.115, e, .05)); ears = np.minimum(ears, e)
    body = ell(P, (0, .33, 0), (.335, .33, .27))
    for s in (-1, 1): e, _ = cap(P, (s*.29, .42, .06), (s*.385, .335, .13), .115, .105); body = smin(body, e, .02); body = smin(body, ell(P, (s*.165, .09, .05), (.125, .10, .155)), .03)
    body = smax(body, .008-y, .02); tail, _ = chain(P, spline([(.20, .22, -.20), (.42, .20, -.30), (.60, .30, -.28), (.66, .44, -.22)], 10), lambda t: .085+.03*t); d = smin(smin(head, ears, .035), body, .02); al = np.minimum(d, tail); p, f = surface(al, lo, h); X, Y, Z = p.T; ax = np.abs(X)
    front = np.interp(ax, [0, .06, .127, .22, .327, .45, .60, .72], [1.505, 1.45, 1.385, 1.325, 1.285, 1.262, 1.255, 1.24]); az = np.degrees(np.arctan2(ax, Z)); edge = np.where(az < 70, front, 1.24+(1.02-1.24)*ss(az, 70, 130)); hd, er, bo, tl = (at(v, p, lo, h) for v in (head, ears, body, tail)); isb = ((Y > edge) & (np.minimum(hd, er) < bo)) | (tl < np.minimum(np.minimum(hd, er), bo)-.003); isb |= (er < hd-.004) & (Y > 1.2)
    c = mix(np.tile(W1, (len(p), 1)), W2, .15+.55*ss(Y, .75, .48)*(Y > .45)+.4*ss(Y, .2, 0)); c = mix(c, W2, np.clip(bend(al, p, lo, h)*1.2, 0, 1)*.9); c = np.where(isb[:, None], mix(B1, B2, .25+.2*noise(p, 6)), c); c = mix(c, B3, .75*ss(np.abs(Y-edge), .020, .007)*(np.minimum(hd, er) < bo)*(er > hd-.02)); c = mix(c, B3, .55*np.clip(bend(al, p, lo, h)*1.2, 0, 1)*isb)
    q = shine(p, ((352-412.5)/100, (905-832)/100+.01, (472-412.5)/100, (905-790)/100+.01), .22, .27); q[:, 2] *= (hd < bo); save('hachi', *join((p+O.astype(f4), f, c, dec(2300), 'hachi.png', q)))
def daisy():
    ms = []; Wh, W2, Y1, Y2, L1, L2 = rgb(0xfffaf0), rgb(0xe3d3cb), rgb(0xf8c244), rgb(0xd48a22), rgb(0x86a05c), rgb(0x5a7541)
    for (x0, z0, r, a0, tl) in ((-1.62, 1.18, .235, .1, 28), (-1.22, 1.66, .215, .4, 34), (1.68, 1.10, .215, .2, 30)):
        lo, h = (-.42, -.03, -.42), .0125; P = grid(lo, (.42, .36, .42), h); T = rot(P, (0, .14, 0), 0, tl); pet = np.full(P[0].shape, 9, f4)
        for i in range(8): a = a0+i*math.pi/4; Q = rot(T, (0, .14, 0), 1, math.degrees(a)); pet = np.minimum(pet, ell(Q, (0, .15, r*.62), (r*.27, .035, r*.42)))
        core = ell(T, (0, .165, 0), (r*.32, .06, r*.32)); leaf = np.full(P[0].shape, 9, f4)
        for s in (-1, 1): Q = rot(P, (0, .03, 0), 1, s*62+a0*30); leaf = np.minimum(leaf, ell(Q, (0, .035, r*1.05), (r*.30, .025, r*.62)))
        st, _ = cap(P, (0, .02, 0), (0, .13, 0), .03, .03); leaf = np.minimum(leaf, st); d = np.minimum(np.minimum(pet, core), leaf); p, f = surface(d, lo, h); a, b, c0 = (at(v, p, lo, h) for v in (pet, core, leaf)); c = mix(np.tile(Wh, (len(p), 1)), W2, .8*np.clip(bend(d, p, lo, h)*1.2, 0, 1)); c = np.where((b < np.minimum(a, c0)-.001)[:, None], mix(Y1, Y2, .5*ss(p[:, 1], .19, .13)), c); c = np.where((c0 < np.minimum(a, b)-.001)[:, None], mix(L1, L2, .4+.4*noise(p, 20)), c); ms.append(((p+np.array([x0, 0, z0])).astype(f4), f, c, dec(520)))
    save('daisy', *join(*ms))
for w in want: globals()[w]()
