import type {
  DiZhi,
  GanZhiCalendar,
  KongStatus,
  MonthSeasonState,
  StrengthTier,
  WuXing,
  YaoWangShuai
} from '../types';
import {
  BRANCH_ELEMENT,
  WUXING_CONTROLS,
  WUXING_GENERATES,
  getKeyChangSheng,
  isBranchClash,
  isBranchHarm,
  isBranchHarmony,
  isBranchPunish
} from './najiaCalculator';

const SEASON_TABLE: Record<WuXing, Record<WuXing, MonthSeasonState>> = {
  木: { 木: '旺', 火: '相', 水: '休', 金: '囚', 土: '死' },
  火: { 火: '旺', 土: '相', 木: '休', 水: '囚', 金: '死' },
  土: { 土: '旺', 金: '相', 火: '休', 木: '囚', 水: '死' },
  金: { 金: '旺', 水: '相', 土: '休', 火: '囚', 木: '死' },
  水: { 水: '旺', 木: '相', 金: '休', 土: '囚', 火: '死' }
};

export function getMonthSeasonState(monthElement: WuXing, targetElement: WuXing): MonthSeasonState {
  return SEASON_TABLE[monthElement][targetElement];
}

export interface EvaluateWangShuaiParams {
  branch: DiZhi;
  element: WuXing;
  isChanging: boolean;
  calendar: GanZhiCalendar;
  hasChangedBackGenerate?: boolean;
  hasChangedBackControl?: boolean;
  hasMovingSupport?: boolean;
}

/**
 * Evaluate month/day WangShuai, hidden-move vs day-broken, true/fake Kong & Break, and key 12-ChangSheng.
 */
