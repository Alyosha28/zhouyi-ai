import type {
  ConditionReduction,
  GodChainRole,
  LiuyaoAnalysisInput,
  LiuyaoChartResult,
  LiuyaoEvidenceBundle,
  LiuQin,
  QuestionCategory,
  StrengthTier,
  WuXing,
  YaoDetail,
  YingQiCandidate,
  YongShenCandidate,
  YongShenSelection
} from './types';
import {
  BRANCH_CLASH_MAP,
  BRANCH_ELEMENT,
  BRANCH_HARMONY_MAP,
  WUXING_CONTROLS,
  WUXING_GENERATES,
  computeLiuQin,
  getControllingElement,
  getGeneratingElement,
  getTombBranch,
  isBranchClash,
  isBranchHarmony
} from './calculators/najiaCalculator';

const CATEGORY_PATTERNS: Array<{ category: QuestionCategory; regex: RegExp }> = [
  { category: 'love_male', regex: /(男测|男问|女友|妻子|老婆|娶|她).*?(感情|婚姻|恋爱|桃花|复合|分手|婚事)?|(感情|婚姻|恋爱|复合).*?(男测|女友|妻子|老婆)/ },
  { category: 'love_female', regex: /(女测|女问|男友|丈夫|老公|嫁|他).*?(感情|婚姻|恋爱|桃花|复合|分手|婚事)?|(感情|婚姻|恋爱|复合).*?(女测|男友|丈夫|老公)/ },
  { category: 'love_male', regex: /(感情|婚姻|恋爱|桃花|相亲|复合|分手|姻缘|对象)/ },
  { category: 'career', regex: /(工作|事业|升职|调动|求职|面试|官运|仕途|辞职|创业|考公|编制|职场|晋升)/ },
  { category: 'wealth', regex: /(财运|求财|投资|股票|生意|盈利|赚钱|奖金|欠款|借钱|讨债|买卖|理财|发财)/ },
  { category: 'health', regex: /(健康|疾病|身体|生病|手术|就医|医院|病情|安危|康复|病因)/ },
  { category: 'study', regex: /(学业|考试|升学|考研|高考|考证|录取|论文|学习|成绩|上岸)/ },
  { category: 'contract', regex: /(合同|签约|合作|协议|谈判|项目|招标|文书|证件|手续)/ },
  { category: 'travel', regex: /(出行|旅游|出差|出国|搬家|远行|交通|动身)/ },
  { category: 'lost_item', regex: /(失物|丢东西|找东西|遗失|寻物|走失|找不到)/ },
  { category: 'litigation', regex: /(官司|诉讼|纠纷|报警|维权|法院|仲裁|官非)/ }
];

export function inferQuestionCategory(
  question?: string,
  explicitCategory?: QuestionCategory | 'auto'
): { category: QuestionCategory; inferred: boolean } {
  if (explicitCategory && explicitCategory !== 'auto') {
    return { category: explicitCategory, inferred: false };
  }
  const q = (question || '').trim();
  if (!q) {
    return { category: 'general', inferred: true };
  }
  for (const rule of CATEGORY_PATTERNS) {
    if (rule.regex.test(q)) {
      return { category: rule.category, inferred: true };
    }
  }
  return { category: 'general', inferred: true };
}

function getTargetRelativeForCategory(
  category: QuestionCategory,
  shiLine: YaoDetail,
  explicitRelative?: LiuQin
): LiuQin | null {
  if (explicitRelative) return explicitRelative;
  switch (category) {
    case 'career':
    case 'love_female':
    case 'health':
    case 'litigation':
      return '官鬼';
    case 'wealth':
    case 'love_male':
    case 'lost_item':
      return '妻财';
    case 'study':
    case 'contract':
      return '父母';
    case 'travel':
    case 'general':
      return shiLine.liuQin;
    default:
      return null;
  }
}

