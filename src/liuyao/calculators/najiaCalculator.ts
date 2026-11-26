import type {
  DiZhi,
  HexagramEntry,
  KeyChangSheng,
  LiuQin,
  LiuShen,
  TianGan,
  TrigramName,
  WuXing
} from '../types';

export const TIANGAN_LIST: readonly TianGan[] = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const DIZHI_LIST: readonly DiZhi[] = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const LIUQIN_LIST: readonly LiuQin[] = ['父母', '兄弟', '子孙', '妻财', '官鬼'];
export const LIUSHEN_LIST: readonly LiuShen[] = ['青龙', '朱雀', '勾陈', '螣蛇', '白虎', '玄武'];

export const STEM_ELEMENT: Record<TianGan, WuXing> = {
  甲: '木',
  乙: '木',
  丙: '火',
  丁: '火',
  戊: '土',
  己: '土',
  庚: '金',
  辛: '金',
  壬: '水',
  癸: '水'
};

export const BRANCH_ELEMENT: Record<DiZhi, WuXing> = {
  子: '水',
  丑: '土',
  寅: '木',
  卯: '木',
  辰: '土',
  巳: '火',
  午: '火',
  未: '土',
  申: '金',
  酉: '金',
  戌: '土',
  亥: '水'
};

export const WUXING_GENERATES: Record<WuXing, WuXing> = {
  木: '火',
  火: '土',
  土: '金',
  金: '水',
  水: '木'
};

export const WUXING_CONTROLS: Record<WuXing, WuXing> = {
  木: '土',
  土: '水',
  水: '火',
  火: '金',
  金: '木'
};

export const BRANCH_CLASH_MAP: Record<DiZhi, DiZhi> = {
  子: '午',
  午: '子',
  丑: '未',
  未: '丑',
  寅: '申',
  申: '寅',
  卯: '酉',
  酉: '卯',
  辰: '戌',
  戌: '辰',
  巳: '亥',
  亥: '巳'
};

export const BRANCH_HARMONY_MAP: Record<DiZhi, DiZhi> = {
  子: '丑',
  丑: '子',
  寅: '亥',
  亥: '寅',
  卯: '戌',
  戌: '卯',
  辰: '酉',
  酉: '辰',
  巳: '申',
  申: '巳',
  午: '未',
  未: '午'
};

export const BRANCH_HARM_MAP: Record<DiZhi, DiZhi> = {
  子: '未',
  未: '子',
  丑: '午',
  午: '丑',
  寅: '巳',
  巳: '寅',
  卯: '辰',
  辰: '卯',
  申: '亥',
  亥: '申',
  酉: '戌',
  戌: '酉'
};

export function isBranchClash(a: DiZhi, b: DiZhi): boolean {
  return BRANCH_CLASH_MAP[a] === b;
}

export function isBranchHarmony(a: DiZhi, b: DiZhi): boolean {
  return BRANCH_HARMONY_MAP[a] === b;
}

export function isBranchHarm(a: DiZhi, b: DiZhi): boolean {
  return BRANCH_HARM_MAP[a] === b;
}

export function isBranchPunish(a: DiZhi, b: DiZhi): boolean {
  if (a === b) {
    return a === '辰' || a === '午' || a === '酉' || a === '亥';
  }
  if ((a === '子' && b === '卯') || (a === '卯' && b === '子')) return true;
  const group1: DiZhi[] = ['寅', '巳', '申'];
  if (group1.includes(a) && group1.includes(b)) return true;
  const group2: DiZhi[] = ['丑', '戌', '未'];
  if (group2.includes(a) && group2.includes(b)) return true;
  return false;
}

/** Key 12-ChangSheng states with Water/Earth sharing 申子辰巳. */
const KEY_CHANG_SHENG: Record<WuXing, { 长生: DiZhi; 帝旺: DiZhi; 墓: DiZhi; 绝: DiZhi }> = {
  木: { 长生: '亥', 帝旺: '卯', 墓: '未', 绝: '申' },
  火: { 长生: '寅', 帝旺: '午', 墓: '戌', 绝: '亥' },
  金: { 长生: '巳', 帝旺: '酉', 墓: '丑', 绝: '寅' },
  水: { 长生: '申', 帝旺: '子', 墓: '辰', 绝: '巳' },
  土: { 长生: '申', 帝旺: '子', 墓: '辰', 绝: '巳' }
};

export function getKeyChangSheng(element: WuXing, branch: DiZhi): KeyChangSheng {
  const table = KEY_CHANG_SHENG[element];
  if (table.长生 === branch) return '长生';
  if (table.帝旺 === branch) return '帝旺';
  if (table.墓 === branch) return '墓';
  if (table.绝 === branch) return '绝';
  return '平';
}

export function getTombBranch(element: WuXing): DiZhi {
  return KEY_CHANG_SHENG[element].墓;
}

export function getGeneratingElement(target: WuXing): WuXing {
  for (const el of Object.keys(WUXING_GENERATES) as WuXing[]) {
    if (WUXING_GENERATES[el] === target) return el;
  }
  return target;
}

