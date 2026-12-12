# -*- coding: utf-8 -*-
# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 旋钮：APEX 光源、ANGLE_DEG 锥轴角、CORE_SIGMA 核角宽（核+晕多尺度高斯叠加）
# 输出：media/bg.png、media/beam.png、media/dust.png
# 样板：cone-v2（连续衰减、无离散色条；样板根目录由 DECK_MOTION_SAMPLES 指定，缺省当前目录）
# ============================================================================
"""
光锥（揭示之光）场景渲染器
- 真实连续衰减：轴向高斯 * 角向多尺度高斯（核+晕+外扩），GaussianBlur 柔化
- 暖核冷晕：按角偏色温混合
- 落点光斑：旋转椭圆高斯 + 宽域 bloom
- 背景：近黑深蓝 + 极轻颗粒噪点（抗 8bit 色带）
输出：media/bg.png, media/beam.png, media/dust.png, preview/scene-*.png
"""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MEDIA = os.path.join(ROOT, "media")
PREVIEW = os.path.join(ROOT, "preview")
os.makedirs(MEDIA, exist_ok=True)
os.makedirs(PREVIEW, exist_ok=True)

DESIGN_W, DESIGN_H = 960.0, 540.0
S = 2  # render scale (1920x1080)

# ---- beam geometry (design coords) ----
APEX = (-95.0, -150.0)
ANGLE_DEG = 31.0
CORE_SIGMA = 2.0      # deg
HALO_SIGMA = 6.2      # deg
OUTER_SIGMA = 13.0    # deg
POOL_C = (672.0, 342.0)
POOL_SIG_LONG = 165.0
POOL_SIG_SHORT = 62.0

WARM = np.array([255, 247, 232], dtype=np.float32)
MID = np.array([255, 226, 187], dtype=np.float32)
COOL = np.array([158, 189, 232], dtype=np.float32)

rng = np.random.default_rng(20261210)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def beam_fields(w, h, scale):
    """Return (alpha[H,W], rgb[H,W,3]) in float 0..255 / 0..1."""
    xs = np.arange(w, dtype=np.float32)[None, :] / scale
    ys = np.arange(h, dtype=np.float32)[:, None] / scale
    dx = xs - APEX[0]
    dy = ys - APEX[1]
    r = np.sqrt(dx * dx + dy * dy) + 1e-6
    theta = np.arctan2(dy, dx)
    ang = math.radians(ANGLE_DEG)
    d = (theta - ang + np.pi) % (2 * np.pi) - np.pi

    core = np.exp(-0.5 * (d / math.radians(CORE_SIGMA)) ** 2)
    halo = np.exp(-0.5 * (d / math.radians(HALO_SIGMA)) ** 2)
    outer = np.exp(-0.5 * (d / math.radians(OUTER_SIGMA)) ** 2)
    # narrow hot filament
    hot = np.exp(-0.5 * (d / math.radians(1.25)) ** 2)

    # axial: bell peaking near the landing point, decaying fast after it
    # (r_pool = |POOL_C - APEX| ≈ 870)
    sig_far = np.where(r > 870.0, 205.0, 540.0)
    radial = np.exp(-0.5 * ((r - 870.0) / sig_far) ** 2)
    radial *= smoothstep(30.0, 260.0, r)

    # slow angular streaks (volume texture), very low amplitude
    streak = (0.55 * np.sin(d * 41.0 + r * 0.0018)
              + 0.45 * np.sin(d * 73.0 - r * 0.0031 + 1.7)
              + 0.30 * np.sin(d * 113.0 + r * 0.0011 + 4.2))
    tex = 1.0 + 0.075 * streak * np.clip(halo, 0, 1)

    beam = (0.62 * core + 0.26 * halo + 0.055 * outer + 0.36 * hot) * radial * tex
    beam = np.clip(beam, 0, None)

    # landing pool: rotated elliptical gaussian, aligned to beam
    px = xs - POOL_C[0]
    py = ys - POOL_C[1]
    ca, sa = math.cos(ang), math.sin(ang)
    u = px * ca + py * sa          # along beam
    v = -px * sa + py * ca         # across beam
    pool = np.exp(-0.5 * ((u / POOL_SIG_LONG) ** 2 + (v / POOL_SIG_SHORT) ** 2))
    pool_core = np.exp(-0.5 * ((u / (POOL_SIG_LONG * 0.42)) ** 2 + (v / (POOL_SIG_SHORT * 0.5)) ** 2))
    pool_wide = np.exp(-0.5 * ((u / (POOL_SIG_LONG * 1.9)) ** 2 + (v / (POOL_SIG_SHORT * 2.4)) ** 2))

    # ambient air haze around the beam axis (cool)
    perp = r * np.sin(d)
    haze = np.exp(-0.5 * (perp / 300.0) ** 2) * np.exp(-0.5 * ((r - 820.0) / 760.0) ** 2)

    alpha = (beam * 0.86 + pool * 0.26 + pool_core * 0.24 + pool_wide * 0.05 + haze * 0.028)
    alpha = np.clip(alpha, 0, 0.88)

    # colour: warm core / neutral mid / cool outer
    k = np.clip((np.abs(d) / math.radians(10.0)) ** 1.15, 0, 1)[..., None]
    rgb = WARM[None, None, :] * (1 - k) + COOL[None, None, :] * k
    # extra warm wash near pool
    pw = np.clip(pool + pool_core * 0.8, 0, 1)[..., None]
    rgb = rgb * (1 - 0.55 * pw) + MID[None, None, :] * (0.55 * pw)
    # slightly warm the hot filament
    rgb = rgb * (1 - 0.5 * hot[..., None]) + WARM[None, None, :] * (0.5 * hot[..., None])
    rgb = np.clip(rgb, 0, 255)
    return alpha.astype(np.float32), rgb.astype(np.float32)


