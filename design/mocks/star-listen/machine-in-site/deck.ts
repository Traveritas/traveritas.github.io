/* 听歌的小装置：两种样子，与机器七处可换的构件。
   构件的次序就是着色器里的号（src/scripts/deck-machine.js 的 S0–S6），只往后加、别改前面的：
   访客存下的拼法与分享出去的链接都是这七位号。 */
import type { Lang } from '../lib/i18n';

type Name = Record<Lang, string>;
export type DeckKind = 'octa' | 'machine';
export const KINDS: { id: DeckKind; name: Name }[] = [
  { id: 'octa', name: { zh: '八面', en: 'Octahedron' } },
  { id: 'machine', name: { zh: '机器', en: 'Machine' } },
];
export const PARTS: { name: Name; opts: Name[] }[] = [
  { name: { zh: '盒子', en: 'Case' }, opts: [{ zh: '完整', en: 'Whole' }, { zh: '扭层', en: 'Twisted' }, { zh: '裂开', en: 'Split' }] },
  { name: { zh: '窗', en: 'Window' }, opts: [{ zh: '浅窗', en: 'Shallow' }, { zh: '深窗', en: 'Deep' }, { zh: '穿洞', en: 'Through' }, { zh: '眼睑', en: 'Eyelid' }] },
  { name: { zh: '喇叭', en: 'Horn' }, opts: [{ zh: '浮圈', en: 'Rings' }, { zh: '花', en: 'Flower' }, { zh: '柱阵', en: 'Pillars' }] },
  { name: { zh: '顶上', en: 'Top' }, opts: [{ zh: '按键', en: 'Keys' }, { zh: '空中台阶', en: 'Steps' }, { zh: '六角柱', en: 'Columns' }, { zh: '触须', en: 'Feelers' }] },
  { name: { zh: '提手', en: 'Handle' }, opts: [{ zh: '提手', en: 'Handle' }, { zh: '断环', en: 'Open ring' }, { zh: '不要', en: 'None' }] },
  { name: { zh: '侧面', en: 'Side' }, opts: [{ zh: '曲柄', en: 'Crank' }, { zh: '抽屉', en: 'Drawer' }, { zh: '不要', en: 'None' }] },
  { name: { zh: '底下', en: 'Below' }, opts: [{ zh: '不要', en: 'None' }, { zh: '滴落', en: 'Drip' }, { zh: '腿', en: 'Legs' }] },
];
export const DEFAULT_PICK = '0311010';
export const validPick = (k: unknown): k is string => typeof k === 'string' && k.length === PARTS.length && [...k].every((c, i) => c >= '0' && +c < PARTS[i].opts.length);
