# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 旋钮：X0/X1 轴起止、Y 轴高、N 帧数、BG/CORE/WARM 配色
# 输出：960x540 axis-NN.png 序列（生长光轴）
# 样板：build-v2（24 帧，三拍 0/900/1900ms；样板根目录由 DECK_MOTION_SAMPLES 指定，缺省当前目录）
# ============================================================================
"""生长光轴 · 24 帧定格渲染
轴从左向右生长，带核心亮线 + 双层辉光 + 行进头部光斑。
输出 960x540 PNG 帧到 <DECK_MOTION_SAMPLES>/build-v2/frames/axis-NN.png（缺省当前目录）
"""
import os
import numpy as np
from PIL import Image

W, H = 960, 540
N = 24
X0, X1 = 96.0, 864.0
Y = 312.0
OUT = os.path.join(os.environ.get("DECK_MOTION_SAMPLES", os.getcwd()), "build-v2", "frames")
os.makedirs(OUT, exist_ok=True)

BG = np.array([7, 12, 20], dtype=np.float32)
CORE = np.array([255, 233, 190], dtype=np.float32)
WARM = np.array([232, 168, 92], dtype=np.float32)

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

for i in range(N):
    t = (i + 1) / N
    xe = X0 + (X1 - X0) * t
    # 距离到线段 [X0, xe] × {Y}
    dx = np.maximum(np.maximum(X0 - xx, xx - xe), 0.0)
    d = np.sqrt(dx * dx + (yy - Y) ** 2)

    # 双层辉光：窄芯 + 宽晕
    g1 = np.exp(-(d ** 2) / (2 * 7.5 ** 2))          # 近场
    g2 = np.exp(-(d ** 2) / (2 * 34.0 ** 2))         # 远场
    # 沿轴衰减：末端更亮（生长头部），起点稍暗
    along = np.clip((xx - X0) / max(xe - X0, 1e-3), 0, 1)
    head = np.exp(-(((xx - xe) ** 2) + ((yy - Y) ** 2)) / (2 * 30.0 ** 2))
    amp = 0.55 + 0.45 * along

    inten = g1 * 1.05 * amp + g2 * 0.30 * amp + head * 0.55
    inten = np.clip(inten, 0, 1.35)

    col = BG[None, None, :] + inten[:, :, None] * (CORE * 0.72 + WARM * 0.28)[None, None, :] / 1.0
    # 核心线压到近白
    core = np.exp(-(d ** 2) / (2 * 1.6 ** 2)) * amp
    col = col + core[:, :, None] * (CORE - col) * 0.9
    col = np.clip(col, 0, 255).astype(np.uint8)

    img = Image.fromarray(col, 'RGB').resize((W, H), Image.LANCZOS)
    img.save(os.path.join(OUT, f'axis-{i:02d}.png'))
print('done', N)
