import { LiuYaoHexagram, LiuYaoLine, ManualCastInput, TimeCastInput } from '../interfaces';
import { castByTime, castByValues, getHexagramByCode, getHexagramByNumber } from '../zhouyi';
import { resolveGanZhiCalendar } from './calendarAdapter';
import { evaluateDongBian } from './calculators/dongbianCalculator';
import { detectFuShen } from './calculators/fushenCalculator';
import {
  WUXING_GENERATES,
  computeGuaShen,
  computeHexagramNajia,
  computeLiuQin,
  computeSixSpirits
} from './calculators/najiaCalculator';
import { detectPatterns } from './calculators/patternDetector';
import { evaluateYaoWangShuai } from './calculators/wangshuaiCalculator';
import type {
  HexagramEntry,
  LiuyaoAnalysisInput,
  LiuyaoChartResult,
  YaoChangedInfo,
  YaoDetail,
  YaoValue
} from './types';

function requireHexagramByCode(code: string): HexagramEntry {
  const entry = getHexagramByCode(code);
  if (!entry) {
    throw new Error(`Unknown hexagram code: ${code}`);
  }
  return entry;
}

export class LiuyaoChartEngine {
  /**
   * Perform full traditional Jingfang Najia + Zengshan Buyi chart computation.
   */
  static analyze(input: LiuyaoAnalysisInput): LiuyaoChartResult {
    const cast = castByValues(input.yaoValues);
    const yaoValues = cast.yaoValues;
    const calendar = resolveGanZhiCalendar(input.date, { lateZiRollover: input.lateZiRollover });

    const benCode = yaoValues.map((v) => (v === 7 || v === 9 ? '1' : '0')).join('');
    const benGua = requireHexagramByCode(benCode);

    const changingPositions: number[] = [];
    const zhiCode = yaoValues
      .map((v, idx) => {
        if (v === 6 || v === 9) {
          changingPositions.push(idx + 1);
          return v === 6 ? '1' : '0';
        }
        return v === 7 ? '1' : '0';
      })
      .join('');

    const zhiGua = changingPositions.length > 0 ? requireHexagramByCode(zhiCode) : null;

    const benNajia = computeHexagramNajia(benGua.lowerTrigram, benGua.upperTrigram);
    const zhiNajia = zhiGua ? computeHexagramNajia(zhiGua.lowerTrigram, zhiGua.upperTrigram) : null;
    const spirits = computeSixSpirits(calendar.day.stem);
    const guaShen = computeGuaShen(benGua, benNajia);

    // Precompute changed info for moving lines so WangShuai knows about 回头生/克
    const changedInfos: Array<YaoChangedInfo | undefined> = yaoValues.map((v, idx) => {
      const isChanging = v === 6 || v === 9;
      if (!isChanging || !zhiNajia) return undefined;
      const orig = benNajia[idx];
      const ch = zhiNajia[idx];
      const changedYinYang: 'yang' | 'yin' = v === 6 ? 'yang' : 'yin';
      // CRITICAL: changedLiuQin MUST use benGua.palaceElement, NEVER zhiGua.palaceElement
      const changedLiuQin = computeLiuQin(benGua.palaceElement, ch.element);
      return evaluateDongBian({
        originalBranch: orig.branch,
        originalElement: orig.element,
        changedYinYang,
        changedStem: ch.stem,
        changedBranch: ch.branch,
        changedElement: ch.element,
        changedLiuQin,
        calendar
      });
    });

    // Moving lines' generating support for other lines
    const movingElements = benNajia
      .filter((_, idx) => yaoValues[idx] === 6 || yaoValues[idx] === 9)
      .map((n) => n.element);

    const lines: YaoDetail[] = yaoValues.map((v, idx) => {
      const pos = (idx + 1) as 1 | 2 | 3 | 4 | 5 | 6;
      const isChanging = v === 6 || v === 9;
      const yinYang: 'yang' | 'yin' = v === 7 || v === 9 ? 'yang' : 'yin';
      const orig = benNajia[idx];
      const changed = changedInfos[idx];
      const hasMovingSupport = benNajia.some(
        (other, otherIdx) =>
          otherIdx !== idx &&
          (yaoValues[otherIdx] === 6 || yaoValues[otherIdx] === 9) &&
          WUXING_GENERATES[other.element] === orig.element
      );
      void movingElements;

      const wangShuai = evaluateYaoWangShuai({
        branch: orig.branch,
        element: orig.element,
        isChanging,
        calendar,
        hasChangedBackGenerate: changed?.relationToOriginal === '回头生',
        hasChangedBackControl: changed?.relationToOriginal === '回头克',
        hasMovingSupport
      });

      return {
        position: pos,
        yaoValue: v,
        yinYang,
        isChanging,
        isShi: pos === benGua.shiPos,
        isYing: pos === benGua.yingPos,
        liuShen: spirits[idx],
        stem: orig.stem,
        branch: orig.branch,
        element: orig.element,
        liuQin: computeLiuQin(benGua.palaceElement, orig.element),
        yaoCi: benGua.yaoCi[idx],
        changed,
        wangShuai
      };
    });

    const fuShenList = detectFuShen(benGua, lines, calendar);
    for (const fu of fuShenList) {
      lines[fu.position - 1].fuShen = fu;
    }

    const patterns = detectPatterns(benGua, zhiGua, lines, calendar);

    return {
      benGua,
      zhiGua,
      calendar,
      yaoValues,
      lines,
      fuShenList,
      guaShen,
      patterns,
      question: input.question,
      category: input.category && input.category !== 'auto' ? input.category : undefined
    };
  }
}