const STRENGTH_SCORE: Record<StrengthTier, number> = {
  旺相: 40,
  有气: 30,
  休囚: 15,
  衰弱: 0
};

function scoreBenGuaCandidate(line: YaoDetail): { score: number; reasonParts: string[] } {
  let score = 0;
  const reasonParts: string[] = [];

  if (line.isChanging) {
    score += 1000;
    reasonParts.push('发动');
  } else if (line.wangShuai.isHiddenMove) {
    score += 800;
    reasonParts.push('暗动');
  } else {
    reasonParts.push('静爻');
  }

  if (line.isShi) {
    score += 300;
    reasonParts.push('持世');
  } else if (line.isYing) {
    score += 200;
    reasonParts.push('临应');
  }

  score += STRENGTH_SCORE[line.wangShuai.strengthTier];
  reasonParts.push(line.wangShuai.strengthTier);

  if (line.wangShuai.kongStatus === 'none' && line.wangShuai.monthBreakStatus === 'none' && !line.wangShuai.isDayBroken) {
    score += 50;
    reasonParts.push('不空不破');
  } else {
    if (line.wangShuai.kongStatus === 'true_kong') score -= 120;
    else if (line.wangShuai.kongStatus === 'fake_kong') score -= 10;
    if (line.wangShuai.monthBreakStatus === 'true_break') score -= 120;
    else if (line.wangShuai.monthBreakStatus === 'fake_break') score -= 10;
    if (line.wangShuai.isDayBroken) score -= 140;
  }

  return { score, reasonParts };
}

