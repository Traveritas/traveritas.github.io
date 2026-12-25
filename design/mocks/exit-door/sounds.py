"""离站动画的声音：薄片套的门拆成几段。python sounds.py [site|piano] → sounds.js
in 进（七拍，0.84s 停住）· hold 停（可循环）· out 出（最后两拍 + 化白）· rev 留下（in 倒放，落回最初那一触）
full 一口气走完 · fullrev 从外面回来（整段倒放）"""
import sys, json, base64
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / 'sound-r4'))
sys.argv = [sys.argv[0], sys.argv[1] if len(sys.argv) > 1 else 'site']
from synth import *
for a_ in 'CFG':  # 缺的八度补齐
    for o_ in (5, 6, 7):
        if f'{a_}{o_}' not in N: N[f'{a_}{o_}'] = N[next(k for k in N if k[:-1] == a_)] * 2 ** (o_ - int(next(k for k in N if k[:-1] == a_)[-1]))
B = .12; TH = 7 * B; CNT = [1, 2, 3, 5, 8, 12, 18, 26, 40]
F = {'hi': N['C7'], 'mid': N['F6'], 'lo': N['C6'], 'big': N['F5']}; NOTES = ['F3', 'C4', 'G4', 'Ab4', 'Eb5', 'C6']
sil = lambda s=.01: np.zeros((int(s * SR), 2))
def beats(lo, hi, seed):
    b = sil()
    for i in range(lo, hi):
        r = rng('exit', i, seed)
        for j in range(CNT[i]):
            x = body('A', r, F['lo'] * 2 ** r.uniform(-.4, 1.2 + i * .05), .3 + .5 * r.random(), dur=.35, t=.45)
            b = put(b, x, (i - lo) * B + (0 if j == 0 else r.random() * .115), .8 / CNT[i] ** .62 * r.uniform(.4, 1), r.uniform(-.8, .8) * i / 9)
    return b
def pad(D, shape, seed, br=(1, .45, .22, .1), a=.05):
    p = sum(rub(N[n], D, rng('pad', seed, n), shape, 240, a, (1, 2, 3, 5), br) for n in NOTES); return p / np.abs(p).max()
def space(b, d, k=1.0):
    b = b.copy(); b = dip(filt(b, 'highpass', 90, 2)); h, w, n = PLACE['gate-nexus']; return put(fftconvolve(b, h, axes=0) * (n if d else w) * k, b)
def fade(y, a=.004, z=.05):
    y = y.copy(); m = int(a * SR); y[:m] *= np.linspace(0, 1, m)[:, None]; m = int(z * SR); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m))[:, None] ** 2; return y
def land(seed):  # 倒放的尽头：原来的第一触，正着、轻轻地落下
    r = rng('land', seed); return body('A', r, F['mid'] * .84, .7, dur=.5, t=.7)
END = TH + .5
def glide(x, f0, f1, T):  # 低通随时间走：三档之间按对数插值（f0 → f1）
    fs_ = np.geomspace(min(f0, f1), max(f0, f1), 5); ys = [filt(x, 'lowpass', f, 2) for f in fs_]; u = np.clip(np.arange(len(x)) / SR / T, 0, 1); u = u if f1 > f0 else 1 - u; p = u * 4; out = np.zeros_like(x)
    for i, y in enumerate(ys): out += y * np.clip(1 - np.abs(p - i), 0, 1)[:, None]
    return out
def settle(z, T, d, w=.30, k=.6):  # 落点：正着的一触，略带自己的空间
    q = land(1); return put(z, space(q / np.abs(q).max() * w, d, k), T - .002)
def inhale(T, d, P, amt=1.0):
    '''回吸：先把几触化进一片长余韵，再把余韵倒过来——只剩越来越近的吸气，听不到一颗颗被切断的碎响'''
    r = rng('inhale'); n = int(1.9 * SR); t = np.arange(n) / SR; src = sil(.3)
    for i, nn in enumerate(('F5', 'C6', 'G6')): src = put(src, hit('chip', N[nn], .8, r, dur=.9, t=2.2), i * .012, [1, .7, .4][i])
    ir = r.standard_normal((n, 2)); ir = filt(filt(ir, 'highpass', 260, 2), 'lowpass', 6500, 1) * np.exp(-t / .26)[:, None]
    y = fftconvolve(src, ir, axes=0)[:int(T * SR)][::-1]; y /= np.abs(y).max(); s = np.linspace(0, 1, len(y))[:, None]
    y = glide(y, 900, 9000, T) * np.clip(s / .12, 0, 1) ** 1.5; y = fade(y, .02, .012); return y / np.abs(y).max() * amt