export function evaluateYaoWangShuai(params: EvaluateWangShuaiParams): YaoWangShuai {
  const {
    branch,
    element,
    isChanging,
    calendar,
    hasChangedBackGenerate = false,
    hasChangedBackControl = false,
    hasMovingSupport = false
  } = params;

  const monthBranch = calendar.month.branch;
  const monthElement = BRANCH_ELEMENT[monthBranch];
  const dayBranch = calendar.day.branch;
  const dayElement = BRANCH_ELEMENT[dayBranch];

  const monthState = getMonthSeasonState(monthElement, element);
  const isMonthJian = branch === monthBranch;
  const isMonthGenerate = WUXING_GENERATES[monthElement] === element;
  const isMonthControl = WUXING_CONTROLS[monthElement] === element;
  const isMonthHarmony = isBranchHarmony(branch, monthBranch);
  const isMonthBroken = isBranchClash(branch, monthBranch);

  const isDayJian = branch === dayBranch;
  const isDaySupport = isDayJian || dayElement === element;
  const isDayGenerate = WUXING_GENERATES[dayElement] === element;
  const isDayControl = WUXING_CONTROLS[dayElement] === element;
  const isDayClash = isBranchClash(branch, dayBranch);
  const isDayHarmony = isBranchHarmony(branch, dayBranch);
  const isDayPunish = isBranchPunish(branch, dayBranch);
  const isDayHarm = isBranchHarm(branch, dayBranch);
  const isDayLeak = WUXING_GENERATES[element] === dayElement;
  const isDayConsume = WUXING_CONTROLS[element] === dayElement;

  const dayRelations: string[] = [];
  if (isDayJian) dayRelations.push('临日建');
  else if (dayElement === element) dayRelations.push('日扶');
  if (isDayGenerate) dayRelations.push('日生');
  if (isDayControl) dayRelations.push('日克');
  if (isDayClash) dayRelations.push('日冲');
  if (isDayHarmony) dayRelations.push('日合');
  if (isDayPunish) dayRelations.push('日刑');
  if (isDayHarm) dayRelations.push('日害');
  if (isDayLeak) dayRelations.push('日泄');
  if (isDayConsume) dayRelations.push('日耗');

  // Base strength prior to day clash (used to distinguish 暗动 vs 日破 for static lines)
  const hasMonthVitality =
    isMonthJian ||
    monthState === '旺' ||
    monthState === '相' ||
    isMonthGenerate ||
    isMonthHarmony;
  const isStrongEnoughForHiddenMove =
    (hasMonthVitality && !isMonthBroken) || hasMovingSupport;

  const isHiddenMove = !isChanging && isDayClash && isStrongEnoughForHiddenMove;
  const isDayBroken = !isChanging && isDayClash && !isStrongEnoughForHiddenMove;

  // Month-break resolution: 动不为破 / 日辰生扶合可解 / 回头生可解
  let monthBreakStatus: 'none' | 'fake_break' | 'true_break' = 'none';
  if (isMonthBroken) {
    const rescued =
      isChanging ||
      isHiddenMove ||
      isDayJian ||
      isDaySupport ||
      isDayGenerate ||
      isDayHarmony ||
      hasChangedBackGenerate ||
      hasMovingSupport;
    monthBreakStatus = rescued ? 'fake_break' : 'true_break';
  }

  // KongWang evaluation: 真假旬空
  const isKong = calendar.dayKongWang.includes(branch);
  let kongStatus: KongStatus = 'none';
  let kongReason = '';
  if (isKong) {
    const activeByMove = isChanging || isHiddenMove;
    const rescuedByMonthDay =
      isMonthJian ||
      isDayJian ||
      monthState === '旺' ||
      monthState === '相' ||
      isMonthGenerate ||
      isDayGenerate ||
      isDaySupport ||
      hasChangedBackGenerate ||
      hasMovingSupport;
    if (monthBreakStatus === 'true_break' || isDayBroken) {
      kongStatus = 'true_kong';
      kongReason = '旬空兼逢破，休囚无气为真空';
    } else if (activeByMove) {
      kongStatus = 'fake_kong';
      kongReason = isChanging ? '动不为空，待出空冲空之时有用' : '暗动不为空，待出空有用';
    } else if (rescuedByMonthDay && !hasChangedBackControl) {
      kongStatus = 'fake_kong';
      kongReason = '旺相或得日月动生扶为假空，出空填实有用';
    } else {
      kongStatus = 'true_kong';
      kongReason = '静而休囚无生扶，值旬空为真空';
    }
  }

  const changShengOnMonth = getKeyChangSheng(element, monthBranch);
  const changShengOnDay = getKeyChangSheng(element, dayBranch);

  // Aggregate strength tier
  let score = 0;
  if (isMonthJian) score += 3;
  else if (monthState === '旺') score += 2;
  else if (monthState === '相') score += 1.5;
  else if (monthState === '休') score += 0;
  else if (monthState === '囚') score -= 1;
  else score -= 2; // 死

  if (isMonthGenerate && monthState !== '相') score += 1;
  if (isMonthHarmony) score += 0.5;
  if (monthBreakStatus === 'true_break') score -= 3;
  else if (monthBreakStatus === 'fake_break') score -= 0.5;

  if (isDayJian) score += 3;
  else if (dayElement === element) score += 1.5;
  if (isDayGenerate) score += 2;
  if (isDayHarmony) score += 0.5;
  if (isDayControl) score -= 1.5;
  if (isDayBroken) score -= 3;
  else if (isHiddenMove) score += 1;

  if (hasChangedBackGenerate) score += 1.5;
  if (hasChangedBackControl) score -= 2;
  if (hasMovingSupport) score += 1;
  if (kongStatus === 'true_kong') score -= 2.5;
  if (changShengOnMonth === '绝' || changShengOnDay === '绝') score -= 0.5;

  let strengthTier: StrengthTier;
  if (monthBreakStatus === 'true_break' || isDayBroken || kongStatus === 'true_kong') {
    strengthTier = score >= 1 ? '休囚' : '衰弱';
  } else if (score >= 2) {
    strengthTier = '旺相';
  } else if (score >= 0.5) {
    strengthTier = '有气';
  } else if (score >= -1) {
    strengthTier = '休囚';
  } else {
    strengthTier = '衰弱';
  }

  const tags: string[] = [`月${monthState}`];
  if (isMonthJian) tags.push('临月建');
  if (monthBreakStatus === 'true_break') tags.push('月破(真破)');
  else if (monthBreakStatus === 'fake_break') tags.push('月破(有救)');
  if (dayRelations.length > 0) tags.push(dayRelations.join('、'));
  if (isHiddenMove) tags.push('暗动');
  if (isDayBroken) tags.push('日破');
  if (kongStatus === 'fake_kong') tags.push('旬空(假空)');
  else if (kongStatus === 'true_kong') tags.push('旬空(真空)');
  if (changShengOnMonth !== '平') tags.push(`月${changShengOnMonth}`);
  if (changShengOnDay !== '平') tags.push(`日${changShengOnDay}`);

  return {
    monthState,
    isMonthJian,
    isMonthGenerate,
    isMonthControl,
    isMonthHarmony,
    isMonthBroken,
    monthBreakStatus,
    dayRelations,
    isDayJian,
    isDaySupport,
    isDayGenerate,
    isDayControl,
    isDayClash,
    isDayHarmony,
    isDayPunish,
    isDayHarm,
    isDayLeak,
    isDayConsume,
    isHiddenMove,
    isDayBroken,
    isKong,
    kongStatus,
    kongReason,
    changShengOnMonth,
    changShengOnDay,
    strengthTier,
    summary: `${strengthTier}（${tags.join('，')}）`
  };
}
