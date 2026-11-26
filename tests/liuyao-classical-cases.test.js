const {
  LiuyaoChartEngine,
  buildLiuyaoEvidence
} = require('../dist');

describe('Liuyao Classical Cases & Evidence Builder', () => {
  describe('Reference Case: 2025-04-07 18:00 山泽损 (初爻动) -> 山水蒙 (career)', () => {
    const input = {
      yaoValues: [9, 7, 8, 8, 8, 7],
      date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 },
      question: '测近期工作晋升机会如何？',
      category: 'career'
    };

    test('verifies exact GanZhi pillars, XunKong, Month/Day break, Najia, LiuShen, Shi/Ying, FuShen, DongBian, YongShen, and SanHe', () => {
      const chart = LiuyaoChartEngine.analyze(input);
      const evidence = buildLiuyaoEvidence(chart, input);

      // 1. Exact GanZhi calendar
      expect(chart.calendar.year.ganZhi).toBe('乙巳');
      expect(chart.calendar.month.ganZhi).toBe('庚辰');
      expect(chart.calendar.day.ganZhi).toBe('丙午');
      expect(chart.calendar.hour.ganZhi).toBe('丁酉');
      expect(chart.calendar.dayKongWang).toEqual(['寅', '卯']);

      // 2. BenGua & ZhiGua & Shi/Ying
      expect(chart.benGua.fullName).toBe('山泽损');
      expect(chart.zhiGua.fullName).toBe('山水蒙');
      expect(chart.benGua.shiPos).toBe(3);
      expect(chart.benGua.yingPos).toBe(6);

      // 3. All 6 lines (bottom -> top): 六神, 本卦纳甲, 六亲, 世应
      expect(chart.lines.map((l) => l.liuShen)).toEqual([
        '朱雀',
        '勾陈',
        '螣蛇',
        '白虎',
        '玄武',
        '青龙'
      ]);
      expect(chart.lines.map((l) => `${l.stem}${l.branch}`)).toEqual([
        '丁巳',
        '丁卯',
        '丁丑',
        '丙戌',
        '丙子',
        '丙寅'
      ]);
      expect(chart.lines.map((l) => l.liuQin)).toEqual([
        '父母',
        '官鬼',
        '兄弟',
        '兄弟',
        '妻财',
        '官鬼'
      ]);
      expect(chart.lines[2].isShi).toBe(true);
      expect(chart.lines[5].isYing).toBe(true);

      // 4. 初爻动化寅木回头生 (官鬼)
      const line1 = chart.lines[0];
      expect(line1.isChanging).toBe(true);
      expect(line1.changed.stem).toBe('戊');
      expect(line1.changed.branch).toBe('寅');
      expect(line1.changed.element).toBe('木');
      expect(line1.changed.liuQin).toBe('官鬼');
      expect(line1.changed.relationToOriginal).toBe('回头生');

      // 5. 伏神: 艮宫缺子孙申金，伏于三爻兄弟丁丑土之下（飞来生伏）
      expect(chart.fuShenList).toHaveLength(1);
      const fu = chart.fuShenList[0];
      expect(fu.position).toBe(3);
      expect(fu.liuQin).toBe('子孙');
      expect(fu.stem).toBe('丙');
      expect(fu.branch).toBe('申');
      expect(fu.element).toBe('金');
      expect(fu.flyBranch).toBe('丑');
      expect(fu.flyHideRelation).toBe('飞来生伏');
      expect(chart.lines[2].fuShen).toBeDefined();
      expect(chart.lines[2].fuShen.branch).toBe('申');

      // 6. 旬空寅卯、月破戌、日破子
      expect(chart.lines[1].wangShuai.isKong).toBe(true); // 2爻 卯
      expect(chart.lines[5].wangShuai.isKong).toBe(true); // 6爻 寅
      expect(chart.lines[3].wangShuai.isMonthBroken).toBe(true); // 4爻 戌 (辰月冲戌)
      expect(chart.lines[4].wangShuai.isDayBroken).toBe(true); // 5爻 子 (午日冲弱子)
      expect(chart.lines[4].wangShuai.isHiddenMove).toBe(false);

      // 7. 用神官鬼 (2爻卯木 / 6爻寅木)
      expect(evidence.category).toBe('career');
      expect(evidence.yongShen.status).toBe('resolved');
      expect(evidence.yongShen.targetRelative).toBe('官鬼');
      expect(evidence.yongShen.candidates.some((c) => c.branch === '卯' && c.position === 2)).toBe(true);
      expect(evidence.yongShen.candidates.some((c) => c.branch === '寅' && c.position === 6)).toBe(true);

      // 8. 寅午戌三合火局 (寅来自初爻变出、午来自日建)
      const fireSanHe = chart.patterns.sanHeGroups.find(
        (g) => g.targetElement === '火' && g.branches.join('') === '寅午戌'
      );
      expect(fireSanHe).toBeDefined();
      expect(fireSanHe.matchedBranches).toEqual(expect.arrayContaining(['寅', '午']));
    });
  });

  describe('暗动 vs 日破', () => {
    test('strong static line clashed by day is 暗动 (hidden move); weak static line clashed by day is 日破 (day broken)', () => {
      // 2025-02-10 12:00 -> 寅月? Let's use 2025-04-07 (辰月丙午日):
      // In 辰月 (土旺金相火休木囚水死), 午日冲子(死)=日破; 辰日? No, in 午月(2025-06-15) or 卯月(2025-03-07 乙卯月 乙亥日 -> 亥冲巳).
      // Even simpler: 2025-04-07 (辰月丙午日), 坎为水 static: 6爻 戊子水 (死于辰月, 日冲 -> 日破).
      const weakChart = LiuyaoChartEngine.analyze({
        yaoValues: [8, 7, 8, 8, 7, 8], // 坎为水 static
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 }
      });
      const weakZi = weakChart.lines[5]; // 6爻 戊子水
      expect(weakZi.branch).toBe('子');
      expect(weakZi.wangShuai.isDayClash).toBe(true);
      expect(weakZi.wangShuai.isDayBroken).toBe(true);
      expect(weakZi.wangShuai.isHiddenMove).toBe(false);

      // 2025-03-19 (卯月丁亥日): 巳火 is 相于卯月, clashed by 亥日 -> 暗动!
      const strongChart = LiuyaoChartEngine.analyze({
        yaoValues: [7, 7, 8, 7, 7, 8], // 兑为泽 static: 初爻丁巳火
        date: { year: 2025, month: 3, day: 19, hour: 12, minute: 0, second: 0 }
      });
      const strongSi = strongChart.lines[0]; // 初爻 丁巳火 (卯木生巳火 -> 月相, 亥日冲之 -> 暗动)
      expect(strongSi.branch).toBe('巳');
      expect(strongSi.wangShuai.monthState).toBe('相');
      expect(strongSi.wangShuai.isDayClash).toBe(true);
      expect(strongSi.wangShuai.isHiddenMove).toBe(true);
      expect(strongSi.wangShuai.isDayBroken).toBe(false);
    });
  });

  describe('伏神飞克伏 vs 飞生伏', () => {
    test('地火明夷 has 妻财戊午火伏于三爻兄弟己亥水下 (飞来克伏)', () => {
      // 地火明夷: lower 离 101, upper 坤 000 -> [7,8,7,8,8,8]
      const chart = LiuyaoChartEngine.analyze({
        yaoValues: [7, 8, 7, 8, 8, 8],
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 }
      });
      expect(chart.benGua.fullName).toBe('地火明夷');
      const fu = chart.fuShenList.find((f) => f.liuQin === '妻财');
      expect(fu).toBeDefined();
      expect(fu.position).toBe(3);
      expect(fu.branch).toBe('午');
      expect(fu.flyBranch).toBe('亥');
      expect(fu.flyHideRelation).toBe('飞来克伏');
    });
  });

  describe('动变方向与进退神', () => {
    test('化进神 (寅->卯), 化退神 (卯->寅), 泄气 (午->未), 回头生 (巳->寅)', () => {
      const fixedDate = { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 };

      // 寅->卯 化进神: 震下(100) 2爻(庚寅)动 -> 兑下(110) 2爻(丁卯): [7,6,8,8,8,8]
      const jinChart = LiuyaoChartEngine.analyze({ yaoValues: [7, 6, 8, 8, 8, 8], date: fixedDate });
      expect(jinChart.lines[1].branch).toBe('寅');
      expect(jinChart.lines[1].changed.branch).toBe('卯');
      expect(jinChart.lines[1].changed.jinTui).toBe('化进神');

      // 卯->寅 化退神: 兑下(110) 2爻(丁卯)动 -> 震下(100) 2爻(庚寅): [7,9,8,8,8,8]
      const tuiChart = LiuyaoChartEngine.analyze({ yaoValues: [7, 9, 8, 8, 8, 8], date: fixedDate });
      expect(tuiChart.lines[1].branch).toBe('卯');
      expect(tuiChart.lines[1].changed.branch).toBe('寅');
      expect(tuiChart.lines[1].changed.jinTui).toBe('化退神');

      // 泄气: 天风姤 4爻 壬午(火) -> 巽为风 4爻 辛未(土): [8,7,7,9,7,7]
      const xieChart = LiuyaoChartEngine.analyze({ yaoValues: [8, 7, 7, 9, 7, 7], date: fixedDate });
      expect(xieChart.lines[3].branch).toBe('午');
      expect(xieChart.lines[3].changed.branch).toBe('未');
      expect(xieChart.lines[3].changed.relationToOriginal).toBe('泄气');

      // 回头生: 山泽损 初爻 丁巳(火) -> 戊寅(木): [9,7,8,8,8,7]
      const shengChart = LiuyaoChartEngine.analyze({ yaoValues: [9, 7, 8, 8, 8, 7], date: fixedDate });
      expect(shengChart.lines[0].changed.relationToOriginal).toBe('回头生');
    });
  });

  describe('三合成局 vs 虚合', () => {
    test('风地观四爻辛未动 in 卯月亥日: 2025-03-07 forms 成局, while 2025-03-19 (未空) is 虚合', () => {
      // 风地观: lower 坤 000, upper 巽 011 -> [8,8,8,9,7,7] (4爻 辛未动)
      const chengJuChart = LiuyaoChartEngine.analyze({
        yaoValues: [8, 8, 8, 9, 7, 7],
        date: { year: 2025, month: 3, day: 7, hour: 12, minute: 0, second: 0 } // 己卯月 乙亥日 申酉空
      });
      const woodChengJu = chengJuChart.patterns.sanHeGroups.find((g) => g.targetElement === '木');
      expect(woodChengJu).toBeDefined();
      expect(woodChengJu.status).toBe('成局');
      expect(woodChengJu.effective).toBe(true);

      const xuHeChart = LiuyaoChartEngine.analyze({
        yaoValues: [8, 8, 8, 9, 7, 7],
        date: { year: 2025, month: 3, day: 19, hour: 12, minute: 0, second: 0 } // 己卯月 丁亥日 午未空
      });
      const woodXuHe = xuHeChart.patterns.sanHeGroups.find((g) => g.targetElement === '木');
      expect(woodXuHe).toBeDefined();
      expect(woodXuHe.status).toBe('虚合');
      expect(woodXuHe.kongBranches).toContain('未');
      expect(woodXuHe.effective).toBe(false);
    });
  });

  describe('反吟与伏吟', () => {
    test('detects 爻变反吟 (巳↔亥, 卯↔酉) and 爻变伏吟 (寅→寅, 辰→辰)', () => {
      const fixedDate = { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 };

      // 坤为地 2,3爻动 -> 地风升: 2爻巳->亥, 3爻卯->酉 (反吟)
      const fanYinChart = LiuyaoChartEngine.analyze({ yaoValues: [8, 6, 6, 8, 8, 8], date: fixedDate });
      expect(fanYinChart.patterns.fanYin.hasFanYin).toBe(true);
      expect(fanYinChart.patterns.fanYin.yaoFanYin).toBe(true);
      expect(fanYinChart.patterns.fanYin.positions).toEqual([2, 3]);

      // 雷天大壮? Lower 乾(111) lines 2,3 move -> 震(100): [7,9,9,7,8,8] -> 2爻寅->寅, 3爻辰->辰 (伏吟)
      const fuYinChart = LiuyaoChartEngine.analyze({ yaoValues: [7, 9, 9, 7, 8, 8], date: fixedDate });
      expect(fuYinChart.patterns.fuYin.hasFuYin).toBe(true);
      expect(fuYinChart.patterns.fuYin.yaoFuYin).toBe(true);
      expect(fuYinChart.patterns.fuYin.positions).toEqual([2, 3]);
    });
  });

  describe('用神两现择主 & need_clarification', () => {
    test('用神两现 prioritizes moving/hidden-move/shi/ying/strong occurrence and records selectionReason', () => {
      // 山泽损 (2爻官鬼卯木静 vs 6爻官鬼寅木静临应): 6爻临应 wins
      const input1 = {
        yaoValues: [9, 7, 8, 8, 8, 7],
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 },
        question: '事业升迁',
        category: 'career'
      };
      const ev1 = buildLiuyaoEvidence(LiuyaoChartEngine.analyze(input1), input1);
      expect(ev1.yongShen.candidates.length).toBeGreaterThanOrEqual(2);
      expect(ev1.yongShen.primary.position).toBe(6);
      expect(ev1.yongShen.primary.selectionReason).toContain('2现');

      // If 2爻官鬼卯木发动 (山泽损 2爻动 -> 山水蒙? No, 2爻动 flips bit 1: 110001 -> 100001 山雷颐):
      // 2爻发动 (1000) beats 6爻临应静爻 (200)!
      const input2 = {
        yaoValues: [7, 9, 8, 8, 8, 7],
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 },
        question: '事业升迁',
        category: 'career'
      };
      const ev2 = buildLiuyaoEvidence(LiuyaoChartEngine.analyze(input2), input2);
      expect(ev2.yongShen.primary.position).toBe(2);
      expect(ev2.yongShen.primary.selectionReason).toContain('发动');
    });

    test('sets yongShen.status = need_clarification when question and category are both omitted', () => {
      const chart = LiuyaoChartEngine.analyze({
        yaoValues: [9, 7, 8, 8, 8, 7],
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 }
      });
      const evidence = buildLiuyaoEvidence(chart, {});
      expect(evidence.yongShen.status).toBe('need_clarification');
      expect(evidence.yongShen.targetRelative).toBeNull();
      expect(evidence.yongShen.clarificationPrompt).toBeTruthy();
    });
  });
});
