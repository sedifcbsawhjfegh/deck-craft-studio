# -*- coding: utf-8 -*-
# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 旋钮：PTS 各层分界折线（按深度羽化 alpha），W/H 渲染尺寸
# 输入 work/base.jpg（16:9 基准帧）
# 输出 media 下 6 层 RGBA（sky/far/mass/mid/near/fore）
# 样板：parallax-v2（样板根目录由环境变量 DECK_MOTION_SAMPLES 指定，缺省为当前工作目录）
# ============================================================================
"""把 16:9 基准帧按深度拆成 6 层 RGBA（真实雪山地景分层）。

分层逻辑：除最远的天空层独立生成外，各层都是"自身层界以下不透明"的羽化
alpha（同一张照片的同源像素）。这样第 1 页合成与基准帧一致；只有层间
相对位移/缩放时才显现视差，接缝也落在同源像素上，不会露洞。
前景层 = 用照片自身岩脊轮廓贴到画面角落的虚焦岩台 + 极少量近镜头雪点。
"""
import os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

SAMPLES = os.environ.get("DECK_MOTION_SAMPLES", os.getcwd())
WORK = os.path.join(SAMPLES, "parallax-v2", "work")
MEDIA = os.path.join(SAMPLES, "parallax-v2", "media")
os.makedirs(MEDIA, exist_ok=True)

W, H = 1920, 1080
base = Image.open(os.path.join(WORK, "base.jpg")).convert("RGB").resize((W, H), Image.LANCZOS)
B = np.asarray(base).astype(np.float32)

yy = np.arange(H, dtype=np.float32)[:, None] / H
xx = np.arange(W, dtype=np.float32)[None, :] / W

PTS = {}


