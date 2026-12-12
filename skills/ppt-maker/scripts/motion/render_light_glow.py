# -*- coding: utf-8 -*-
# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 旋钮：POOL 落点坐标（椭圆高斯光斑，供 pulse 光呼吸）
# 输出：media/glow.png
# ============================================================================
"""落点光呼吸层 glow.png + 微尘可见性检查图（正确处理 GIF 透明索引）。"""
import math
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.environ.get("DECK_MOTION_SAMPLES", os.getcwd()), "cone-v2")
MEDIA = os.path.join(ROOT, "media")
PREVIEW = os.path.join(ROOT, "preview")
os.makedirs(PREVIEW, exist_ok=True)

W, H = 960, 540
S = 2  # 渲染 1920x1080 保证柔和
POOL = (672.0, 342.0)

# ---------- glow.png：落点柔光斑（供 pulse 光呼吸） ----------
yy, xx = np.mgrid[0:H*S, 0:W*S].astype(np.float32)
px, py = POOL[0] * S, POOL[1] * S
g = np.exp(-((((xx - px) / (175 * S)) ** 2) / 2 + (((yy - py) / (125 * S)) ** 2) / 2))
rgb = np.zeros((H*S, W*S, 3), np.float32)
rgb[..., 0] = 255
rgb[..., 1] = 242
rgb[..., 2] = 220
alpha = (g * 0.55 * 255).astype(np.uint8)
glow = Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha]), "RGBA").resize((W, H), Image.LANCZOS)
glow.save(os.path.join(MEDIA, "glow.png"))
print("glow.png saved")

# ---------- 微尘检查图：bg + beam + dust.gif 第12帧（按索引 43 透明） ----------
bg = Image.open(os.path.join(MEDIA, "bg.png")).convert("RGBA")
beam = Image.open(os.path.join(MEDIA, "beam.png")).convert("RGBA")
comp = Image.alpha_composite(bg, beam)
comp.alpha_composite(glow)

gif = Image.open(os.path.join(MEDIA, "dust.gif"))
gif.seek(12)
fr = gif.copy()  # P 模式 + palette
mask = fr.point(lambda i: 0 if i == 43 else 255).convert("L")
fr_rgba = fr.convert("RGBA")
fr_rgba.putalpha(mask)
comp.alpha_composite(fr_rgba)
comp.convert("RGB").resize((W, H), Image.LANCZOS).save(os.path.join(PREVIEW, "dust-check2.png"))
print("dust-check2.png saved")
