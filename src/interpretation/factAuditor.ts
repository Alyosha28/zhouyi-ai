import { HEXAGRAMS } from '../zhouyi';
import type { DongBianRelation, LiuyaoEvidenceBundle, YaoDetail } from '../liuyao/types';

export interface AuditViolation {
  code: string;
  message: string;
  expected: string;
  found: string;
}

export interface AuditResult {
  passed: boolean;
  violations: AuditViolation[];
}

const KNOWN_FULL_NAMES = new Set(HEXAGRAMS.map((h) => h.fullName));
const KNOWN_SHORT_NAMES = new Set(HEXAGRAMS.map((h) => h.shortName));

const POS_TOKEN_MAP: Record<string, number> = {
  '初': 1,
  '一': 1,
  '1': 1,
  '二': 2,
  '2': 2,
  '三': 3,
  '3': 3,
  '四': 4,
  '4': 4,
  '五': 5,
  '5': 5,
  '上': 6,
  '六': 6,
  '6': 6
};

const POS_DISPLAY: Record<number, string> = {
  1: '初爻(1爻)',
  2: '二爻(2爻)',
  3: '三爻(3爻)',
  4: '四爻(4爻)',
  5: '五爻(5爻)',
  6: '上爻(6爻)'
};

function isNegatedBefore(text: string, index: number, windowSize = 10): boolean {
  const start = Math.max(0, index - windowSize);
  const prefix = text.slice(start, index);
  return /(?:并非|不是|非为|非属|不为|非|未|绝非|无|不可|不能|切忌|切勿|莫|勿|误作|误为|错作)\s*$/.test(prefix);
}

function matchesHexagramName(candidate: string, fullName: string, shortName: string): boolean {
  const cleaned = candidate.replace(/卦$/, '');
  return (
    candidate === fullName ||
    candidate === shortName ||
    candidate === `${shortName}卦` ||
    cleaned === shortName ||
    fullName.includes(cleaned)
  );
}

function isKnownOtherHexagram(candidate: string, expectedFullName: string, expectedShortName: string): boolean {
  if (matchesHexagramName(candidate, expectedFullName, expectedShortName)) {
    return false;
  }
  const cleaned = candidate.replace(/卦$/, '');
  return KNOWN_FULL_NAMES.has(candidate) || KNOWN_SHORT_NAMES.has(cleaned);
}

function checkHexagramNames(reportText: string, evidence: LiuyaoEvidenceBundle, violations: AuditViolation[]): void {
  const { benGua, zhiGua } = evidence.chart;

  const benRegex = /(?:本卦|主卦)(?:名称)?(?:为|是|乃|作|即|：|:)\s*[「《【]?([\u4e00-\u9fa5]{1,5})[」》】]?/g;
  let match: RegExpExecArray | null;
  while ((match = benRegex.exec(reportText)) !== null) {
    if (isNegatedBefore(reportText, match.index, 6)) continue;
    const found = match[1];
    if (isKnownOtherHexagram(found, benGua.fullName, benGua.shortName)) {
      violations.push({
        code: 'WRONG_HEXAGRAM_NAME',
        message: `本卦名称错误：文本写为「${found}」，实际本卦为「${benGua.fullName}」。`,
        expected: benGua.fullName,
        found
      });
      break;
    }
  }

  const zhiRegex = /(?:变卦|之卦)(?:名称)?(?:为|是|乃|作|即|：|:)\s*[「《【]?([\u4e00-\u9fa5]{1,5})[」》】]?/g;
  while ((match = zhiRegex.exec(reportText)) !== null) {
    if (isNegatedBefore(reportText, match.index, 6)) continue;
    const found = match[1];
    if (!zhiGua) {
      if (KNOWN_FULL_NAMES.has(found) || KNOWN_SHORT_NAMES.has(found.replace(/卦$/, ''))) {
        violations.push({
          code: 'WRONG_HEXAGRAM_NAME',
          message: `静卦无变卦，文本却称变卦为「${found}」。`,
          expected: '静卦无变卦',
          found
        });
        break;
      }
      continue;
    }
    if (isKnownOtherHexagram(found, zhiGua.fullName, zhiGua.shortName)) {
      violations.push({
        code: 'WRONG_HEXAGRAM_NAME',
        message: `变卦名称错误：文本写为「${found}」，实际变卦为「${zhiGua.fullName}」。`,
        expected: zhiGua.fullName,
        found
      });
      break;
    }
  }
}

