import { KnowledgeEntry, searchKnowledge, getKnowledgeByCategory, getKnowledgeBySource, getKnowledgeByTag, getKnowledgeCount, knowledgeBase } from './knowledgeBase';
import { BaZiInfo, FateAnalysis } from '../interfaces';
import { wuxingMap } from '../fate/fateAnalyzer';
import type { LiuyaoEvidenceBundle } from '../liuyao/types';

export interface RagResult {
  query: string;
  matchedEntries: KnowledgeEntry[];
  augmentedAnalysis: string;
  relevantQuotes: string[];
}

export interface RagSearchOptions {
  limit?: number;
  sources?: string[];
  categories?: string[];
  minScore?: number;
}

const ENTRY_BY_ID = new Map<string, KnowledgeEntry>(
  knowledgeBase.map((entry) => [entry.id, entry])
);

function extractKeywordsFromBaZi(baZiInfo: BaZiInfo): string[] {
  const { baZi } = baZiInfo;
  const keywords: string[] = [];
  const dayStem = baZi.day.stem.name;
  const dayElement = wuxingMap[dayStem] || '';
  keywords.push(dayStem, dayElement);
  keywords.push(baZi.year.stem.name + baZi.year.branch.name);
  keywords.push(baZi.month.stem.name + baZi.month.branch.name);
  keywords.push(baZi.day.stem.name + baZi.day.branch.name);
  keywords.push(baZi.hour.stem.name + baZi.hour.branch.name);
  const allStems = [baZi.year.stem.name, baZi.month.stem.name, baZi.day.stem.name, baZi.hour.stem.name];
  allStems.forEach(stem => {
    const wx = wuxingMap[stem];
    if (wx) keywords.push(wx);
  });
  return [...new Set(keywords)];
}

function extractKeywordsFromFate(fateAnalysis: FateAnalysis): string[] {
  const keywords: string[] = [];
  fateAnalysis.shiShenAnalysis.shiShenList.forEach(s => {
    keywords.push(s.type);
  });
  keywords.push(...fateAnalysis.shiShenAnalysis.dominantShiShen);
  const wxCn: Record<string, string> = { wood: '木', fire: '火', earth: '土', metal: '金', water: '水' };
  fateAnalysis.wuXingAnalysis.preferences.favorable.forEach(f => {
    keywords.push(wxCn[f] || f);
    keywords.push('喜' + (wxCn[f] || f));
  });
  fateAnalysis.wuXingAnalysis.preferences.unfavorable.forEach(u => {
    keywords.push(wxCn[u] || u);
    keywords.push('忌' + (wxCn[u] || u));
  });
  return [...new Set(keywords)];
}

export function searchRag(query: string, options?: RagSearchOptions): RagResult {
  const limit = options?.limit || 10;
  let results = searchKnowledge(query, limit * 2);
  if (options?.sources && options.sources.length > 0) {
    results = results.filter(e => options.sources!.includes(e.source));
  }
  if (options?.categories && options.categories.length > 0) {
    results = results.filter(e => options.categories!.some(c => e.category.includes(c)));
  }
  results = results.slice(0, limit);
  const relevantQuotes = results.slice(0, 3).map(e => `【${e.source}·${e.title}】${e.content.substring(0, 80)}...`);
  const augmentedAnalysis = results.length > 0
    ? `根据经典文献检索，${results.map(e => `《${e.source}》${e.title}云：${e.content.substring(0, 60)}`).join('；')}`
    : '未检索到相关经典文献。';
  return {
    query,
    matchedEntries: results,
    augmentedAnalysis,
    relevantQuotes
  };
}

export function augmentBaZiWithRag(baZiInfo: BaZiInfo, fateAnalysis: FateAnalysis): RagResult[] {
  const baziKeywords = extractKeywordsFromBaZi(baZiInfo);
  const fateKeywords = extractKeywordsFromFate(fateAnalysis);
  const allKeywords = [...new Set([...baziKeywords, ...fateKeywords])];
  const queries = [
    allKeywords.slice(0, 3).join(' '),
    ...fateAnalysis.shiShenAnalysis.dominantShiShen.map(s => s + ' ' + allKeywords[0]),
    ...fateAnalysis.wuXingAnalysis.preferences.favorable.slice(0, 2).map(f => {
      const wxCn: Record<string, string> = { wood: '木', fire: '火', earth: '土', metal: '金', water: '水' };
      return '喜' + (wxCn[f] || f);
    })
  ];
  return queries.map(q => searchRag(q, { limit: 5 }));
}

/**
 * Selectively retrieve classical Liuyao rules matching active chart features.
 */
