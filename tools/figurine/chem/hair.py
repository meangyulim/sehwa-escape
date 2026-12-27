import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib import *
want = sys.argv[sys.argv.index('--')+1:]
FLAT = os.environ.get('SIDE', 'flat') == 'flat'      # flat: only the fringe is puffed, the hair right beside it lies close to the head; full: the sides are puffed too
# fine hair: flat tresses, each drawn as a dozen thin strands of its own height and shade; a high round crown; a fringe that lifts off the brow and opens like two curtains
H = (rgb(0x604840), rgb(0x3d2c29), rgb(0xa8806d), rgb(0x241816)); HI = (rgb(0x2e2220), rgb(0x1f1616), rgb(0x4a3833), rgb(0x130d0d))
C, R = np.array([0, 6.98, -.08]), np.array([1.40, 1.46, 1.33]); el = math.radians(62); POLE = np.array([0, math.sin(el), math.cos(el)])
def slerp(a, b, t): w = math.acos(np.clip(a@b, -1, 1)); return (math.sin((1-t)*w)*a+math.sin(t*w)*b)/math.sin(w)
def tress(pts, w, th, H, seed, n=11, tip=.6, root=.3, rise=.3, amp=None, wl=1.7, ph0=0., sheen=None, rows_=130, seg=220, low=18, ends=5, thin=None, fine=.011, ctr=C, uvk=1):
    """a flat run of hair. n: strands across it; fine: how high the strands stand"""
    c = spline(pts, rows_); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); t = L/L[-1]; ctr = np.array(ctr, float)
    def frame(c):
        T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; o = c-np.stack([np.full(rows_, ctr[0]), np.minimum(c[:, 1], ctr[1]), np.full(rows_, ctr[2])], 1); N = o-(o*T).sum(1)[:, None]*T; N /= np.linalg.norm(N, axis=1)[:, None]; return T, N, np.cross(T, N)
    T, N, B = frame(c)
    if amp is not None: A = amp(c[:, 1]); ph = 2*np.pi*(c[:, 1]-ph0)/wl; c = c - B*(np.sin(ph)*A)[:, None] + N*(np.cos(ph)*A*.5)[:, None]; T, N, B = frame(c)
    W = w*(root+(1-root)*ss(t, 0, rise))*np.sqrt(np.clip(1-ss(t, tip, 1.0)**1.3*.995, 0, 1)); W = W if thin is None else W*np.interp(t, thin[0], thin[1]); Hh = th*(.5+.5*ss(t, 0, rise))*np.sqrt(np.clip(1-ss(t, tip+.1, 1.0)*.99, 0, 1)); W[-1] = Hh[-1] = 1e-3
    a = np.arange(seg)/seg*2*np.pi; ca, sa = np.cos(a), np.sin(a); rng = np.random.default_rng(seed+100); e = np.linspace(-1.02, 1.02, n+1); e[1:-1] += rng.uniform(-.32, .32, n-1)*2/n; hgt, shade, lit = rng.uniform(.45, 1, n), rng.uniform(0, 1, n), rng.uniform(.35, 1, n)
    sway = .06*np.sin(t[:, None]*rng.uniform(4, 9)+rng.uniform(0, 6))*np.sin(np.pi*ca[None, :]*.5+1.57); u = np.clip(ca[None, :]+sway, -1.0, 1.0); k = np.clip(np.searchsorted(e, u.ravel(), 'right')-1, 0, n-1).reshape(u.shape); l = (u-e[k])/(e[k+1]-e[k]); bump = np.sqrt(np.clip(4*l*(1-l), 0, 1))*hgt[k]; top = np.where(sa > 0, 1., 0.)[None, :]*ss(np.abs(sa), .02, .25)[None, :]
    P = c[:, None, :] + B[:, None, :]*(W[:, None]*ca[None, :])[..., None] + N[:, None, :]*(Hh[:, None]*np.where(sa > 0, np.abs(sa)**.9, -.45*np.abs(sa))[None, :] + np.minimum(fine, .35*Hh)[:, None]*bump*top)[..., None]
    i, j = np.meshgrid(np.arange(rows_-1), np.arange(seg), indexing='ij'); i, j = i.ravel(), j.ravel(); q = (j+1) % seg; a0, b0, c0, d0 = i*seg+j, i*seg+q, (i+1)*seg+q, (i+1)*seg+j; f = np.vstack([np.stack([a0, b0, c0], 1), np.stack([a0, c0, d0], 1)])
    p = P.reshape(-1, 3); H1, H2, H3, H4 = H; K, bp, tt, ed = k.ravel(), bump.ravel(), np.repeat(t, seg), np.tile(np.abs(ca), rows_); up = np.tile(sa > 0, rows_)
    col = mix(H1, H2, (.85*shade[K])); col = mix(col, H4, .80*ss(bp, .42, .05)); col = mix(col, H4, .6*ss(ed, .86, 1.)); sh = np.zeros(len(p))
    if amp is not None: sh = ss(np.sin(2*np.pi*(p[:, 1]-ph0)/wl+1.0), .2, .95)*.55*np.clip(amp(p[:, 1])/max(1e-6, float(amp(np.array([-9.]))[0])), 0, 1)
    if sheen is not None: sh = np.maximum(sh, sheen(p))
    col = mix(col, H3, sh*lit[K]*ss(bp, .2, .7)*ss(ed, 1., .6)); col = mix(col, H2, .5*ss(tt, .10, 0)); col = np.where(up[:, None], col, H4)
    ib = {3: (0, 55, 110), 4: (0, 37, 73, 110), 5: (0, 28, 55, 82, 110, 165), 6: (0, 22, 44, 66, 88, 110, 165)}[ends]; m = gridlow(rows_, seg, np.round((np.linspace(0, 1, low)**.95 if np.ndim(low) == 0 else low)*(rows_-1)), ib, False, True, False); m.update(asp=2.0, uvk=uvk); return p.astype(f4), f[:, ::-1], col, m