function selectYongShen(
  chart: LiuyaoChartResult,
  category: QuestionCategory,
  inferredCategory: boolean,
  needClarification: boolean,
  explicitRelative?: LiuQin
): YongShenSelection {
  if (needClarification) {
    return {
      status: 'need_clarification',
      targetRelative: null,
      category,
      inferredCategory,
      candidates: [],
      clarificationPrompt:
        '请补充具体占问事项（如求财、事业、感情、学业、健康、官司等）或明确用神六亲，当前不预设吉凶与应期。'
    };
  }

  const shiLine = chart.lines[chart.benGua.shiPos - 1];
  const targetRelative = getTargetRelativeForCategory(category, shiLine, explicitRelative);
  if (!targetRelative) {
    return {
      status: 'need_clarification',
      targetRelative: null,
      category,
      inferredCategory,
      candidates: [],
      clarificationPrompt: '未能确定用神六亲，请指定所测事项或用神。'
    };
  }

  const candidates: YongShenCandidate[] = [];

  // 1. 本卦明现
  const benMatches = chart.lines.filter((l) => l.liuQin === targetRelative);
  for (const line of benMatches) {
    const { score, reasonParts } = scoreBenGuaCandidate(line);
    candidates.push({
      source: 'benGua',
      position: line.position,
      branch: line.branch,
      element: line.element,
      liuQin: line.liuQin,
      strengthTier: line.wangShuai.strengthTier,
      score: 10000 + score,
      reason: `第${line.position}爻${line.branch}${line.element}${line.liuQin}（${reasonParts.join('、')}）`
    });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    const winner = candidates[0];
    const selectionReason =
      candidates.length > 1
        ? `本卦${candidates.length}现${targetRelative}，择优取${winner.reason}（优于${candidates
            .slice(1)
            .map((c) => `第${c.position}爻`)
            .join('、')}）`
        : `本卦明现${winner.reason}`;
    return {
      status: 'resolved',
      targetRelative,
      category,
      inferredCategory,
      primary: {
        source: winner.source,
        position: winner.position,
        branch: winner.branch,
        element: winner.element,
        liuQin: winner.liuQin,
        strengthTier: winner.strengthTier,
        selectionReason
      },
      candidates
    };
  }

  // 2. 变爻化出
  for (const line of chart.lines) {
    if (line.changed && line.changed.liuQin === targetRelative) {
      candidates.push({
        source: 'changed',
        position: line.position,
        branch: line.changed.branch,
        element: line.changed.element,
        liuQin: line.changed.liuQin,
        score: 5000,
        reason: `本卦未现，第${line.position}爻动化出${line.changed.branch}${line.changed.element}${line.changed.liuQin}`
      });
    }
  }
  if (candidates.length > 0) {
    const winner = candidates[0];
    return {
      status: 'missing_from_benGua',
      targetRelative,
      category,
      inferredCategory,
      primary: {
        source: 'changed',
        position: winner.position,
        branch: winner.branch,
        element: winner.element,
        liuQin: winner.liuQin,
        selectionReason: winner.reason
      },
      candidates
    };
  }

  // 3. 月日代用
  const monthEl = BRANCH_ELEMENT[chart.calendar.month.branch];
  const dayEl = BRANCH_ELEMENT[chart.calendar.day.branch];
  if (computeLiuQin(chart.benGua.palaceElement, monthEl) === targetRelative) {
    candidates.push({
      source: 'month',
      branch: chart.calendar.month.branch,
      element: monthEl,
      liuQin: targetRelative,
      score: 3000,
      reason: `本卦与变爻均不现，以月建${chart.calendar.month.branch}${monthEl}代用神`
    });
  }
  if (computeLiuQin(chart.benGua.palaceElement, dayEl) === targetRelative) {
    candidates.push({
      source: 'day',
      branch: chart.calendar.day.branch,
      element: dayEl,
      liuQin: targetRelative,
      score: 2800,
      reason: `本卦与变爻均不现，以日辰${chart.calendar.day.branch}${dayEl}代用神`
    });
  }

  // 4. 伏神
  const fuMatch = chart.fuShenList.find((f) => f.liuQin === targetRelative);
  if (fuMatch) {
    candidates.push({
      source: 'fuShen',
      position: fuMatch.position,
      branch: fuMatch.branch,
      element: fuMatch.element,
      liuQin: fuMatch.liuQin,
      score: 2500 + (fuMatch.status === 'usable' ? 500 : fuMatch.status === 'conditional' ? 200 : 0),
      reason: `本卦未现，取第${fuMatch.position}爻下伏神${fuMatch.branch}${fuMatch.element}${fuMatch.liuQin}（${fuMatch.flyHideRelation}，状态：${fuMatch.status}）`
    });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    const winner = candidates[0];
    return {
      status: 'missing_from_benGua',
      targetRelative,
      category,
      inferredCategory,
      primary: {
        source: winner.source,
        position: winner.position,
        branch: winner.branch,
        element: winner.element,
        liuQin: winner.liuQin,
        selectionReason: winner.reason
      },
      candidates
    };
  }

  return {
    status: 'missing_from_benGua',
    targetRelative,
    category,
    inferredCategory,
    candidates: []
  };
}

function collectRoleInstances(
  chart: LiuyaoChartResult,
  targetRelative: LiuQin
): GodChainRole['instances'] {
  const instances: GodChainRole['instances'] = [];
  for (const line of chart.lines) {
    if (line.liuQin === targetRelative) {
      const tags: string[] = [line.wangShuai.strengthTier];
      if (line.isChanging) tags.push('动');
      if (line.wangShuai.isHiddenMove) tags.push('暗动');
      if (line.isShi) tags.push('世');
      if (line.isYing) tags.push('应');
      if (line.wangShuai.isKong) tags.push(line.wangShuai.kongStatus === 'true_kong' ? '真空' : '假空');
      if (line.wangShuai.isMonthBroken) tags.push(line.wangShuai.monthBreakStatus === 'true_break' ? '真破' : '月破有救');
      if (line.wangShuai.isDayBroken) tags.push('日破');
      instances.push({
        source: 'benGua',
        position: line.position,
        branch: line.branch,
        strengthTier: line.wangShuai.strengthTier,
        isMoving: line.isChanging,
        isHiddenMove: line.wangShuai.isHiddenMove,
        statusTags: tags
      });
    }
    if (line.changed && line.changed.liuQin === targetRelative) {
      instances.push({
        source: 'changed',
        position: line.position,
        branch: line.changed.branch,
        statusTags: ['变爻', line.changed.relationToOriginal]
      });
    }
  }
  for (const fu of chart.fuShenList) {
    if (fu.liuQin === targetRelative) {
      instances.push({
        source: 'fuShen',
        position: fu.position,
        branch: fu.branch,
        statusTags: ['伏神', fu.flyHideRelation, fu.status]
      });
    }
  }
  return instances;
}

