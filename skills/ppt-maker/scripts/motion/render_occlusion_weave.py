# -*- coding: utf-8 -*-
"""把「人在一条宽路上走」改成「光线穿过躯干」，用真实前后遮罩而不是剪影色块。
层序：背景 -> 全身人物 -> 全幅后光场 -> 前光线（被主体轮廓严格裁切） -> 接触影。
前后光线使用不同亮度与色温；交叉点落在躯干/手臂/腰胯，形成真正的穿插。
"""
from pathlib import Path
import json
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(os.environ.get("DECK_MOTION_SAMPLES", os.getcwd())) / "curve-v2"
MEDIA = ROOT / "media"
WORK = ROOT / "work"
W, H = 960, 540
rng = np.random.default_rng(24)

# 真实人物抠图保留，增强照片细节；不再用双色调实心剪影。
front = np.array(Image.open(MEDIA / "subject_front_v.png").convert("RGBA"), dtype=np.float32)
back = np.array(Image.open(MEDIA / "subject_back_v.png").convert("RGBA"), dtype=np.float32)
combined = Image.alpha_composite(Image.fromarray(back.astype(np.uint8)), Image.fromarray(front.astype(np.uint8)))
full = np.array(combined, dtype=np.float32)
alpha = full[:, :, 3:4] / 255
lum = full[:, :, :3].mean(axis=2)
# 统一照片级调色（不再前暖后冷双色块，避免分割边界出现色块补丁）；
# 深度改由「前/后光线穿插」承担，而非靠两层主体色差。
gray = lum
full[:, :, 0] = np.clip(gray * 0.86 + 34, 0, 255)
full[:, :, 1] = np.clip(gray * 0.80 + 26, 0, 255)
full[:, :, 2] = np.clip(gray * 0.86 + 40, 0, 255)
# 暖侧轮廓光 + 冷侧轮廓光，按 x 位置渐变，保留立体感。
rim = np.clip((xx_local := np.arange(full.shape[1])[None, :]) / full.shape[1], 0, 1)
full[:, :, 0] += (1 - rim) * 26 * (alpha[:, :, 0] > 0.1)
full[:, :, 2] += rim * 30 * (alpha[:, :, 0] > 0.1)
full[:, :, :3] = np.clip(full[:, :, :3], 0, 255)
full[:, :, 3] = alpha[:, :, 0] * 255
Image.fromarray(full.astype(np.uint8)).save(MEDIA / "subject_composite.png")
print("subject size", combined.size)
ys, xs = np.nonzero(alpha[:, :, 0] > 0.12)
bbox = [int(xs.min()), int(ys.min()), int(xs.max()+1), int(ys.max()+1)]
print("subject bbox", bbox)

# 连续背景光场：多重正弦/高斯衰减形成长尾，不能画成一条宽路。
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
# 后方斜向上升主光线，在人物位置有左右不同走向，像掠过而非铺路。
center = 410 - 0.42 * (xx - 650) + 16 * np.sin((xx - 610) / 115)
back_field = np.zeros((H, W, 4), np.float32)
for off, sigma, strength, color in [
    (0, 1.1, 1.0, (255, 228, 182)),
    (0, 4.0, 0.65, (255, 137, 205)),
    (0, 14.0, 0.35, (103, 180, 255)),
    (-19, 0.75, 0.64, (255, 209, 163)),
    (18, 0.9, 0.72, (133, 239, 255)),
    (31, 0.65, 0.45, (255, 125, 215)),
    (-34, 0.55, 0.42, (255, 234, 197)),
]:
    d = (yy - center - off) / sigma
    a = np.exp(-d*d * 0.5) * strength
    a *= np.exp(-((xx - 690) / 700)**2 * 0.5)
    for c in range(3):
        back_field[:, :, c] += a * color[c]
    back_field[:, :, 3] = np.maximum(back_field[:, :, 3], a * 235)
