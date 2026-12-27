import os, sys, numpy as np; os.chdir(os.environ.get('FIG', 'geo'))
from PIL import Image
k = int(sys.argv[1]); L = lambda p: np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)/255
def over(n):
    o = L(f'bake-{n}0.png')
    for i in range(1, k): q = L(f'bake-{n}{i}.png'); m = q[..., 3:] > 0; o = np.where(m & (o[..., 3:] < .5), q, o)
    return o
c, n = over('col'), over('nrm'); N = c.shape[0]; ao = np.asarray(Image.open('bake-ao0.png').convert('RGB').filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(.9)).resize((N, N), Image.BICUBIC)).astype(np.float32)[..., :1]/255
print('covered', (c[..., 3] > 0).mean().round(3), 'ao mean', ao[c[..., 3] > 0].mean().round(3)); s = np.clip(ao*1.12, 0, 1)**.75; skin = np.clip(1-np.abs(c[..., :3]-np.array([1, .862, .76])).sum(-1, keepdims=True)*4, 0, 1); tint = 1-(1-s)*np.array([.50, .59, .61])*(1-.35*skin); rgb = c[..., :3]*tint; rgb = np.where(c[..., 3:] > 0, rgb, np.array([.35, .27, .26])); nm = np.where(n[..., 3:] > 0, n[..., :3], np.array([.5, .5, 1])); nm[..., :2] = .5+(nm[..., :2]-.5)*1.0
Image.fromarray((rgb*255).round().astype('uint8')).save('tex-col.png'); Image.fromarray((nm*255).round().astype('uint8')).save('tex-nrm.png')
