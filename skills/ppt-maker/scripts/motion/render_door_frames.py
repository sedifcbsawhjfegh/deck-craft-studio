# -*- coding: utf-8 -*-
# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 旋钮：FX/FY/FW/FH 门框、NFRAMES 帧数、SS 超采样、CREAM 线稿色、收尾推镜 1.06
# 输出：960x540 door-NN.png 序列
# 样板：door-v2（16 帧，门缝 3→27px 单调；样板根目录由 DECK_MOTION_SAMPLES 指定，缺省当前目录）
# ============================================================================
"""
透视开门帧序列渲染器 v2（参考 v1/v2 抽帧语法）：
- 双线门框（奶油细线，2x 超采样抗锯齿）
- 透视门板：绕左铰链内开，自由边上宽下窄（缝下宽上窄），上下边微弧
- 门缝光带：亮芯 + 右缘柔边 + 上下渐熄
- 地面光楔：贴门底向右下扇形铺开、渐远渐暗、随开门展开
- 门后暖光晕随开门增强
- 收尾镜头轻推（整体放大到 1.06）
输出 NFRAMES 帧 960x540 PNG。
"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops

SS = 2                                  # 超采样倍数
W, H = 960 * SS, 540 * SS
NFRAMES = 16

FX, FY, FW, FH = 176 * SS, 64 * SS, 208 * SS, 392 * SS
IN = 6 * SS
INNER_L, INNER_R = FX + IN, FX + FW - IN
INNER_T, INNER_B = FY + IN, FY + FH - IN
LW = INNER_R - INNER_L
LH = INNER_B - INNER_T

CREAM = (246, 237, 210)
LIGHT_CORE = (253, 244, 214)
WARM = (201, 169, 97)

def lerp(a, b, t):
    return a + (b - a) * t

def ease_out(t):
    return 1 - (1 - t) ** 2.2

def leaf_quad(theta_deg):
    """门板四边形（上左、上右、下右、下左）：内开透视，缝下宽上窄。"""
    th = math.radians(theta_deg)
    top_x = INNER_L + LW * math.cos(th) * 0.97
    bot_x = top_x - LH * 0.055 * math.sin(th)
    shrink = 1.0 - 0.07 * math.sin(th)
    mid_y = (INNER_T + INNER_B) / 2
    half = LH / 2 * shrink
    ty = mid_y - half - LH * 0.04 * math.sin(th)
    by = mid_y + half - LH * 0.01 * math.sin(th)
    return (INNER_L, INNER_T), (top_x, ty), (bot_x, by), (INNER_L, INNER_B)

def bow_edge(p0, p1, bow, n=12):
    pts = []
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    ln = math.hypot(dx, dy) or 1
    nx, ny = -dy / ln, dx / ln
    for i in range(n + 1):
        t = i / n
        b = math.sin(t * math.pi) * bow
        pts.append((p0[0] + dx * t + nx * b, p0[1] + dy * t + ny * b))
    return pts

def render_frame(i):
    t = i / (NFRAMES - 1)
    te = ease_out(t)
    theta = lerp(3.0, 28.0, te)

    push_t = max(0.0, (t - 0.68) / 0.32)
    scale = 1.0 + 0.06 * ease_out(push_t)
    cx, cy = 300 * SS, 300 * SS

    base = Image.new('RGBA', (W, H), (5, 5, 5, 255))
    scene = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(scene, 'RGBA')

    # —— 门后暖光晕 ——
    glow_a = int(6 + 34 * te)
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(
        [INNER_L - 30 * SS, INNER_T - 20 * SS, INNER_R + 180 * SS, INNER_B + 30 * SS],
        fill=(250, 232, 190, glow_a))
    glow = glow.filter(ImageFilter.GaussianBlur(55 * SS))
    scene.alpha_composite(glow)

    tl, tr, br, bl = leaf_quad(theta)
    free_x = tr[0]

    # —— 门缝光带：亮芯 + 右缘柔边 + 上下渐熄 ——
    gx0 = int(min(tr[0], br[0])) - 1 * SS
    gx1 = int(INNER_R) + 2 * SS
    gy0 = int(min(tl[1], tr[1])) - 2 * SS
    gy1 = int(max(bl[1], br[1])) + 2 * SS
    gw, gh = max(1, gx1 - gx0), max(1, gy1 - gy0)
    strip = Image.new('RGBA', (gw, 1))
    sp = strip.load()
    core = int(lerp(90, 245, te))
    for x in range(gw):
        f = x / max(1, gw - 1)
        if f < 0.55:
            a = core
        else:
            a = int(core * (1 - (f - 0.55) / 0.45) ** 1.5 + 20)
        sp[x, 0] = (LIGHT_CORE[0], LIGHT_CORE[1], LIGHT_CORE[2], a)
    strip = strip.resize((gw, gh))
    mask = Image.new('L', (gw, gh), 0)
    ImageDraw.Draw(mask).polygon(
        [(int(tr[0]) - gx0, int(tr[1]) - gy0), (int(INNER_R) - gx0 + 2 * SS, int(tr[1]) - gy0),
         (int(INNER_R) - gx0 + 4 * SS, int(br[1]) - gy0), (int(br[0]) - gx0, int(br[1]) - gy0)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(2.2 * SS))
    vs = Image.new('L', (1, gh))
    vp = vs.load()
    for y in range(gh):
        f = y / max(1, gh - 1)
        vp[0, y] = int(lerp(120, 255, f ** 0.8))     # 上端渐熄
    mask = ImageChops.multiply(mask, vs.resize((gw, gh)))
    scene.paste(strip, (gx0, gy0), mask)

    # —— 地面光楔：贴门底向右下扇形铺开、渐远渐暗、随开门展开 ——
    wedge = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wedge, 'RGBA')
    x0w = (tr[0] + br[0]) / 2
    y0w = br[1] + 2 * SS
    n = 26
    pts_top = []
    pts_bot = []
    for k in range(n + 1):
        f = k / n
        xa = lerp(x0w, W - 8 * SS, f ** 0.92)
        ya = lerp(y0w, y0w + 40 * SS, f)
        hh = lerp(34 * SS, 7 * SS, f ** 0.8)
        pts_top.append((xa, ya))
        pts_bot.append((xa, ya + hh))
    for k in range(n):
        f = k / n
        a = int(lerp(165, 0, f ** 0.65) * min(1.0, te * 1.4))
        wd.polygon([pts_top[k], pts_top[k + 1], pts_bot[k + 1], pts_bot[k]],
                   fill=(WARM[0], WARM[1], WARM[2], a))
    wedge = wedge.filter(ImageFilter.GaussianBlur(2.5 * SS))
    scene.alpha_composite(wedge)

    # —— 门板：近黑微渐变 + 奶油细描边 ——
    top_edge = bow_edge(tl, tr, -1.2 * SS)
    bot_edge = bow_edge(bl, br, 0.6 * SS)
    poly = top_edge + list(reversed(bot_edge))
    leaf_mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(leaf_mask).polygon(poly, fill=255)
    leaf_fill = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    lf = ImageDraw.Draw(leaf_fill)
    y_t, y_b = min(tl[1], tr[1]) - 5 * SS, max(bl[1], br[1]) + 5 * SS
    steps = 40
    for k in range(steps):
        ya = lerp(y_t, y_b, k / steps)
        yb2 = lerp(y_t, y_b, (k + 1) / steps) + 1
        g = k / steps
        col = tuple(int(lerp(14, 26, g)) for _ in range(3)) + (255,)
        lf.rectangle([min(tl[0], bl[0]) - 2, ya, max(tr[0], br[0]) + 2, yb2], fill=col)
    scene.paste(leaf_fill, (0, 0), leaf_mask)
    d.line(poly + [poly[0]], fill=CREAM + (235,), width=2 * SS, joint='curve')
    # 自由边内侧微光
    d.line([(tr[0] - 2 * SS, tr[1] + 6 * SS), (br[0] - 2 * SS, br[1] - 6 * SS)],
           fill=(242, 226, 180, 80), width=2 * SS)

    # 门把手
    kx = lerp(INNER_L, free_x, 0.86)
    ky = lerp((tl[1] + bl[1]) / 2, (tr[1] + br[1]) / 2, 0.86)
    d.ellipse([kx - 5 * SS, ky - 5 * SS, kx + 5 * SS, ky + 5 * SS],
              outline=CREAM + (220,), width=2 * SS)

    # —— 门框双线 ——
    d.rectangle([FX, FY, FX + FW, FY + FH], outline=CREAM + (235,), width=2 * SS)
    d.rectangle([FX + IN, FY + IN, FX + FW - IN, FY + FH - IN],
                outline=CREAM + (150,), width=1 * SS)

    # —— 合成 + 镜头推进 ——
    if scale > 1.001:
        sw, sh = int(W * scale), int(H * scale)
        scene = scene.resize((sw, sh), Image.LANCZOS)
        ox, oy = int(cx * scale - cx), int(cy * scale - cy)
        base.alpha_composite(scene, (-ox, -oy))
    else:
        base.alpha_composite(scene)
    return base.convert('RGB').resize((W // SS, H // SS), Image.LANCZOS)

def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.environ.get("DECK_MOTION_SAMPLES", os.getcwd()), "door-v2", "frames")
    os.makedirs(outdir, exist_ok=True)
    for i in range(NFRAMES):
        img = render_frame(i)
        p = os.path.join(outdir, f'door-{i:02d}.png')
        img.save(p)
    print('done', outdir)

if __name__ == '__main__':
    main()