AMP = lambda y: .275*ss(y, 6.15, 4.9)
def sheen(q): n = (q-C)/R; return np.where(q[:, 1] > 6.6, ss(np.abs(n[:, 1]-.58-.10*n[:, 0]**2), .20, .03)*ss(np.abs(n[:, 0]), .16, .40)*.9, 0)
LOW = np.concatenate([np.linspace(0, .30, 5), np.linspace(.30, 1, 16)[1:]])
def on(x, y, o): return np.array([x, y, C[2]+(R[2]+o)*math.sqrt(max(.01, 1-(x/(R[0]+o))**2-((y-C[1])/(R[1]+o))**2))])
def curtain(ms, s):
    """from the parting up, forward and round the temple, then down with the long hair: one unbroken sweep on each side"""
    rng = np.random.default_rng(5+s)
    air = lambda q: 1. if not FLAT else float(ss(np.array(q), .95, .12))      # how much of the fringe's air a tress still has
    for q in (.06, .30):
        k = air(q); u = lambda v: v*k-.045*(1-k)-.075
        ms.append(tress([(s*.03, 8.22, .50), on(s*(.13+.30*q), 8.16, u(.06)), on(s*(.34+.55*q), 7.88, u(.15)), on(s*(.60+.50*q), 7.40, u(.17)), on(s*(.90+.24*q), 6.92, u(.10)), (s*(1.08+.10*q), 6.35, .46)], .24, .06, HI, 300+len(ms), uvk=.45, n=8, tip=.8, root=.2, rise=.3, low=9, ends=3))      # dark hair under the arch, so no daylight shows through it
    for q, w, o, end, low in ((-.02, .085, .00, 5.75, 14), (.16, .17, .01, 5.70 if FLAT else 3.62, 16 if FLAT else 20), (.38, .235, .015, 3.48, 20), (.66, .21, .01, 3.55, 20), (.94, .22, .0, 3.40, 20), (.10, .035, .05, 5.2, 13), (.52, .05, .045, 4.1, 16), (.80, .05, .04, 3.7, 16)):
        k = air(q); up = lambda v: v*k-.045*(1-k); long_ = end < 5      # k: how much of the fringe's air this one still has
        pts = [(s*(.02+.10*q), 8.29, .50), on(s*(.15+.34*q), 8.24-.05*q, up(.06)+o), on(s*(.33+.55*q), 7.93, up(.15)+o), on(s*(.57+.52*q), 7.42, up(.17)+o), on(s*(.86+.33*q-.03*(1-k)), 6.92, up(.10)+o), on(s*(1.06+.19*q-.07*(1-k)), 6.42, up(.03)+o)]
        t = 1-k; pts += [(s*(1.17+.13*q-.10*t), 5.98, .42-.10*q+o)]+([(s*(1.33+.05*q-.13*t), 5.40, .12-.12*q), (s*(1.40+.04*q-.08*t), 4.75, -.02-.10*q), (s*(1.40+.03*q-.02*t), 4.05, -.10-.08*q), (s*(1.36+.02*q), end, -.12-.06*q)] if long_ else [(s*(1.22 if FLAT else 1.30), end, .34 if FLAT else .20)])
        ms.append(tress(pts, w, .085 if w > .08 else .04, H, 200+len(ms), n=12 if w > .15 else 7 if w > .08 else 3, tip=.74 if long_ else .5, root=.12 if w > .08 else .5, rise=.30, amp=lambda y: AMP(y)*1.0, wl=1.72, ph0=5.62-(0 if s > 0 else .86)+rng.uniform(-.08, .08), sheen=sheen2, low=low, ends=5 if w > .15 else 4 if w > .08 else 3))
