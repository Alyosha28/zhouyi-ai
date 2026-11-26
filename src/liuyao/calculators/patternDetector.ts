import type { DiZhi, GanZhiCalendar, HexagramEntry, PatternSummary, SanHeGroup, WuXing, YaoDetail } from '../types';
import { computeHexagramNajia, isBranchClash } from './najiaCalculator';

// Strict 10 Six-Clash hexagrams (lower-upper trigram keys)
const SIX_CLASH_TRIGRAM_PAIRS = new Set<string>([
  '乾-乾',
  '坤-坤',
  '震-震',
  '巽-巽',
  '坎-坎',
  '离-离',
  '艮-艮',
  '兑-兑',
  '震-乾', // 天雷无妄 (upper 乾, lower 震)
  '乾-震'  // 雷天大壮 (upper 震, lower 乾)
]);

// Strict 8 Six-Harmony hexagrams (lower-upper trigram keys)
const SIX_HARMONY_TRIGRAM_PAIRS = new Set<string>([
  '坤-乾', // 天地否
  '乾-坤', // 地天泰
  '坎-兑', // 泽水困
  '兑-坎', // 水泽节
  '坤-震', // 雷地豫
  '震-坤', // 地雷复
  '艮-离', // 火山旅
  '离-艮'  // 山火贲
]);

export function isSixClashHexagram(hexagram: HexagramEntry | null): boolean {
  if (!hexagram) return false;
  return SIX_CLASH_TRIGRAM_PAIRS.has(`${hexagram.lowerTrigram}-${hexagram.upperTrigram}`);
}

export function isSixHarmonyHexagram(hexagram: HexagramEntry | null): boolean {
  if (!hexagram) return false;
  return SIX_HARMONY_TRIGRAM_PAIRS.has(`${hexagram.lowerTrigram}-${hexagram.upperTrigram}`);
}

interface SanHeFrame {
  targetElement: WuXing;
  branches: [DiZhi, DiZhi, DiZhi]; // [长生, 帝旺, 墓库]
  peakBranch: DiZhi;
}

const SANHE_FRAMES: readonly SanHeFrame[] = [
  { targetElement: '木', branches: ['亥', '卯', '未'], peakBranch: '卯' },
  { targetElement: '火', branches: ['寅', '午', '戌'], peakBranch: '午' },
  { targetElement: '金', branches: ['巳', '酉', '丑'], peakBranch: '酉' },
  { targetElement: '水', branches: ['申', '子', '辰'], peakBranch: '子' }
];

