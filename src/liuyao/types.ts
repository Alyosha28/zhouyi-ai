import type { HexagramEntry, TrigramName, WuXing, YaoValue } from '../zhouyi';

export type { HexagramEntry, TrigramName, WuXing, YaoValue };

export type TianGan = '甲' | '乙' | '丙' | '丁' | '戊' | '己' | '庚' | '辛' | '壬' | '癸';

export type DiZhi = '子' | '丑' | '寅' | '卯' | '辰' | '巳' | '午' | '未' | '申' | '酉' | '戌' | '亥';

export type LiuQin = '父母' | '兄弟' | '子孙' | '妻财' | '官鬼';

export type LiuShen = '青龙' | '朱雀' | '勾陈' | '螣蛇' | '白虎' | '玄武';

export type QuestionCategory =
  | 'career'
  | 'wealth'
  | 'love_male'
  | 'love_female'
  | 'health'
  | 'study'
  | 'contract'
  | 'travel'
  | 'lost_item'
  | 'litigation'
  | 'general';

export type MonthSeasonState = '旺' | '相' | '休' | '囚' | '死';

export type StrengthTier = '旺相' | '有气' | '休囚' | '衰弱';

export type KeyChangSheng = '长生' | '帝旺' | '墓' | '绝' | '平';

export type KongStatus = 'none' | 'fake_kong' | 'true_kong';

export type DongBianRelation = '回头生' | '泄气' | '回头克' | '耗气' | '比和';

export type JinTuiStatus = '化进神' | '化退神' | '无';

export type FlyHideRelation = '飞来生伏' | '伏去生飞' | '飞来克伏' | '伏去克飞' | '比和';

export interface GanZhiPillar {
  stem: TianGan;
  branch: DiZhi;
  stemElement: WuXing;
  branchElement: WuXing;
  ganZhi: string;
}

