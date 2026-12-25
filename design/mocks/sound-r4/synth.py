"""音效 r4 —— 同一件东西，被不同方式碰到。不写旋律。
python synth.py piano|site  →  data-<调>.js（现役 + 三套 × 三种空间，base64 mp3）+ report-<调>.txt

每次触碰 = 接触力（长短决定亮度）× 物体的模态（决定材质与大小）→ 一间小屋子。
A 薄片：薄晶片，非谐泛音，亮、短，落在音乐上方
B 树脂：半透明树脂块，低而圆，几乎没有音高
C 共振：干的一触；余下的是屋里几根弦被带响（弦的音取自站内音乐的调）"""
import base64, json, math, subprocess, sys, zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
SR = 48000; HERE = Path(__file__).parent; ROOT = HERE.parents[2]
# 调：site = 站上现在的曲子（F 小调一带）；piano = 钢琴版（D 大调一带），每个音挪到最近的 D 五声音阶（D E F# A B），物体大小几乎不变
PIANO = {'F': 1, 'Ab': 1, 'Bb': 1, 'C': 2, 'Eb': 1, 'G': 2}
BASE = dict(F2=41, C3=48, F3=53, Ab3=56, Bb3=58, C4=60, Eb4=63, F4=65, G4=67, Ab4=68, Bb4=70, C5=72, Eb5=75, F5=77, G5=79, Ab5=80, C6=84, Eb6=87, F6=89, Ab6=92, C7=96)
KEY = sys.argv[1] if len(sys.argv) > 1 else 'piano'
N = {n: 440 * 2 ** ((i + (PIANO[n[:-1]] if KEY == 'piano' else 0) - 69) / 12) for n, i in BASE.items()}
# 空间：box = 上一版，全部共用一间小屋；open = 打开闷住的频段，每件事各有各的空间；dry = 和 open 同样的音，完全不加空间
SPACES = ('open', 'dry', 'box')

def rng(*k): return np.random.default_rng(zlib.crc32(repr(k).encode()))
def filt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x, axis=0)

def force(ms, r, rough=0.0):
    """接触力：半正弦鼓包；越短越亮。rough = 表面的细沙感"""
    n = max(3, int(ms / 1000 * SR)); p = np.sin(np.pi * np.arange(n) / n) ** 1.5; p /= p.sum()
    return p * (1 + rough * r.standard_normal(n)) if rough else p

# 各材质的模态：频率比、相对强弱、衰减（秒，按基频）、高频多吃掉多少
MAT = {
    'chip':  dict(r=[1, 2.32, 2.74, 4.25, 5.1, 6.63, 8.2, 9.38], a=[.75, .8, .5, .6, .38, .36, .24, .2], t=.18, damp=.85),
    'resin': dict(r=[1, 1.58, 2.24, 2.92, 3.7, 4.6], a=[1, .55, .35, .22, .12, .07], t=.055, damp=1.25),
    'stone': dict(r=[1, 1.71, 2.63, 3.42, 4.9, 6.1], a=[.8, 1, .6, .45, .3, .2], t=.022, damp=.7),
}
def hit(mat, f, ms, r, dur=.6, t=1.0, rough=.0, width=.5, where=None):
    """敲在 where（0–1）处：位置决定各模态拿到多少力，所以每次碰都不一样"""
    m = MAT[mat]; n = int(dur * SR); out = np.zeros((n, 2)); x = np.zeros(n); fo = force(ms, r, rough); x[:len(fo)] = fo
    p = r.uniform(.18, .42) if where is None else where
    for i, (q, a) in enumerate(zip(m['r'], m['a'])):
        fi = f * q * (1 + r.normal(0, .0025))
        if fi > 17000: continue
        tau = m['t'] * t / q ** m['damp']; g = a * (.35 + .65 * abs(math.sin(math.pi * (i + 1) * p)))
        pan = np.clip(r.normal(0, width * .55) * min(1, fi / 900), -.8, .8)
        for s in (-1, 1):  # 真实物体不会绝对对称：每个模态劈成极近的两支，尾巴会轻轻起伏
            w = 2 * math.pi * fi * (1 + s * .0011) / SR; d = math.exp(-1 / (tau * SR))
            y = lfilter([math.sin(w) * d], [1, -2 * d * math.cos(w), d * d], x) * g * .5
            out[:, 0] += y * math.cos((pan + s * .12 + 1) * math.pi / 4); out[:, 1] += y * math.sin((pan + s * .12 + 1) * math.pi / 4)
    return out

