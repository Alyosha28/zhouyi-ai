import { getPalaceHead } from '../../zhouyi';
import type { FlyHideRelation, FuShenDetail, GanZhiCalendar, HexagramEntry, YaoDetail } from '../types';
import {
  BRANCH_ELEMENT,
  LIUQIN_LIST,
  WUXING_CONTROLS,
  WUXING_GENERATES,
  computeHexagramNajia,
  computeLiuQin,
  getKeyChangSheng,
  isBranchClash
} from './najiaCalculator';
import { getMonthSeasonState } from './wangshuaiCalculator';

function getFlyHideRelation(flyElement: FuShenDetail['flyElement'], hideElement: FuShenDetail['element']): FlyHideRelation {
  if (flyElement === hideElement) return '比和';
  if (WUXING_GENERATES[flyElement] === hideElement) return '飞来生伏';
  if (WUXING_GENERATES[hideElement] === flyElement) return '伏去生飞';
  if (WUXING_CONTROLS[flyElement] === hideElement) return '飞来克伏';
  return '伏去克飞';
}

function evaluateFuShenCandidate(
  pos: 1 | 2 | 3 | 4 | 5 | 6,
  hideStem: FuShenDetail['stem'],
  hideBranch: FuShenDetail['branch'],
  hideElement: FuShenDetail['element'],
  hideLiuQin: FuShenDetail['liuQin'],
  flyLine: YaoDetail,
  lines: YaoDetail[],
  calendar: GanZhiCalendar
): FuShenDetail {
  const flyBranch = flyLine.branch;
  const flyElement = flyLine.element;
  const flyHideRelation = getFlyHideRelation(flyElement, hideElement);

  const monthBranch = calendar.month.branch;
  const monthElement = BRANCH_ELEMENT[monthBranch];
  const dayBranch = calendar.day.branch;
  const dayElement = BRANCH_ELEMENT[dayBranch];

  const monthState = getMonthSeasonState(monthElement, hideElement);
  const isMonthJian = hideBranch === monthBranch;
  const isDayJian = hideBranch === dayBranch;
  const isMonthGen = WUXING_GENERATES[monthElement] === hideElement;
  const isDayGen = WUXING_GENERATES[dayElement] === hideElement;
  const isDaySupport = isDayJian || dayElement === hideElement;
  const isMonthBroken = isBranchClash(hideBranch, monthBranch);
  const isDayBroken = isBranchClash(hideBranch, dayBranch) && !(isMonthJian || monthState === '旺' || monthState === '相');
  const isMonthControl = WUXING_CONTROLS[monthElement] === hideElement;
  const isDayControl = WUXING_CONTROLS[dayElement] === hideElement;
  const isKong = calendar.dayKongWang.includes(hideBranch);

  const movingLines = lines.filter((l) => l.isChanging || l.wangShuai.isHiddenMove);
  const movingGenHide = movingLines.some((l) => WUXING_GENERATES[l.element] === hideElement);

  const flyClashedOrControlledByMonthDayOrMove =
    flyLine.wangShuai.isMonthBroken ||
    flyLine.wangShuai.isDayClash ||
    flyLine.wangShuai.isMonthControl ||
    flyLine.wangShuai.isDayControl ||
    movingLines.some(
      (l) => l.position !== flyLine.position && (isBranchClash(l.branch, flyBranch) || WUXING_CONTROLS[l.element] === flyElement)
    );

  const usableReasons: string[] = [];
  const blockedReasons: string[] = [];
  const triggerConditions: string[] = [];

  // 有用六端
  if (isMonthJian || isDayJian || isMonthGen || isDayGen || isDaySupport) {
    usableReasons.push('有用端一：伏神得日月生扶');
  }
  if (monthState === '旺' || monthState === '相') {
    usableReasons.push(`有用端二：伏神当令旺相（月${monthState}）`);
  }
  if (flyHideRelation === '飞来生伏') {
    usableReasons.push('有用端三：飞神生伏神（飞来生伏）');
  }
  if (movingGenHide) {
    usableReasons.push('有用端四：卦中动爻（或暗动）生伏神');
  }
  if (flyClashedOrControlledByMonthDayOrMove) {
    usableReasons.push('有用端五：日月或动爻冲克飞神，飞神受制易引拔');
  }
  if (flyLine.wangShuai.isKong) {
    usableReasons.push('有用端六：飞神旬空，伏神易于透出');
  }

  // 不得出五端
  const hasVitality =
    isMonthJian ||
    isDayJian ||
    isMonthGen ||
    isDayGen ||
    isDaySupport ||
    monthState === '旺' ||
    monthState === '相' ||
    movingGenHide ||
    flyHideRelation === '飞来生伏';

  if (!hasVitality) {
    blockedReasons.push(`不得出端一：伏神休囚无气（月${monthState}且无生扶）`);
  }
  if (isMonthBroken || isDayBroken || (isMonthControl && isDayControl)) {
    blockedReasons.push('不得出端二：伏神遭日月冲克破伤');
  }
  const flyIsStrong = flyLine.wangShuai.strengthTier === '旺相' || flyLine.wangShuai.strengthTier === '有气';
  if (flyHideRelation === '飞来克伏' && flyIsStrong) {
    blockedReasons.push('不得出端三：被旺相飞神克害（飞来克伏）');
  }
  const csMonth = getKeyChangSheng(hideElement, monthBranch);
  const csDay = getKeyChangSheng(hideElement, dayBranch);
  const csFly = getKeyChangSheng(hideElement, flyBranch);
  if (csMonth === '墓' || csMonth === '绝' || csDay === '墓' || csDay === '绝' || csFly === '墓' || csFly === '绝') {
    blockedReasons.push('不得出端四：伏神墓绝于日月或飞神之下');
  }
  if (isKong && (!hasVitality || isMonthBroken)) {
    blockedReasons.push('不得出端五：伏神休囚兼值旬空/月破');
  }

  if (isKong) {
    triggerConditions.push(`伏神旬空，待${hideBranch}出空或冲空之时引拔`);
  }
  if (flyHideRelation === '飞来克伏') {
    triggerConditions.push(`飞来克伏，待冲克飞神${flyBranch}之时方得出`);
  }
  if (csMonth === '墓' || csDay === '墓' || csFly === '墓') {
    triggerConditions.push('伏神入墓，待冲开墓库之时方可用');
  }
  if (isMonthBroken) {
    triggerConditions.push(`伏神月破，待${hideBranch}值日或合破之时补救`);
  }

  let status: FuShenDetail['status'];
  const severeBlock =
    (isKong && (!hasVitality || isMonthBroken)) ||
    (isMonthBroken && !isDayGen && !isDayJian && !movingGenHide) ||
    isDayBroken ||
    (!hasVitality && blockedReasons.length >= 2) ||
    (flyHideRelation === '飞来克伏' && flyIsStrong && !hasVitality);

  if (severeBlock) {
    status = 'blocked';
  } else if (usableReasons.length > 0 && triggerConditions.length === 0 && blockedReasons.length === 0) {
    status = 'usable';
  } else if (usableReasons.length > 0) {
    status = 'conditional';
  } else {
    status = 'blocked';
  }

  return {
    position: pos,
    liuQin: hideLiuQin,
    stem: hideStem,
    branch: hideBranch,
    element: hideElement,
    flyBranch,
    flyElement,
    flyLiuQin: flyLine.liuQin,
    flyHideRelation,
    status,
    reasons: [...usableReasons, ...blockedReasons],
    triggerConditions
  };
}

