const {
  HEXAGRAMS,
  getHexagramByName,
  resolveGanZhiCalendar,
  LiuyaoChartEngine,
  getYearStemBranch
} = require('../dist');

describe('Liuyao Najia, Calendar Boundaries & Patterns', () => {
  describe('All 8 pure hexagram Najia stems & branches (bottom -> top)', () => {
    const PURE_CASES = [
      {
        name: '乾为天',
        yaoValues: [7, 7, 7, 7, 7, 7],
        stems: ['甲', '甲', '甲', '壬', '壬', '壬'],
        branches: ['子', '寅', '辰', '午', '申', '戌']
      },
      {
        name: '震为雷',
        yaoValues: [7, 8, 8, 7, 8, 8],
        stems: ['庚', '庚', '庚', '庚', '庚', '庚'],
        branches: ['子', '寅', '辰', '午', '申', '戌']
      },
      {
        name: '坎为水',
        yaoValues: [8, 7, 8, 8, 7, 8],
        stems: ['戊', '戊', '戊', '戊', '戊', '戊'],
        branches: ['寅', '辰', '午', '申', '戌', '子']
      },
      {
        name: '艮为山',
        yaoValues: [8, 8, 7, 8, 8, 7],
        stems: ['丙', '丙', '丙', '丙', '丙', '丙'],
        branches: ['辰', '午', '申', '戌', '子', '寅']
      },
      {
        name: '坤为地',
        yaoValues: [8, 8, 8, 8, 8, 8],
        stems: ['乙', '乙', '乙', '癸', '癸', '癸'],
        branches: ['未', '巳', '卯', '丑', '亥', '酉']
      },
      {
        name: '巽为风',
        yaoValues: [8, 7, 7, 8, 7, 7],
        stems: ['辛', '辛', '辛', '辛', '辛', '辛'],
        branches: ['丑', '亥', '酉', '未', '巳', '卯']
      },
      {
        name: '离为火',
        yaoValues: [7, 8, 7, 7, 8, 7],
        stems: ['己', '己', '己', '己', '己', '己'],
        branches: ['卯', '丑', '亥', '酉', '未', '巳']
      },
      {
        name: '兑为泽',
        yaoValues: [7, 7, 8, 7, 7, 8],
        stems: ['丁', '丁', '丁', '丁', '丁', '丁'],
        branches: ['巳', '卯', '丑', '亥', '酉', '未']
      }
    ];

    test.each(PURE_CASES)('$name Najia stems & branches match Jingfang rules', ({ name, yaoValues, stems, branches }) => {
      const chart = LiuyaoChartEngine.analyze({
        yaoValues,
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 }
      });
      expect(chart.benGua.fullName).toBe(name);
      expect(chart.lines).toHaveLength(6);
      expect(chart.lines.map((l) => l.stem)).toEqual(stems);
      expect(chart.lines.map((l) => l.branch)).toEqual(branches);
    });
  });

  describe('Changed-line LiuQin MUST use benGua.palaceElement', () => {
    test('山泽损 (艮宫土) 初爻动 -> 山水蒙 (离宫火): changed 寅木 is 官鬼 (wood conquers earth), NOT 父母', () => {
      const chart = LiuyaoChartEngine.analyze({
        yaoValues: [9, 7, 8, 8, 8, 7],
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 }
      });
      expect(chart.benGua.fullName).toBe('山泽损');
      expect(chart.benGua.palace).toBe('艮');
      expect(chart.benGua.palaceElement).toBe('土');

      expect(chart.zhiGua.fullName).toBe('山水蒙');
      expect(chart.zhiGua.palace).toBe('离');
      expect(chart.zhiGua.palaceElement).toBe('火');
      expect(chart.zhiGua.palace).not.toBe(chart.benGua.palace);

      const line1 = chart.lines[0];
      expect(line1.isChanging).toBe(true);
      expect(line1.changed.stem).toBe('戊');
      expect(line1.changed.branch).toBe('寅');
      expect(line1.changed.element).toBe('木');
      expect(line1.changed.liuQin).toBe('官鬼');
    });

    test('天风姤 (乾宫金) 四爻动 -> 巽为风 (巽宫木): changed 未土 is 父母 (earth generates metal), NOT 妻财', () => {
      // 天风姤 code: lower 巽 011, upper 乾 111 -> [8,7,7,9,7,7]
      const chart = LiuyaoChartEngine.analyze({
        yaoValues: [8, 7, 7, 9, 7, 7],
        date: { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 }
      });
      expect(chart.benGua.fullName).toBe('天风姤');
      expect(chart.benGua.palaceElement).toBe('金');
      expect(chart.zhiGua.fullName).toBe('巽为风');
      expect(chart.zhiGua.palaceElement).toBe('木');

      const line4 = chart.lines[3];
      expect(line4.isChanging).toBe(true);
      expect(line4.changed.stem).toBe('辛');
      expect(line4.changed.branch).toBe('未');
      expect(line4.changed.element).toBe('土');
      expect(line4.changed.liuQin).toBe('父母');
    });
  });

  describe('Solar-term Lichun boundary & BaZi getYearStemBranch', () => {
    test('resolveGanZhiCalendar switches year & month pillar at exact 2024 Lichun minute boundary', () => {
      const beforeLichun = resolveGanZhiCalendar({ year: 2024, month: 2, day: 4, hour: 16, minute: 26, second: 0 });
      const afterLichun = resolveGanZhiCalendar({ year: 2024, month: 2, day: 4, hour: 16, minute: 28, second: 0 });

      expect(beforeLichun.year.ganZhi).toBe('癸卯');
      expect(beforeLichun.month.ganZhi).toBe('乙丑');

      expect(afterLichun.year.ganZhi).toBe('甲辰');
      expect(afterLichun.month.ganZhi).toBe('丙寅');
      expect(afterLichun.ruleMeta.monthBoundary).toBe('solar_term');
    });

    test('BaZi getYearStemBranch respects Lichun when month & day are provided', () => {
      const pre = getYearStemBranch(2024, 2, 3);
      const post = getYearStemBranch(2024, 2, 5);
      expect(`${pre.stem.name}${pre.branch.name}`).toBe('癸卯');
      expect(`${post.stem.name}${post.branch.name}`).toBe('甲辰');
    });
  });

  describe('23:00 late-Zi day rollover', () => {
    test('lateZiRollover true vs false switches day pillar at 23:10', () => {
      const rollover = resolveGanZhiCalendar(
        { year: 2025, month: 4, day: 6, hour: 23, minute: 10, second: 0 },
        { lateZiRollover: true }
      );
      const sameDay = resolveGanZhiCalendar(
        { year: 2025, month: 4, day: 6, hour: 23, minute: 10, second: 0 },
        { lateZiRollover: false }
      );

      expect(rollover.day.ganZhi).toBe('丙午');
      expect(rollover.hour.ganZhi).toBe('戊子');
      expect(rollover.ruleMeta.dayBoundary).toBe('sect1_late_zi_rollover');

      expect(sameDay.day.ganZhi).toBe('乙巳');
      expect(sameDay.hour.ganZhi).toBe('戊子');
      expect(sameDay.ruleMeta.dayBoundary).toBe('sect2_same_day');
    });
  });

  describe('Strict 10 Six-Clash & 8 Six-Harmony assertions', () => {
    const SIX_CLASH_NAMES = new Set([
      '乾为天',
      '兑为泽',
      '离为火',
      '震为雷',
      '巽为风',
      '坎为水',
      '艮为山',
      '坤为地',
      '天雷无妄',
      '雷天大壮'
    ]);

    const SIX_HARMONY_NAMES = new Set([
      '天地否',
      '地天泰',
      '泽水困',
      '水泽节',
      '雷地豫',
      '地雷复',
      '火山旅',
      '山火贲'
    ]);

    test('all 64 hexagrams strictly match the exact 10 Six-Clash and 8 Six-Harmony sets', () => {
      const clashDetected = [];
      const harmonyDetected = [];
      const fixedDate = { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 };

      for (const hex of HEXAGRAMS) {
        const yaoValues = hex.code.split('').map((b) => (b === '1' ? 7 : 8));
        const chart = LiuyaoChartEngine.analyze({ yaoValues, date: fixedDate });
        if (chart.patterns.benLiuChong) clashDetected.push(hex.fullName);
        if (chart.patterns.benLiuHe) harmonyDetected.push(hex.fullName);
      }

      expect(clashDetected).toHaveLength(10);
      expect(new Set(clashDetected)).toEqual(SIX_CLASH_NAMES);

      expect(harmonyDetected).toHaveLength(8);
      expect(new Set(harmonyDetected)).toEqual(SIX_HARMONY_NAMES);
    });

    test('风雷益 and 水雷屯 are explicitly NOT Six-Clash', () => {
      const fixedDate = { year: 2025, month: 4, day: 7, hour: 18, minute: 0, second: 0 };
      for (const name of ['风雷益', '水雷屯']) {
        const hex = getHexagramByName(name);
        const yaoValues = hex.code.split('').map((b) => (b === '1' ? 7 : 8));
        const chart = LiuyaoChartEngine.analyze({ yaoValues, date: fixedDate });
        expect(chart.patterns.benLiuChong).toBe(false);
      }
    });
  });
});