def rub(f, dur, r, shape, q=60, air=.0, parts=(1, 2.32, 4.25), bright=(1, .35, .12)):
    """摩擦激起的持续音：窄带噪声推着模态走，音头音尾由 shape 决定（像沿杯口走一圈）"""
    n = int(dur * SR); e = shape(np.linspace(0, 1, n))[:, None]; out = np.zeros((n, 2))
    for k, a in zip(parts, bright):
        fi = f * k; bw = fi / q; nz = r.standard_normal((n, 2)); nz[:, 1] = .55 * nz[:, 0] + .83 * nz[:, 1]
        y = filt(nz, 'bandpass', [fi - bw / 2, fi + bw / 2], 1); out += a * y / (y.std() + 1e-9)
    if air: y = filt(r.standard_normal((n, 2)), 'bandpass', [1800, 7000], 1); out += air * y / y.std()
    return out * e * .12

def strings(x, notes, r, t=.9, bright=2600, lo=120):
    """余弦：一排细弦，只被 x 带响，不单独弹"""
    n = len(x) + int(t * 1.6 * SR); src = np.zeros(n); src[:len(x)] = filt(x.mean(1), 'highpass', 90, 1); out = np.zeros((n, 2))
    for nm in notes:
        f = N[nm]
        for s in (-1, 1):
            d = max(2, SR / (f * (1 + s * .0009))); k = int(d); fr = d - k; a = np.zeros(k + 2); a[0] = 1; g = 10 ** (-3 * d / SR / t)
            a[k] = -g * (1 - fr); a[k + 1] = -g * fr
            y = lfilter([1], a, src); pan = r.uniform(-.7, .7) * .8 + s * .2
            out[:, 0] += y * math.cos((np.clip(pan, -1, 1) + 1) * math.pi / 4); out[:, 1] += y * math.sin((np.clip(pan, -1, 1) + 1) * math.pi / 4)
    return filt(filt(out, 'lowpass', bright, 1), 'highpass', lo, 1) / len(notes)

def room(size, dark, seed):
    """小屋子：6 个早反射 + 高频先散掉的尾巴。昼近而干，夜远一点、暗一点"""
    r = rng('room', seed); n = int(size * 1.3 * SR); t = np.arange(n) / SR; h = np.zeros((n, 2))
    for lo, hi, k in [(150, 900, 1), (900, 3200, .62), (3200, 9000, .34 if dark else .5)]:
        h += .5 * filt(r.standard_normal((n, 2)), 'bandpass', [lo, hi]) * np.exp(-6.9 * t / (size * k))[:, None]
    h *= np.minimum(1, t / .012)[:, None]; h /= np.sqrt((h ** 2).sum(0)).mean()
    for i in range(6): h[int(r.uniform(.004, .028) * SR), i % 2] += r.choice([-1, 1]) * .5 / (1 + i * .5)
    return h
ROOMS = {'wake': room(.32, 0, 1), 'dream': room(.95, 1, 2)}

def put(b, x, at=0.0, g=1.0, pan=0.0):
    i = int(at * SR); need = i + len(x)
    if need > len(b): b = np.vstack([b, np.zeros((need - len(b), 2))])
    b[i:need] += x * g * [min(1, 1 - pan), min(1, 1 + pan)]; return b