function isNegatedMatch(text: string, match: RegExpExecArray, windowSize = 8): boolean {
  if (isNegatedBefore(text, match.index, windowSize)) {
    return true;
  }
  return /(?:并非|不是|非为|非属|不为|亦非|绝非|非|未成|绝无)/.test(match[0]);
}

function checkLiuChongLiuHe(reportText: string, evidence: LiuyaoEvidenceBundle, violations: AuditViolation[]): void {
  const { patterns, benGua } = evidence.chart;
  const benNameEscaped = benGua.fullName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  if (!patterns.benLiuChong) {
    const benChongPatterns = [
      /(?:本卦|主卦|此卦)[^\n。；！？，,]{0,10}?(?:为|是|乃|属|系)?(?:传统)?六冲(?:之)?卦/g,
      /(?:本卦|主卦|此卦)六冲卦/g,
      new RegExp(`${benNameEscaped}[^\\n。；！？，,]{0,6}?(?:为|是|乃|属|系)?(?:传统)?六冲(?:之)?卦`, 'g')
    ];
    for (const regex of benChongPatterns) {
      let m: RegExpExecArray | null;
      while ((m = regex.exec(reportText)) !== null) {
        if (isNegatedMatch(reportText, m, 8)) continue;
        violations.push({
          code: 'FALSE_LIUCHONG',
          message: `误判六冲卦：「${benGua.fullName}」并非六冲卦，文本却断言为六冲卦。`,
          expected: '非六冲卦',
          found: m[0]
        });
        return;
      }
    }
  }

  if (!patterns.benLiuHe) {
    const benHePatterns = [
      /(?:本卦|主卦|此卦)[^\n。；！？，,]{0,10}?(?:为|是|乃|属|系)?(?:传统)?六合(?:之)?卦/g,
      /(?:本卦|主卦|此卦)六合卦/g,
      new RegExp(`${benNameEscaped}[^\\n。；！？，,]{0,6}?(?:为|是|乃|属|系)?(?:传统)?六合(?:之)?卦`, 'g')
    ];
    for (const regex of benHePatterns) {
      let m: RegExpExecArray | null;
      while ((m = regex.exec(reportText)) !== null) {
        if (isNegatedMatch(reportText, m, 8)) continue;
        violations.push({
          code: 'FALSE_LIUHE',
          message: `误判六合卦：「${benGua.fullName}」并非六合卦，文本却断言为六合卦。`,
          expected: '非六合卦',
          found: m[0]
        });
        return;
      }
    }
  }
}

function isRelationIncompatible(actual: DongBianRelation, claimed: string): boolean {
  if ((actual === '泄气' || actual === '耗气' || actual === '回头克') && claimed === '回头生') {
    return true;
  }
  if (actual === '回头生' && (claimed === '回头克' || claimed === '泄气' || claimed === '耗气')) {
    return true;
  }
  if (actual === '泄气' && claimed === '回头克') {
    return true;
  }
  if (actual === '回头克' && claimed === '泄气') {
    return true;
  }
  return false;
}

function checkDongBianDirection(reportText: string, evidence: LiuyaoEvidenceBundle, violations: AuditViolation[]): void {
  const movingLines = evidence.chart.lines.filter((l) => l.isChanging && l.changed);
  if (movingLines.length === 0) return;

  const movingByPos = new Map<number, YaoDetail>(movingLines.map((l) => [l.position, l]));
  const clauses = reportText.split(/[。；！？\n]+/).filter((c) => c.trim().length > 0);
  const posRegex = /(?:第)?([初一二三四五六上1-6])爻/g;
  const relRegex = /(回头生|回头克|泄气|耗气)/g;

  const flaggedPositions = new Set<number>();

  for (const clause of clauses) {
    const posMatches: Array<{ pos: number; index: number; text: string }> = [];
    let pm: RegExpExecArray | null;
    posRegex.lastIndex = 0;
    while ((pm = posRegex.exec(clause)) !== null) {
      const pos = POS_TOKEN_MAP[pm[1]];
      if (pos) {
        posMatches.push({ pos, index: pm.index, text: pm[0] });
      }
    }

    const relMatches: Array<{ rel: string; index: number }> = [];
    let rm: RegExpExecArray | null;
    relRegex.lastIndex = 0;
    while ((rm = relRegex.exec(clause)) !== null) {
      if (!isNegatedBefore(clause, rm.index, 6)) {
        relMatches.push({ rel: rm[1], index: rm.index });
      }
    }

    if (relMatches.length === 0) continue;

    for (const relMatch of relMatches) {
      let targetPos: number | null = null;

      if (posMatches.length > 0) {
        // Associate with the closest preceding position mention in the same clause, or first if clause starts with relation
        const preceding = posMatches.filter((p) => p.index < relMatch.index);
        targetPos = preceding.length > 0 ? preceding[preceding.length - 1].pos : posMatches[0].pos;
      } else if (movingLines.length === 1) {
        targetPos = movingLines[0].position;
      }

      if (targetPos === null || flaggedPositions.has(targetPos)) continue;
      const line = movingByPos.get(targetPos);
      if (!line || !line.changed) continue;

      const actual = line.changed.relationToOriginal;
      if (isRelationIncompatible(actual, relMatch.rel)) {
        flaggedPositions.add(targetPos);
        violations.push({
          code: 'REVERSED_DONGBIAN',
          message: `第${targetPos}爻（${line.branch}${line.element}变${line.changed.branch}${line.changed.element}）动变方向错误：实际为「${actual}」，文本误作「${relMatch.rel}」。`,
          expected: `${POS_DISPLAY[targetPos]} ${actual}`,
          found: `${POS_DISPLAY[targetPos]} ${relMatch.rel}`
        });
      }
    }
  }
}

