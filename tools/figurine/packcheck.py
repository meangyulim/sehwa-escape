import sys, numpy as np, collections
from PIL import Image
f = sys.argv[1]; z = np.load(f'{f}/low.npz'); uv = z['uv'].reshape(-1, 3, 2); parts = z['parts']; names = z['names']; own = np.repeat(np.arange(len(parts)), parts); G = 1024; N = np.full((G, G), -1); hit = collections.Counter(); tri = collections.Counter(); who = np.full((G, G), -1)
print('uv range', uv.min(), uv.max(), 'nan', np.isnan(uv).sum())
for i, t in enumerate(uv*G):
    x0, y0 = np.clip(np.floor(t.min(0)).astype(int), 0, G-1); x1, y1 = np.clip(np.ceil(t.max(0)).astype(int), 0, G-1); d = (t[1, 0]-t[0, 0])*(t[2, 1]-t[0, 1])-(t[1, 1]-t[0, 1])*(t[2, 0]-t[0, 0])
    if abs(d) < 1e-6: continue
    X, Y = np.meshgrid(np.arange(x0, x1+1)+.5, np.arange(y0, y1+1)+.5, indexing='ij'); a = ((t[1, 0]-X)*(t[2, 1]-Y)-(t[1, 1]-Y)*(t[2, 0]-X))/d; b = ((t[2, 0]-X)*(t[0, 1]-Y)-(t[2, 1]-Y)*(t[0, 0]-X))/d; m = (a > 1e-4) & (b > 1e-4) & (1-a-b > 1e-4); S = who[x0:x1+1, y0:y1+1]; o = S[m]; o = o[o >= 0]
    if len(o): hit[(str(names[own[i]]), str(names[own[o[0]]]), bool(own[i] == own[o[0]]))] += len(o)
    S[m] = i
print(hit.most_common(12)); T = np.asarray(Image.open(f'{f}/tex-col.png').convert('RGB')); c = z['p'].reshape(-1, 3, 3).mean(1); s = (own == [i for i, n in enumerate(names) if n == ('coat' if f == 'chem' else 'shoes')][0]); s &= (c[:, 0] > .8) if f == 'chem' else True; k = uv[s]; lo, hi = k.min((0, 1)), k.max((0, 1)); print('right side lies at', lo, hi, s.sum())