def sheen2(q): return .85*ss(np.abs(q[:, 1]-7.72+.25*np.abs(q[:, 0])), .26, .04)*ss(q[:, 2], .3, .7)
def hair():
    ms = []; rng = np.random.default_rng(11)
    def fall(az, end, w, th, out, cols, wave=1., t0=.004, dph=0., n=11, ends=5, low=LOW, tip=.72, sh=True, side=0.):
        under = cols is HI
        s, c = math.sin(math.radians(az)), math.cos(math.radians(az)); e = np.array([s*.995, -.06, c*.995]); e /= np.linalg.norm(e); nf = float(ss(np.array(abs(az)), 140, 70)); pf = lambda t: out+nf*(-.055*float(ss(np.array(t), .35, .8)) if FLAT else .085*math.sin(math.pi*min(1, t*.9+.1))**.8); pts = [C+R*(1+pf(t))*slerp(POLE, e, t) for t in (t0, .2, .4, .6, .8, 1.0)]; sg = 1 if s >= 0 else -1
        for y in (6.3, 5.7, 5.1, 4.5, 3.9, end):
            rx = np.interp(y, [3.2, 3.9, 4.5, 5.1, 5.7, 6.3, 7], [1.56, 1.66, 1.64, 1.54, 1.45, 1.43, 1.40])+out+nf*(np.interp(y, [4.0, 5.2, 6.3], [0, -.15, -.17]) if FLAT else np.interp(y, [4.0, 5.2, 6.3], [0, .04, .07])); rz = np.interp(y, [3.2, 3.9, 4.5, 5.1, 5.7, 6.3, 7], [1.06, 1.10, 1.10, 1.08, 1.13, 1.24, 1.32])+out
            z = c*rz-.08; lim = np.interp(y, [3.2, 5.0, 5.7, 6.3, 6.9], [-.18, -.16, .02, .42, .85]); z = min(z, lim if az < 0 or abs(az) > 60 else np.interp(y, [3.2, 5.0, 5.7, 6.3, 6.6, 6.9], [-.18, -.16, -.08, .06, .30, .80])); x = s*rx
            if abs(s) > .5: x = sg*max(abs(x), np.interp(y, [3.2, 5.0, 5.7, 6.3], [1.36, 1.24, 1.13, 1.12] if FLAT else [1.36, 1.32, 1.20, 1.16]))
            pts.append(np.array([x+side*ss(np.array(y), 5.2, 3.4), y, z]))
        ms.append(tress(pts, w, th, cols, len(ms), n=n, tip=tip, uvk=.45 if under else 1, amp=lambda y: AMP(y)*wave, wl=1.72, ph0=5.62+dph-1.72*(0. if s > 0 and abs(az) < 100 else .5 if s < 0 and abs(az) < 100 else .5*ss(np.array(az % 360), 100, 260)), root=.12, rise=.34, sheen=sheen if sh else None, low=low, ends=ends))
    for i, a in enumerate((66, 90, 114, 138, 160)):
        for s in (-1, 1): fall(s*a, 3.46+.08*(i % 2), .36, .10, -.16, HI, wave=.8, low=14, ends=4, sh=False)
    fall(180, 3.40, .38, .10, -.16, HI, wave=.7, low=14, ends=4, sh=False)
    for i, a in enumerate(np.linspace(53, 168, 11)):
        for s in (-1, 1): fall(s*(a+rng.uniform(-1.5, 1.5)), 3.30+rng.uniform(0, .30), .255, .095, rng.uniform(-.012, .012)+.06*float(ss(np.array(a), 95, 53)), H, dph=rng.uniform(-.06, .06), n=12)
    fall(180.01, 3.32, .25, .095, .005, H, n=12)
    for s in (-1, 1): curtain(ms, s)
    for i, a in enumerate(np.linspace(58, 172, 9)):      # thin loose strands on top: they hide where one tress meets the next
        for s in (-1, 1): fall(s*(a+rng.uniform(-3, 3)), 3.42+rng.uniform(0, .5), rng.uniform(.055, .095), .055, .035, H, wave=rng.uniform(.9, 1.35), dph=rng.uniform(-.22, .22), n=5, ends=3, low=np.concatenate([np.linspace(0, .34, 4), np.linspace(.34, 1, 12)[1:]]), tip=.55, side=s*rng.uniform(-.02, .10))
    lo, h = (-1.45, 5.2, -1.45), .04; P = grid(lo, (1.45, 8.6, 1.4), h); d = ell(P, C-[0, 0, .02], R*.955); d = smax(d, P[2]-(.30+(P[1]-7.24)*1.25), .10); d = smax(d, 5.45-P[1], .1); p, f = surface(d, lo, h); ms.append((p, f, np.tile(H[3], (len(p), 1)), dict(dec(420), uvk=.3))); save('hair', *join(*ms))