function mapLegacyValueToYaoValue(raw: number): YaoValue {
  if (raw === 6 || raw === 7 || raw === 8 || raw === 9) return raw;
  if (raw === 3) return 9;
  if (raw === 6) return 6;
  return raw % 2 === 1 ? 7 : 8;
}

function buildLegacyHexagram(yaoValues: YaoValue[]): LiuYaoHexagram {
  const benCode = yaoValues.map((v) => (v === 7 || v === 9 ? '1' : '0')).join('');
  const benGua = requireHexagramByCode(benCode);
  const changingLines: number[] = [];
  const lines: LiuYaoLine[] = yaoValues.map((v, idx) => {
    const isChanging = v === 6 || v === 9;
    if (isChanging) changingLines.push(idx + 1);
    return {
      position: idx + 1,
      isChanging,
      yinYang: v === 7 || v === 9 ? 'yang' : 'yin',
      text: benGua.yaoCi[idx] || ''
    };
  });

  let transformedHexagram: LiuYaoHexagram | undefined;
  if (changingLines.length > 0) {
    const zhiValues = yaoValues.map((v) => (v === 6 ? 7 : v === 9 ? 8 : v)) as YaoValue[];
    const zhiCode = zhiValues.map((v) => (v === 7 ? '1' : '0')).join('');
    const zhiGua = requireHexagramByCode(zhiCode);
    transformedHexagram = {
      upperTrigram: zhiGua.upperTrigram,
      lowerTrigram: zhiGua.lowerTrigram,
      hexagramNumber: zhiGua.kingWenNumber,
      name: zhiGua.shortName,
      meaning: zhiGua.guaCi,
      lines: zhiValues.map((v, idx) => ({
        position: idx + 1,
        isChanging: false,
        yinYang: v === 7 ? 'yang' : 'yin',
        text: zhiGua.yaoCi[idx] || ''
      })),
      changingLines: [],
      transformedHexagram: undefined
    };
  }

  return {
    upperTrigram: benGua.upperTrigram,
    lowerTrigram: benGua.lowerTrigram,
    hexagramNumber: benGua.kingWenNumber,
    name: benGua.shortName,
    meaning: benGua.guaCi,
    lines,
    changingLines,
    transformedHexagram
  };
}

/**
 * Legacy-compatible LiuYaoCalculator backed by castEngine & hexagramCatalog.
 */
export class LiuYaoCalculator {
  manualCast(input: ManualCastInput): LiuYaoHexagram {
    const allResults = [...input.first, ...input.second, ...input.third].slice(0, 6);
    while (allResults.length < 6) {
      allResults.push(7);
    }
    const yaoValues = allResults.map(mapLegacyValueToYaoValue);
    const cast = castByValues(yaoValues);
    return buildLegacyHexagram(cast.yaoValues);
  }

  timeCast(input: TimeCastInput): LiuYaoHexagram {
    const cast = castByTime({
      year: input.year,
      month: input.month,
      day: input.day,
      hour: input.hour,
      minute: input.minute
    });
    return buildLegacyHexagram(cast.yaoValues);
  }

  getHexagramInfo(hexagramNumber: number): LiuYaoHexagram | null {
    const entry = getHexagramByNumber(hexagramNumber);
    if (!entry) return null;
    const yaoValues = entry.code.split('').map((b) => (b === '1' ? 7 : 8)) as YaoValue[];
    return buildLegacyHexagram(yaoValues);
  }
}

export default LiuYaoCalculator;
