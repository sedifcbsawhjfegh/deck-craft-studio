# ============================================================================
# DeckCraft 动效参考渲染器（来源：已验证的五线样板，见 reference/deckcraft/motion-effects-playbook.md）
# 说明：这是参考实现，不是通用 CLI。文件头常量就是可调旋钮，改常量即可适配新画面。# 用途：u2netp 抠出人物 alpha（需 work/u2netp.onnx）→ work/seg_hikers.png
# ============================================================================
"""u2netp ONNX 抠图（无 rembg，纯 onnxruntime + numpy + PIL）"""
import numpy as np, os, sys
from PIL import Image
import onnxruntime as ort

MODEL = os.path.join(os.environ.get("DECK_MOTION_SAMPLES", os.getcwd()), "curve-v2", "work", "u2netp.onnx")
_sess = None

def session():
    global _sess
    if _sess is None:
        so = ort.SessionOptions()
        so.log_severity_level = 3
        _sess = ort.InferenceSession(MODEL, so, providers=['CPUExecutionProvider'])
    return _sess

def predict(img, box=None):
    """img: PIL RGB. box=(l,t,r,b) 裁剪后再抠。返回 float32 HxW alpha 0..1（原始图尺寸）"""
    full = img
    if box:
        img = img.crop(box)
    W, H = img.size
    s = img.resize((320, 320), Image.LANCZOS)
    x = np.asarray(s).astype(np.float32) / 255.0
    x = (x - np.array([0.485, 0.456, 0.406], np.float32)) / np.array([0.229, 0.224, 0.225], np.float32)
    x = x.transpose(2, 0, 1)[None]
    s_ = session()
    outs = s_.run(None, {s_.get_inputs()[0].name: x})
    m = outs[0][0, 0]
    m = (m - m.min()) / max(m.max() - m.min(), 1e-6)
    m = Image.fromarray((m * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    a = np.asarray(m).astype(np.float32) / 255.0
    if box:
        full_a = np.zeros((full.size[1], full.size[0]), np.float32)
        l, t, r, b = box
        full_a[t:b, l:r] = a
        a = full_a
    return a

def cut(img, alpha, thresh=0.5, soft=0.12, rgb=None):
    """alpha -> 硬边+软边 alpha；rgb 可替换成别的颜色数组"""
    a = np.clip((alpha - (thresh - soft)) / (2 * soft), 0, 1)
    src = np.asarray(img.convert('RGB')).astype(np.float32) if rgb is None else rgb
    out = np.zeros(src.shape[:2] + (4,), np.uint8)
    out[..., :3] = np.clip(src, 0, 255).astype(np.uint8)
    out[..., 3] = (a * 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')

if __name__ == '__main__':
    src = sys.argv[1]
    out = sys.argv[2]
    box = tuple(int(v) for v in sys.argv[3].split(',')) if len(sys.argv) > 3 and sys.argv[3] else None
    img = Image.open(src).convert('RGB')
    a = predict(img, box)
    rgba = cut(img, a)
    rgba.save(out)
    # preview on dark
    bg = Image.new('RGBA', img.size, (8, 15, 26, 255))
    Image.alpha_composite(bg, rgba).convert('RGB').save(out.replace('.png', '_prev.png'))
    print('ok', rgba.size)
