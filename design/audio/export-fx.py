"""交互音效的成片：薄片（A）· 每件事各有各的空间。
源：design/mocks/sound-r4/synth.py（一触一触怎么响）与 design/mocks/exit-door/sounds.py（离站的门拆成几段）。
  python design/audio/export-fx.py            # 两种调都出：piano（D 大调一带）/ site（F 小调一带）
出：public/audio/fx/<调>-<wake|dream>-<main|exit>.bin —— 一面一包，包里是首尾相接的 mp3，
    切点写在 src/data/fx-assets.ts（生成物，要一起提交）。main = 各处的一触；exit = 离站那几段，晚一步再取。"""
import base64, hashlib, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'public/audio/fx'; KEYS = ('piano', 'site'); FACES = ('wake', 'dream')
EXIT = {'exit-in': 'in', 'exit-hold': 'hold', 'exit-out': 'out', 'exit-full': 'full', 'exit-back': 'raw', 'exit-fullback': 'fullraw'}  # 站上的名字 → sounds.py 里的名字（回程用原声直接倒放的那条）

def one(key):
    sys.argv = [sys.argv[0], key]; sys.path.insert(0, str(ROOT / 'design/mocks/exit-door'))
    import sounds as X  # 它会带进 synth，并按 sys.argv 定调
    ids = list(X.LEVEL); jobs = [(f, i, t) for f in FACES for i in ids for t in range(X.TAKES.get(i, 1))]
    with ThreadPoolExecutor(6) as ex: made = dict(zip(jobs, ex.map(lambda j: X.mp3(X.finish('A', j[1], X.cue('A', j[1], j[2], 'open'), j[0], 'open'), 5), jobs)))
    idx = {}
    for f in FACES:
        for pack in ('main', 'exit'):
            blob = b''; tab = {}
            clips = [(i, made[f, i, t]) for i in ids for t in range(X.TAKES.get(i, 1))] if pack == 'main' else [(n, X.site[src][f]) for n, src in EXIT.items()]
            for n, b in clips: tab.setdefault(n, []).append([len(blob), len(b)]); blob += b
            (OUT / f'{key}-{f}-{pack}.bin').write_bytes(blob); idx[f'{key}-{f}-{pack}'] = tab
    assert not set(ids) & set(EXIT)  # 两包共用一张名字表，重名会互相盖掉
    print(json.dumps({'ids': ids, 'idx': idx}))

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(2) as ex: res = list(ex.map(lambda k: json.loads(subprocess.run([sys.executable, __file__, '--one', k], capture_output=True, check=True, text=True).stdout.splitlines()[-1]), KEYS))
    ids = res[0]['ids']; idx = {k: v for r in res for k, v in r['idx'].items()}; h = hashlib.sha256()
    for k in idx: h.update((OUT / f'{k}.bin').read_bytes())
    u = lambda xs: ' | '.join(f"'{x}'" for x in xs)
    (ROOT / 'src/data/fx-assets.ts').write_text(f"""/* 本文件由 design/audio/export-fx.py 生成，勿手改。
   成片在 public/audio/fx/：<调>-<面>-<main|exit>.bin，一包里首尾相接放着多条 mp3，FX_INDEX 记每条的 [起点, 长度]（字节）。
   同一个名字有几条的，是同一触的几次「不同的碰法」，运行时轮着挑。重跑后记得一起提交。 */
export const FX_VERSION = '{h.hexdigest()[:8]}';
export type FxKey = {u(KEYS)};
export type FxId = {u(ids)};
/** 离站的门：进（七拍停住）/ 停着（循环）/ 出 / 一口气走完 / 从停处倒回 / 从头倒回 */
export type ExitClip = {u(EXIT)};
export const FX_INDEX: Record<string, Partial<Record<FxId | ExitClip, [number, number][]>>> = {json.dumps(idx, separators=(',', ':'))};
""", encoding='utf8')
    for k in idx: print(f"{k:20}{(OUT / f'{k}.bin').stat().st_size / 1024:7.1f} KB  {sum(map(len, idx[k].values()))} 条")
if __name__ == '__main__': one(sys.argv[2]) if '--one' in sys.argv else main()