function checkShiYing(reportText: string, evidence: LiuyaoEvidenceBundle, violations: AuditViolation[]): void {
  const { shiPos, yingPos } = evidence.chart.benGua;

  const shiPatterns = [
    /世爻(?:在|居|临|位于|落于|处)(?:第)?([初一二三四五六上1-6])(?:爻|(?=[，。、；：\s]|$))/g,
    /世(?:在|居)(?:第)?([初一二三四五六上1-6])爻/g,
    /(?:第)?([初一二三四五六上1-6])爻(?:持世|为世|临世)/g
  ];

  for (const regex of shiPatterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(reportText)) !== null) {
      if (isNegatedBefore(reportText, m.index, 6)) continue;
      const parsed = POS_TOKEN_MAP[m[1]];
      if (parsed && parsed !== shiPos) {
        violations.push({
          code: 'WRONG_SHI_YING',
          message: `世爻位置错误：文本称「${m[0]}」（第${parsed}爻），实际世爻在${POS_DISPLAY[shiPos]}。`,
          expected: `世在${POS_DISPLAY[shiPos]}`,
          found: m[0]
        });
        return;
      }
    }
  }

  const yingPatterns = [
    /应爻(?:在|居|临|位于|落于|处)(?:第)?([初一二三四五六上1-6])(?:爻|(?=[，。、；：\s]|$))/g,
    /应(?:在|居)(?:第)?([初一二三四五六上1-6])爻/g,
    /(?:第)?([初一二三四五六上1-6])爻(?:为应|临应|持应)/g
  ];

  for (const regex of yingPatterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(reportText)) !== null) {
      if (isNegatedBefore(reportText, m.index, 6)) continue;
      const parsed = POS_TOKEN_MAP[m[1]];
      if (parsed && parsed !== yingPos) {
        violations.push({
          code: 'WRONG_SHI_YING',
          message: `应爻位置错误：文本称「${m[0]}」（第${parsed}爻），实际应爻在${POS_DISPLAY[yingPos]}。`,
          expected: `应在${POS_DISPLAY[yingPos]}`,
          found: m[0]
        });
        return;
      }
    }
  }
}

/**
 * Audit a generated Liuyao report against locked chart facts.
 */
export function auditLiuyaoReport(reportText: string, evidence: LiuyaoEvidenceBundle): AuditResult {
  const violations: AuditViolation[] = [];
  if (!reportText || typeof reportText !== 'string') {
    return { passed: true, violations };
  }

  checkHexagramNames(reportText, evidence, violations);
  checkLiuChongLiuHe(reportText, evidence, violations);
  checkDongBianDirection(reportText, evidence, violations);
  checkShiYing(reportText, evidence, violations);

  return {
    passed: violations.length === 0,
    violations
  };
}

/**
 * Build a targeted correction prompt instructing the LLM to fix detected chart fact violations.
 */
export function buildAuditCorrectionPrompt(violations: AuditViolation[]): string {
  const items = violations
    .map(
      (v, idx) =>
        `${idx + 1}. [${v.code}] ${v.message}（应为：${v.expected}；原文误写为：${v.found}）`
    )
    .join('\n');

  return [
    '你刚才生成的六爻解析存在以下与原盘事实不符的硬性错误，请立即逐条修正并重新输出完整解析：',
    items,
    '要求：严格按照“应为”的排盘事实重写相关表述与推理结论，不得保留错误断言，其余符合事实的六步结构可保留。'
  ].join('\n\n');
}
