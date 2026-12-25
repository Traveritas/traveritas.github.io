/* 站上的曲子。一首 = 两面各一条 open（开场 + 一遍循环）与 loop，外加它的调。
   音效跟着曲子的调走（fx），换曲子时一起换，不会打架。加一首：放好成片、在这里添一行即可；
   一首曲子对应一颗星，换曲子在「声音」旁边的那只小装置里（src/scripts/deck.ts）。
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
  /** 它的那颗星：曲名、编曲的人、支有多宽、晶体的色、机器里那颗的色 */
  star: { zh: string; en: string; by: string; w: number; tint: number[]; rgb: number[] };
  /** 开屏预载估进度用（字节） */
  openBytes: { wake: number; dream: number };
}
export const TRACKS = {
  /** 未晞，钢琴（2026-12-24）：72 拍，开场 8 小节、循环 16 小节 */
  piano: { dir: '/audio/piano', version: '1acf6cb8', seam: 80 / 3, fx: 'piano', star: { zh: '未晞', en: 'Before the Dew Dries', by: 'Opus 5.6', w: 0.125, tint: [0.58, 0.8, 1.0], rgb: [138, 178, 226] }, openBytes: { wake: 621_000, dream: 587_000 } },
  /** 忘言，最初那首 */
  first: { dir: '/audio', version: BGM_VERSION, seam: OPEN_SEAM, fx: 'site', star: { zh: '忘言', en: 'Past Words', by: 'Opus 5.5 & Traveritas', w: 0.215, tint: [0.84, 0.6, 1.0], rgb: [186, 146, 222] }, openBytes: { wake: 785_000, dream: 953_000 } },
} satisfies Record<string, Track>;
export type TrackId = keyof typeof TRACKS;
export const DEFAULT_TRACK: TrackId = 'piano';