def b_inhale(T, d, P): return settle(inhale(T, d, P, .5), T, d, .42)
def b_tape(T, d, P):
    '''卷带：起得慢，中间卷快，快到头时慢下来停稳。音高跟着走带速度弯'''
    src = fade(P['in' if T <= TH else 'full'][:int(T * SR)][::-1], .03, .01); n = len(src); u = np.linspace(0, 1, n)
    v = .42 + 1.15 * np.sin(np.pi * np.clip(u, 0, 1)) ** 1.3; v *= 1 + .012 * np.sin(2 * np.pi * 7 * u * T); p = np.cumsum(v); p = (p - p[0]) / (p[-1] - p[0]) * (n - 1)
    y = np.stack([np.interp(p, np.arange(n), src[:, c]) for c in (0, 1)], 1); y = np.tanh(filt(filt(y, 'lowpass', 4200, 2), 'highpass', 140, 1) / np.abs(src).max() * 1.6)
    ir = rng('tapeir').standard_normal((int(.22 * SR), 2)) * np.exp(-np.arange(int(.22 * SR)) / (.05 * SR))[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); y = y * .55 + fftconvolve(y, ir, axes=0)[:n] * .55  # 把碎响的断口抹开
    return settle(fade(y / np.abs(y).max() * .6, .03, .02), T, d, .36)
def b_home(T, d, P):
    '''归位：新写的一条。薄片正着响，由密到疏、由散到中，底下垫一口很轻的回吸'''
    r = rng('home'); z = inhale(T, d, P, .22); n = 9 if T <= TH else 13; seq = ['G6', 'C7', 'F6', 'G6', 'C6', 'F6', 'G5', 'C6', 'F5', 'G5', 'C6', 'G5', 'F5'][-n:]
    for i in range(n):
        u = i / n; s = T * u ** 1.75; x = body('A', r, N[seq[i]], .45 + .5 * u, dur=.45, t=.35 + .5 * u); z = put(z, x / np.abs(x).max(), s, .13 + .10 * u, (1 - u) * .7 * (-1) ** i)
    b = settle(z, T, d, .40); return space(b, d, .35)
BACK = {'inhale': b_inhale, 'tape': b_tape, 'home': b_home}
g = .55 / np.abs(beats(0, 9, 0)).max(); out = {}; site = {}; rep = []
for d, face in enumerate(('wake', 'dream')):
    P = {}
    en = put(beats(0, 7, 0) * g, pad(1.7, lambda v: np.where(v < .5, (v / .5) ** 2.6, np.clip((1 - v) / .5, 0, 1) ** 1.5), 1) * .20)
    P['in'] = space(en, d)
    L, X = 6.0, 1.5; p = pad(L + X, lambda v: .8 + .2 * np.sin(2 * np.pi * v * (L + X) / 3), 2, (1, .35, .12, .04), .03) * .16; n, x = int(L * SR), int(X * SR)
    p = space(p, d)[:n + x]; w = np.linspace(0, np.pi / 2, x)[:, None]; lp = p[:n].copy(); lp[:x] = lp[:x] * np.sin(w) + p[n:n + x] * np.cos(w); P['hold'] = lp
    ex = beats(7, 9, 0) * g; ex = put(ex, pad(2.6, lambda v: np.where(v < .19, (v / .19) ** 2, np.clip((1 - v) / .81, 0, 1) ** 2.2), 3, (1, .6, .4, .25), .12) * .52)
    h = body('A', rng('big'), F['big'], 1.2, 1.5, dur=1.2, t=1.8); P['out'] = space(put(ex, h * .4 / np.abs(h).max(), .5), d)
    P['full'] = put(P['in'], P['out'], TH)
    def rev(y, T):  # 倒放的每一刻都要和画面对得上：缓冲里第 s 秒 = 画面走到 T − s
        z = y[:int(T * SR)][::-1]; z = fade(z, .03, .002); q = land(1); return put(z, space(q * .16 / np.abs(q).max(), d, .5), T - .002)
    P['raw'] = rev(P['in'], TH); P['fullraw'] = rev(P['full'], END)
    for nm, fn in BACK.items():
        for pre, T in (('', TH), ('full', END)): P[pre + nm] = fn(T, d, P)
    k = 10 ** ((-13 - ku(P['full'])) / 20)  # 比 NEXUS 那一条轻 3 dB：外链会点得更勤
    for n_, y in P.items():
        if n_.replace('full', '', 1) in BACK: y = y * 10 ** ((ku(P['raw']) - 1.5 - ku(y)) / 20)  # 三条回程一样响，比原来那条略轻
        if n_ != 'hold': y = fade(y, .0005, .06)
        y = y * k; pk = np.abs(y).max(); assert pk < .95, (n_, pk)
        out.setdefault(n_, {})[face] = base64.b64encode(mp3(y) if n_ != 'hold' else subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', '48000', '-i', '-', '-c:a', 'flac', '-ar', '48000', '-sample_fmt', 's16', '-f', 'flac', '-'], input=y.astype(np.float32).tobytes(), capture_output=True, check=True).stdout).decode()
        site.setdefault(n_, {})[face] = mp3(y, 5)
        rep.append(f'{face:6}{n_:8} {stat(y)}  亮/闷{bal(y):6.1f}')
    for id in ('tap', 'hover'): out.setdefault(id, {})[face] = base64.b64encode(mp3(finish('A', id, cue('A', id, 0, 'open'), face, 'open'))).decode()
if __name__ == '__main__': (Path(__file__).parent / 'sounds.js').write_text('window.SND=' + json.dumps(out), encoding='utf8'); print('\n'.join(rep))