def render_beam(path):
    w, h = int(DESIGN_W * S), int(DESIGN_H * S)
    alpha, rgb = beam_fields(w, h, S)
    # Gaussian blur alpha for soft continuous edges (PIL, big radius)
    a8 = (alpha * 255.0).astype(np.uint8)
    aimg = Image.fromarray(a8, "L").filter(ImageFilter.GaussianBlur(radius=2.2 * S))
    alpha = np.asarray(aimg, dtype=np.float32) / 255.0
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[..., 0:3] = np.clip(rgb, 0, 255).astype(np.uint8)
    rgba[..., 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    img = Image.fromarray(rgba, "RGBA")
    # master PNG is 1920x1080 directly
    img.save(path, optimize=True)
    return img


def render_bg(path):
    w, h = int(DESIGN_W * S), int(DESIGN_H * S)
    xs = np.arange(w, dtype=np.float32)[None, :] / S
    ys = np.arange(h, dtype=np.float32)[:, None] / S
    base = np.zeros((h, w, 3), dtype=np.float32)
    # vertical gradient: slightly deeper at bottom
    t = ys / DESIGN_H
    base[..., 0] = 6.0 - 1.2 * t
    base[..., 1] = 8.0 - 1.6 * t
    base[..., 2] = 13.0 - 2.2 * t
    # cool ambient from upper left (light source direction)
    r1 = np.sqrt((xs + 120) ** 2 + (ys + 140) ** 2)
    g1 = np.exp(-0.5 * (r1 / 360.0) ** 2)
    base += g1[..., None] * np.array([3.0, 5.5, 9.5], dtype=np.float32)
    # faint warm ambient near landing
    r2 = np.sqrt((xs - 720) ** 2 + (ys - 400) ** 2)
    g2 = np.exp(-0.5 * (r2 / 260.0) ** 2)
    base += g2[..., None] * np.array([5.5, 3.6, 1.8], dtype=np.float32)
    # vignette
    nx = (xs - DESIGN_W / 2) / (DESIGN_W / 2)
    ny = (ys - DESIGN_H / 2) / (DESIGN_H / 2)
    vig = np.clip(1.0 - 0.28 * (nx ** 2 + ny ** 2) ** 1.1, 0.45, 1.0)
    base *= vig[..., None]
    # fine grain to kill banding
    grain = rng.normal(0.0, 1.15, size=(h, w, 1)).astype(np.float32)
    base = np.clip(base + grain, 0, 255)
    Image.fromarray(base.astype(np.uint8), "RGB").save(path, optimize=True)
    return Image.open(path)


def render_dust_sprite(path):
    n = 64
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    cx = cy = (n - 1) / 2.0
    r = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / (n / 2.0)
    # soft round mote: bright core, halo falloff
    a = np.exp(-0.5 * (r / 0.20) ** 2) * 0.95 + np.exp(-0.5 * (r / 0.55) ** 2) * 0.20
    a = np.clip(a, 0, 1)
    rgb = np.array([255, 248, 234], dtype=np.float32)
    rgba = np.zeros((n, n, 4), dtype=np.uint8)
    rgba[..., 0:3] = rgb.astype(np.uint8)
    rgba[..., 3] = (a * 255).astype(np.uint8)
    Image.fromarray(rgba, "RGBA").save(path)


def make_preview(beam_path, bg_path, out_path, page=1):
    bg = Image.open(bg_path).convert("RGBA")
    beam = Image.open(beam_path).convert("RGBA")
    bg.alpha_composite(beam)
    draw = ImageDraw.Draw(bg)
    F = lambda size, light=True: ImageFont.truetype(
        r"C:\Windows\Fonts\msyhl.ttc" if light else r"C:\Windows\Fonts\msyh.ttc", int(size * S))
    FG = lambda size, bold=False: ImageFont.truetype(
        r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc", int(size * S))
    G = lambda size: ImageFont.truetype(r"C:\Windows\Fonts\georgia.ttf", int(size * S))

    def text(x, y, s, size, color, font=None):
        draw.text((x * S, y * S), s, font=font or F(size), fill=color)

    if page == 1:
        text(78, 52, "第二章 · 揭示", 11, (150, 128, 96, 255))
        draw.line([(78 * S, 84 * S), (128 * S, 84 * S)], fill=(80, 68, 50, 255), width=1 * S)
        text(420, 278, "光落下的地方", 48, (255, 247, 230, 255), F(48))
        text(424, 352, "答案才第一次存在", 19, (219, 199, 166, 255), F(19))
        text(78, 472, "其余的一切，仍在暗处。", 11, (46, 48, 56, 255))
        text(820, 54, "REVEAL", 9, (70, 62, 50, 255), FG(9))
    elif page == 2:
        text(442, 108, "关键数字", 11, (158, 134, 100, 255))
        draw.line([(442 * S, 140 * S), (492 * S, 140 * S)], fill=(80, 68, 50, 255), width=1 * S)
        text(434, 152, "87", 168, (255, 248, 233, 255), G(168))
        text(690, 240, "%", 62, (255, 238, 210, 255), F(62))
        text(446, 358, "的第一眼，落在被照亮的地方", 18, (219, 199, 166, 255), F(18))
        text(78, 472, "示意数据 · 揭示语义演示", 10, (46, 48, 56, 255))
    else:
        text(78, 52, "尾声", 11, (150, 128, 96, 255))
        text(300, 214, "光不解释。", 31, (255, 247, 230, 255), F(31))
        text(300, 262, "它只让事物被看见。", 31, (255, 247, 230, 255), F(31))
        text(78, 472, "REVEAL / END", 9, (52, 50, 56, 255), FG(9))
    bg.convert("RGB").save(out_path)


if __name__ == "__main__":
    beam_p = os.path.join(MEDIA, "beam.png")
    bg_p = os.path.join(MEDIA, "bg.png")
    dust_p = os.path.join(MEDIA, "dust.png")
    render_bg(bg_p)
    render_beam(beam_p)
    render_dust_sprite(dust_p)
    for p in (1, 2, 3):
        make_preview(beam_p, bg_p, os.path.join(PREVIEW, f"scene-p{p}.png"), p)
    print("done")
