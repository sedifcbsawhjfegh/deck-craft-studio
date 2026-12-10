# -*- coding: utf-8 -*-
# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 旋钮：FRAMES 帧数、DURATION_MS 单帧时长、DOTS 表（微粒轨迹/闪烁）
# 输出：media/dust.gif（透明底，48 帧闭环）
# ============================================================================
"""
动画微尘层 media/dust.gif — v3（直接 P 模式索引帧 + 每颗尘点自建12级渐变调色板）
核心修正：GIF 像素是「替换」不是「叠加」——尘点色阶从 本地底色 渐变到 本地底色+增益：
- 束内（beam alpha 高）增益大 → 近白暖微尘，亮于亮带
- 束外增益趋零 → 色≈本地底色，几乎不可见
- 边缘像素贴近本地底色 → 无暗圈/无粉边
背景像素恒=索引0（磁红，transparency=0）→ 全渲染器透明。
运动模型与 v1 一致（DOTS 表/漂移/闪烁公式），48 帧闭环。
"""
import math, os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MEDIA = os.path.join(ROOT, "media")
W, H = 1920, 1080
S = 2
FRAMES = 48
DURATION_MS = 65

# 本地合成背景与光束强度
bg = Image.open(os.path.join(MEDIA, "bg.png")).convert("RGBA")
beam = Image.open(os.path.join(MEDIA, "beam.png")).convert("RGBA")
comp = np.asarray(Image.alpha_composite(bg, beam).convert("RGB"), dtype=np.float32)
BEAM_A = np.asarray(beam.split()[3], dtype=np.float32) / 255.0

APEX = (-95.0, -150.0)
ANG = math.radians(31.0)
DIR = (math.cos(ANG), math.sin(ANG))
PERP = (-math.sin(ANG), math.cos(ANG))

def axis(t):
    return APEX[0] + t * DIR[0], APEX[1] + t * DIR[1]

def off(t, p):
    x, y = axis(t)
    return x + p * PERP[0], y + p * PERP[1]

# (t, perp, diameter_display_px, base_alpha, warm?, drift_cycles, twinkle_cycles, phase)
DOTS = [
    (372, -46, 3.6, 0.42, True, 1, 2, 0.0), (408, 58, 2.8, 0.30, True, 2, 1, 1.2),
    (455, -18, 4.0, 0.50, True, 1, 2, 2.3), (492, 74, 3.2, 0.34, True, 2, 2, 3.1),
    (530, -62, 2.6, 0.26, True, 1, 1, 4.0), (568, 30, 4.0, 0.46, True, 2, 2, 0.8),
    (610, -40, 3.4, 0.38, True, 1, 2, 1.9), (652, 66, 2.9, 0.30, True, 2, 1, 2.7),
    (700, -8, 4.2, 0.52, True, 1, 2, 3.6), (742, -70, 3.0, 0.28, True, 2, 1, 4.5),
    (780, 44, 3.8, 0.40, True, 1, 2, 5.2), (826, -28, 2.7, 0.24, True, 2, 1, 0.4),
    (870, 62, 3.6, 0.36, True, 1, 2, 1.5), (918, -52, 3.3, 0.32, True, 2, 2, 2.1),
    # 束外（几乎不可见）
    (560, -260, 3.2, 0.055, False, 1, 1, 3.3), (760, 250, 2.8, 0.05, False, 2, 1, 4.8),
    (330, -190, 2.6, 0.045, False, 1, 2, 0.9),
]

WARM = np.array([255, 250, 238], dtype=np.float32)
COOL = np.array([176, 188, 206], dtype=np.float32)
LEV = 12  # 每颗尘点 12 级色阶

def sample_local(x, y):
    nx = int(max(2, min(W - 3, x * S))); ny = int(max(2, min(H - 3, y * S)))
    lbg = comp[ny - 2:ny + 3, nx - 2:nx + 3].reshape(-1, 3).mean(axis=0)
    illum = float(BEAM_A[ny - 2:ny + 3, nx - 2:nx + 3].mean())
    return lbg, illum

