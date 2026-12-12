# -*- coding: utf-8 -*-
# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 旋钮：CTRL 光带控制点、WARM/MID/COOL 配色、HW 带宽、TAPER 收尖
# 依赖：同目录 curve_road.py（import road）；输入 work/seg_hikers.png
# 输出：subject_front.png / subject_back.png / road_*.png / contact_shadow.png / sheen.png
# 样板：curve-v2（样板根目录由环境变量 DECK_MOTION_SAMPLES 指定，缺省为当前工作目录）
# ============================================================================
"""曲线跨层 v2 素材总装：光带 / 主体前后层 / 接触投影 / 流动光斑 / 背景。
层序：后景 -> 曲线 -> 主体后层 -> 主体前层 -> 接触投影。
骑跨读法：前者后腿放后层（被光带压住），前腿+躯干放前层（压住光带）。
"""
import sys, os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from road import Road

ROOT = os.path.join(os.environ.get("DECK_MOTION_SAMPLES", os.getcwd()), "curve-v2")
WORK = os.path.join(ROOT, "work")
MEDIA = os.path.join(ROOT, "media")
os.makedirs(MEDIA, exist_ok=True)

CW, CH = 960, 540
CTRL = [(-140, 512), (140, 486), (380, 424), (620, 384), (800, 354), (1100, 300)]
WARM = (250, 138, 52)
MID = (255, 196, 118)
COOL = (58, 168, 198)
HW, TAPER = 34, 0.25

im = Image.open(os.path.join(WORK, "seg_hikers.png")).convert("RGBA")
arr = np.asarray(im).astype(np.float32)
A = arr[:, :, 3] / 255.0
ys, xs = np.nonzero(A > 0.5)
L, T, R, B = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
Ac = A[T:B, L:R]
RGB = arr[T:B, L:R, :3]
h, w = Ac.shape
xx = np.arange(L, R)[None, :].repeat(h, 0)
yy = np.arange(T, B)[:, None].repeat(w, 1)

split = np.where(yy < 300, 962, 915)
person_front = Ac * (xx < split)
person_back = Ac * (xx >= split)
leg_region = (xx >= 782) & (yy >= 418)
front_leg = person_front * leg_region
front_main = person_front * (~leg_region)