const STATUS_RANK: Record<FuShenDetail['status'], number> = {
  usable: 3,
  conditional: 2,
  blocked: 1
};

/**
 * Compute missing LiuQin from palace head and evaluate their fly-hide usability.
 */
export function detectFuShen(
  benGua: HexagramEntry,
  lines: YaoDetail[],
  calendar: GanZhiCalendar
): FuShenDetail[] {
  const presentSet = new Set(lines.map((l) => l.liuQin));
  const missingRelatives = LIUQIN_LIST.filter((lq) => !presentSet.has(lq));
  if (missingRelatives.length === 0) return [];

  const palaceHead = getPalaceHead(benGua.palace);
  const headNajia = computeHexagramNajia(palaceHead.lowerTrigram, palaceHead.upperTrigram);

  const results: FuShenDetail[] = [];
  for (const missing of missingRelatives) {
    const candidates: FuShenDetail[] = [];
    for (let i = 0; i < 6; i++) {
      const spec = headNajia[i];
      const lq = computeLiuQin(benGua.palaceElement, spec.element);
      if (lq === missing) {
        const pos = (i + 1) as 1 | 2 | 3 | 4 | 5 | 6;
        candidates.push(
          evaluateFuShenCandidate(pos, spec.stem, spec.branch, spec.element, lq, lines[i], lines, calendar)
        );
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const diff = STATUS_RANK[b.status] - STATUS_RANK[a.status];
        if (diff !== 0) return diff;
        const distA = Math.abs(a.position - benGua.shiPos);
        const distB = Math.abs(b.position - benGua.shiPos);
        return distA - distB;
      });
      results.push(candidates[0]);
    }
  }
  return results;
}
