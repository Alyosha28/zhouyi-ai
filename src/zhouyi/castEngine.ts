import { Solar } from 'lunar-javascript';
import { TRIGRAMS, TrigramName } from './hexagramCatalog';

export type YaoValue = 6 | 7 | 8 | 9;
export type CastMethod = 'coins' | 'yarrow' | 'time' | 'manual';

export type YaoTuple = [YaoValue, YaoValue, YaoValue, YaoValue, YaoValue, YaoValue];

export interface CastResult {
  yaoValues: YaoTuple;
  method: CastMethod;
  seed?: string;
  trace: string[];
}

export interface TimeCastDateInput {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute?: number;
  second?: number;
}

const LINE_LABELS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'] as const;
const YAO_NAMES: Record<YaoValue, string> = {
  6: '老阴(动)',
  7: '少阳',
  8: '少阴',
  9: '老阳(动)'
};
const XIANTIAN_ORDER: TrigramName[] = ['乾', '兑', '离', '震', '巽', '坎', '艮', '坤'];
const BRANCH_NAMES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;

function createRng(seed?: string): () => number {
  if (seed === undefined) {
    return () => Math.random();
  }
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = (h || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertYaoValue(value: number, context: string): YaoValue {
  if (value !== 6 && value !== 7 && value !== 8 && value !== 9) {
    throw new Error(`Invalid YaoValue ${value} at ${context}; expected 6, 7, 8, or 9`);
  }
  return value;
}

export function castByCoins(seed?: string): CastResult {
  const rng = createRng(seed);
  const yaoValues: YaoValue[] = [];
  const trace: string[] = [];

  for (let i = 0; i < 6; i++) {
    const coins = [
      rng() < 0.5 ? 2 : 3,
      rng() < 0.5 ? 2 : 3,
      rng() < 0.5 ? 2 : 3
    ];
    const sum = assertYaoValue(coins[0] + coins[1] + coins[2], `coin line ${i + 1}`);
    yaoValues.push(sum);
    trace.push(`${LINE_LABELS[i]}: 三钱[${coins.join(', ')}] = ${sum} (${YAO_NAMES[sum]})`);
  }

  return {
    yaoValues: yaoValues as YaoTuple,
    method: 'coins',
    ...(seed !== undefined ? { seed } : {}),
    trace
  };
}

export function castByYarrow(seed?: string): CastResult {
  const rng = createRng(seed);
  const yaoValues: YaoValue[] = [];
  const trace: string[] = [];

  for (let i = 0; i < 6; i++) {
    let stalks = 49;
    const changeDetails: string[] = [];

    for (let change = 1; change <= 3; change++) {
      const left = 1 + Math.floor(rng() * (stalks - 1));
      const rightBeforeGua = stalks - left;
      const gua = 1;
      const right = rightBeforeGua - gua;
      const remLeft = left % 4 || 4;
      const remRight = right % 4 || 4;
      const guiQi = gua + remLeft + remRight;
      stalks -= guiQi;
      changeDetails.push(`${change}变(左${left}/右${rightBeforeGua},扐${guiQi}→余${stalks})`);
    }

    if (stalks % 4 !== 0) {
      throw new Error(`Yarrow remainder ${stalks} is not divisible by 4`);
    }
    const yao = assertYaoValue(stalks / 4, `yarrow line ${i + 1}`);
    yaoValues.push(yao);
    trace.push(`${LINE_LABELS[i]}: ${changeDetails.join(' -> ')} => ${yao} (${YAO_NAMES[yao]})`);
  }

  return {
    yaoValues: yaoValues as YaoTuple,
    method: 'yarrow',
    ...(seed !== undefined ? { seed } : {}),
    trace
  };
}

export function castByTime(date: Date | TimeCastDateInput): CastResult {
  const solar =
    date instanceof Date
      ? Solar.fromDate(date)
      : Solar.fromYmdHms(
          date.year,
          date.month,
          date.day,
          date.hour,
          date.minute ?? 0,
          date.second ?? 0
        );
  const lunar = solar.getLunar();

  const yearZhiIdx = ((lunar.getYearZhiIndex() % 12) + 12) % 12;
  const yearBranchNum = yearZhiIdx + 1; // 1..12
  const lunarMonth = Math.abs(lunar.getMonth()); // handle leap months safely
  const lunarDay = lunar.getDay();
  const timeZhiIdx = ((lunar.getTimeZhiIndex() % 12) + 12) % 12;
  const hourBranchNum = timeZhiIdx + 1; // 1..12

  const upperSum = yearBranchNum + lunarMonth + lunarDay;
  const upperNum = upperSum % 8 || 8;
  const total = upperSum + hourBranchNum;
  const lowerNum = total % 8 || 8;
  const movingLine = total % 6 || 6; // 1..6

  const upperTrigram = XIANTIAN_ORDER[upperNum - 1];
  const lowerTrigram = XIANTIAN_ORDER[lowerNum - 1];
  const fullCode = TRIGRAMS[lowerTrigram].code + TRIGRAMS[upperTrigram].code;

  const yaoValues = fullCode.split('').map((bit, idx) => {
    const pos = idx + 1;
    const isMoving = pos === movingLine;
    if (bit === '1') {
      return isMoving ? 9 : 7;
    }
    return isMoving ? 6 : 8;
  }) as YaoTuple;

  const trace: string[] = [
    `公历 ${solar.toYmdHms()} -> 农历 ${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()} ${BRANCH_NAMES[timeZhiIdx]}时`,
    `年支数=${yearBranchNum}(${BRANCH_NAMES[yearZhiIdx]}), 农历月=${lunarMonth}, 日=${lunarDay}, 时支数=${hourBranchNum}(${BRANCH_NAMES[timeZhiIdx]})`,
    `上卦=(${yearBranchNum}+${lunarMonth}+${lunarDay})%8||8 = ${upperNum}(${upperTrigram})`,
    `下卦=(${upperSum}+${hourBranchNum})%8||8 = ${lowerNum}(${lowerTrigram})`,
    `动爻=${total}%6||6 = 第${movingLine}爻 (${LINE_LABELS[movingLine - 1]})`,
    `六爻数值(初→上): [${yaoValues.join(', ')}]`
  ];

  return {
    yaoValues,
    method: 'time',
    trace
  };
}

export function castByValues(values: number[]): CastResult {
  if (!Array.isArray(values) || values.length !== 6) {
    throw new Error(`castByValues expects exactly 6 values (初爻..上爻), got ${Array.isArray(values) ? values.length : typeof values}`);
  }
  const yaoValues = values.map((v, idx) => assertYaoValue(v, `index ${idx}`)) as YaoTuple;
  const trace = yaoValues.map((v, idx) => `${LINE_LABELS[idx]}: ${v} (${YAO_NAMES[v]})`);
  return {
    yaoValues,
    method: 'manual',
    trace
  };
}