function buildGodChain(
  chart: LiuyaoChartResult,
  yongElement: WuXing,
  yongRelative: LiuQin
): GodChainRole[] {
  const palaceEl = chart.benGua.palaceElement;
  const yuanEl = getGeneratingElement(yongElement);
  const jiEl = getControllingElement(yongElement);
  const chouEl = getControllingElement(yuanEl); // same as WUXING_GENERATES[jiEl]

  const specs: Array<{ role: GodChainRole['role']; relative: LiuQin; element: WuXing }> = [
    { role: '用神', relative: yongRelative, element: yongElement },
    { role: '原神', relative: computeLiuQin(palaceEl, yuanEl), element: yuanEl },
    { role: '忌神', relative: computeLiuQin(palaceEl, jiEl), element: jiEl },
    { role: '仇神', relative: computeLiuQin(palaceEl, chouEl), element: chouEl }
  ];

  return specs.map((s) => ({
    role: s.role,
    relative: s.relative,
    element: s.element,
    instances: collectRoleInstances(chart, s.relative)
  }));
}

function buildConditionReductions(
  chart: LiuyaoChartResult,
  yongShen: YongShenSelection,
  godChain: GodChainRole[],
  category: QuestionCategory
): ConditionReduction[] {
  const reductions: ConditionReduction[] = [];
  const yongRole = godChain.find((g) => g.role === '用神');
  const yuanRole = godChain.find((g) => g.role === '原神');
  const jiRole = godChain.find((g) => g.role === '忌神');

  const yongPrimaryLine =
    yongShen.primary?.source === 'benGua' && yongShen.primary.position
      ? chart.lines[yongShen.primary.position - 1]
      : undefined;

  const movingJiLines = chart.lines.filter(
    (l) => jiRole && l.liuQin === jiRole.relative && (l.isChanging || l.wangShuai.isHiddenMove)
  );
  const movingYuanLines = chart.lines.filter(
    (l) => yuanRole && l.liuQin === yuanRole.relative && (l.isChanging || l.wangShuai.isHiddenMove)
  );

  // 1. 旺相不畏衰克 (阻而不败)
  if (
    yongPrimaryLine &&
    (yongPrimaryLine.wangShuai.strengthTier === '旺相' || yongPrimaryLine.wangShuai.strengthTier === '有气') &&
    movingJiLines.some((j) => j.wangShuai.strengthTier === '休囚' || j.wangShuai.strengthTier === '衰弱')
  ) {
    reductions.push({
      ruleId: 'WANG_XIANG_RESIST_WEAK_CONTROL',
      title: '旺相不畏衰克（阻而不败）',
      appliesTo: `用神${yongShen.targetRelative}`,
      effect: '用神旺相而忌神休囚发动，虽有阻滞波折，终究不败。',
      condition: '用神得令/有气且无回头重克，忌神衰弱无助。'
    });
  }

  // 2. 贪生忘克 (连续相生通关)
  if (movingJiLines.length > 0 && movingYuanLines.length > 0) {
    reductions.push({
      ruleId: 'TAN_SHENG_WANG_KE',
      title: '贪生忘克（连续相生通关）',
      appliesTo: `忌神${jiRole?.relative} → 原神${yuanRole?.relative} → 用神${yongShen.targetRelative}`,
      effect: '忌神与原神同动，忌神贪生原神而忘克用神，反成生助通关之象。',
      condition: '原神本身未遭真空、真破或回头重克方能顺畅通关。'
    });
  }

  // 3. 兄弟动 5 条件
  const movingBrothers = chart.lines.filter(
    (l) => l.liuQin === '兄弟' && (l.isChanging || l.wangShuai.isHiddenMove)
  );
  if (movingBrothers.length > 0 && (category === 'wealth' || yongShen.targetRelative === '妻财')) {
    const activeMitigations: string[] = [];
    if (yongPrimaryLine && (yongPrimaryLine.wangShuai.strengthTier === '旺相' || yongPrimaryLine.wangShuai.strengthTier === '有气')) {
      activeMitigations.push('财爻本身旺相有气');
    }
    if (movingBrothers.some((b) => b.changed && (b.changed.relationToOriginal === '回头克' || b.changed.changedJue || b.changed.changedKong))) {
      activeMitigations.push('兄动化回头克/绝/空而自伤');
    }
    if (chart.lines.some((l) => l.liuQin === '子孙' && (l.isChanging || l.wangShuai.isHiddenMove))) {
      activeMitigations.push('子孙同动通关化泄兄气');
    }
    if (chart.lines.some((l) => l.liuQin === '官鬼' && (l.isChanging || l.wangShuai.isHiddenMove))) {
      activeMitigations.push('官鬼同动制兄护财');
    }
    if (movingBrothers.some((b) => b.wangShuai.isMonthControl || b.wangShuai.isDayControl || b.wangShuai.monthBreakStatus === 'true_break')) {
      activeMitigations.push('日月克破制兄');
    }
    reductions.push({
      ruleId: 'XIONG_DONG_FIVE_CONDITIONS',
      title: '兄弟动克财五重制约条件',
      appliesTo: `兄弟爻（第${movingBrothers.map((b) => b.position).join('、')}爻）`,
      effect:
        activeMitigations.length > 0
          ? `虽见兄弟发动，但存在减免条件（${activeMitigations.join('；')}），未必全盘破财，多主分利或先耗后得。`
          : '兄弟发动且未见明显制约条件，防劫财、竞争、额外损耗。',
      condition: '兄动克财需综合考察：一财旺否、二兄化克绝否、三子孙通关否、四官鬼制兄否、五日月制兄否。'
    });
  }

  // 4. 动则不空 / 动不为破
  if (yongPrimaryLine && (yongPrimaryLine.isChanging || yongPrimaryLine.wangShuai.isHiddenMove)) {
    if (yongPrimaryLine.wangShuai.isKong || yongPrimaryLine.wangShuai.isMonthBroken) {
      reductions.push({
        ruleId: 'MOVING_NOT_EMPTY_OR_BROKEN',
        title: '动不为空、动不为真破',
        appliesTo: `用神第${yongPrimaryLine.position}爻`,
        effect: '用神虽临旬空或月破，因发动/暗动而有生机，待出空或实破之时即能发挥作用。',
        condition: '须防同时化回头克或化绝，若无重伤则待时而应。'
      });
    }
  }

  // 5. 伏神条件
  if (yongShen.primary?.source === 'fuShen') {
    const fu = chart.fuShenList.find((f) => f.liuQin === yongShen.targetRelative);
    if (fu) {
      reductions.push({
        ruleId: 'FUSHEN_USE_CONDITIONS',
        title: `伏神引拔判定（${fu.status}）`,
        appliesTo: `第${fu.position}爻下伏神${fu.branch}${fu.liuQin}`,
        effect: fu.reasons.join('；') || fu.flyHideRelation,
        condition: fu.triggerConditions.join('；') || '按飞伏生克与日月引拔决断'
      });
    }
  }

  // 6. 用神化回头克/化墓/化绝
  if (yongPrimaryLine?.changed) {
    const ch = yongPrimaryLine.changed;
    if (ch.relationToOriginal === '回头克' || ch.changedJue || ch.changedTomb || ch.jinTui === '化退神') {
      reductions.push({
        ruleId: 'YONG_CHANGED_ADVERSE',
        title: `用神动变不利（${ch.summary}）`,
        appliesTo: `用神第${yongPrimaryLine.position}爻`,
        effect: '用神自化不利之象，须视日月是否强旺解救及是否待冲墓/制忌之时。',
        condition: '化回头克、化绝、化退主力量衰减；化墓主暂时受阻待冲墓而起。'
      });
    }
  }

  // Silence unused warning if yongRole only checked indirectly
  void yongRole;
  return reductions;
}

