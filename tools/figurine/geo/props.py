import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib import *
want = sys.argv[sys.argv.index('--')+1:]
LAND = [[[-165,65],[-140,70],[-95,73],[-80,62],[-58,50],[-75,40],[-81,27],[-97,21],[-84,10],[-106,21],[-122,38],[-132,56]],[[-55,82],[-24,82],[-22,70],[-45,60]],[[-79,8],[-50,2],[-35,-8],[-48,-27],[-64,-44],[-70,-54],[-74,-35],[-81,-5]],[[-10,34],[10,37],[32,31],[43,11],[51,11],[39,-10],[33,-28],[19,-35],[12,-12],[8,4],[-8,5],[-17,15]],
 [[-9,42],[0,50],[10,60],[25,71],[70,73],[110,77],[170,69],[178,63],[160,57],[140,52],[131,43],[128,35],[123,39],[121,27],[108,20],[104,2],[98,11],[88,22],[78,8],[70,22],[57,25],[45,13],[35,31],[28,38],[15,40]],[[130,32],[141,36],[143,44],[136,37]],[[114,-22],[130,-12],[142,-11],[153,-27],[146,-39],[130,-32],[115,-34]],[[97,5],[106,-6],[100,0]],[[109,1],[118,5],[116,-4]],[[132,-2],[147,-6],[140,-8]]]
def inside(px, py, poly):
    q = np.array(spline(poly+poly[:3], len(poly)*8), float); r = np.zeros(px.shape, bool); e = np.full(px.shape, 1e9)
    for a, b in zip(q[:-1], q[1:]):
        with np.errstate(all='ignore'): r ^= ((a[1] > py) != (b[1] > py)) & (px < (b[0]-a[0])*(py-a[1])/(b[1]-a[1]+1e-12)+a[0])
        d = b-a; t = np.clip(((px-a[0])*d[0]+(py-a[1])*d[1])/(d@d+1e-9), 0, 1); e = np.minimum(e, np.hypot(px-a[0]-t*d[0], py-a[1]-t*d[1]))
    return np.where(r, -e, e)
O, R0 = np.array([0, 3.42, 1.42]), .60
def globe():
    ms = []; t = math.radians(-22)
    def sp(u, v): a = u*2*np.pi; e = (v-.5)*np.pi; return [np.sin(a)*np.cos(e)*R0, np.sin(e)*R0, np.cos(a)*np.cos(e)*R0]
    q, g, u, v = sheet(sp, 480, 240); lon = ((u*360+146+180) % 360)-180; lat = (v-.5)*180-0; d = np.full(len(q), 1e9)
    for k in LAND: d = np.minimum(d, inside(lon, lat, [(a, b) for a, b in k]))
    S1, S2, G1, G2, GL = rgb(0x58ace0), rgb(0x3b86c4), rgb(0xa5cf6d), rgb(0x7db257), rgb(0x5d8d45); n = noise(q, 9, 3); c = mix(S1, S2, .4+.35*n); gl = np.minimum(np.abs((lon+7.5) % 30-15), np.abs((lat+15) % 30-15)*1.0); c = mix(c, rgb(0xbfe2f5), .35*ss(gl, 1.4, .5)); c = np.where((d < 0)[:, None], mix(G1, G2, .4+.4*n), c); c = mix(c, GL, .85*ss(np.abs(d), 2.0, .8)); c = np.where((np.abs(lat) > 76)[:, None], rgb(0xf3f8fb), c)
    al = math.radians(-6); Rx = np.array([[1, 0, 0], [0, math.cos(al), -math.sin(al)], [0, math.sin(al), math.cos(al)]]); Rz = np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1]])
    ms.append((q @ Rx.T @ Rz.T + O, g, c, gridlow(480, 240, np.arange(0, 480, 16), rows(240, *np.linspace(0, 1, 16)))))
    Y1, Y2, W1, W2 = rgb(0xf4c04c), rgb(0xc98a26), rgb(0xa86a41), rgb(0x744327); lo, h = (-.95, 2.35, .75), .014; P = grid(lo, (.95, 4.3, 2.1), h)
    arc = [O + Rz @ np.array([math.sin(a)*.70*math.cos(.35), math.cos(a)*.70, math.sin(a)*.70*math.sin(.35)]) for a in np.linspace(0, math.pi, 22)]
    e, _ = chain(P, np.array(arc), lambda k: .042); d = e
    for k in (0, -1): e, _ = cap(P, arc[k], arc[k], .075, .075); d = smin(d, e, .02)
    e, _ = cap(P, (0, 2.76, 1.42), (0, 2.60, 1.42), .06, .09); d = smin(d, e, .05); p, f = surface(d, lo, h); ms.append((p, f, mix(np.tile(Y1, (len(p), 1)), Y2, .6*ss(p[:, 1], 2.85, 2.6)+.25*ss(noise(p, 6), .2, 1)), dec(620)))
    pr = spline([(0, 2.42, 0), (.38, 2.42, 0), (.44, 2.47, 0), (.42, 2.55, 0), (.30, 2.60, 0), (.14, 2.65, 0), (0, 2.66, 0)], 60); q, g, u, v = sheet(lambda u, v: [np.sin(u*2*np.pi)*np.interp(v, np.linspace(0, 1, 60), pr[:, 0]).clip(0), np.interp(v, np.linspace(0, 1, 60), pr[:, 1]), 1.42+np.cos(u*2*np.pi)*np.interp(v, np.linspace(0, 1, 60), pr[:, 0]).clip(0)], 160, 60); rr = np.hypot(q[:, 0], q[:, 2]-1.42); ms.append((q, g, mix(mix(W1, W2, .5+.4*np.sin(rr*70)*.5), W2, .6*ss(np.abs(rr-.31), .02, .005)), gridlow(160, 60, np.arange(0, 160, 8), rows(60, 0, .28, .4, .52, .7, 1))))
    save('globe', *join(*ms))