export interface GanZhiCalendar {
  solarDate: {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
  lunarDate: {
    year: number;
    month: number;
    day: number;
    isLeap: boolean;
    yearInChinese: string;
    monthInChinese: string;
    dayInChinese: string;
  };
  year: GanZhiPillar;
  month: GanZhiPillar;
  day: GanZhiPillar;
  hour: GanZhiPillar;
  dayKongWang: [DiZhi, DiZhi];
  monthKongWang: [DiZhi, DiZhi];
  solarTerm: string;
  ruleMeta: {
    dayBoundary: 'sect1_late_zi_rollover' | 'sect2_same_day';
    monthBoundary: 'solar_term';
  };
}

export interface YaoWangShuai {
  monthState: MonthSeasonState;
  isMonthJian: boolean;
  isMonthGenerate: boolean;
  isMonthControl: boolean;
  isMonthHarmony: boolean;
  isMonthBroken: boolean;
  monthBreakStatus: 'none' | 'fake_break' | 'true_break';
  dayRelations: string[];
  isDayJian: boolean;
  isDaySupport: boolean;
  isDayGenerate: boolean;
  isDayControl: boolean;
  isDayClash: boolean;
  isDayHarmony: boolean;
  isDayPunish: boolean;
  isDayHarm: boolean;
  isDayLeak: boolean;
  isDayConsume: boolean;
  isHiddenMove: boolean;
  isDayBroken: boolean;
  isKong: boolean;
  kongStatus: KongStatus;
  kongReason: string;
  changShengOnMonth: KeyChangSheng;
  changShengOnDay: KeyChangSheng;
  strengthTier: StrengthTier;
  summary: string;
}

export interface YaoChangedInfo {
  yinYang: 'yang' | 'yin';
  stem: TianGan;
  branch: DiZhi;
  element: WuXing;
  liuQin: LiuQin;
  relationToOriginal: DongBianRelation;
  jinTui: JinTuiStatus;
  changedKong: boolean;
  changedMonthBreak: boolean;
  changedDayBreak: boolean;
  changedTomb: boolean;
  changedJue: boolean;
  changedClashOriginal: boolean;
  changedHarmonyOriginal: boolean;
  changShengOnChanged: KeyChangSheng;
  summary: string;
}

export interface FuShenDetail {
  position: 1 | 2 | 3 | 4 | 5 | 6;
  liuQin: LiuQin;
  stem: TianGan;
  branch: DiZhi;
  element: WuXing;
  flyBranch: DiZhi;
  flyElement: WuXing;
  flyLiuQin: LiuQin;
  flyHideRelation: FlyHideRelation;
  status: 'usable' | 'conditional' | 'blocked';
  reasons: string[];
  triggerConditions: string[];
}

export interface YaoDetail {
  position: 1 | 2 | 3 | 4 | 5 | 6;
  yaoValue: YaoValue;
  yinYang: 'yang' | 'yin';
  isChanging: boolean;
  isShi: boolean;
  isYing: boolean;
  liuShen: LiuShen;
  stem: TianGan;
  branch: DiZhi;
  element: WuXing;
  liuQin: LiuQin;
  yaoCi: string;
  changed?: YaoChangedInfo;
  wangShuai: YaoWangShuai;
  fuShen?: FuShenDetail;
}

export interface SanHeGroup {
  targetElement: WuXing;
  branches: [DiZhi, DiZhi, DiZhi];
  status: '成局' | '半合' | '拱合' | '虚合';
  matchedBranches: DiZhi[];
  sources: Array<{
    source: 'moving' | 'changed' | 'hidden_move' | 'month' | 'day' | 'static';
    position?: number;
    branch: DiZhi;
  }>;
  kongBranches: DiZhi[];
  missingBranch?: DiZhi;
  effective: boolean;
  notes: string[];
}

export interface PatternSummary {
  benLiuChong: boolean;
  zhiLiuChong: boolean;
  benLiuHe: boolean;
  zhiLiuHe: boolean;
  chongHeTransition: '冲变合' | '合变冲' | '冲变冲' | '合变合' | '无';
  sanHeGroups: SanHeGroup[];
  fanYin: {
    hasFanYin: boolean;
    guaFanYin: boolean;
    yaoFanYin: boolean;
    innerFanYin: boolean;
    outerFanYin: boolean;
    positions: number[];
    description: string;
  };
  fuYin: {
    hasFuYin: boolean;
    guaFuYin: boolean;
    yaoFuYin: boolean;
    innerFuYin: boolean;
    outerFuYin: boolean;
    positions: number[];
    description: string;
  };
  duFa: boolean;
  duJing: boolean;
  youHun: boolean;
  guiHun: boolean;
  movingPositions: number[];
  hiddenMovePositions: number[];
  activeSummary: string[];
}

export interface LiuyaoChartResult {
  benGua: HexagramEntry;
  zhiGua: HexagramEntry | null;
  calendar: GanZhiCalendar;
  yaoValues: [YaoValue, YaoValue, YaoValue, YaoValue, YaoValue, YaoValue];
  lines: YaoDetail[];
  fuShenList: FuShenDetail[];
  guaShen: {
    branch: DiZhi;
    element: WuXing;
    presentInBenGua: boolean;
    positions: number[];
  };
  patterns: PatternSummary;
  question?: string;
  category?: QuestionCategory;
}

export interface LiuyaoAnalysisInput {
  yaoValues: YaoValue[];
  date?: Date | { year: number; month: number; day: number; hour: number; minute?: number; second?: number };
  lateZiRollover?: boolean;
  question?: string;
  category?: QuestionCategory | 'auto';
  yongShenRelative?: LiuQin;
}

export interface YongShenCandidate {
  source: 'benGua' | 'changed' | 'month' | 'day' | 'fuShen';
  position?: number;
  branch: DiZhi;
  element: WuXing;
  liuQin: LiuQin;
  strengthTier?: StrengthTier;
  score: number;
  reason: string;
}

export interface YongShenSelection {
  status: 'resolved' | 'need_clarification' | 'missing_from_benGua';
  targetRelative: LiuQin | null;
  category: QuestionCategory;
  inferredCategory: boolean;
  primary?: {
    source: 'benGua' | 'changed' | 'month' | 'day' | 'fuShen';
    position?: number;
    branch: DiZhi;
    element: WuXing;
    liuQin: LiuQin;
    strengthTier?: StrengthTier;
    selectionReason: string;
  };
  candidates: YongShenCandidate[];
  clarificationPrompt?: string;
}

export interface GodChainRole {
  role: '用神' | '原神' | '忌神' | '仇神';
  relative: LiuQin;
  element: WuXing;
  instances: Array<{
    source: 'benGua' | 'changed' | 'fuShen' | 'month' | 'day';
    position?: number;
    branch: DiZhi;
    strengthTier?: StrengthTier;
    isMoving?: boolean;
    isHiddenMove?: boolean;
    statusTags: string[];
  }>;
}

export interface ConditionReduction {
  ruleId: string;
  title: string;
  appliesTo: string;
  effect: string;
  condition: string;
}

export interface YingQiCandidate {
  timing: string;
  basis: string;
  priority: 'high' | 'medium' | 'low';
}

export interface LiuyaoEvidenceBundle {
  chart: LiuyaoChartResult;
  question: string;
  category: QuestionCategory;
  yongShen: YongShenSelection;
  godChain: GodChainRole[];
  conditionReductions: ConditionReduction[];
  thingVsSelf: {
    shiPosition: number;
    yingPosition: number;
    shiLine: YaoDetail;
    yingLine: YaoDetail;
    shiElement: WuXing;
    yingElement: WuXing;
    shiYingRelation: string;
    yongToShiRelation: string;
    summary: string;
  };
  yingQiCandidates: YingQiCandidate[];
  limitations: string[];
  activeTags: string[];
}