function buildThingVsSelf(
  chart: LiuyaoChartResult,
  yongShen: YongShenSelection
): LiuyaoEvidenceBundle['thingVsSelf'] {
  const shiLine = chart.lines[chart.benGua.shiPos - 1];
  const yingLine = chart.lines[chart.benGua.yingPos - 1];

  const describePair = (aEl: WuXing, bEl: WuXing, aBr: LiuyaoChartResult['calendar']['day']['branch'], bBr: LiuyaoChartResult['calendar']['day']['branch'], aLabel: string, bLabel: string): string => {
    const rels: string[] = [];
    if (aEl === bEl) rels.push(`${aLabel}${bLabel}比和`);
    else if (WUXING_GENERATES[aEl] === bEl) rels.push(`${aLabel}生${bLabel}`);
    else if (WUXING_GENERATES[bEl] === aEl) rels.push(`${bLabel}生${aLabel}`);
    else if (WUXING_CONTROLS[aEl] === bEl) rels.push(`${aLabel}克${bLabel}`);
    else if (WUXING_CONTROLS[bEl] === aEl) rels.push(`${bLabel}克${aLabel}`);
    if (isBranchClash(aBr, bBr)) rels.push('相冲');
    if (isBranchHarmony(aBr, bBr)) rels.push('相合');
    return rels.join('、');
  };

  const shiYingRelation = describePair(
    shiLine.element,
    yingLine.element,
    shiLine.branch,
    yingLine.branch,
    '世',
    '应'
  );

  let yongToShiRelation = '尚未定用神';
  if (yongShen.primary) {
    if (yongShen.primary.source === 'benGua' && yongShen.primary.position === shiLine.position) {
      yongToShiRelation = '用神持世（事体临身，主动可控）';
    } else {
      yongToShiRelation = describePair(
        yongShen.primary.element,
        shiLine.element,
        yongShen.primary.branch,
        shiLine.branch,
        '用神',
        '世'
      );
    }
  }

  return {
    shiPosition: chart.benGua.shiPos,
    yingPosition: chart.benGua.yingPos,
    shiLine,
    yingLine,
    shiElement: shiLine.element,
    yingElement: yingLine.element,
    shiYingRelation,
    yongToShiRelation,
    summary: `第${chart.benGua.shiPos}爻持世（${shiLine.branch}${shiLine.element}${shiLine.liuQin}，${shiLine.wangShuai.strengthTier}），第${chart.benGua.yingPos}爻为应（${yingLine.branch}${yingLine.element}${yingLine.liuQin}，${yingLine.wangShuai.strengthTier}）；${shiYingRelation}；${yongToShiRelation}。`
  };
}