def ku(x):
    """K 加权后最响的 100ms（dB）——短音按这个对响度"""
    y = filt(np.vstack([x, np.zeros((SR // 5, 2))]), 'highpass', 60, 2); y = y + .58 * filt(y, 'highpass', 1700, 1)
    p = np.cumsum((y ** 2).sum(1)); w = SR // 10; return 10 * math.log10((p[w:] - p[:-w]).max() / w + 1e-12)

# 轻重是一张表：碰得越随手越轻，越像一件事越重
LEVEL = {'ring-tick': -38, 'hover': -37, 'sec-articles': -32, 'sec-moments': -32, 'sec-projects': -32, 'back': -30, 'tap': -29, 'outlink': -28, 'confirm': -27, 'star-close': -29, 'star-open': -27, 'unlock': -26, 'flip-dream': -25, 'flip-wake': -25, 'gate-nexus': -23}
TAKES = {'ring-tick': 4, 'hover': 4, 'tap': 4, 'back': 3, 'confirm': 2}
SETS = 'ABC'

def spark(r, ms=1.6, lo=3500):
    """碰上那一瞬的空气声：一两毫秒，只在最上面"""
    n = int(ms * 5 / 1000 * SR); x = filt(r.standard_normal((n, 2)), 'highpass', lo, 2) * np.exp(-np.arange(n) / (ms / 1000 * SR))[:, None]; return x / np.abs(x).max()

def body(S, r, f, ms, w=1.0, rough=0., sp='open', **k):
    """这一套的「一触」。f 是物体大小（以 A 的基频说），w 是用力"""
    two = lambda x, y, g: put(x.copy(), y, 0, g); bx = sp == 'box'
    if S == 'A':
        x = two(hit('chip', f * 1.33, ms * .5, r, rough=rough, **k), hit('stone', 1300, ms, r, dur=.12), .28 * w); a = .10
    elif S == 'B':  # 树脂的闷来自只剩底：接触再利落些，让上面的模态也出来，低处才圆而不糊
        x = two(hit('resin', f * (.17 if bx else .24), ms * (3.2 if bx else 1.5), r, rough=rough, **{**k, 't': k.get('t', 1) * (1.15 if bx else .95)}), hit('chip', f * (.5 if bx else .8), ms * (1.8 if bx else .8), r, dur=.3, t=.35), .16 if bx else .42); a = .24
    else:
        x = two(hit('stone', f * (.42 if bx else .62), ms * (1.5 if bx else .7), r, dur=.15, rough=rough), hit('resin', f * .13, ms * 3, r, dur=.25), .35 if bx else .16); a = .12
    return x if bx else put(x, spark(r), 0, a * np.abs(x).max() * np.clip((.5 / ms) ** .5, .8, 1.2))

def ring(S, x, notes, r, g=.5, t=.7, sp='box'):
    if S != 'C': return x
    y = strings(x, notes, r, t) if sp == 'box' else strings(x, notes, r, t * 1.25, 6500, 240); k = np.abs(x).max() / (np.abs(y).max() + 1e-9); return put(put(np.zeros((0, 2)), x), y, 0, g * k)

def cue(S, id, take, sp):
    r = rng(S, id, take); b = np.zeros((0, 2)); J = lambda s=.02: 1 + r.normal(0, s)
    F = {'hi': N['C7'], 'mid': N['F6'], 'lo': N['C6'], 'big': N['F5']}
    H = lambda *a, **k: body(S, r, *a, sp=sp, **k); ring = lambda *a: globals()['ring'](*a, sp=sp)
    if id == 'ring-tick':   # 一格齿：只有接触，几乎没有余音
        b = put(b, H(F['hi'] * J(.03), .22 * J(.1), .5, dur=.14, t=.16))
    elif id == 'hover':     # 指腹掠过：没有敲，只有极短的一擦
        b = put(b, H(F['mid'] * J(.03), 2.4, .1, rough=1.2, dur=.4, t=.55)); b = ring(S, b, ['F4', 'C5'], r, .35, .5)
    elif id == 'tap':       # 指甲轻点，松手有一点回弹
        b = put(b, H(F['mid'] * J(), .42 * J(.1), dur=.4, t=.6)); b = put(b, H(F['hi'] * J(), .3, dur=.2, t=.25), .062 * J(.08), .22); b = ring(S, b, ['F4', 'Ab4', 'C5'], r, .4, .5)
    elif id == 'back':      # 同一件东西被放回去：先轻后实，更低、更闷
        b = put(b, H(F['mid'] * .84 * J(), .8, dur=.2, t=.25), 0, .35); b = put(b, H(F['lo'] * .84 * J(), 1.1 * J(.1), dur=.35, t=.38), .05 * J(.08)); b = ring(S, b, ['F3', 'C4'], r, .35, .45)
    elif id == 'confirm':   # 点实了：重一点，敲在更大的一块上，余音留到旧页退场（280ms）
        b = put(b, H(F['lo'] * J(.01), .5, 1.3, dur=.9, t=1.25)); b = put(b, H(F['mid'] * 1.02, .6, dur=.6, t=.7), .028, .4, .3); b = ring(S, b, ['F3', 'C4', 'Ab4', 'Eb5'], r, .55, .9)
    elif id == 'outlink':   # 往外弹开：两触，第二触更小更远、偏到右边
        b = put(b, H(F['mid'], .42, dur=.4, t=.55), 0, 1, -.15); b = put(b, H(F['hi'] * 1.12, .28, dur=.5, t=.8), .095, .55, .55); b = ring(S, b, ['C4', 'G4', 'C5'], r, .4, .7)
    elif id in ('star-open', 'star-close'):
        # 六支先后张开 / 收拢：间隔像落下的骰子，越来越疏（或越来越密），不排成音阶
        op = id == 'star-open'; ts = np.array([0, .035, .078, .13, .195, .28]) if op else np.array([0, .07, .125, .165, .195, .215])
        for i, a in enumerate(ts):
            u = i / 5 if op else 1 - i / 5; b = put(b, H((F['lo'] + (F['hi'] - F['lo']) * [.5, .1, .8, .3, 1, .6][i] * .8) * J(.02), .35 + .3 * (1 - u), dur=.6, t=.5 + .5 * u), a, (.45 + .55 * (1 - i / 6)) if op else .4 + .1 * i, [-.5, .4, -.2, .6, 0, -.35][i])
        if not op: b = put(b, H(F['lo'] * .8, 1.1, dur=.3, t=.3), .27, .9)
        b = ring(S, b, ['F3', 'C4', 'Ab4', 'Bb4'] if op else ['F3', 'C4'], r, .5 if op else .35, 1. if op else .5)
    elif id == 'sec-articles':  # 双锥：细长、薄，一触，尾巴最长
        b = put(b, H(F['hi'] * .92, .5, dur=1.0, t=1.5)); b = ring(S, b, ['C5', 'G5'], r, .5, .9)
    elif id == 'sec-moments':   # 不规则多面体：滚了半圈，两三个面先后着地
        for a, f, g, p in [(0, 1.0, .8, -.25), (.058, 1.31, .55, .3), (.1, .93, .3, 0)]: b = put(b, H(F['mid'] * f, .5, dur=.7, t=.9), a, g, p)
        b = ring(S, b, ['Ab4', 'Eb5'], r, .5, .8)
    elif id == 'sec-projects':  # 立方：实、重，平平地坐下
        b = put(b, H(F['lo'] * .9, .9, 1.6, dur=.8, t=.9)); b = put(b, H(F['lo'] * 1.37, .7, dur=.5, t=.5), .014, .5); b = ring(S, b, ['F3', 'C4'], r, .5, .8)
    elif id == 'unlock':        # 音效第一次响：静里先一擦，然后点亮
        sh = lambda u: np.sin(np.pi * np.clip(u, 0, 1) ** .6) ** 2
        b = put(b, rub(F['mid'] * (.25 if S != 'A' else .5), .75, r, sh, 90, .12), 0, .02); b = put(b, H(F['lo'], .5, dur=1.1, t=1.5), .30); b = put(b, H(F['hi'], .4, dur=.9, t=1.2), .34, .4, .3); b = ring(S, b, ['F3', 'C4', 'Ab4', 'Eb5'], r, .7, 1.2)
    elif id in ('flip-dream', 'flip-wake'):
        # 换面：不是上下行音阶，是整间屋子的亮度在变——先一触，和声一直都在，只是合上 / 打开
        dr = id == 'flip-dream'; D = 2.1; n = int(D * SR); u = np.linspace(0, 1, n)[:, None]; pad = np.zeros((n, 2)); mul = {'A': 2, 'B': .5, 'C': 1}[S]
        for i, nm in enumerate(['F3', 'C4', 'Ab4', 'Eb5']): pad += rub(N[nm] * mul, D, r, lambda v: np.sin(np.pi * v ** (.55 if dr else .8)) ** 1.5, 220, 0 if sp == 'box' else .05, *(((1, 2, 3), (1, .3, .12)) if sp == 'box' else ((1, 2, 3, 5, 8), (1, .5, .34, .22, .12)))) * (.9 - .15 * i)
        lo = filt(pad, 'lowpass', (520 if sp == 'box' else 900) * max(1, mul), 2); hi = pad - lo; k = u if dr else (1 - u if sp == 'box' else np.clip(1 - u * 1.9, 0, 1))  # 天亮要亮得早，别等到快收尾
        pad = lo * (.55 + .45 * k) + hi * (1 - k) ** 1.5 * 1.2; pad *= .5 / np.abs(pad).max()
        h = H(F['lo'], .55, dur=1., t=1.3); h *= .5 / np.abs(h).max(); b = put(b, pad); b = put(b, h, 0 if dr else .95, .7)
        h2 = H(F['big'], 1.6, dur=.6, t=.7); h2 *= .4 / np.abs(h2).max(); b = put(b, h2, 1.0 if dr else 0, .8 if dr or sp == 'box' else .3)
        b = ring(S, b, ['F3', 'C4', 'Ab4'], r, .25, 1.2)
    elif id == 'gate-nexus':
        # 门的九拍，每拍 120ms，格子数 1 2 3 5 8 12 18 26 40：每拍落下同样多的细触点，密到连成一片，1.34s 化白
        for i, c in enumerate([1, 2, 3, 5, 8, 12, 18, 26, 40]):
            for j in range(c):
                f = F['lo'] * 2 ** r.uniform(-.4, 1.2 + i * .05); b = put(b, H(f, .3 + .5 * r.random(), dur=.35, t=.45), i * .12 + (0 if j == 0 else r.random() * .115), .8 / c ** .62 * r.uniform(.4, 1), r.uniform(-.8, .8) * i / 9)
        b *= .55 / np.abs(b).max(); D = 2.9; mul = {'A': 1, 'B': .5, 'C': 1}[S]; pad = sum(rub(N[nm] * mul, D, r, lambda v: np.where(v < .46, (v / .46) ** 3, np.clip(1 - (v - .46) / .54, 0, 1) ** 2), 240, .05, (1, 2, 3, 5), (1, .45, .22, .1)) for nm in ['F3', 'C4', 'G4', 'Ab4', 'Eb5', 'C6'])
        b = put(b, pad * .6 / np.abs(pad).max()); h = H(F['big'], 1.2, 1.5, dur=1.2, t=1.8); b = put(b, h * .5 / np.abs(h).max(), 1.34); b = ring(S, b, ['F2', 'F3', 'C4', 'Ab4', 'Eb5'], r, .25, 1.6)
    return b

WET = {'A': (.13, .34), 'B': (.10, .26), 'C': (.09, .22)}
def air(size, lo, pre, seed):
    """敞开的空间：没有低处的嗡，也没有贴脸的早反射，隔一小会儿才有一点亮的余韵"""
    r = rng('air', seed); n = int(size * 1.2 * SR); t = np.arange(n) / SR; h = np.zeros((n, 2))
    for a, b, k, g in [(lo, 1800, .8, .5), (1800, 5200, 1, .7), (5200, 13000, .55, .5)]: h += g * filt(r.standard_normal((n, 2)), 'bandpass', [a, b]) * np.exp(-6.9 * t / (size * k))[:, None]
    h *= np.minimum(1, t / .03)[:, None]; h /= np.sqrt((h ** 2).sum(0)).mean(); return np.vstack([np.zeros((int(pre * SR), 2)), h])
def taps(*ts):
    """几面各在一处的反射：(秒, 左右, 大小)"""
    h = np.zeros((int((max(t for t, *_ in ts) + .002) * SR), 2))
    for t, p, g in ts: h[int(t * SR)] += [g * min(1, 1 - p), g * min(1, 1 + p)]
    return h
# 每件事在哪儿发生：(空间, 昼的量, 夜的量)。手边的事就在手边，没有空间
PLACE = {
    'ring-tick': None, 'tap': None, 'back': None,
    'hover': (air(.5, 1500, .012, 1), .05, .12),                                  # 掠过：只带起一点最上面的气
    'confirm': (air(1.1, 700, .035, 2), .07, .16), 'unlock': (air(1.8, 600, .04, 3), .12, .22),
    'outlink': (taps((.11, .8, .30), (.23, .95, .16), (.37, 1, .08)), .8, 1.2),      # 往右边越去越远
    'star-open': (air(1.3, 900, .03, 4), .09, .18), 'star-close': (air(.35, 900, .01, 5), .05, .09),
    'sec-articles': (taps((.09, -.6, .22), (.19, .6, .14), (.31, -.7, .08), (.45, .7, .045)), 1, 1.6),  # 细长：两壁之间来回
    'sec-moments': (air(.8, 1600, .02, 6), .10, .2),                              # 散开
    'sec-projects': (taps((.021, .5, .22), (.034, -.4, .16)), .7, 1),                 # 立方：近处两面硬墙
    'flip-dream': (air(3.0, 350, .05, 7), .16, .26), 'flip-wake': (air(2.4, 500, .05, 8), .16, .22), 'gate-nexus': (air(3.4, 450, .06, 9), .2, .26),
}
def dip(x, f=380, q=.8, db=-4):
    a = 10 ** (db / 40); w = 2 * math.pi * f / SR; al = math.sin(w) / 2 / q; b0 = [1 + al * a, -2 * math.cos(w), 1 - al * a]; a0 = [1 + al / a, -2 * math.cos(w), 1 - al / a]
    return lfilter(np.array(b0) / a0[0], np.array(a0) / a0[0], x, axis=0)
def finish(S, id, b, face, sp):
    b = b / np.abs(b).max(); d = face == 'dream'
    if sp == 'box':
        b = filt(b, 'highpass', 70, 2)
        if d: b = filt(b, 'lowpass', {'A': 6500, 'B': 3200, 'C': 4200}[S], 1)
        wet = fftconvolve(b, ROOMS[face], axes=0); y = put(wet * WET[S][d] * (.45 if id == 'ring-tick' else 1), b)
    else:
        b = dip(filt(b, 'highpass', 90, 2))
        if d: b = .72 * b + .28 * filt(b, 'lowpass', 3000, 1)  # 夜：只收一点点亮，不再整个蒙上
        y = b; pl = PLACE[id]
        if sp == 'open' and pl: y = put(fftconvolve(b, pl[0], axes=0) * pl[1 + d], b)
    e = np.abs(y).max(1); last = np.where(e > e.max() * 10 ** (-56 / 20))[0][-1]; y = y[:last + 1]
    m = min(len(y), int(.03 * SR)); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m))[:, None] ** 2
    y *= 10 ** ((LEVEL[id] + 13 + (S == 'B') * 2 - ku(y)) / 20); pk = np.abs(y).max()
    if pk > .8: y = np.tanh(y / .8 * 1.0) * .8 if pk < 1.6 else y * .8 / pk
    return y

def mp3(y, q=3):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', '48000', '-i', '-', '-codec:a', 'libmp3lame', '-q:a', str(q), '-f', 'mp3', '-'], input=y.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
def stat(y):
    m = y.mean(1); n = len(m); X = np.abs(np.fft.rfft(m, max(n, SR))) ** 2; f = np.fft.rfftfreq(max(n, SR), 1 / SR); e = np.abs(m); a = np.where(e > e.max() * .5)[0][0] / 48
    return f"{n / SR:5.2f}s  起音{a:6.1f}ms  重心{(X * f).sum() / X.sum():6.0f}Hz  K{ku(y):6.1f}  峰{20 * math.log10(np.abs(y).max()):6.1f}  单声道{10 * math.log10((m ** 2).sum() * 2 / (y ** 2).sum()):5.1f}dB"

# 站上现役各处触发时的增益（playFx 的 gain），对照时按真实音量放
NOWG = {'hover': .62, 'ring-tick': .52, 'tap': .9, 'back': .88, 'outlink': .9}
def bal(y):
    X = np.abs(np.fft.rfft(y.mean(1), SR)) ** 2; f = np.fft.rfftfreq(max(SR, 1), 1 / SR); g = lambda a, b: X[(f >= a) & (f < b)].sum(); return 10 * math.log10(g(2500, 14000) / g(150, 700))
def main():
    jobs = [(p, S, i, t, f) for p in SPACES for S in SETS for i in LEVEL for t in range(TAKES.get(i, 1)) for f in ('wake', 'dream')]
    def go(j):
        p, S, i, t, f = j; y = finish(S, i, cue(S, i, t, p), f, p); return j, mp3(y), stat(y) + f'  亮/闷{bal(y):6.1f}dB'
    with ThreadPoolExecutor(8) as ex: res = list(ex.map(go, jobs))
    D = {p: {S: {i: {'wake': [], 'dream': []} for i in LEVEL} for S in SETS} for p in SPACES}; rep = []
    for (p, S, i, t, f), m, st in res: D[p][S][i][f].append(base64.b64encode(m).decode()); rep.append(f'{p:5}{S} {i:13}{f:6}{t}  {st}')
    D['now'] = {}
    for i in LEVEL:
        raw = subprocess.run(['git', 'show', f'1d09329:public/audio/fx/{i}.mp3'], cwd=ROOT, capture_output=True, check=True).stdout  # 换上薄片之前的那一套
        y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'], input=raw, capture_output=True).stdout, np.float32).reshape(-1, 2) * NOWG.get(i, 1)
        D['now'][i] = {'both': [base64.b64encode(raw).decode()], 'gain': NOWG.get(i, 1), 'eq': 10 ** ((LEVEL[i] + 13 - ku(y)) / 20)}; rep.append(f'now    {i:13}      {stat(y)}')
    (HERE / f'data-{KEY}.js').write_text(f'(window.FXK??={{}}).{KEY}=' + json.dumps(D), encoding='utf8'); (HERE / f'report-{KEY}.txt').write_text('\n'.join(rep), encoding='utf8')
    print(KEY, (HERE / f'data-{KEY}.js').stat().st_size // 1024, 'KB')
if __name__ == "__main__": main()