def keep_largest(mask):
    """只保留最大连通域：去掉分割残留的地面碎屑/孤立斑点。"""
    from collections import deque
    m = mask > 0.5
    H, W = m.shape
    seen = np.zeros((H, W), bool)
    best, bestn = None, 0
    for i in range(H):
        row = m[i]
        for j in range(W):
            if not row[j] or seen[i, j]:
                continue
            q = deque([(i, j)])
            seen[i, j] = True
            comp = []
            while q:
                y, x = q.popleft()
                comp.append((y, x))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < H and 0 <= nx < W and m[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if len(comp) > bestn:
                bestn, best = len(comp), comp
    out = np.zeros((H, W), np.float32)
    for y, x in best:
        out[y, x] = 1.0
    return out

person_front = person_front * keep_largest(person_front)
person_back = person_back * keep_largest(person_back)
front_leg = person_front * leg_region
front_main = person_front * (~leg_region)

def lum(rgb):
    return 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

def duotone(rgb, stops, mix, gain):
    l = np.clip(lum(rgb) / 255.0 * gain, 0, 1)
    ts = np.array([s[0] for s in stops])
    cs = np.array([s[1] for s in stops], dtype=np.float32)
    out = np.zeros_like(rgb)
    for c in range(3):
        out[:, :, c] = np.interp(l, ts, cs[:, c])
    return out * (1 - mix) + rgb * mix

WSTOPS = [(0.0, (56, 24, 12)), (0.35, (190, 96, 32)), (0.7, (250, 160, 68)), (1.0, (255, 218, 154))]
CSTOPS = [(0.0, (16, 34, 56)), (0.4, (44, 94, 130)), (0.75, (104, 168, 196)), (1.0, (198, 232, 244))]

def grade(rgb, mask, stops, mix, gain, up_color, up_amt, rim_color, rim_amt, dim=1.0):
    out = duotone(rgb, stops, mix, gain) * dim
    yn = (yy - T) / float(h)
    up = np.clip((yn - 0.42) / 0.58, 0, 1) ** 1.6
    out = out + up[:, :, None] * np.array(up_color, np.float32) * up_amt
    am = Image.fromarray((mask * 255).astype(np.uint8), "L")
    inner = np.asarray(am.filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255.0
    rim = np.clip(mask - inner, 0, 1)
    out = out + rim[:, :, None] * np.array(rim_color, np.float32) * rim_amt
    return np.clip(out, 0, 255)

front_rgb = grade(RGB, person_front, WSTOPS, 0.55, 1.10, (255, 150, 60), 0.42, (255, 198, 122), 0.55)
leg_rgb = front_rgb  # 同色彩场：前后腿同色，跨层靠光带遮挡，避免硬接缝
back_rgb = grade(RGB, person_back, CSTOPS, 0.30, 1.16, (96, 186, 220), 0.36, (172, 226, 246), 0.70)

def soft(mask):
    am = Image.fromarray((np.clip(mask, 0, 1) * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(0.6))
    return np.asarray(am).astype(np.float32) / 255.0

def grow(region, n):
    im_ = Image.fromarray((region * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(2 * n + 1))
    return np.asarray(im_).astype(np.float32) / 255.0

def layer_rgba(alpha, rgb):
    return np.dstack([rgb, np.clip(alpha, 0, 1) * 255]).astype(np.uint8)

# 内部切线用硬边（避免半透明接缝），轮廓用软边；后层向内多长 3px 垫在前层之下
a_front_soft, a_back_soft = soft(person_front), soft(person_back)
leg_soft = grow(leg_region, 3) * (person_front > 0)
back_img = Image.alpha_composite(Image.fromarray(layer_rgba(a_back_soft, back_rgb), "RGBA"),
                                 Image.fromarray(layer_rgba(a_front_soft * leg_soft, leg_rgb), "RGBA"))
back_img.save(os.path.join(MEDIA, "subject_back.png"))
Image.fromarray(layer_rgba(a_front_soft * (~leg_region), front_rgb), "RGBA").save(os.path.join(MEDIA, "subject_front.png"))
print("front meanL", round(float(lum(front_rgb)[front_main > 0.5].mean()), 1),
      "back meanL", round(float(lum(back_rgb)[person_back > 0.5].mean()), 1))

def feet(mask):
    m = mask > 0.5
    bottoms = np.array([np.nonzero(m[:, c])[0].max() if m[:, c].any() else -1 for c in range(w)])
    low = bottoms.max()
    cols = np.nonzero(bottoms > low - 26)[0]
    clusters, cur = [], [cols[0]]
    for c in cols[1:]:
        if c - cur[-1] <= 6:
            cur.append(c)
        else:
            clusters.append(cur); cur = [c]
    clusters.append(cur)
    out = []
    for cl in clusters:
        if len(cl) < 8:
            continue
        out.append((float((cl[0] + cl[-1]) / 2.0 + L), float(max(bottoms[c] for c in cl) + T),
                    float(cl[-1] - cl[0] + 1)))
    return out

road = Road(CTRL, half_width=HW, taper=TAPER, size=(CW, CH), scale=2)
road.render(warm=WARM, mid=MID, cool=COOL, sheen=False).save(os.path.join(MEDIA, "road_base.png"))

def center_y(cx):
    pts = road.pts / road.scale
    i = int(np.argmin(np.abs(pts[:, 0] - cx)))
    return float(pts[i, 1])

def hw_at(cx):
    pts = road.pts / road.scale
    t = float(np.argmin(np.abs(pts[:, 0] - cx))) / (len(pts) - 1)
    return HW * (1 - TAPER * t)

# 主体位置：前脚踩在光带上（脚底落在带中线偏下），后腿脚露出带下缘 => 穿过读法
ff = feet(front_main)
SC = 0.90
ox = 610 - (795 - L) * SC
fcx_src = ox + (ff[0][0] - L) * SC
oy = (center_y(fcx_src) + hw_at(fcx_src) * 0.45) - (ff[0][1] - T) * SC
sw, sh = int(round(w * SC)), int(round(h * SC))

def cpt(sx, sy):
    return (ox + (sx - L) * SC, oy + (sy - T) * SC)

# 背景：深蓝 INK + 左上微光 + 底部压暗
bgarr = np.zeros((CH, CW, 3), np.float32)
bgarr[:, :] = (10, 20, 34)
yy2, xx2 = np.mgrid[0:CH, 0:CW].astype(np.float32)
glow = np.exp(-(((xx2 - 170) / 540) ** 2 + ((yy2 - 40) / 400) ** 2))
bgarr += glow[:, :, None] * np.array([11, 17, 28])
bgarr *= (1 - 0.22 * (yy2 / CH))[:, :, None]
Image.fromarray(np.clip(bgarr, 0, 255).astype(np.uint8)).save(os.path.join(MEDIA, "bg_ink.png"))

# 接触投影：放在光带下缘（脚踩路前沿处），小尺寸可随主体 Morph 位移
fw = ff[0]
fcx, fcy = cpt(fw[0], fw[1])
SW, SH = 150, 40
sh_img = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
d = ImageDraw.Draw(sh_img)
rx = max(26, fw[2] * SC * 0.62)
d.ellipse([SW / 2 - rx, SH / 2 - 7, SW / 2 + rx, SH / 2 + 7], fill=(3, 7, 14, 205))
d.ellipse([SW / 2 - rx * 1.5, SH / 2 - 11, SW / 2 + rx * 1.5, SH / 2 + 11], fill=(3, 7, 14, 70))
sh_img = sh_img.filter(ImageFilter.GaussianBlur(5))
sh_img.save(os.path.join(MEDIA, "contact_shadow.png"))
shadow_y = fcy + 3
shadow_pos = [fcx - SW / 2, shadow_y - SH / 2, SW, SH]

# 流动光斑：软边径向辉光，宽度小于光带，可沿光带中心线平移
GW, GH = 250, 84
gx, gy = np.mgrid[0:GH, 0:GW].astype(np.float32)
r2 = ((gx - GW / 2) / (GW * 0.30)) ** 2 + ((gy - GH / 2) / (GH * 0.34)) ** 2
alpha = np.clip(np.exp(-r2 * 1.6), 0, 1) * 0.62
col = np.array([255, 246, 228], np.float32)
sheen_arr = np.dstack([np.ones((GH, GW, 3), np.float32) * col, alpha * 255]).astype(np.uint8)
Image.fromarray(sheen_arr, "RGBA").save(os.path.join(MEDIA, "sheen.png"))

def sheen_pos(cx):
    return [cx - GW / 2, center_y(cx) - GH / 2, GW, GH]

geom = {"ox": ox, "oy": oy, "sw": sw, "sh": sh, "SC": SC, "ctrl": CTRL,
        "front_foot": [fcx, fcy], "shadow": shadow_pos,
        "sheen": {str(x): sheen_pos(x) for x in (230, 560, 830)},
        "center_y": {str(x): center_y(x) for x in (230, 560, 830)}}
json.dump(geom, open(os.path.join(WORK, "hero_geom.json"), "w"), indent=1)
print("geom", json.dumps(geom, ensure_ascii=False))

def compose(dx=0, dy=0, sheen_x=560, out="mock_hero.png"):
    page = Image.open(os.path.join(MEDIA, "bg_ink.png")).convert("RGBA")
    back = Image.open(os.path.join(MEDIA, "subject_back.png")).resize((sw, sh), Image.LANCZOS)
    front = Image.open(os.path.join(MEDIA, "subject_front.png")).resize((sw, sh), Image.LANCZOS)
    rb = Image.open(os.path.join(MEDIA, "road_base.png"))
    page.paste(back, (int(ox + dx), int(oy + dy)), back)
    page.paste(rb, (0, 0), rb)
    sp = sheen_pos(sheen_x)
    sn = Image.open(os.path.join(MEDIA, "sheen.png"))
    page.paste(sn, (int(sp[0]), int(sp[1])), sn)
    page.paste(front, (int(ox + dx), int(oy + dy)), front)
    cs = Image.open(os.path.join(MEDIA, "contact_shadow.png"))
    page.paste(cs, (int(shadow_pos[0] + dx), int(shadow_pos[1] + dy)), cs)
    p = os.path.join(WORK, out)
    page.convert("RGB").save(p)
    print("saved", p)

compose(0, 0, 560, "mock_hero.png")
compose(-100, 15, 230, "mock_p1.png")
compose(60, -9, 830, "mock_p3.png")