function buildYingQiCandidates(
  chart: LiuyaoChartResult,
  yongShen: YongShenSelection,
  godChain: GodChainRole[]
): YingQiCandidate[] {
  if (yongShen.status === 'need_clarification' || !yongShen.primary) {
    return [];
  }

  const candidates: YingQiCandidate[] = [];
  const primary = yongShen.primary;
  const primaryLine =
    primary.source === 'benGua' && primary.position ? chart.lines[primary.position - 1] : undefined;

  if (primaryLine) {
    // 1. 旬空 -> 出空/冲空
    if (primaryLine.wangShuai.isKong) {
      candidates.push({
        timing: `${primary.branch}日/月（出空）或${BRANCH_CLASH_MAP[primary.branch]}日/月（冲空）`,
        basis: `用神${primary.branch}值旬空，以出空填实或冲空之时应事`,
        priority: 'high'
      });
    }
    // 2. 月破 -> 实破/合破
    if (primaryLine.wangShuai.isMonthBroken) {
      candidates.push({
        timing: `${primary.branch}日/月（实破）或${BRANCH_HARMONY_MAP[primary.branch]}日/月（合破）`,
        basis: `用神${primary.branch}临月破，需出月实破或逢合解破`,
        priority: 'high'
      });
    }
    // 3. 入墓 -> 冲墓
    const tombBranch = getTombBranch(primary.element);
    if (
      primaryLine.wangShuai.changShengOnMonth === '墓' ||
      primaryLine.wangShuai.changShengOnDay === '墓' ||
      primaryLine.changed?.changedTomb
    ) {
      candidates.push({
        timing: `${BRANCH_CLASH_MAP[tombBranch]}日/月（冲墓）`,
        basis: `用神入${tombBranch}墓，须待冲墓之时方能透出`,
        priority: 'high'
      });
    }
    // 4. 逢合绊住 -> 冲开
    if (
      primaryLine.wangShuai.isMonthHarmony ||
      primaryLine.wangShuai.isDayHarmony ||
      primaryLine.changed?.changedHarmonyOriginal
    ) {
      candidates.push({
        timing: `${BRANCH_CLASH_MAP[primary.branch]}日/月（冲开合绊）`,
        basis: `用神${primary.branch}逢合，静而逢合待冲开`,
        priority: 'medium'
      });
    }
    // 5. 静爻 -> 逢值/逢冲
    if (!primaryLine.isChanging && !primaryLine.wangShuai.isHiddenMove) {
      candidates.push({
        timing: `${primary.branch}日/月（值令）或${BRANCH_CLASH_MAP[primary.branch]}日/月（冲起）`,
        basis: `用神静而不动，以值日或冲动之时为应`,
        priority: 'medium'
      });
    }
    // 6. 动爻 -> 值日 / 合日
    if (primaryLine.isChanging) {
      candidates.push({
        timing: `${primary.branch}日/月（值日）或${BRANCH_HARMONY_MAP[primary.branch]}日/月（动而逢合）`,
        basis: `用神发动，动而逢值、逢合之时应事`,
        priority: 'medium'
      });
    }
  } else if (primary.source === 'fuShen') {
    const fu = chart.fuShenList.find((f) => f.liuQin === primary.liuQin);
    if (fu) {
      candidates.push({
        timing: `${fu.branch}日/月（伏神透出）或${BRANCH_CLASH_MAP[fu.flyBranch]}日/月（冲开飞神）`,
        basis: `用神伏藏于第${fu.position}爻${fu.flyBranch}下，待伏神值令或冲飞神出`,
        priority: 'high'
      });
    }
  }

  // 忌神动克 -> 制忌之时
  const jiRole = godChain.find((g) => g.role === '忌神');
  if (jiRole) {
    const activeJi = chart.lines.find(
      (l) => l.liuQin === jiRole.relative && (l.isChanging || l.wangShuai.isHiddenMove)
    );
    if (activeJi) {
      candidates.push({
        timing: `${BRANCH_CLASH_MAP[activeJi.branch]}日/月（冲制忌神）`,
        basis: `忌神${activeJi.branch}发动克用，须待冲克制伏忌神之时方顺`,
        priority: 'medium'
      });
    }
  }

  return candidates;
}

