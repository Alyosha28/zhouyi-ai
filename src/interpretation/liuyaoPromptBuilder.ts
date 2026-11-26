import type { ZhouyiAnalysis } from '../zhouyi';
import type { LiuyaoEvidenceBundle, YaoDetail } from '../liuyao/types';
import { augmentLiuyaoWithRag, type RagResult } from '../rag/ragService';

export interface LiuyaoPromptOptions {
  followUpQuestion?: string;
  previousSummary?: string;
  ragResult?: RagResult;
}

const POSITION_NAMES: Record<number, string> = {
  1: '初爻',
  2: '二爻',
  3: '三爻',
  4: '四爻',
  5: '五爻',
  6: '上爻'
};

function formatLineRow(line: YaoDetail): string {
  const posLabel = POSITION_NAMES[line.position] || `${line.position}爻`;
  const shiYing = line.isShi ? '世' : line.isYing ? '应' : '-';
  const yinYangLabel = line.yinYang === 'yang' ? '阳' : '阴';
  const moveLabel =
    line.yaoValue === 9
      ? '老阳(动)'
      : line.yaoValue === 6
      ? '老阴(动)'
      : line.wangShuai.isHiddenMove
      ? '静(暗动)'
      : line.wangShuai.isDayBroken
      ? '静(日破)'
      : '静';
  const fuLabel = line.fuShen
    ? `伏:${line.fuShen.liuQin}${line.fuShen.stem}${line.fuShen.branch}${line.fuShen.element}(${line.fuShen.status}/${line.fuShen.flyHideRelation})`
    : '无伏神';
  const wangShuaiParts = [
    `月:${line.wangShuai.monthState}`,
    line.wangShuai.isMonthBroken ? `月破(${line.wangShuai.monthBreakStatus})` : '',
    line.wangShuai.isKong ? `空(${line.wangShuai.kongStatus})` : '',
    line.wangShuai.dayRelations.length > 0 ? `日:[${line.wangShuai.dayRelations.join(',')}]` : '',
    `长生(月/日):${line.wangShuai.changShengOnMonth}/${line.wangShuai.changShengOnDay}`,
    `综合:${line.wangShuai.strengthTier}`
  ].filter(Boolean);
  const changedLabel = line.changed
    ? `变:${line.changed.liuQin}${line.changed.stem}${line.changed.branch}${line.changed.element} | 动变:${line.changed.relationToOriginal} | 进退:${line.changed.jinTui}`
    : '不变';

  return `- ${posLabel}(${line.position}) | ${line.liuShen} | ${fuLabel} | ${line.liuQin}${line.stem}${line.branch}${line.element} | ${yinYangLabel}/${moveLabel} | 世应:${shiYing} | ${wangShuaiParts.join(' ')} | ${changedLabel}`;
}

function buildPatternBlock(evidence: LiuyaoEvidenceBundle): string {
  const { patterns, benGua, zhiGua } = evidence.chart;
  const sanHeDesc =
    patterns.sanHeGroups.length > 0
      ? patterns.sanHeGroups
          .map(
            (g) =>
              `${g.branches.join('')}合${g.targetElement}局[${g.status}, 有效:${g.effective ? '是' : '否'}${g.missingBranch ? `, 缺${g.missingBranch}` : ''}${g.kongBranches.length ? `, 空:${g.kongBranches.join('/')}` : ''}]`
          )
          .join('；')
      : '无三合局';

  return [
    `本卦：${benGua.fullName}（${benGua.palace}宫·五行${benGua.palaceElement}，世在${benGua.shiPos}爻，应在${benGua.yingPos}爻）`,
    `变卦：${zhiGua ? `${zhiGua.fullName}（${zhiGua.palace}宫·五行${zhiGua.palaceElement}）` : '静卦无变卦'}`,
    `六冲/六合事实：本卦六冲=${patterns.benLiuChong ? '是' : '否'}，变卦六冲=${patterns.zhiLiuChong ? '是' : '否'}，本卦六合=${patterns.benLiuHe ? '是' : '否'}，变卦六合=${patterns.zhiLiuHe ? '是' : '否'}，冲合转化=${patterns.chongHeTransition}`,
    `三合局：${sanHeDesc}`,
    `反吟/伏吟：反吟=${patterns.fanYin.hasFanYin ? patterns.fanYin.description : '无'}；伏吟=${patterns.fuYin.hasFuYin ? patterns.fuYin.description : '无'}`,
    `其他格局：独发=${patterns.duFa ? '是' : '否'}，独静=${patterns.duJing ? '是' : '否'}，游魂=${patterns.youHun ? '是' : '否'}，归魂=${patterns.guiHun ? '是' : '否'}`
  ].join('\n');
}

