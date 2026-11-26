import { YaoTuple, YaoValue } from './castEngine';
import { getHexagramByCode, HexagramEntry } from './hexagramCatalog';

export interface ZhuXiFocus {
  ruleName: string;
  primaryTexts: string[];
  secondaryTexts: string[];
  summary: string;
}

export interface ZhouyiAnalysis {
  yaoValues: YaoTuple;
  benGua: HexagramEntry;
  zhiGua: HexagramEntry;
  changingPositions: number[]; // 1..6 ascending
  huGua: HexagramEntry;
  cuoGua: HexagramEntry;
  zongGua: HexagramEntry;
  zhuXiFocus: ZhuXiFocus;
}

function requireHexagram(code: string): HexagramEntry {
  const hex = getHexagramByCode(code);
  if (!hex) {
    throw new Error(`Hexagram not found for binary code "${code}"`);
  }
  return hex;
}

function invertBits(code: string): string {
  return code
    .split('')
    .map((b) => (b === '1' ? '0' : '1'))
    .join('');
}

function reverseBits(code: string): string {
  return code.split('').reverse().join('');
}

function computeZhuXiFocus(
  benGua: HexagramEntry,
  zhiGua: HexagramEntry,
  changingPositions: number[]
): ZhuXiFocus {
  const count = changingPositions.length;

  if (count === 0) {
    return {
      ruleName: '六爻皆不变：占本卦彖辞（卦辞）',
      primaryTexts: [`${benGua.fullName} 卦辞：${benGua.guaCi}`],
      secondaryTexts: [`${benGua.fullName} 大象：${benGua.xiangCi}`],
      summary: `六爻皆静，依朱熹《易学启蒙》考变占，专以本卦「${benGua.fullName}」卦辞为主断。`
    };
  }

  if (count === 1) {
    const pos = changingPositions[0];
    return {
      ruleName: '一爻变：以本卦变爻辞占',
      primaryTexts: [`${benGua.fullName} ${benGua.yaoCi[pos - 1]}`],
      secondaryTexts: [
        `${benGua.fullName} 卦辞：${benGua.guaCi}`,
        `${zhiGua.fullName} 卦辞：${zhiGua.guaCi}`
      ],
      summary: `一爻独变（第${pos}爻），依《易学启蒙》考变占，专以本卦「${benGua.fullName}」该变爻爻辞为主占，参看本之卦辞。`
    };
  }

  if (count === 2) {
    const [lowPos, highPos] = changingPositions;
    return {
      ruleName: '二爻变：以本卦二变爻辞占，仍以上爻为主',
      primaryTexts: [
        `${benGua.fullName} ${benGua.yaoCi[highPos - 1]}（主）`,
        `${benGua.fullName} ${benGua.yaoCi[lowPos - 1]}（辅）`
      ],
      secondaryTexts: [
        `${benGua.fullName} 卦辞：${benGua.guaCi}`,
        `${zhiGua.fullName} 卦辞：${zhiGua.guaCi}`
      ],
      summary: `二爻俱变（第${lowPos}、${highPos}爻），依《易学启蒙》合占本卦两变爻辞，以上位第${highPos}爻为主、第${lowPos}爻为辅。`
    };
  }

  if (count === 3) {
    return {
      ruleName: '三爻变：占本卦及之卦之彖辞（本卦为贞，之卦为悔）',
      primaryTexts: [
        `${benGua.fullName} 卦辞（贞/本）：${benGua.guaCi}`,
        `${zhiGua.fullName} 卦辞（悔/之）：${zhiGua.guaCi}`
      ],
      secondaryTexts: [
        `${benGua.fullName} 大象：${benGua.xiangCi}`,
        `${zhiGua.fullName} 大象：${zhiGua.xiangCi}`
      ],
      summary: `三爻变动（第${changingPositions.join('、')}爻），变占居中，依《易学启蒙》并占本卦「${benGua.fullName}」与变卦「${zhiGua.fullName}」卦辞，以本卦为体、之卦为用。`
    };
  }

  if (count === 4) {
    const unchanged = [1, 2, 3, 4, 5, 6].filter((p) => !changingPositions.includes(p));
    const [lowUnchanged, highUnchanged] = unchanged;
    return {
      ruleName: '四爻变：以之卦二不变爻占，仍以下爻为主',
      primaryTexts: [
        `${zhiGua.fullName} ${zhiGua.yaoCi[lowUnchanged - 1]}（主）`,
        `${zhiGua.fullName} ${zhiGua.yaoCi[highUnchanged - 1]}（辅）`
      ],
      secondaryTexts: [
        `${zhiGua.fullName} 卦辞：${zhiGua.guaCi}`,
        `${benGua.fullName} 卦辞：${benGua.guaCi}`
      ],
      summary: `四爻变动，依《易学启蒙》取之卦「${zhiGua.fullName}」二不变爻（第${lowUnchanged}、${highUnchanged}爻）占之，以下位第${lowUnchanged}爻为主。`
    };
  }

  if (count === 5) {
    const unchanged = [1, 2, 3, 4, 5, 6].find((p) => !changingPositions.includes(p));
    if (unchanged === undefined) {
      throw new Error('Expected 1 unchanged position when 5 lines change');
    }
    return {
      ruleName: '五爻变：以之卦不变爻占',
      primaryTexts: [`${zhiGua.fullName} ${zhiGua.yaoCi[unchanged - 1]}`],
      secondaryTexts: [
        `${zhiGua.fullName} 卦辞：${zhiGua.guaCi}`,
        `${benGua.fullName} 卦辞：${benGua.guaCi}`
      ],
      summary: `五爻皆变，唯第${unchanged}爻静，依《易学启蒙》专以之卦「${zhiGua.fullName}」该不变爻辞为主占。`
    };
  }

  // count === 6
  if (benGua.shortName === '乾') {
    return {
      ruleName: '六爻皆变（乾之坤）：占乾卦用九',
      primaryTexts: [benGua.yongJiu || '用九：见群龙无首，吉。'],
      secondaryTexts: [
        `${zhiGua.fullName} 卦辞：${zhiGua.guaCi}`,
        `${benGua.fullName} 卦辞：${benGua.guaCi}`
      ],
      summary: `乾卦六爻皆九全变，依《易学启蒙》占乾卦「用九：见群龙无首，吉」，兼参之卦「${zhiGua.fullName}」卦辞。`
    };
  }

  if (benGua.shortName === '坤') {
    return {
      ruleName: '六爻皆变（坤之乾）：占坤卦用六',
      primaryTexts: [benGua.yongLiu || '用六：利永贞。'],
      secondaryTexts: [
        `${zhiGua.fullName} 卦辞：${zhiGua.guaCi}`,
        `${benGua.fullName} 卦辞：${benGua.guaCi}`
      ],
      summary: `坤卦六爻皆六全变，依《易学启蒙》占坤卦「用六：利永贞」，兼参之卦「${zhiGua.fullName}」卦辞。`
    };
  }

  return {
    ruleName: '六爻皆变：占之卦彖辞（卦辞）',
    primaryTexts: [`${zhiGua.fullName} 卦辞：${zhiGua.guaCi}`],
    secondaryTexts: [
      `${zhiGua.fullName} 大象：${zhiGua.xiangCi}`,
      `${benGua.fullName} 卦辞：${benGua.guaCi}`
    ],
    summary: `六爻全变，依《易学启蒙》直接以之卦「${zhiGua.fullName}」卦辞为主占。`
  };
}

