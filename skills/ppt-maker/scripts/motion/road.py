# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 用途：光带几何（Catmull-Rom 控制点 → 带宽/描边路径），被 build_curve_layers.py import
# ============================================================================
"""Clean luminous road/ribbon renderer with crisp edges + glow. RGBA, supersampled."""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, math, os


def catmull_rom(pts, samples_per_seg=80):
    p = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for j in range(samples_per_seg):
            t = j / samples_per_seg
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append((x, y))
    out.append(tuple(pts[-1]))
    return out


def lerp(c1, c2, t):
    return tuple(c1[i] + (c2[i] - c1[i]) * t for i in range(3))


class Road:
    def __init__(self, ctrl, half_width=46.0, taper=0.15, size=(960, 540), scale=2):
        self.size, self.scale = size, scale
        S = scale
        self.W, self.H = size[0] * S, size[1] * S
        pts = np.array(catmull_rom([(x * S, y * S) for x, y in ctrl], 80), dtype=np.float64)
        d = np.gradient(pts, axis=0)
        ln = np.hypot(d[:, 0], d[:, 1]) + 1e-9
        self.nx, self.ny = -d[:, 1] / ln, d[:, 0] / ln
        n = len(pts)
        t = np.linspace(0, 1, n)
        self.w = (half_width * S) * (1 - taper * t) * (1 + 0.035 * np.sin(t * math.pi * 2.2))
        self.pts, self.n = pts, n

    def poly(self, factor=1.0, dy=0.0):
        p, nx, ny, w = self.pts, self.nx, self.ny, self.w
        L = [(p[i][0] + nx[i] * w[i] * factor, p[i][1] + ny[i] * w[i] * factor + dy) for i in range(self.n)]
        R = [(p[i][0] - nx[i] * w[i] * factor, p[i][1] - ny[i] * w[i] * factor + dy) for i in range(self.n)]
        return L + R[::-1]

    def mask(self, factor=1.0, blur=0.0, dy=0.0):
        m = Image.new('L', (self.W, self.H), 0)
        ImageDraw.Draw(m).polygon(self.poly(factor, dy), fill=255)
        if blur:
            m = m.filter(ImageFilter.GaussianBlur(blur))
        return m

    def grad(self, warm, cool, mid=None, fall=0.18):
        x0, x1 = self.pts[0][0], self.pts[-1][0]
        xs = np.arange(self.W, dtype=np.float32)[None, :].repeat(self.H, 0)
        t = np.clip((xs - x0) / (x1 - x0), 0, 1)
        ts = t * t * (3 - 2 * t)
        g = np.zeros((self.H, self.W, 3), np.float32)
        if mid is None:
            for i in range(3):
                g[..., i] = warm[i] * (1 - ts) + cool[i] * ts
        else:
            # warm -> hot mid -> cool, avoids muddy grey midpoint
            a = np.clip(ts / 0.5, 0, 1)
            b = np.clip((ts - 0.5) / 0.5, 0, 1)
            for i in range(3):
                g[..., i] = np.where(ts < 0.5,
                                     warm[i] * (1 - a) + mid[i] * a,
                                     mid[i] * (1 - b) + cool[i] * b)
        g *= (1.0 - fall * t)[..., None]
        return g

    def render(self, warm=(255, 168, 84), cool=(64, 168, 196),
               phase=0.0, glow=1.0, core=True, edge=True, sheen=True, opacity=1.0, mid=None):
        W, H, S = self.W, self.H, self.scale
        base = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        g = self.grad(warm, cool, mid)
        gb = np.clip(g * 1.45 + 36, 0, 255)  # brighter, hue-preserving

        def tint(mask, op, color=None):
            if color is None:
                arr = np.dstack([g, np.asarray(mask, np.float32) * op])
            else:
                arr = np.dstack([np.full((H, W, 3), 1.0, np.float32) * np.array(color, np.float32),
                                 np.asarray(mask, np.float32) * op])
            return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

        def tint_arr(mask, op, carr):
            arr = np.dstack([carr, np.asarray(mask, np.float32) * op])
            return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

        if glow > 0:
            base = Image.alpha_composite(base, tint(self.mask(2.2, 46 * S), 0.14 * glow))
            base = Image.alpha_composite(base, tint(self.mask(1.5, 22 * S), 0.26 * glow))
            base = Image.alpha_composite(base, tint(self.mask(1.12, 7 * S), 0.32 * glow))
        # solid body
        base = Image.alpha_composite(base, tint(self.mask(1.0, 1.0 * S), 1.0))
        # subtle inner lightening (hue-preserving)
        base = Image.alpha_composite(base, tint_arr(self.mask(0.80, 6 * S), 0.20, gb))
        if core:
            base = Image.alpha_composite(base, tint_arr(self.mask(0.30, 5 * S), 0.30, gb))
        if edge:
            rim = Image.new('L', (W, H), 0)
            rd = ImageDraw.Draw(rim)
            for f in (1.0, -1.0):
                pts = [(self.pts[i][0] + self.nx[i] * self.w[i] * f, self.pts[i][1] + self.ny[i] * self.w[i] * f) for i in range(self.n)]
                rd.line(pts, fill=120, width=max(1, int(1.5 * S)))
            rim = rim.filter(ImageFilter.GaussianBlur(1.1 * S))
            base = Image.alpha_composite(base, tint_arr(rim, 1.0, gb))
        if sheen:
            # smooth traveling highlight (no dotted sparkle); fades at wrap ends
            x0, x1 = self.pts[0][0], self.pts[-1][0]
            xs = np.arange(W, dtype=np.float32)[None, :].repeat(H, 0)
            xc = x0 + phase * (x1 - x0)
            sigma = (x1 - x0) * 0.13
            win = np.exp(-((xs - xc) / sigma) ** 2) * math.sin(math.pi * min(max(phase, 0.0), 1.0))
            m = np.asarray(self.mask(1.0, 3 * S), np.float32) * win
            base = Image.alpha_composite(base, tint_arr(m, 0.42, gb))
        if opacity < 1:
            arr = np.array(base).astype(np.float32)
            arr[..., 3] *= opacity
            base = Image.fromarray(arr.astype(np.uint8))
        if S != 1:
            base = base.resize(self.size, Image.LANCZOS)
        return base


if __name__ == '__main__':
    road = Road([(-120, 436), (180, 424), (400, 402), (600, 394), (780, 376), (1080, 352)])
    bg = Image.new('RGB', (960, 540), (8, 15, 26))
    r = road.render()
    bg.paste(r, (0, 0), r)
    bg.save(os.path.join(os.environ.get("DECK_MOTION_SAMPLES", os.getcwd()),
                         "curve-v2", "work", "road_test.png"))
    print('ok')