/**
 * Build structured system and user prompts for Liuyao interpretation following the 6-step protocol.
 */
export function buildLiuyaoPrompt(
  evidence: LiuyaoEvidenceBundle,
  options?: LiuyaoPromptOptions
): { system: string; user: string } {
  const rag = options?.ragResult ?? augmentLiuyaoWithRag(evidence);
  const { chart, yongShen, godChain, conditionReductions, thingVsSelf, yingQiCandidates, limitations } = evidence;
  const { calendar } = chart;

  const isFollowUp = Boolean(options?.followUpQuestion && options.followUpQuestion.trim().length > 0);

  const system = [
    '你是精通《增删卜易》《卜筮正宗》的六爻断卦专家。请严格依据已锁定的排盘证据包（LiuyaoEvidenceBundle）进行推演，严禁重新起卦、重算纳甲世应、更改六冲六合或动变生克方向。',
    '',
    '【硬性事实约束】',
    '1. 严格引用证据包中的本卦名、变卦名、世爻位置、应爻位置，不得窜改。',
    '2. 若 `benLiuChong` 为否，严禁称本卦为「六冲卦」；若 `benLiuHe` 为否，严禁称本卦为「六合卦」。',
    '3. 动变方向严格以各爻 `relationToOriginal` 为准（变生本=回头生，本生变=泄气，变克本=回头克，本克变=耗气），严禁颠倒。',
    '4. 变爻只作用本位动爻，不越位生克他爻；静爻不主动克动爻；六神仅作象意修饰，不单凭六神决吉凶。',
    '5. 若 `yongShen.status === "need_clarification"`，必须先礼貌请用户明确所占事体与取用方向，不得强断吉凶与应期。',
    isFollowUp
      ? '6. 当前处于【锁定原盘追问模式】：必须基于同一原卦与证据包回答追问，不得重起新卦或推翻原盘既定排盘事实。'
      : '',
    '',
    '【六步断卦输出协议】（非澄清状态下须按序分节输出）',
    '1. 用神与原忌仇：明确所占门类、主用神（若两现说明取舍依据；若伏藏说明飞伏可用条件）、原神/忌神/仇神分布。',
    '2. 月日旺衰与真假空破：月日同权并参，区分真空/假空、真破/暂破、暗动/日破。',
    '3. 动变方向与格局：逐一说明动爻回头生克/泄气/耗气/化进退，以及六冲六合、三合局、反吟伏吟、独发独静等格局。',
    '4. 世应人我与六神取象：剖析世应生克、用神与世爻关系，并在边界内结合六神描述情状细节。',
    '5. 吉凶综断与条件边界：给出明确吉凶定性（成/败/阻滞/待时），说明条件消解（如旺相不畏衰克、贪生忘克、兄弟动条件）及局限边界。',
    '6. 应期窗口与行动建议：给出有依据的应期窗口与务实可行的行动建议。'
  ]
    .filter(Boolean)
    .join('\n');

  const linesBlock = [...chart.lines]
    .sort((a, b) => b.position - a.position)
    .map(formatLineRow)
    .join('\n');

  const yongShenBlock = [
    `状态：${yongShen.status} | 门类：${yongShen.category}（推断：${yongShen.inferredCategory ? '是' : '否'}） | 目标六亲：${yongShen.targetRelative || '未定'}`,
    yongShen.primary
      ? `主用神：${yongShen.primary.liuQin}（来源:${yongShen.primary.source}${yongShen.primary.position ? ` 第${yongShen.primary.position}爻` : ''}，${yongShen.primary.branch}${yongShen.primary.element}，强弱:${yongShen.primary.strengthTier || '-'}）— 依据：${yongShen.primary.selectionReason}`
      : `说明：${yongShen.clarificationPrompt || '本卦未现主用神'}`,
    godChain.length > 0
      ? `神煞链：\n${godChain
          .map(
            (g) =>
              `  - ${g.role}(${g.relative}/${g.element}): ${
                g.instances.length > 0
                  ? g.instances
                      .map((inst) => `${inst.source}${inst.position ? `${inst.position}爻` : ''}${inst.branch}[${inst.statusTags.join(',')}]`)
                      .join('；')
                  : '卦中未现'
              }`
          )
          .join('\n')}`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  const reductionsBlock =
    conditionReductions.length > 0
      ? conditionReductions.map((r) => `- [${r.title}] 适用:${r.appliesTo} | 效应:${r.effect} | 条件:${r.condition}`).join('\n')
      : '无特殊条件消解触发';

  const yingQiBlock =
    yingQiCandidates.length > 0
      ? yingQiCandidates.map((y) => `- (${y.priority}) ${y.timing}：${y.basis}`).join('\n')
      : '暂无明确应期候选（需结合事体补充）';

  const userSections = [
    `【占问信息】\n占问事项：${evidence.question || '（未提供具体问题）'}\n占问门类：${evidence.category}`,
    `【历法四柱与空亡】\n公历：${calendar.solarDate.year}-${String(calendar.solarDate.month).padStart(2, '0')}-${String(calendar.solarDate.day).padStart(2, '0')} ${String(calendar.solarDate.hour).padStart(2, '0')}:${String(calendar.solarDate.minute).padStart(2, '0')}\n四柱：${calendar.year.ganZhi}年 ${calendar.month.ganZhi}月 ${calendar.day.ganZhi}日 ${calendar.hour.ganZhi}时（节气：${calendar.solarTerm}）\n日空亡：${calendar.dayKongWang.join('')} | 月空亡：${calendar.monthKongWang.join('')}`,
    `【卦象与格局事实】\n${buildPatternBlock(evidence)}`,
    `【六爻全盘（自上爻至初爻）】\n${linesBlock}`,
    `【用神与神链】\n${yongShenBlock}`,
    `【世应人我关系】\n${thingVsSelf.summary}（世应关系：${thingVsSelf.shiYingRelation}；用世关系：${thingVsSelf.yongToShiRelation}）`,
    `【条件消解与边界】\n${reductionsBlock}\n局限提示：${limitations.length > 0 ? limitations.join('；') : '无'}`,
    `【应期候选】\n${yingQiBlock}`,
    `【检索经典法则（增删卜易·卜筮正宗）】\n${rag.augmentedAnalysis}`
  ];

  if (isFollowUp) {
    if (options?.previousSummary) {
      userSections.push(`【前序断语摘要（已锁定原卦）】\n${options.previousSummary}`);
    }
    userSections.push(`【用户追问（请基于同一原卦回答）】\n${options!.followUpQuestion!.trim()}`);
  } else {
    userSections.push('请严格按【六步断卦输出协议】输出专业、严谨、可读的六爻解析。');
  }

  return {
    system,
    user: userSections.join('\n\n')
  };
}

/**
 * Build structured system and user prompts for Zhouyi (64-hexagram) interpretation with Zhu Xi's rules.
 */
export function buildZhouyiPrompt(analysis: ZhouyiAnalysis, question: string): { system: string; user: string } {
  const { benGua, zhiGua, changingPositions, huGua, cuoGua, zongGua, zhuXiFocus } = analysis;

  const system = [
    '你是精通《周易》经传义理与宋代朱熹《易学启蒙》考变占的易学顾问。',
    '【硬性约束】',
    '1. 严格以传入的本卦、之卦、互卦、错卦、综卦名称及经文为准，不得自行改卦或错引爻辞。',
    '2. 断占主次必须严格遵循「朱熹考变占」规则：重点解析 `zhuXiFocus.primaryTexts` 所指主读经文，以 `secondaryTexts` 与互/错/综卦象作为辅证与格局延伸。',
    '3. 输出结构清晰：一、占法主断（考变占主读经文解析）；二、卦象结构（本卦/之卦与互/错/综多维参看）；三、事理呼应与务实建议。'
  ].join('\n');

  const changingDesc =
    changingPositions.length > 0
      ? changingPositions.map((p) => `第${p}爻(${POSITION_NAMES[p]})`).join('、')
      : '无动爻（六爻皆静）';

  const user = [
    `【占问事项】\n${question || '综合问事'}`,
    `【卦象全览】\n本卦：${benGua.fullName}（第${benGua.kingWenNumber}卦，${benGua.upperTrigram}上${benGua.lowerTrigram}下）\n之卦（变卦）：${zhiGua.fullName}（第${zhiGua.kingWenNumber}卦）\n动爻位置：${changingDesc}\n互卦：${huGua.fullName}（中爻潜势）\n错卦：${cuoGua.fullName}（阴阳对立面）\n综卦：${zongGua.fullName}（换位视角）`,
    `【朱熹《易学启蒙》考变占主读】\n法则：${zhuXiFocus.ruleName}\n主读经文：\n${zhuXiFocus.primaryTexts.map((t) => `- ${t}`).join('\n')}\n参看经文：\n${zhuXiFocus.secondaryTexts.map((t) => `- ${t}`).join('\n')}\n规则要点：${zhuXiFocus.summary}`,
    `【本卦大象与经文参考】\n本卦卦辞：${benGua.guaCi}\n本卦大象：${benGua.xiangCi}\n之卦卦辞：${zhiGua.guaCi}`,
    '请结合所问事项，紧扣考变占主读经文与本/之/互/错/综五维结构给出深入而不空泛的解读。'
  ].join('\n\n');

  return { system, user };
}