export function analyzeZhouyi(yaoValues: YaoValue[]): ZhouyiAnalysis {
  if (!Array.isArray(yaoValues) || yaoValues.length !== 6) {
    throw new Error(`analyzeZhouyi expects 6 YaoValue items, got ${Array.isArray(yaoValues) ? yaoValues.length : typeof yaoValues}`);
  }

  const normalized = yaoValues.map((v, idx) => {
    if (v !== 6 && v !== 7 && v !== 8 && v !== 9) {
      throw new Error(`Invalid YaoValue ${v} at index ${idx}`);
    }
    return v;
  }) as YaoTuple;

  const benBits: string[] = [];
  const zhiBits: string[] = [];
  const changingPositions: number[] = [];

  for (let i = 0; i < 6; i++) {
    const v = normalized[i];
    const isYang = v === 7 || v === 9;
    const isChanging = v === 6 || v === 9;
    benBits.push(isYang ? '1' : '0');
    zhiBits.push(isChanging ? (isYang ? '0' : '1') : isYang ? '1' : '0');
    if (isChanging) {
      changingPositions.push(i + 1);
    }
  }

  const benCode = benBits.join('');
  const zhiCode = zhiBits.join('');
  // 互卦: 下互=二三四爻(1,2,3), 上互=三四五爻(2,3,4)
  const huCode = `${benCode[1]}${benCode[2]}${benCode[3]}${benCode[2]}${benCode[3]}${benCode[4]}`;
  const cuoCode = invertBits(benCode);
  const zongCode = reverseBits(benCode);

  const benGua = requireHexagram(benCode);
  const zhiGua = requireHexagram(zhiCode);
  const huGua = requireHexagram(huCode);
  const cuoGua = requireHexagram(cuoCode);
  const zongGua = requireHexagram(zongCode);

  const zhuXiFocus = computeZhuXiFocus(benGua, zhiGua, changingPositions);

  return {
    yaoValues: normalized,
    benGua,
    zhiGua,
    changingPositions,
    huGua,
    cuoGua,
    zongGua,
    zhuXiFocus
  };
}