def place(p, x, z, deg): a = math.radians(deg); return (np.stack([p[:, 0]*math.cos(a)+p[:, 2]*math.sin(a)+x, p[:, 1], -p[:, 0]*math.sin(a)+p[:, 2]*math.cos(a)+z], 1)).astype(f4)
def bread():
    K1, K2, K3 = rgb(0xe2b57c), rgb(0xc08c52), rgb(0x8d5f33); ms = []
    def bag(u, v):
        a = u*2*np.pi; k = .32; cx, cz = np.cos(a), np.sin(a); e = 5; r = (np.abs(cx)**e+np.abs(cz)**e)**(-1/e); w = .52+.05*np.clip(v/.7, 0, 1); d = .33+.03*np.clip(v/.7, 0, 1); tri = np.abs((u*30) % 1-.5)*2; up = np.clip(v/.72, 0, 1); inn = np.clip((v-.76)/.24, 0, 1)
        crease = .035*np.exp(-((cz*0+np.abs(cx)-.98)/.12)**2)*np.sin(np.pi*up); s = 1-.05*ss(v, .72, .78)-.10*inn; return [cx*r*w*s*(1-crease)*(v > .012), up*1.16+tri*.085*ss(v, .5, .72)*(1-0*inn)-inn*.45, cz*r*d*s*(v > .012)]
    q, g, u, v = sheet(bag, 720, 110); c = mix(K1, K2, .35+.2*noise(q, 5)); c = mix(c, K3, .75*ss(v, .70, .73)*ss(v, .80, .77)); c = np.where((v > .78)[:, None], K3*.9, c); fx = np.abs(np.abs(q[:, 0])-.545); c = mix(c, K3, .55*ss(np.abs(np.abs(q[:, 0])-.50), .03, .005)*ss(np.abs(q[:, 2]), .2, .28)*(v < .72)); c = mix(c, K2, .6*ss(q[:, 1], .14, 0)); ms.append((q, g[:, ::-1], c, gridlow(720, 110, ribs(720, 30), rows(110, 0, .02, .35, .60, .72, .78, 1), True, False, True)))
    B1, B2, B3, B4 = rgb(0xf0ac52), rgb(0xcb7a2c), rgb(0xfbe3b0), rgb(0x9a5820)
    for a, b, r, n in (((-.26, .55, -.02), (-.40, 2.02, .02), .185, 5), ((.10, .6, -.08), (.06, 1.78, -.06), .17, 4)):
        a, b = np.array(a), np.array(b); lo, h = tuple(np.minimum(a, b)-.3), .016; P = grid(lo, tuple(np.maximum(a, b)+.3), h); d, t = cap(P, a, b, r, r); d = d+.05*(np.abs(t-.5)*2)**4; ax = (b-a)/np.linalg.norm(b-a); L = np.linalg.norm(b-a)
        s = sum((P[k]-a[k])*ax[k] for k in range(3)); sx = P[0]-a[0]-s*ax[0]; w = (s+sx*1.1)/L*n; fr = np.abs(w % 1-.5); cut = ss(fr, .17, .10)*(P[2]-a[2] > .02)*ss(np.abs(sx), r*.95, r*.6); d = d+.025*cut; p, f = surface(d, lo, h); I = tuple(np.clip(np.rint((p[:, k]-lo[k])/h).astype(int), 0, d.shape[k]-1) for k in range(3)); ed = fr[I]; c = mix(np.tile(B1, (len(p), 1)), B2, .45+.3*noise(p, 6)); c = mix(c, B3, cut[I]*.95); c = mix(c, B4, .55*ss(np.abs(ed-.145), .035, .01)*(p[:, 2]-a[2] > .02)*ss(np.abs(sx[I]), r*.98, r*.7)); ms.append((p, f, c, dec(420)))
    lo, h = (-.05, .8, -.3), .016; P = grid(lo, (.62, 1.65, .4), h); d = ell(P, (.27, 1.22, .06), (.28, .25, .26)); se = np.random.default_rng(2).normal(size=(26, 3)); se[:, 1] = np.abs(se[:, 1])+.15; se[:, 2] = np.abs(se[:, 2]); se /= np.linalg.norm(se, axis=1)[:, None]; sp = np.array([.27, 1.22, .06])+se*np.array([.28, .25, .26]); p, f = surface(d, lo, h); c = mix(np.tile(B1, (len(p), 1)), B2, ss(p[:, 1], 1.45, 1.1)*.9); dd = np.min(np.linalg.norm(p[:, None]-sp[None], axis=2), 1); ms.append((p, f, mix(c, rgb(0xfff2cf), ss(dd, .036, .022)), dec(260)))
    p, f, c, M, _ = join(*ms); p = place(p, -1.66, .62, 10)
    lo, h = (-.75, -.02, -.5), .015; P = grid(lo, (.75, .6, .55), h); d = np.full(P[0].shape, 9, f4); cr = np.zeros_like(d)
    for i in range(-3, 4): a = i*.36; r = .27-.044*abs(i); e = ell(rot(P, (math.sin(a)*.52, r*.92, math.cos(a)*.52-.45), 1, math.degrees(a)), (math.sin(a)*.52, r*.92, math.cos(a)*.52-.45), (.155-.012*abs(i), r*.95, r*1.12)); cr = np.where(np.abs(e-d) < .05, 1-np.abs(e-d)/.05, cr*(e > d-.05)); d = smin(d, e, .025)
    q, g = surface(d, lo, h); I = tuple(np.clip(np.rint((q[:, k]-lo[k])/h).astype(int), 0, d.shape[k]-1) for k in range(3)); cc = mix(np.tile(B1, (len(q), 1)), B2, .35+.35*noise(q, 7)); cc = mix(cc, B4, .75*cr[I]); cc = mix(cc, B2, .6*ss(q[:, 1], .16, 0)); P2, F2, C2, m2, _ = join((p, f, c, {}), (place(q, -.98, 1.62, 14), g, cc, dec(700))); save('bread', P2, F2, C2, M+m2[1:])
