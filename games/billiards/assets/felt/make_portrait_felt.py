"""从横桌贴图生成竖桌贴图：逆时针转 90°（HEAD 到底部），消除转置后沿 x 的光照梯度，
再施加与原图一致的竖向光照（上亮下暗）。用法：python3 make_portrait_felt.py"""
from PIL import Image
import numpy as np, sys, os

D = os.path.dirname(os.path.abspath(__file__))
FELT_L, FELT_R, FELT_T, FELT_B = 86, 1257, 88, 668  # 横图里的台呢矩形

def smooth(v, k=41):
    ker = np.ones(k) / k
    return np.convolve(np.pad(v, k // 2, mode='edge'), ker, mode='valid')

def col_profile(a, x0, x1, y0, y1):
    # 每列中位亮度（中位数排除菱形/线/点等局部特征）
    lum = a[..., :3].mean(axis=2)[y0:y1, x0:x1]
    return smooth(np.median(lum, axis=0))

def make(src, dst):
    im = Image.open(src).convert('RGB')
    a = np.asarray(im).astype(np.float32) / 255.0
    # 原图行亮度曲线（上→下），作为新竖向光照的参考
    row_lum = np.median(a[FELT_T:FELT_B, FELT_L:FELT_R, :3].mean(axis=2), axis=1)
    row_lum = smooth(row_lum)
    light = row_lum / row_lum.max()  # 上亮下暗，范围 (0,1]

    # 转置：PIL rotate(90) 逆时针 → 原图左边(HEAD)到底部
    t = im.rotate(90, expand=True)
    b = np.asarray(t).astype(np.float32) / 255.0
    H, W = b.shape[:2]  # 1344 x 756
    # 转置后 felt 矩形：x'∈[FELT_T, FELT_B], y'∈[W - FELT_R, W - FELT_L]
    fx0, fx1, fy0, fy1 = FELT_T, FELT_B, im.width - FELT_R, im.width - FELT_L

    # 消除转置后的横向光照（原行亮度变成列亮度）
    col = col_profile(b, fx0, fx1, fy0, fy1)
    gain = np.clip(col.max() / np.maximum(col, 1e-3), 0.5, 2.5)
    # felt 列区间外推到整图宽度（木边与同列 felt 受同一盏灯照）
    gx = np.interp(np.arange(W), np.linspace(fx0, fx1 - 1, len(gain)), gain)
    flat = b * gx[None, :, None]

    # 施加竖向光照：light 长度 = felt 高度(FELT_B-FELT_T)，需拉伸到整图高度。
    # 用 felt 区间对齐：felt 行 → light 索引，木边外推 edge
    ys = np.arange(H)
    fy = np.clip((ys - fy0) / max(1, (fy1 - fy0 - 1)), 0, 1)
    li = np.interp(fy, np.linspace(0, 1, len(light)), light)
    # 保持平均亮度不变
    li = li / li[fy0:fy1].mean() * light.mean()
    out = flat * li[:, None, None]

    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(dst, quality=92)
    print('ok', dst, t.size)

if __name__ == '__main__':
    for n in ['emerald', 'blue', 'burgundy', 'slate', 'amber']:
        make(os.path.join(D, n + '.jpeg'), os.path.join(D, n + '-portrait.jpeg'))