back_field[:, :, :3] = np.clip(back_field[:, :, :3], 0, 255)
Image.fromarray(back_field.astype(np.uint8)).save(MEDIA / "light_back.png")

# 前景光带：在腰胯/前臂高度经过，只有主体轮廓内才有高光，形成真实前景遮挡。
front_center = 238 + 0.20 * (xx - 710) + 11 * np.sin((xx - 690) / 42)
front_field = np.zeros((H, W, 4), np.float32)
for off, sigma, strength, color in [
    (0, 1.8, 1.25, (255, 247, 217)),
    (0, 5.5, 0.85, (255, 155, 208)),
    (0, 13, 0.55, (244, 87, 171)),
    (19, 1.1, 0.80, (112, 240, 255)),
    (-23, 0.9, 0.70, (255, 203, 150)),
    (-33, 0.7, 0.50, (255, 246, 211)),
    (-62, 1.2, 0.85, (255, 240, 214)),
    (-78, 0.8, 0.55, (140, 235, 255)),
]:
    d = (yy - front_center - off) / sigma
    a = np.exp(-d*d * 0.5) * strength
    # 不要所有线齐头并进，沿 x 做轻微亮度扰动。
    a *= (0.75 + 0.25 * np.sin((xx + off * 17) / 65))
    for c in range(3):
        front_field[:, :, c] += a * color[c]
    front_field[:, :, 3] = np.maximum(front_field[:, :, 3], a * 245)
front_field[:, :, :3] = np.clip(front_field[:, :, :3], 0, 255)
# 扩大一点 alpha 以保证柔和抗锯齿，但高光只出现在真实主体内部。
mask = np.array(combined.getchannel("A").filter(ImageFilter.GaussianBlur(0.6)), dtype=np.float32)/255
mask_full = np.zeros((H, W), np.float32)
mask_full[39:39+mask.shape[0], 537:537+mask.shape[1]] = mask
front_field[:, :, 3] *= mask_full
# 保存裁切前全幅版本，供后续如需要调层位置，但默认 deck 使用主体局部裁切。
Image.fromarray(front_field.astype(np.uint8)).save(MEDIA / "light_front_full.png")
# 裁切必须用「全局放置坐标」：mask_full 的非零区在 [39:450, 537:910]，
# 而 bbox 是主体局部坐标，直接拿 bbox 裁全局场会裁到左上角全透明区。
PX, PY = 537, 39
crop = front_field[PY + bbox[1]:PY + bbox[3], PX + bbox[0]:PX + bbox[2]]
Image.fromarray(crop.astype(np.uint8)).save(MEDIA / "light_front.png")

# 用前后光场证明光照相互关系，输出一张纯合成审片图。
bg = Image.new("RGBA", (W, H), (7, 10, 23, 255))
bga = np.array(bg, dtype=np.float32)
# 环境 magenta/cyan 光晕，集中在人物周围，而非整块平铺。
for cx, cy, sx, sy, color, amp in [
    (640, 245, 260, 230, (87, 14, 63), 0.80),
    (770, 290, 280, 210, (13, 70, 96), 0.50),
    (420, 390, 340, 140, (72, 24, 48), 0.24),
]:
    g = np.exp(-(((xx-cx)/sx)**2 + ((yy-cy)/sy)**2)*1.6)*amp
    bga[:, :, :3] += g[:, :, None] * np.array(color)
bg = Image.fromarray(np.clip(bga,0,255).astype(np.uint8))
bg.convert("RGB").save(MEDIA / "bg_occlusion.png")
scene = bg.copy()
scene.alpha_composite(Image.fromarray(full.astype(np.uint8)), (537, 39))
scene.alpha_composite(Image.fromarray(back_field.astype(np.uint8)))
scene.alpha_composite(Image.fromarray(crop.astype(np.uint8)), (537+bbox[0], 39+bbox[1]))
scene.convert("RGB").save(WORK / "occlusion_preview.png")
print("saved preview", WORK / "occlusion_preview.png")