def case():
    M1, M2, M3, K = rgb(0x86d3bd), rgb(0x5cb09c), rgb(0x3c8373), rgb(0x4a4a52); lo, h = (-.75, -.02, -.45), .017; P = grid(lo, (.75, 2.2, .45), h); x, y, z = P; body = rbox(P, (0, .82, 0), (.58, .70, .29), .15)
    for s in (-1, 1): body = body + .022*ss(np.abs(np.abs(x)-.40+0*s), .028, .008)*ss(np.abs(y-.82), .56, .52)*.5
    body = body+.03*ss(np.abs(z), .022, .006); d = body; dark = np.full(d.shape, 9, f4); met = np.full(d.shape, 9, f4)
    for s in (-1, 1):
        for w in (-1, 1): e, _ = cap(P, (s*.42-.035, .085, w*.17), (s*.42+.035, .085, w*.17), .085, .085); dark = np.minimum(dark, e)
        e, _ = cap(P, (s*.20, 1.45, -.05), (s*.20, 2.02, -.05), .032, .032); met = np.minimum(met, e)
    dark = np.minimum(dark, rbox(P, (0, 2.05, -.05), (.27, .065, .06), .05)); lat = rbox(P, (.60, .84, 0), (.035, .07, .10), .025); d = np.minimum(np.minimum(np.minimum(d, dark), met), lat); p, f = surface(d, lo, h); I = tuple(np.clip(np.rint((p[:, k]-lo[k])/h).astype(int), 0, d.shape[k]-1) for k in range(3)); X, Y, Z = p.T
    c = mix(np.tile(M1, (len(p), 1)), M2, .3+.2*noise(p, 4)); c = mix(c, M3, .8*ss(np.abs(np.abs(X)-.40), .03, .010)*ss(np.abs(Y-.82), .56, .52)*(np.abs(Z) > .24)); c = mix(c, M3, .85*ss(np.abs(Z), .03, .012)); c = mix(c, M2, .6*ss(Y, .32, .12)); c = np.where((dark[I] < body[I]-.003)[:, None], K, c); c = np.where((met[I] < np.minimum(body[I], dark[I])-.003)[:, None], rgb(0xb9bec6), c)
    front = Z > .2
    def st(dd, col, edge=rgb(0xffffff)): nonlocal c; c = mix(c, edge, ss(dd, .035, .025)*front); c = mix(c, col, ss(dd, .006, -.004)*front)
    r = np.hypot(X+.20, Y-1.15); st(r-.135, rgb(0x55a9de)); lx, ly = X+.20, Y-1.15; c = mix(c, rgb(0x9ccc68), ss(np.minimum(np.hypot((lx+.04)/1.2, ly-.045)-.052, np.hypot(lx-.05, (ly+.05)/.8)-.036), .006, -.006)*front)
    a = np.arctan2(X-.12, Y-.80); rr = np.hypot(X-.12, Y-.80); k = np.abs(((a/(2*np.pi/5)+.5) % 1)-.5)*2; st(rr-(.155-.075*k), rgb(0xffcf4d), rgb(0xfff3cc))
    hx, hy = np.abs(X+.17)/.125, (Y-.50)/.125; st(((hx**2+(hy-.55*np.sqrt(hx+1e-4))**2)-1.0)*.075, rgb(0xf47a96)); save('case', *join((place(p, 1.68, .55, -12), f, c, dec(1900))))
for w in want: globals()[w]()