# ---------- 调色板：0=透明；每颗尘点 12 级（本地底色 -> 本地底色+增益） ----------
pal = [0] * 768
pal[0:3] = [255, 0, 255]
spec = []
for i, (t, p, d, a0, warm, dc, tc, ph) in enumerate(DOTS):
    x0, y0 = off(t, p)
    lbg, illum = sample_local(x0, y0)
    tgt = WARM if warm else COOL
    k = min(1.0, 0.06 + 0.88 * illum)          # 增益：束内大、束外趋零
    core = lbg + (tgt - lbg) * k
    base = 1 + i * LEV
    ramp = []
    for j in range(LEV):
        tt = (j / (LEV - 1)) ** 0.8
        c = lbg + (core - lbg) * tt
        pal[3 * (base + j):3 * (base + j + 1)] = [int(round(v)) for v in np.clip(c, 0, 255)]
        ramp.append(base + j)
    spec.append(dict(x0=x0, y0=y0, d=d, a0=a0, warm=warm, dc=dc, tc=tc, ph=ph,
                     amp_a=6.0 + (t % 11.0), amp_p=3.0 + (t % 7.0), ramp=ramp,
                     lbg=lbg, illum=illum))
    print(f"mote{i:02d} ({x0:6.1f},{y0:6.1f}) illum={illum:.2f} k={k:.2f} core={[int(v) for v in np.clip(core,0,255)]}")

def draw_dot(arr, s, cx, cy, alpha):
    if alpha <= 0.02:
        return
    R = s["d"] * S / 2.0
    x0 = int(math.floor(cx - R)); x1 = int(math.ceil(cx + R))
    y0 = int(math.floor(cy - R)); y1 = int(math.ceil(cy + R))
    x0 = max(0, x0); y0 = max(0, y0); x1 = min(W - 1, x1); y1 = min(H - 1, y1)
    if x1 < x0 or y1 < y0:
        return
    yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1].astype(np.float32)
    dist = np.hypot(xx - cx, yy - cy)
    soft = np.clip(1.0 - dist / max(R, 0.8), 0.0, 1.0) ** 1.35
    level = np.clip(alpha * soft * (0.65 + 0.7 * s["a0"] * 2), 0, 1)
    j = np.minimum(LEV - 1, (level ** 0.75 * LEV).astype(np.int32))
    idx = np.where(level > 0.045, np.array(s["ramp"], dtype=np.int32)[j], 0)
    arr[y0:y1 + 1, x0:x1 + 1] = np.where(idx > 0, idx, arr[y0:y1 + 1, x0:x1 + 1])

frames = []
for f in range(FRAMES):
    theta = 2 * math.pi * f / FRAMES
    arr = np.zeros((H, W), dtype=np.uint8)
    for s in spec:
        drift_a = s["amp_a"] * math.sin(theta * s["dc"] + s["ph"])
        drift_p = s["amp_p"] * math.cos(theta * s["dc"] + s["ph"] * 1.3)
        cx = (s["x0"] + drift_a * DIR[0] + drift_p * PERP[0]) * S
        cy = (s["y0"] + drift_a * DIR[1] + drift_p * PERP[1]) * S
        tw = 0.72 + 0.32 * math.sin(theta * s["tc"] + s["ph"] * 2.1)
        draw_dot(arr, s, cx, cy, s["a0"] * 2.0 * tw)
    im = Image.fromarray(arr, "P")
    im.putpalette(pal)
    frames.append(im)

path = os.path.join(MEDIA, "dust.gif")
frames[0].save(path, save_all=True, append_images=frames[1:],
               duration=DURATION_MS, loop=0, disposal=2,
               transparency=0, optimize=False)

# ---------- 自检 ----------
chk = Image.open(path)
chk.seek(0)
arr0 = np.array(chk)
print("frame0 corner idx:", arr0[0, 0], "non-transparent px:", int((arr0 != 0).sum()))
chk.seek(12)
arr12 = np.array(chk)
if arr12.ndim == 2:
    print("frame12 corner idx:", arr12[0, 0], "non-transparent px:", int((arr12 != 0).sum()))
print("dust.gif:", os.path.getsize(path), "bytes,", chk.n_frames, "frames")
