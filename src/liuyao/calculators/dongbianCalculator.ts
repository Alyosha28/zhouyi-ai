import type {
  DiZhi,
  DongBianRelation,
  GanZhiCalendar,
  JinTuiStatus,
  LiuQin,
  TianGan,
  WuXing,
  YaoChangedInfo,
  YaoDetail
} from '../types';
import {
  WUXING_CONTROLS,
  WUXING_GENERATES,
  getKeyChangSheng,
  isBranchClash,
  isBranchHarmony
} from './najiaCalculator';

const HUA_JIN_MAP: Partial<Record<DiZhi, DiZhi>> = {
  亥: '子',
  寅: '卯',
  巳: '午',
  申: '酉',
  丑: '辰',
  辰: '未',
  未: '戌',
  戌: '丑'
};

const HUA_TUI_MAP: Partial<Record<DiZhi, DiZhi>> = {
  子: '亥',
  卯: '寅',
  午: '巳',
  酉: '申',
  辰: '丑',
  未: '辰',
  戌: '未',
  丑: '戌'
};

/**
 * Strict directional relation from changed element to original element.
 */
export function computeDongBianRelation(originalElement: WuXing, changedElement: WuXing): DongBianRelation {
  if (changedElement === originalElement) return '比和';
  if (WUXING_GENERATES[changedElement] === originalElement) return '回头生';
  if (WUXING_GENERATES[originalElement] === changedElement) return '泄气';
  if (WUXING_CONTROLS[changedElement] === originalElement) return '回头克';
  return '耗气';
}

export function computeJinTui(originalBranch: DiZhi, changedBranch: DiZhi): JinTuiStatus {
  if (HUA_JIN_MAP[originalBranch] === changedBranch) return '化进神';
  if (HUA_TUI_MAP[originalBranch] === changedBranch) return '化退神';
  return '无';
}

export interface EvaluateDongBianParams {
  originalBranch: DiZhi;
  originalElement: WuXing;
  changedYinYang: 'yang' | 'yin';
  changedStem: TianGan;
  changedBranch: DiZhi;
  changedElement: WuXing;
  changedLiuQin: LiuQin;
  calendar: GanZhiCalendar;
}

export function evaluateDongBian(params: EvaluateDongBianParams): YaoChangedInfo {
  const {
    originalBranch,
    originalElement,
    changedYinYang,
    changedStem,
    changedBranch,
    changedElement,
    changedLiuQin,
    calendar
  } = params;

  const relationToOriginal = computeDongBianRelation(originalElement, changedElement);
  const jinTui = computeJinTui(originalBranch, changedBranch);
  const changedKong = calendar.dayKongWang.includes(changedBranch);
  const changedMonthBreak = isBranchClash(changedBranch, calendar.month.branch);
  const changedDayBreak = isBranchClash(changedBranch, calendar.day.branch);
  const changShengOnChanged = getKeyChangSheng(originalElement, changedBranch);
  const changedTomb = changShengOnChanged === '墓';
  const changedJue = changShengOnChanged === '绝';
  const changedClashOriginal = isBranchClash(changedBranch, originalBranch);
  const changedHarmonyOriginal = isBranchHarmony(changedBranch, originalBranch);

  const notes: string[] = [relationToOriginal];
  if (jinTui !== '无') notes.push(jinTui);
  if (changedKong) notes.push('化空');
  if (changedMonthBreak) notes.push('化破(月破)');
  if (changedDayBreak) notes.push('化日破');
  if (changedTomb) notes.push('化墓');
  if (changedJue) notes.push('化绝');
  if (changedClashOriginal) notes.push('化反吟冲');
  if (changedHarmonyOriginal) notes.push('化合');

  return {
    yinYang: changedYinYang,
    stem: changedStem,
    branch: changedBranch,
    element: changedElement,
    liuQin: changedLiuQin,
    relationToOriginal,
    jinTui,
    changedKong,
    changedMonthBreak,
    changedDayBreak,
    changedTomb,
    changedJue,
    changedClashOriginal,
    changedHarmonyOriginal,
    changShengOnChanged,
    summary: notes.join('、')
  };
}

export interface LineInteraction {
  actorPosition: number;
  actorSource: 'moving' | 'hidden_move';
  targetPosition: number;
  kind: '生' | '克' | '冲' | '合';
}

/**
 * Compute valid line-to-line interactions across benGua.
 * Enforces two hard classical invariants:
 * 1. Changed lines act ONLY on their own original position, NEVER on other benGua lines.
 * 2. Static lines (neither isChanging nor isHiddenMove) NEVER actively generate/conquer other lines.
 */
export function evaluateMovingInteractions(lines: YaoDetail[]): LineInteraction[] {
  const interactions: LineInteraction[] = [];
  for (const actor of lines) {
    const isActiveActor = actor.isChanging || actor.wangShuai.isHiddenMove;
    if (!isActiveActor) continue; // Static lines never act on other lines

    const actorSource: 'moving' | 'hidden_move' = actor.isChanging ? 'moving' : 'hidden_move';
    for (const target of lines) {
      if (target.position === actor.position) continue;
      if (WUXING_GENERATES[actor.element] === target.element) {
        interactions.push({ actorPosition: actor.position, actorSource, targetPosition: target.position, kind: '生' });
      }
      if (WUXING_CONTROLS[actor.element] === target.element) {
        interactions.push({ actorPosition: actor.position, actorSource, targetPosition: target.position, kind: '克' });
      }
      if (isBranchClash(actor.branch, target.branch)) {
        interactions.push({ actorPosition: actor.position, actorSource, targetPosition: target.position, kind: '冲' });
      }
      if (isBranchHarmony(actor.branch, target.branch)) {
        interactions.push({ actorPosition: actor.position, actorSource, targetPosition: target.position, kind: '合' });
      }
    }
  }
  return interactions;
}