def curve(points, smooth=41):
    px = np.array([p[0] for p in points], dtype=np.float32)
    py = np.array([p[1] for p in points], dtype=np.float32)
    ys = np.interp(np.linspace(0, 1, W, dtype=np.float32), px, py)
    k = np.ones(smooth, dtype=np.float32) / smooth
    ys = np.convolve(np.pad(ys, (smooth // 2, smooth // 2), mode="edge"), k, mode="valid")
    return np.repeat(ys[None, :], H, axis=0)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def mask_below(yc, feather):
    return 1.0 - smoothstep(yc - feather, yc + feather, yy)


def save_layer(name, alpha, rgb=None, note=""):
    src = B if rgb is None else rgb
    a8 = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    rgba = np.dstack([np.clip(src, 0, 255).astype(np.uint8), a8])
    p = os.path.join(MEDIA, name + ".png")
    Image.fromarray(rgba, "RGBA").save(p, optimize=True)
    print(f"{name:10s} {os.path.getsize(p)/1e6:5.2f} MB  覆盖 {100*(a8>2).mean():5.1f}%  {note}")
    return p


# ---------------- 层界（依据网格图实测） ----------------
y_far = curve([(0.0, 0.618), (0.12, 0.612), (0.30, 0.607), (0.45, 0.600),
               (0.58, 0.592), (0.70, 0.578), (0.78, 0.545), (0.835, 0.512),
               (0.88, 0.520), (0.93, 0.548), (1.0, 0.560)])
y_mas = curve([(0.0, -0.15), (0.24, -0.15), (0.285, 0.735), (0.315, 0.700),
               (0.345, 0.600), (0.375, 0.500), (0.405, 0.462), (0.437, 0.437),
               (0.462, 0.440), (0.492, 0.465), (0.520, 0.505), (0.560, 0.528),
               (0.600, 0.548), (0.640, 0.575), (0.680, 0.640), (0.720, 0.735),
               (0.760, 0.800), (0.820, 0.842), (0.890, 0.862), (1.0, 0.880)])
y_mid = curve([(0.0, 0.660), (0.10, 0.672), (0.22, 0.688), (0.33, 0.705),
               (0.42, 0.740), (0.50, 0.780), (0.58, 0.812), (0.64, 0.828),
               (0.70, 0.800), (0.76, 0.788), (0.85, 0.775), (0.92, 0.772),
               (1.0, 0.770)])
y_near = curve([(0.0, 0.855), (0.15, 0.868), (0.30, 0.882), (0.45, 0.897),
                (0.58, 0.912), (0.70, 0.925), (0.82, 0.930), (1.0, 0.935)], smooth=61)

A_far = mask_below(y_far, 0.010)
A_mas = mask_below(y_mas, 0.012)
A_mid = mask_below(y_mid, 0.022)
A_near = mask_below(y_near, 0.028)

# ---------------- 统一影调：轻暗角（写进基准帧，各层同源，翻页时不漂） ----------------
_rx = (xx - 0.50) * 1.0
_ry = (yy - 0.46) * 1.0
_rad = np.sqrt(_rx ** 2 + (_ry * 0.72) ** 2) / 0.72
_vig = (1.0 - 0.20 * np.clip(_rad - 0.55, 0, 1) ** 1.6)[..., None]
B = B * _vig
base = Image.fromarray(np.clip(B, 0, 255).astype(np.uint8), "RGB")
base.save(os.path.join(WORK, "base_graded.jpg"), quality=95)
# ---------------- 前景：暗色岩檐（画面上缘压下的逆光剪影 + 暖色轮廓光） ----------------
OVPTS = [(0.0, 0.132), (0.065, 0.170), (0.115, 0.196), (0.165, 0.182), (0.215, 0.212),
         (0.262, 0.158), (0.305, 0.092), (0.345, 0.020), (0.390, -0.18)]
_ox = np.array([p[0] for p in OVPTS]); _oy = np.array([p[1] for p in OVPTS])
_cr = np.interp(np.linspace(0, 1, W, dtype=np.float32), _ox, _oy)
# 细碎锯齿：多倍频噪声让下缘不像手画弧线
_rs = np.random.default_rng(11)
_j = np.zeros(W, np.float32)
for _amp, _freq in ((0.006, 4), (0.0035, 9), (0.0018, 19), (0.0009, 41)):
    _ph = _rs.uniform(0, 2 * np.pi, _freq * 2 + 1)
    _x = np.linspace(0, 1, W, dtype=np.float32)
    _j += _amp * np.sin(2 * np.pi * _freq * _x + _ph[0]) * np.sin(2 * np.pi * (_freq * 1.7) * _x + _ph[1])
_crest = np.convolve(_cr + _j, np.ones(9, np.float32) / 9, mode="same")
A_fore = 1.0 - smoothstep(_crest[None, :] - 0.004, _crest[None, :] + 0.010, yy)

# 填充：上沿近黑，向下微微抬起，加颗粒
_v = np.clip(yy / 0.26, 0, 1)
fill = np.array([5, 7, 14], np.float32) * (1 - _v[..., None]) + np.array([19, 25, 40], np.float32) * _v[..., None]
_g = np.asarray(Image.fromarray((np.random.default_rng(21).random((H // 10, W // 10)) * 255).astype(np.uint8))
                .resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)
_g = (_g - _g.mean()) / (_g.std() + 1e-6)
fill = fill * (1 + 0.07 * _g[..., None])

# 暖色轮廓光：暮光从地平线打亮岩檐下缘
_d = (yy - _crest[None, :]) / 0.013
_rim = np.exp(-_d * _d) * smoothstep(_crest[None, :] - 0.02, _crest[None, :] + 0.004, yy)
_rim = _rim[..., None] * np.array([252, 205, 178], np.float32) * 0.52
fore_rgb = fill * (1 - _rim / 255.0 * 0.52) + _rim
# ---------------- 落盘 ----------------
paths = {}
paths["layer-sky"] = save_layer("layer-sky", np.ones((H, W), np.float32), note="整幅天空（最远，近乎不动）")
paths["layer-far"] = save_layer("layer-far", A_far, note="远山脊")
paths["layer-mas"] = save_layer("layer-mas", A_mas, note="中央主峰")
paths["layer-mid"] = save_layer("layer-mid", A_mid, note="谷底雪坡")
paths["layer-near"] = save_layer("layer-near", A_near, note="脚下雪面/车辙")
paths["layer-fore"] = save_layer("layer-fore", A_fore, rgb=fore_rgb, note="虚焦前景岩台")

order = ["layer-sky", "layer-far", "layer-mas", "layer-mid", "layer-near", "layer-fore"]

# ---------------- 自检：五个景深层合成必须等于基准帧 ----------------
comp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
for n in order[:5]:
    comp = Image.alpha_composite(comp, Image.open(paths[n]).convert("RGBA"))
d = np.asarray(comp.convert("RGB")).astype(np.float32) - B
print("景深层合成 vs 基准帧: mean|d|=%.3f  p99=%.1f  max=%.1f" % (np.abs(d).mean(), np.percentile(np.abs(d), 99), np.abs(d).max()))

full = Image.alpha_composite(comp, Image.open(paths["layer-fore"]).convert("RGBA")).convert("RGB")
full.resize((1440, 810), Image.LANCZOS).save(os.path.join(WORK, "composite_p1.jpg"), quality=92)
full.resize((960, 540), Image.LANCZOS).save(os.path.join(WORK, "composite_p1_960.jpg"), quality=93)

# ---------------- 单层验收贴图（棋盘底） ----------------
def checker(w, h, s=24):
    xs = (np.arange(w) // s)[None, :]
    ys = (np.arange(h) // s)[:, None]
    v = np.where(((xs + ys) % 2) == 0, 44, 28).astype(np.uint8)
    return np.dstack([v, v, v + 6])


rows = []
for n in order:
    im = Image.open(paths[n]).convert("RGBA")
    bg = Image.fromarray(checker(720, 405)).convert("RGBA")
    bg.alpha_composite(im.resize((720, 405), Image.LANCZOS))
    canvas = Image.new("RGB", (720, 432), (8, 8, 10))
    canvas.paste(bg.convert("RGB"), (0, 27))
    ImageDraw.Draw(canvas).text((8, 7), n, fill=(255, 214, 110))
    rows.append(canvas)
sheet = Image.new("RGB", (720 * 2, 432 * 3), (0, 0, 0))
for i, r in enumerate(rows):
    sheet.paste(r, ((i % 2) * 720, (i // 2) * 432))
sheet.save(os.path.join(WORK, "layers_sheet.jpg"), quality=88)
print("done")