function detectSanHeGroups(lines: YaoDetail[], calendar: GanZhiCalendar): SanHeGroup[] {
  type BranchSource = SanHeGroup['sources'][number];
  const pool: BranchSource[] = [];

  for (const line of lines) {
    if (line.isChanging) {
      pool.push({ source: 'moving', position: line.position, branch: line.branch });
      if (line.changed) {
        pool.push({ source: 'changed', position: line.position, branch: line.changed.branch });
      }
    } else if (line.wangShuai.isHiddenMove) {
      pool.push({ source: 'hidden_move', position: line.position, branch: line.branch });
    }
  }

  const activeLinePoolCount = pool.length;
  if (activeLinePoolCount === 0) {
    return [];
  }

  pool.push({ source: 'month', branch: calendar.month.branch });
  pool.push({ source: 'day', branch: calendar.day.branch });

  const staticBranches = lines.filter((l) => !l.isChanging && !l.wangShuai.isHiddenMove);

  const groups: SanHeGroup[] = [];

  for (const frame of SANHE_FRAMES) {
    const matchedSources: BranchSource[] = [];
    const matchedBranchSet = new Set<DiZhi>();

    for (const b of frame.branches) {
      const found = pool.filter((item) => item.branch === b);
      if (found.length > 0) {
        matchedBranchSet.add(b);
        // Prefer line sources over month/day for primary source attribution
        const sorted = [...found].sort((a, x) => {
          const rank = (s: BranchSource['source']) =>
            s === 'moving' ? 1 : s === 'hidden_move' ? 2 : s === 'changed' ? 3 : 4;
          return rank(a.source) - rank(x.source);
        });
        matchedSources.push(sorted[0]);
      }
    }

    const activeSourcesInFrame = matchedSources.filter(
      (s) => s.source === 'moving' || s.source === 'changed' || s.source === 'hidden_move'
    );
    // Require at least one moving/changed/hidden-move line participating in the frame
    if (activeSourcesInFrame.length === 0) continue;
    // If only 1 line source + 1 month/day or >= 2 active sources
    if (matchedBranchSet.size < 2) continue;

    // Check if static lines carry the missing 3rd branch (helpful note, though static alone cannot form 成局)
    const missing = frame.branches.filter((b) => !matchedBranchSet.has(b));
    const kongBranches = frame.branches.filter(
      (b) => matchedBranchSet.has(b) && calendar.dayKongWang.includes(b)
    );
    const hasMonthBroken = matchedSources.some((s) => {
      if (s.position) {
        const line = lines[s.position - 1];
        return s.source === 'moving'
          ? line.wangShuai.monthBreakStatus === 'true_break'
          : Boolean(line.changed?.changedMonthBreak);
      }
      return false;
    });

    const notes: string[] = [];
    let status: SanHeGroup['status'];
    let effective = true;

    if (matchedBranchSet.size === 3) {
      if (kongBranches.length > 0 || hasMonthBroken) {
        status = '虚合';
        effective = false;
        if (kongBranches.length > 0) notes.push(`三合局内${kongBranches.join('、')}旬空，待出空填实成局`);
        if (hasMonthBroken) notes.push('三合局内有月破之支，暂为虚合');
      } else {
        status = '成局';
        notes.push(`三合${frame.targetElement}局成局`);
      }
    } else {
      // 2 matched branches
      const missingBranch = missing[0];
      const hasPeak = matchedBranchSet.has(frame.peakBranch);
      status = hasPeak ? '半合' : '拱合';
      if (kongBranches.length > 0) {
        effective = false;
        notes.push(`内有${kongBranches.join('、')}旬空`);
      }
      const staticMatch = staticBranches.find((l) => l.branch === missingBranch);
      if (staticMatch) {
        notes.push(
          `尚缺${missingBranch}（${staticMatch.position}爻${missingBranch}静${staticMatch.wangShuai.isMonthBroken ? '且月破' : ''}，待冲动或值日补齐）`
        );
      } else {
        notes.push(`待${missingBranch}补齐方成全${frame.targetElement}局`);
      }
    }

    groups.push({
      targetElement: frame.targetElement,
      branches: frame.branches,
      status,
      matchedBranches: Array.from(matchedBranchSet),
      sources: matchedSources,
      kongBranches,
      missingBranch: missing[0],
      effective,
      notes
    });
  }

  return groups;
}

/**
 * Detect Six-Clash, Six-Harmony, SanHe, FanYin, FuYin, DuFa/DuJing, YouHun/GuiHun.
 */