function collectActiveTags(chart: LiuyaoChartResult, yongShen: YongShenSelection): string[] {
  const tags = new Set<string>();
  if (chart.fuShenList.length > 0) tags.add('伏神');
  if (chart.patterns.sanHeGroups.length > 0) tags.add('三合');
  if (chart.patterns.benLiuChong || chart.patterns.zhiLiuChong) tags.add('六冲');
  if (chart.patterns.benLiuHe || chart.patterns.zhiLiuHe) tags.add('六合');
  if (chart.patterns.fanYin.hasFanYin) tags.add('反吟');
  if (chart.patterns.fuYin.hasFuYin) tags.add('伏吟');
  if (chart.lines.some((l) => l.wangShuai.isMonthBroken)) tags.add('月破');
  if (chart.lines.some((l) => l.wangShuai.isHiddenMove)) tags.add('暗动');
  if (chart.lines.some((l) => l.wangShuai.isDayBroken)) tags.add('日破');
  if (chart.lines.some((l) => l.wangShuai.isKong)) tags.add('旬空');
  if (chart.lines.some((l) => l.changed && l.changed.jinTui !== '无')) tags.add('化进退');
  if (chart.lines.some((l) => l.changed?.relationToOriginal === '回头克')) tags.add('回头克');
  if (chart.lines.some((l) => l.changed?.relationToOriginal === '泄气')) tags.add('泄气');
  if (yongShen.candidates.length > 1) tags.add('两现');
  return Array.from(tags);
}

