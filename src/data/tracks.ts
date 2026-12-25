/* 站上的曲子。一首 = 两面各一条 open（开场 + 一遍循环）与 loop，外加它的调。
   音效跟着曲子的调走（fx），换曲子时一起换，不会打架。加一首：放好成片、在这里添一行即可；
   现在只放默认的那首，切换的入口还没做（sound.ts 的 setTrack 已经备好）。
   制作要求（两面同长、同相位、接缝）见 docs/design/bgm.md。 */
import { BGM_VERSION, OPEN_SEAM } from './bgm-assets';
import type { FxKey } from './fx-assets';

export interface Track {
  dir: string;
  /** 成片内容变了就改，浏览器才会取新的 */
  version: string;
  /** open 里开场与循环的边界（秒） */
  seam: number;
  fx: FxKey;
  /** 开屏预载估进度用（字节） */
  openBytes: { wake: number; dream: number };
}
export const TRACKS = {
  /** 柔软钢琴（2026-12-24）：72 拍，开场 8 小节、循环 16 小节 */
  piano: { dir: '/audio/piano', version: '1acf6cb8', seam: 80 / 3, fx: 'piano', openBytes: { wake: 621_000, dream: 587_000 } },
  /** 最初那首 */
  first: { dir: '/audio', version: BGM_VERSION, seam: OPEN_SEAM, fx: 'site', openBytes: { wake: 785_000, dream: 953_000 } },
} satisfies Record<string, Track>;
export type TrackId = keyof typeof TRACKS;
export const DEFAULT_TRACK: TrackId = 'piano';