export function detectPatterns(
  benGua: HexagramEntry,
  zhiGua: HexagramEntry | null,
  lines: YaoDetail[],
  calendar: GanZhiCalendar
): PatternSummary {
  const benLiuChong = isSixClashHexagram(benGua);
  const zhiLiuChong = isSixClashHexagram(zhiGua);
  const benLiuHe = isSixHarmonyHexagram(benGua);
  const zhiLiuHe = isSixHarmonyHexagram(zhiGua);

  let chongHeTransition: PatternSummary['chongHeTransition'] = '无';
  if (zhiGua) {
    if (benLiuChong && zhiLiuHe) chongHeTransition = '冲变合';
    else if (benLiuHe && zhiLiuChong) chongHeTransition = '合变冲';
    else if (benLiuChong && zhiLiuChong) chongHeTransition = '冲变冲';
    else if (benLiuHe && zhiLiuHe) chongHeTransition = '合变合';
  }

  const movingLines = lines.filter((l) => l.isChanging);
  const movingPositions = movingLines.map((l) => l.position);
  const hiddenMovePositions = lines.filter((l) => l.wangShuai.isHiddenMove).map((l) => l.position);

  // FanYin & FuYin (卦变反吟/伏吟 via trigram Najia comparison + 爻变反吟/伏吟)
  const fanYinPositions: number[] = movingLines
    .filter((l) => l.changed && isBranchClash(l.branch, l.changed.branch))
    .map((l) => l.position);
  const fuYinPositions: number[] = movingLines
    .filter((l) => l.changed && l.branch === l.changed.branch)
    .map((l) => l.position);

  const benNajia = computeHexagramNajia(benGua.lowerTrigram, benGua.upperTrigram);
  const zhiNajia = zhiGua ? computeHexagramNajia(zhiGua.lowerTrigram, zhiGua.upperTrigram) : null;

  const innerFanYin = Boolean(
    zhiGua &&
      zhiNajia &&
      benGua.lowerTrigram !== zhiGua.lowerTrigram &&
      [0, 1, 2].every((i) => isBranchClash(benNajia[i].branch, zhiNajia[i].branch))
  );
  const outerFanYin = Boolean(
    zhiGua &&
      zhiNajia &&
      benGua.upperTrigram !== zhiGua.upperTrigram &&
      [3, 4, 5].every((i) => isBranchClash(benNajia[i].branch, zhiNajia[i].branch))
  );
  const guaFanYin = innerFanYin && outerFanYin;
  const yaoFanYin = fanYinPositions.length > 0;
  const hasFanYin = guaFanYin || innerFanYin || outerFanYin || yaoFanYin;

  const fanYinDescParts: string[] = [];
  if (guaFanYin) fanYinDescParts.push('全卦反吟');
  else {
    if (innerFanYin) fanYinDescParts.push('内卦反吟');
    if (outerFanYin) fanYinDescParts.push('外卦反吟');
    if (!innerFanYin && !outerFanYin && yaoFanYin) {
      fanYinDescParts.push(`爻变反吟（第${fanYinPositions.join('、')}爻）`);
    }
  }

  const innerFuYin = Boolean(
    zhiGua &&
      zhiNajia &&
      benGua.lowerTrigram !== zhiGua.lowerTrigram &&
      [0, 1, 2].every((i) => benNajia[i].branch === zhiNajia[i].branch)
  );
  const outerFuYin = Boolean(
    zhiGua &&
      zhiNajia &&
      benGua.upperTrigram !== zhiGua.upperTrigram &&
      [3, 4, 5].every((i) => benNajia[i].branch === zhiNajia[i].branch)
  );
  const guaFuYin = innerFuYin && outerFuYin;
  const yaoFuYin = fuYinPositions.length > 0;
  const hasFuYin = guaFuYin || innerFuYin || outerFuYin || yaoFuYin;

  const fuYinDescParts: string[] = [];
  if (guaFuYin) fuYinDescParts.push('全卦伏吟');
  else {
    if (innerFuYin) fuYinDescParts.push('内卦伏吟');
    if (outerFuYin) fuYinDescParts.push('外卦伏吟');
    if (!innerFuYin && !outerFuYin && yaoFuYin) {
      fuYinDescParts.push(`爻变伏吟（第${fuYinPositions.join('、')}爻）`);
    }
  }

  const sanHeGroups = detectSanHeGroups(lines, calendar);
  const duFa = movingPositions.length === 1;
  const duJing = movingPositions.length === 5;
  const youHun = benGua.isYouHun;
  const guiHun = benGua.isGuiHun;

  const activeSummary: string[] = [];
  if (benLiuChong) activeSummary.push('本卦六冲');
  if (benLiuHe) activeSummary.push('本卦六合');
  if (zhiLiuChong) activeSummary.push('变卦六冲');
  if (zhiLiuHe) activeSummary.push('变卦六合');
  if (chongHeTransition !== '无') activeSummary.push(chongHeTransition);
  if (hasFanYin) activeSummary.push(fanYinDescParts.join('、'));
  if (hasFuYin) activeSummary.push(fuYinDescParts.join('、'));
  for (const sg of sanHeGroups) {
    activeSummary.push(`${sg.branches.join('')}${sg.status}(${sg.targetElement}局)`);
  }
  if (duFa) activeSummary.push(`独发（第${movingPositions[0]}爻）`);
  if (duJing) activeSummary.push('独静');
  if (youHun) activeSummary.push('游魂卦');
  if (guiHun) activeSummary.push('归魂卦');

  return {
    benLiuChong,
    zhiLiuChong,
    benLiuHe,
    zhiLiuHe,
    chongHeTransition,
    sanHeGroups,
    fanYin: {
      hasFanYin,
      guaFanYin,
      yaoFanYin,
      innerFanYin,
      outerFanYin,
      positions: fanYinPositions,
      description: fanYinDescParts.join('、')
    },
    fuYin: {
      hasFuYin,
      guaFuYin,
      yaoFuYin,
      innerFuYin,
      outerFuYin,
      positions: fuYinPositions,
      description: fuYinDescParts.join('、')
    },
    duFa,
    duJing,
    youHun,
    guiHun,
    movingPositions,
    hiddenMovePositions,
    activeSummary
  };
}
