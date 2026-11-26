const {
  LiuyaoChartEngine,
  buildLiuyaoEvidence,
  auditLiuyaoReport,
  buildAuditCorrectionPrompt
} = require('../dist');

describe('Fact Auditor (auditLiuyaoReport & buildAuditCorrectionPrompt)', () => {
  const fixedDate = { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 };

  // 山泽损 (艮宫三世: 世3应6, 非六冲非六合) 初爻动 -> 山水蒙 (初爻 丁巳火 -> 戊寅木 回头生)
  const sunInput = {
    yaoValues: [9, 7, 8, 8, 8, 7],
    date: fixedDate,
    question: '测事业晋升',
    category: 'career'
  };
  let sunEvidence;

  // 天风姤 (乾宫一世: 世1应4, 非六冲非六合) 四爻动 -> 巽为风 (四爻 壬午火 -> 辛未土 泄气)
  const gouInput = {
    yaoValues: [8, 7, 7, 9, 7, 7],
    date: fixedDate,
    question: '测项目合作',
    category: 'contract'
  };
  let gouEvidence;

  beforeAll(() => {
    sunEvidence = buildLiuyaoEvidence(LiuyaoChartEngine.analyze(sunInput), sunInput);
    gouEvidence = buildLiuyaoEvidence(LiuyaoChartEngine.analyze(gouInput), gouInput);
  });

  test('detects FALSE_LIUCHONG when non-Six-Clash hexagram (e.g. 风雷益 / 山泽损) is called 六冲卦', () => {
    // 风雷益: lower 震 100, upper 巽 011 -> [7,8,8,8,7,7]
    const yiInput = {
      yaoValues: [7, 8, 8, 8, 7, 7],
      date: fixedDate,
      question: '测求财',
      category: 'wealth'
    };
    const yiEvidence = buildLiuyaoEvidence(LiuyaoChartEngine.analyze(yiInput), yiInput);
    expect(yiEvidence.chart.benGua.fullName).toBe('风雷益');
    expect(yiEvidence.chart.patterns.benLiuChong).toBe(false);

    const report = '本卦为风雷益，此卦为六冲卦，主散而不聚。';
    const audit = auditLiuyaoReport(report, yiEvidence);

    expect(audit.passed).toBe(false);
    expect(audit.violations.some((v) => v.code === 'FALSE_LIUCHONG')).toBe(true);
  });

  test('detects FALSE_LIUHE when non-Six-Harmony hexagram is called 六合卦', () => {
    const report = '本卦为山泽损，本卦为六合卦，凡事易成。';
    const audit = auditLiuyaoReport(report, sunEvidence);

    expect(audit.passed).toBe(false);
    expect(audit.violations.some((v) => v.code === 'FALSE_LIUHE')).toBe(true);
  });

  test('detects REVERSED_DONGBIAN when 泄气 is mislabeled as 回头生 (and vice versa)', () => {
    expect(gouEvidence.chart.lines[3].changed.relationToOriginal).toBe('泄气');
    const badXieReport = '本卦为天风姤，四爻壬午火发动化辛未土，属于四爻回头生，吉象无疑。';
    const audit1 = auditLiuyaoReport(badXieReport, gouEvidence);

    expect(audit1.passed).toBe(false);
    expect(audit1.violations.some((v) => v.code === 'REVERSED_DONGBIAN')).toBe(true);

    expect(sunEvidence.chart.lines[0].changed.relationToOriginal).toBe('回头生');
    const badShengReport = '本卦为山泽损，初爻丁巳火发动化戊寅木，实为初爻回头克，大凶。';
    const audit2 = auditLiuyaoReport(badShengReport, sunEvidence);

    expect(audit2.passed).toBe(false);
    expect(audit2.violations.some((v) => v.code === 'REVERSED_DONGBIAN')).toBe(true);
  });

  test('detects WRONG_SHI_YING for both Chinese numerals (三爻) and Arabic numerals (3爻)', () => {
    expect(gouEvidence.chart.benGua.shiPos).toBe(1);

    const chineseTrap = '本卦为天风姤，世爻在三爻，应爻在六爻。';
    const auditChinese = auditLiuyaoReport(chineseTrap, gouEvidence);
    expect(auditChinese.passed).toBe(false);
    expect(auditChinese.violations.some((v) => v.code === 'WRONG_SHI_YING')).toBe(true);

    const arabicTrap = '本卦为天风姤，世爻在3爻，3爻持世主犹豫。';
    const auditArabic = auditLiuyaoReport(arabicTrap, gouEvidence);
    expect(auditArabic.passed).toBe(false);
    expect(auditArabic.violations.some((v) => v.code === 'WRONG_SHI_YING')).toBe(true);
  });

  test('detects WRONG_HEXAGRAM_NAME when benGua or zhiGua name is fabricated', () => {
    const wrongBen = '本卦为乾为天，变卦为山水蒙，初爻动。';
    const auditBen = auditLiuyaoReport(wrongBen, sunEvidence);
    expect(auditBen.passed).toBe(false);
    expect(auditBen.violations.some((v) => v.code === 'WRONG_HEXAGRAM_NAME')).toBe(true);

    const wrongZhi = '本卦为山泽损，变卦为火天大有，初爻动。';
    const auditZhi = auditLiuyaoReport(wrongZhi, sunEvidence);
    expect(auditZhi.passed).toBe(false);
    expect(auditZhi.violations.some((v) => v.code === 'WRONG_HEXAGRAM_NAME')).toBe(true);
  });

  test('compliant report passes with zero violations and correction prompt summarizes violations', () => {
    const compliantReport = [
      '1. 本卦为山泽损，变卦为山水蒙，本卦并非六冲卦，亦非六合卦。',
      '2. 世爻在三爻（丁丑兄弟持世），应爻在上爻（丙寅官鬼临应）。',
      '3. 初爻丁巳父母发动，化出戊寅官鬼，木生火为初爻回头生。',
      '4. 用神官鬼两现，寅卯木虽值旬空，然初爻化寅木回头生扶，待出空填实可成。'
    ].join('\n');

    const okAudit = auditLiuyaoReport(compliantReport, sunEvidence);
    expect(okAudit.passed).toBe(true);
    expect(okAudit.violations).toEqual([]);

    const badAudit = auditLiuyaoReport('本卦为乾为天，世爻在四爻。', sunEvidence);
    expect(badAudit.passed).toBe(false);
    const correctionPrompt = buildAuditCorrectionPrompt(badAudit.violations);
    expect(correctionPrompt).toContain('WRONG_HEXAGRAM_NAME');
    expect(correctionPrompt).toContain('WRONG_SHI_YING');
  });
});