def fringe():
    ms = []; p0 = C+R*1.0*POLE; GAP = .06; zf = lambda X, Y: 1.08*math.sqrt(max(.02, 1-(X/1.20)**2-((Y-6.80)/1.25)**2))-.08
    def strand(x, y, w, th=.05, n=5, off=.20, curl=.10, tip=.45, ends=3, low=13, root=.6, bow=0., inn=.09, x0=None):
        """from the parting up over a cushion of air, forward past the brow, out to the side, and in again at the tip. off: how far it stands from the crown; curl: how much the end turns outwards"""
        s = 1 if x > GAP else -1; d = x-GAP; r = lambda Y, o: C[2]+(R[2]+o)*math.sqrt(max(0, 1-((Y-C[1])/(R[1]+o))**2)); pts = [(GAP*.3+d*.12 if x0 is None else x0, p0[1]+.01, p0[2]-.06)]
        for k, (Y, u, v) in enumerate(((8.27, .20, .35), (8.02, .34, .75), (7.66, .47, 1.), (7.28, .62, 1.))): pts.append((GAP+d*u+bow*(k/3), Y, r(Y, off*v)-.16*(d*u)**2-(.05 if k == 3 else 0)))
        z3 = pts[-1][2]; ym = 7.28+(y-7.28)*.62; pts += [(GAP+d*.84+bow*.6, ym, .45*z3+.55*(zf(x*.9, ym)+inn+.06)), (x+s*curl*.45, y+.09, zf(x, y+.09)+inn+.02), (x+s*curl, y, zf(x+s*curl, y)+inn)]
        ms.append(tress(pts, w, th, H, len(ms)+60, n=n, tip=tip, root=root, rise=.25, low=low, ends=ends, sheen=lambda q: .8*ss(np.abs(q[:, 1]-7.72), .26, .04), rows_=90, seg=220, fine=.008))
    # see-through in the middle, a little denser towards the temples; the ends curl out, a few cross the gap
    for x, y, w, b, o, c in ((.10, 6.86, .017, .05, .19, -.06), (.00, 6.78, .020, .06, .21, -.10), (.19, 6.80, .024, .02, .21, .06), (-.09, 6.90, .015, .03, .18, -.05), (-.15, 6.76, .026, .04, .21, .08), (.28, 6.90, .016, .02, .19, .07), (-.24, 6.86, .018, .02, .19, .08), (.36, 6.78, .032, .03, .22, .11), (-.33, 6.77, .034, .03, .22, .11), (.44, 6.88, .018, .03, .20, .10), (-.42, 6.88, .020, .02, .20, .10), (.52, 6.77, .038, .03, .22, .14), (-.50, 6.76, .038, .03, .22, .14), (.61, 6.80, .024, .03, .21, .15), (-.59, 6.80, .024, .03, .21, .15), (.69, 6.70, .046, .03, .21, .17), (-.67, 6.69, .046, .03, .21, .17), (.80, 6.62, .040, .03, .20, .17), (-.78, 6.61, .040, .03, .20, .17)):
        s = 1 if x > GAP else -1; strand(x, y, w, .030, n=3 if w < .03 else 4, bow=-s*b, off=o, curl=c, tip=.40, low=14)
    save('fringe', *join(*ms))
for w in want: globals()[w]()