export function getControllingElement(target: WuXing): WuXing {
  for (const el of Object.keys(WUXING_CONTROLS) as WuXing[]) {
    if (WUXING_CONTROLS[el] === target) return el;
  }
  return target;
}

/**
 * Derive LiuQin relative to palaceElement (我) and yaoElement (他).
 */
export function computeLiuQin(palaceElement: WuXing, yaoElement: WuXing): LiuQin {
  if (yaoElement === palaceElement) return '兄弟';
  if (WUXING_GENERATES[palaceElement] === yaoElement) return '子孙';
  if (WUXING_CONTROLS[palaceElement] === yaoElement) return '妻财';
  if (WUXING_CONTROLS[yaoElement] === palaceElement) return '官鬼';
  return '父母';
}

export interface NajiaLineSpec {
  stem: TianGan;
  branch: DiZhi;
  element: WuXing;
}

interface TrigramNajiaRule {
  inner: readonly [string, string, string];
  outer: readonly [string, string, string];
}

const JINGFANG_NAJIA: Record<TrigramName, TrigramNajiaRule> = {
  乾: { inner: ['甲子', '甲寅', '甲辰'], outer: ['壬午', '壬申', '壬戌'] },
  震: { inner: ['庚子', '庚寅', '庚辰'], outer: ['庚午', '庚申', '庚戌'] },
  坎: { inner: ['戊寅', '戊辰', '戊午'], outer: ['戊申', '戊戌', '戊子'] },
  艮: { inner: ['丙辰', '丙午', '丙申'], outer: ['丙戌', '丙子', '丙寅'] },
  坤: { inner: ['乙未', '乙巳', '乙卯'], outer: ['癸丑', '癸亥', '癸酉'] },
  巽: { inner: ['辛丑', '辛亥', '辛酉'], outer: ['辛未', '辛巳', '辛卯'] },
  离: { inner: ['己卯', '己丑', '己亥'], outer: ['己酉', '己未', '己巳'] },
  兑: { inner: ['丁巳', '丁卯', '丁丑'], outer: ['丁亥', '丁酉', '丁未'] }
};

function toSpec(ganZhi: string): NajiaLineSpec {
  const stem = ganZhi.charAt(0) as TianGan;
  const branch = ganZhi.charAt(1) as DiZhi;
  return {
    stem,
    branch,
    element: BRANCH_ELEMENT[branch]
  };
}

/**
 * Compute Jingfang Najia (stems, branches, elements) for positions 1..6 (bottom to top).
 */
export function computeHexagramNajia(
  lowerTrigram: TrigramName,
  upperTrigram: TrigramName
): [NajiaLineSpec, NajiaLineSpec, NajiaLineSpec, NajiaLineSpec, NajiaLineSpec, NajiaLineSpec] {
  const lower = JINGFANG_NAJIA[lowerTrigram].inner.map(toSpec);
  const upper = JINGFANG_NAJIA[upperTrigram].outer.map(toSpec);
  return [lower[0], lower[1], lower[2], upper[0], upper[1], upper[2]];
}

const DAY_STEM_START_SPIRIT: Record<TianGan, number> = {
  甲: 0,
  乙: 0,
  丙: 1,
  丁: 1,
  戊: 2,
  己: 3,
  庚: 4,
  辛: 4,
  壬: 5,
  癸: 5
};

/**
 * Compute Six Spirits (初爻 -> 上爻) from dayStem.
 */
export function computeSixSpirits(dayStem: TianGan): [LiuShen, LiuShen, LiuShen, LiuShen, LiuShen, LiuShen] {
  const start = DAY_STEM_START_SPIRIT[dayStem];
  return [
    LIUSHEN_LIST[start % 6],
    LIUSHEN_LIST[(start + 1) % 6],
    LIUSHEN_LIST[(start + 2) % 6],
    LIUSHEN_LIST[(start + 3) % 6],
    LIUSHEN_LIST[(start + 4) % 6],
    LIUSHEN_LIST[(start + 5) % 6]
  ];
}

/**
 * Compute GuaShen (阳世子起 / 阴世午起).
 */
export function computeGuaShen(benGua: HexagramEntry, najia: NajiaLineSpec[]): {
  branch: DiZhi;
  element: WuXing;
  presentInBenGua: boolean;
  positions: number[];
} {
  const shiBit = benGua.code.charAt(benGua.shiPos - 1);
  const isYangShi = shiBit === '1';
  const startBranchIdx = isYangShi ? 0 : 6; // 子 or 午
  const branch = DIZHI_LIST[(startBranchIdx + (benGua.shiPos - 1)) % 12];
  const positions: number[] = [];
  najia.forEach((line, idx) => {
    if (line.branch === branch) {
      positions.push(idx + 1);
    }
  });
  return {
    branch,
    element: BRANCH_ELEMENT[branch],
    presentInBenGua: positions.length > 0,
    positions
  };
}