/**
 * Build structured Liuyao evidence bundle from chart + question/category input.
 */
export function buildLiuyaoEvidence(
  chart: LiuyaoChartResult,
  input: Pick<LiuyaoAnalysisInput, 'question' | 'category' | 'yongShenRelative'> = {}
): LiuyaoEvidenceBundle {
  const question = (input.question ?? chart.question ?? '').trim();
  const effectiveCategoryInput = input.category ?? chart.category;
  const { category, inferred } = inferQuestionCategory(question, effectiveCategoryInput);

  const needClarification =
    !question &&
    !input.yongShenRelative &&
    (!effectiveCategoryInput || effectiveCategoryInput === 'auto' || effectiveCategoryInput === 'general');

  const yongShen = selectYongShen(chart, category, inferred, needClarification, input.yongShenRelative);
  const godChain =
    yongShen.status !== 'need_clarification' && yongShen.primary && yongShen.targetRelative
      ? buildGodChain(chart, yongShen.primary.element, yongShen.targetRelative)
      : [];

  const conditionReductions =
    yongShen.status !== 'need_clarification'
      ? buildConditionReductions(chart, yongShen, godChain, category)
      : [];

  const thingVsSelf = buildThingVsSelf(chart, yongShen);
  const yingQiCandidates = buildYingQiCandidates(chart, yongShen, godChain);

  const limitations: string[] = [];
  if (yongShen.status === 'need_clarification') {
    limitations.push('未提供明确占问事项、门类或用神六亲，当前仅展示排盘事实与格局，暂不推断吉凶与应期。');
  } else {
    if (inferred && category === 'general') {
      limitations.push('占问事项较为宽泛，当前暂以世爻为主体用神，若侧重具体人事务必明确六亲指向。');
    }
    if ((category === 'love_male' || category === 'love_female') && !/(男|女|女友|男友|妻|夫|老婆|老公|他|她)/.test(question) && input.category !== 'love_male' && input.category !== 'love_female') {
      limitations.push('问感情未明示测者性别，默认以妻财为女方参考、官鬼为男方参考，请结合实际性别核对用神。');
    }
    if (yongShen.status === 'missing_from_benGua' && !yongShen.primary) {
      limitations.push('用神在本卦、变爻、月日及伏神中均未明见，需重新审视占问焦点。');
    }
  }

  return {
    chart,
    question,
    category,
    yongShen,
    godChain,
    conditionReductions,
    thingVsSelf,
    yingQiCandidates,
    limitations,
    activeTags: collectActiveTags(chart, yongShen)
  };
}