export function augmentLiuyaoWithRag(evidence: LiuyaoEvidenceBundle): RagResult {
  const { chart, yongShen, conditionReductions } = evidence;
  const { lines, patterns, fuShenList } = chart;
  const triggeredIds: string[] = [];
  const triggers: string[] = [];

  const addTrigger = (label: string, ...ids: string[]) => {
    triggers.push(label);
    for (const id of ids) {
      if (!triggeredIds.includes(id)) {
        triggeredIds.push(id);
      }
    }
  };

  if (yongShen.status === 'need_clarification') {
    addTrigger('审题定用', 'bszz-005', 'zsby-001');
  } else {
    addTrigger('取用神', 'zsby-001');
  }

  const targetRel = yongShen.targetRelative;
  const targetMatches = targetRel ? lines.filter((l) => l.liuQin === targetRel).length : 0;
  if (targetMatches >= 2 || yongShen.candidates.length >= 2) {
    addTrigger('用神两现', 'zsby-002');
  }

  const hasFuShenTrigger =
    yongShen.status === 'missing_from_benGua' ||
    yongShen.primary?.source === 'fuShen' ||
    (targetRel !== null && fuShenList.some((f) => f.liuQin === targetRel));
  if (hasFuShenTrigger) {
    addTrigger('飞伏神', 'zsby-015', 'zsby-016');
  }

  const hasMonthDayTension = lines.some(
    (l) =>
      (l.wangShuai.isMonthControl && (l.wangShuai.isDayGenerate || l.wangShuai.isDaySupport || l.wangShuai.isDayJian)) ||
      ((l.wangShuai.isMonthGenerate || l.wangShuai.isMonthJian) && l.wangShuai.isDayControl)
  );
  if (hasMonthDayTension) {
    addTrigger('月日同权', 'zsby-003');
  }

  if (lines.some((l) => l.wangShuai.isKong)) {
    addTrigger('旬空', 'zsby-004');
  }

  if (lines.some((l) => l.wangShuai.isMonthBroken)) {
    addTrigger('月破', 'zsby-022');
  }

  if (lines.some((l) => l.wangShuai.isHiddenMove || l.wangShuai.isDayBroken)) {
    addTrigger('暗动/日破', 'zsby-005');
  }

  if (lines.some((l) => l.isChanging && (l.wangShuai.isKong || l.wangShuai.isMonthBroken))) {
    addTrigger('动不为破/动则不空', 'zsby-006');
  }

  if (lines.some((l) => l.isChanging)) {
    addTrigger('动变层级', 'zsby-009', 'zsby-023');
  }

  if (
    lines.some(
      (l) =>
        l.changed &&
        (l.changed.relationToOriginal === '回头生' ||
          l.changed.relationToOriginal === '回头克' ||
          l.changed.relationToOriginal === '泄气' ||
          l.changed.relationToOriginal === '耗气')
    )
  ) {
    addTrigger('回头生克泄气', 'zsby-010');
  }

  if (lines.some((l) => l.changed && (l.changed.jinTui === '化进神' || l.changed.jinTui === '化退神'))) {
    addTrigger('化进退神', 'zsby-011');
  }

  if (lines.some((l) => l.changed && (l.changed.changedTomb || l.changed.changedJue))) {
    addTrigger('化墓化绝', 'bszz-003');
  }

  if (lines.some((l) => l.wangShuai.changShengOnMonth === '墓' || l.wangShuai.changShengOnDay === '墓')) {
    addTrigger('入墓', 'zsby-004', 'bszz-004');
  }

  if (patterns.sanHeGroups.length > 0) {
    addTrigger('三合局', 'zsby-012');
  }

  if (
    patterns.benLiuChong ||
    patterns.zhiLiuChong ||
    patterns.benLiuHe ||
    patterns.zhiLiuHe ||
    patterns.chongHeTransition !== '无'
  ) {
    addTrigger('六冲六合', 'zsby-013');
  }

  if (patterns.fanYin.hasFanYin || patterns.fuYin.hasFuYin) {
    addTrigger('反吟伏吟', 'zsby-014');
  }

  if (patterns.youHun || patterns.guiHun) {
    addTrigger('游魂归魂', 'bszz-001');
  }

  if (patterns.duFa || patterns.duJing) {
    addTrigger('独发独静', 'bszz-002');
  }

  if (conditionReductions.some((c) => /旺相不畏|衰克|阻而不败/.test(c.title + c.effect))) {
    addTrigger('旺相不畏衰克', 'zsby-007');
  }

  if (conditionReductions.some((c) => /贪生忘克|通关|连续相生/.test(c.title + c.effect))) {
    addTrigger('贪生忘克', 'zsby-008');
  }

  if (
    conditionReductions.some((c) => /兄弟/.test(c.title + c.appliesTo)) ||
    (evidence.category === 'wealth' && lines.some((l) => l.isChanging && l.liuQin === '兄弟'))
  ) {
    addTrigger('兄弟动辨析', 'zsby-020');
  }

  if (yongShen.status !== 'need_clarification') {
    addTrigger('世应人我', 'zsby-021');
    addTrigger('六神边界', 'zsby-017');
    addTrigger('应期总注', 'zsby-018');
  }

  const matchedEntries = triggeredIds
    .map((id) => ENTRY_BY_ID.get(id))
    .filter((entry): entry is KnowledgeEntry => entry !== undefined);

  const relevantQuotes = matchedEntries.map((e) => `【${e.source}·${e.title}】${e.content}`);
  const augmentedAnalysis =
    matchedEntries.length > 0
      ? matchedEntries.map((e, i) => `${i + 1}. 【${e.source}·${e.title}】${e.content}`).join('\n')
      : '未触发特定六爻经典法则。';

  return {
    query: triggers.join('、'),
    matchedEntries,
    augmentedAnalysis,
    relevantQuotes
  };
}

export function getRagStats(): { totalEntries: number; bySource: Record<string, number>; byCategory: Record<string, number> } {
  const stats = getKnowledgeCount();
  return {
    totalEntries: stats.total,
    bySource: stats.bySource,
    byCategory: stats.byCategory
  };
}

export { KnowledgeEntry, searchKnowledge, getKnowledgeByCategory, getKnowledgeBySource, getKnowledgeByTag, getKnowledgeCount, knowledgeBase };
