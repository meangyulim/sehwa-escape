# painted features lifted from our own finished illustrations: features only, on nothing. big.png = card x3
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ss = lambda x, a, b: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
def cut(big, box, k, base, near, solid=(), strokes=(), blush=(), lo=60, hi=130, turn=0, feather=2, out='x.png', tint=None):
    """box: card px; k: picture px per card px; near: outlines (card px) where anything unlike the base is kept; solid: outlines kept whole"""
    x0, y0, x1, y1 = box; W, H = round((x1-x0)*k), round((y1-y0)*k); im = np.asarray(Image.open(big).convert('RGB').crop([round(v*3) for v in box]).resize((W, H), Image.LANCZOS)).astype(float)
    def mask(ps):
        m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m); [d.polygon([((x-x0)*k, (y-y0)*k) for x, y in p], fill=255) for p in ps]; return np.asarray(m.filter(ImageFilter.GaussianBlur(feather))).astype(float)/255
    A = ss(np.abs(im-np.array(base, float)).sum(-1), lo, hi)*mask(near); A = np.maximum(A, mask(solid)); col = im.copy()
    if tint is not None: col = np.tile(np.array(tint, float), (H, W, 1))
    under = np.zeros((H, W, 4))
    for (cx, cy, rx, ry, c, a) in blush: yy, xx = np.mgrid[0:H, 0:W]; g = a*np.exp(-(((xx/k+x0-cx)/rx)**2+((yy/k+y0-cy)/ry)**2)); under[..., :3] = np.where(g[..., None] > under[..., 3:], np.array(c, float), under[..., :3]); under[..., 3] = np.maximum(under[..., 3], g)
    for (pts, w0, c, a) in strokes:      # a soft painted stroke, thick in the middle
        m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m); p = np.array(pts, float); t = np.linspace(0, 1, 120); q = np.stack([(1-t)**2*p[0, i]+2*t*(1-t)*p[1, i]+t*t*p[2, i] for i in (0, 1)], 1)
        for (x, y), s in zip(q, t): r = w0*k/2*(.35+.65*np.sin(np.pi*min(1, s*.8+.2))**.8); d.ellipse([(x-x0)*k-r, (y-y0)*k-r, (x-x0)*k+r, (y-y0)*k+r], fill=255)
        g = np.asarray(m.filter(ImageFilter.GaussianBlur(k*.35))).astype(float)/255*a; under[..., :3] = np.where(g[..., None] > .02, np.array(c, float), under[..., :3]); under[..., 3] = np.maximum(under[..., 3], g)
    a = np.maximum(A+under[..., 3]*(1-A), 1e-4); rgb = (col*A[..., None]+under[..., :3]*(under[..., 3]*(1-A))[..., None])/a[..., None]; o = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1)*255]).astype('uint8'), 'RGBA')
    if turn: o = o.rotate(turn, Image.BICUBIC)
    o.save(out); t = Image.new('RGBA', o.size, tuple(base)+(255,)); t.alpha_composite(o); t.convert('RGB').save(out[:-4]+'-test.png'); print(out, o.size)
z = lambda ox, oy, pts: [(ox+x/3, oy+y/3) for x, y in pts]
SK = (253, 222, 200)
# chemistry: eyes with lashes, nose, mouth; brows and cheeks painted again, since hair crosses them
c = lambda p: z(190, 40, p)
cut('chem/big.png', (222, 190, 442, 330), 5, SK,
    [c([(126, 661), (160, 650), (180, 631), (206, 614), (245, 605), (275, 604), (305, 615), (346, 662), (336, 700), (290, 716), (220, 712), (160, 700), (130, 684)]), c([(478, 676), (492, 636), (518, 610), (556, 592), (592, 589), (622, 596), (646, 607), (666, 615), (695, 627), (690, 642), (655, 672), (620, 696), (555, 706), (498, 698)]), c([(406, 726), (436, 726), (436, 757), (406, 757)]), c([(362, 772), (496, 768), (500, 800), (440, 824), (380, 812)])],
    solid=[c([(172, 676), (200, 640), (230, 622), (290, 622), (325, 645), (332, 690), (285, 703), (225, 701), (190, 692)]), c([(492, 684), (500, 645), (530, 612), (590, 605), (625, 618), (655, 642), (620, 682), (560, 692)])],
    strokes=[(c([(170, 551), (235, 512), (325, 533)]), 7, (134, 104, 94), .8), (c([(478, 529), (540, 490), (655, 522)]), 7, (134, 104, 94), .8), (c([(196, 607), (255, 588), (322, 616)]), 1.4, (222, 158, 132), .7), (c([(496, 603), (560, 574), (640, 588)]), 1.4, (222, 158, 132), .7)],
    blush=[(268, 293, 21, 14, (250, 138, 134), .72), (398, 285, 21, 14, (250, 138, 134), .72)], turn=-2.9, out='chem/face.png')
y = lambda p: z(180, 640, p)
cut('chem/big.png', (250, 792, 340, 842), 5, (160, 188, 232), [y([(226, 496), (250, 478), (436, 470), (452, 505), (456, 545), (400, 580), (290, 584), (222, 552), (222, 515)])], lo=45, hi=110, out='chem/yeti.png')
cut('chem/big.png', (352, 790, 472, 832), 5, (253, 236, 222), [y([(522, 470), (860, 470), (860, 560), (740, 556), (640, 556), (522, 560)])], lo=36, hi=90, out='chem/hachi.png')
# PE
p = lambda q: z(155, 30, q)
cut('pe/big.png', (215, 190, 410, 310), 5, (252, 214, 172),
    [p([(220, 575), (300, 560), (360, 562), (402, 592), (398, 668), (290, 672), (228, 640)]), p([(545, 592), (590, 562), (650, 560), (722, 590), (716, 640), (650, 672), (555, 668)]), p([(446, 684), (496, 684), (496, 714), (446, 714)]), p([(396, 740), (554, 740), (552, 800), (474, 808), (398, 800)]), p([(238, 684), (326, 684), (326, 728), (238, 728)]), p([(610, 684), (700, 684), (700, 728), (610, 728)])],
    solid=[p([(246, 622), (300, 588), (375, 590), (386, 610), (384, 655), (300, 657), (262, 645)]), p([(560, 612), (570, 590), (640, 588), (698, 622), (682, 645), (640, 657), (562, 655)])],
    strokes=[(p([(232, 535), (290, 498), (372, 524)]), 9, (58, 42, 38), .95), (p([(568, 524), (650, 498), (708, 535)]), 9, (58, 42, 38), .95)], blush=[(250, 262, 18, 12, (246, 140, 110), .25), (373, 262, 18, 12, (246, 140, 110), .25)], out='pe/face.png')
s = lambda q: z(130, 280, q)
cut('pe/big.png', (262, 385, 382, 500), 6, (40, 70, 190), [s([(420, 330), (735, 330), (735, 475), (670, 475), (670, 650), (480, 650), (480, 475), (420, 475)])], lo=250, hi=360, tint=(252, 246, 236), feather=1, out='pe/shirt.png')
ims = [Image.open(f) for f in ('chem/face-test.png', 'pe/face-test.png', 'chem/yeti-test.png', 'chem/hachi-test.png', 'pe/shirt-test.png')]; S = Image.new('RGB', (2080, 1300), 'white'); x = [(0, 0), (1105, 0), (0, 710), (460, 710), (1105, 610)]; [S.paste(i, p) for i, p in zip(ims, x)]; S.thumbnail((1600, 1600)); S.save('lift.png')
