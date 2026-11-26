const {
  TRIGRAMS,
  HEXAGRAMS,
  getHexagramByCode,
  getHexagramByNumber,
  getHexagramByName,
  getPalaceHead,
  castByCoins,
  castByYarrow,
  castByTime,
  castByValues,
  analyzeZhouyi
} = require('../dist');

describe('Hexagram Catalog, Cast Engine & Zhouyi Analyzer', () => {
  describe('TRIGRAMS & HEXAGRAMS structural invariants', () => {
    const EXPECTED_TRIGRAMS = {
      '乾': { code: '111', element: '金', number: 1 },
      '兑': { code: '110', element: '金', number: 2 },
      '离': { code: '101', element: '火', number: 3 },
      '震': { code: '100', element: '木', number: 4 },
      '巽': { code: '011', element: '木', number: 5 },
      '坎': { code: '010', element: '水', number: 6 },
      '艮': { code: '001', element: '土', number: 7 },
      '坤': { code: '000', element: '土', number: 8 }
    };

    test('TRIGRAMS defines all 8 trigrams with exact bottom-to-top codes and elements', () => {
      expect(Object.keys(TRIGRAMS)).toHaveLength(8);
      for (const [name, expected] of Object.entries(EXPECTED_TRIGRAMS)) {
        expect(TRIGRAMS[name]).toBeDefined();
        expect(TRIGRAMS[name].code).toBe(expected.code);
        expect(TRIGRAMS[name].element).toBe(expected.element);
        if (TRIGRAMS[name].number !== undefined) {
          expect(TRIGRAMS[name].number).toBe(expected.number);
        }
      }
    });

    test('HEXAGRAMS contains 64 entries with bijective codes and King Wen numbers 1..64', () => {
      expect(Array.isArray(HEXAGRAMS)).toBe(true);
      expect(HEXAGRAMS).toHaveLength(64);

      const codes = new Set();
      const numbers = new Set();
      const shortNames = new Set();
      const palaceCounts = {};

      for (const hex of HEXAGRAMS) {
        expect(hex.code).toMatch(/^[01]{6}$/);
        expect(hex.kingWenNumber).toBeGreaterThanOrEqual(1);
        expect(hex.kingWenNumber).toBeLessThanOrEqual(64);
        expect(typeof hex.shortName).toBe('string');
        expect(hex.shortName.length).toBeGreaterThan(0);
        expect(typeof hex.fullName).toBe('string');
        expect(hex.fullName.length).toBeGreaterThan(0);

        // code[0..2] = lowerTrigram, code[3..5] = upperTrigram
        expect(TRIGRAMS[hex.lowerTrigram].code).toBe(hex.code.slice(0, 3));
        expect(TRIGRAMS[hex.upperTrigram].code).toBe(hex.code.slice(3, 6));

        // 世应相隔三位
        expect(hex.shiPos).toBeGreaterThanOrEqual(1);
        expect(hex.shiPos).toBeLessThanOrEqual(6);
        expect(hex.yingPos).toBeGreaterThanOrEqual(1);
        expect(hex.yingPos).toBeLessThanOrEqual(6);
        expect(Math.abs(hex.shiPos - hex.yingPos)).toBe(3);

        // Classical texts
        expect(typeof hex.guaCi).toBe('string');
        expect(hex.guaCi.length).toBeGreaterThan(0);
        expect(typeof hex.xiangCi).toBe('string');
        expect(hex.xiangCi.length).toBeGreaterThan(0);
        expect(Array.isArray(hex.yaoCi)).toBe(true);
        expect(hex.yaoCi).toHaveLength(6);
        hex.yaoCi.forEach((yc) => expect(typeof yc).toBe('string'));

        codes.add(hex.code);
        numbers.add(hex.kingWenNumber);
        shortNames.add(hex.shortName);
        palaceCounts[hex.palace] = (palaceCounts[hex.palace] || 0) + 1;
      }

      expect(codes.size).toBe(64);
      expect(numbers.size).toBe(64);
      expect(shortNames.size).toBe(64);
      expect(Object.keys(palaceCounts)).toHaveLength(8);
      for (const count of Object.values(palaceCounts)) {
        expect(count).toBe(8);
      }
    });

    test('8-palace ranks 0..7, palaceElement, YouHun/GuiHun and shi/ying follow Jingfang algebra', () => {
      const rankShiYing = {
        0: [6, 3],
        1: [1, 4],
        2: [2, 5],
        3: [3, 6],
        4: [4, 1],
        5: [5, 2],
        6: [4, 1],
        7: [3, 6]
      };

      for (const palace of Object.keys(EXPECTED_TRIGRAMS)) {
        const head = getPalaceHead(palace);
        expect(head).toBeDefined();
        expect(head.palace).toBe(palace);
        expect(head.palaceRank).toBe(0);
        expect(head.code).toBe(TRIGRAMS[palace].code + TRIGRAMS[palace].code);

        const members = HEXAGRAMS.filter((h) => h.palace === palace);
        const ranks = members.map((m) => m.palaceRank).sort((a, b) => a - b);
        expect(ranks).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);

        for (const m of members) {
          expect(m.palaceElement).toBe(EXPECTED_TRIGRAMS[palace].element);
          expect([m.shiPos, m.yingPos]).toEqual(rankShiYing[m.palaceRank]);
          expect(m.isYouHun).toBe(m.palaceRank === 6);
          expect(m.isGuiHun).toBe(m.palaceRank === 7);
        }
      }
    });

    test('lookup helpers resolve by code, King Wen number, and short/full name', () => {
      const qian = getHexagramByNumber(1);
      expect(qian.shortName).toBe('乾');
      expect(qian.code).toBe('111111');
      expect(qian.yongJiu).toBeTruthy();

      const kun = getHexagramByNumber(2);
      expect(kun.shortName).toBe('坤');
      expect(kun.code).toBe('000000');
      expect(kun.yongLiu).toBeTruthy();

      const sun = getHexagramByName('山泽损');
      expect(sun).toBeDefined();
      expect(sun.shortName).toBe('损');
      expect(getHexagramByName('损').kingWenNumber).toBe(sun.kingWenNumber);
      expect(getHexagramByCode(sun.code).kingWenNumber).toBe(sun.kingWenNumber);
      expect(sun.code).toBe('110001'); // 下兑110 + 上艮001
    });
  });

  describe('Algebraic Hu / Cuo / Zong invariants', () => {
    test('cuoGua, zongGua, and huGua hold for all 64 hexagrams', () => {
      for (const hex of HEXAGRAMS) {
        const yaoValues = hex.code.split('').map((b) => (b === '1' ? 7 : 8));
        const res = analyzeZhouyi(yaoValues);

        expect(res.benGua.code).toBe(hex.code);

        // Cuo: bitwise complement, involution
        const expectedCuoCode = hex.code
          .split('')
          .map((b) => (b === '1' ? '0' : '1'))
          .join('');
        expect(res.cuoGua.code).toBe(expectedCuoCode);
        const cuoBack = analyzeZhouyi(res.cuoGua.code.split('').map((b) => (b === '1' ? 7 : 8)));
        expect(cuoBack.cuoGua.code).toBe(hex.code);

        // Zong: 6-bit reversal, involution
        const expectedZongCode = hex.code.split('').reverse().join('');
        expect(res.zongGua.code).toBe(expectedZongCode);
        const zongBack = analyzeZhouyi(res.zongGua.code.split('').map((b) => (b === '1' ? 7 : 8)));
        expect(zongBack.zongGua.code).toBe(hex.code);

        // Hu: [1..3] as lower, [2..4] as upper
        const expectedHuCode = hex.code.slice(1, 4) + hex.code.slice(2, 5);
        expect(res.huGua.code).toBe(expectedHuCode);
      }

      // Spot checks: 水火既济 (63, 101010) -> 互火水未济 (010101)
      const jiji = getHexagramByName('水火既济');
      const jijiRes = analyzeZhouyi(jiji.code.split('').map((b) => (b === '1' ? 7 : 8)));
      expect(jijiRes.huGua.shortName).toBe('未济');
      expect(jijiRes.cuoGua.shortName).toBe('未济');
      expect(jijiRes.zongGua.shortName).toBe('未济');
    });
  });

  describe('Cast Engine', () => {
    test('castByCoins(seed) is deterministic and yields 6 values in 6..9', () => {
      const a = castByCoins('seed-alpha');
      const b = castByCoins('seed-alpha');
      const c = castByCoins('seed-beta');

      expect(a.method).toBe('coins');
      expect(a.yaoValues).toEqual(b.yaoValues);
      expect(a.yaoValues).toHaveLength(6);
      a.yaoValues.forEach((v) => expect([6, 7, 8, 9]).toContain(v));
      expect(Array.isArray(a.trace)).toBe(true);
      expect(a.trace.length).toBeGreaterThanOrEqual(6);

      // Different seeds should not all produce identical sequence across several probes
      const d = castByCoins('seed-gamma');
      const unique = new Set([a.yaoValues.join(','), c.yaoValues.join(','), d.yaoValues.join(',')]);
      expect(unique.size).toBeGreaterThan(1);
    });

    test('castByYarrow(seed) yields 6..9 bounds, determinism, and reasonable 6/7/8/9 distribution', () => {
      const r1 = castByYarrow('yarrow-1');
      const r2 = castByYarrow('yarrow-1');
      expect(r1.method).toBe('yarrow');
      expect(r1.yaoValues).toEqual(r2.yaoValues);

      const counts = { 6: 0, 7: 0, 8: 0, 9: 0 };
      for (let i = 0; i < 120; i++) {
        const res = castByYarrow(`yarrow-sample-${i}`);
        expect(res.yaoValues).toHaveLength(6);
        for (const v of res.yaoValues) {
          expect([6, 7, 8, 9]).toContain(v);
          counts[v]++;
        }
      }
      // 720 lines total: all 4 values should appear; 6 (1/16) rarest, 7 (5/16) & 8 (7/16) & 9 (3/16)
      expect(counts[6]).toBeGreaterThan(5);
      expect(counts[9]).toBeGreaterThan(counts[6]);
      expect(counts[8]).toBeGreaterThan(counts[9]);
      expect(counts[7]).toBeGreaterThan(counts[6]);
    });

    test('castByTime produces valid hexagram with 1 moving line and does NOT return alternating 101010', () => {
      const dates = [
        new Date(2025, 3, 7, 18, 0, 0),
        new Date(2025, 0, 15, 9, 30, 0),
        new Date(2024, 6, 20, 21, 15, 0),
        new Date(2023, 10, 3, 4, 45, 0),
        new Date(2026, 2, 11, 13, 20, 0)
      ];
      const codes = new Set();
      for (const dt of dates) {
        const res = castByTime(dt);
        expect(res.method).toBe('time');
        expect(res.yaoValues).toHaveLength(6);
        res.yaoValues.forEach((v) => expect([6, 7, 8, 9]).toContain(v));
        const movingCount = res.yaoValues.filter((v) => v === 6 || v === 9).length;
        expect(movingCount).toBe(1);
        const code = res.yaoValues.map((v) => (v === 7 || v === 9 ? '1' : '0')).join('');
        codes.add(code);
      }
      expect(codes.size).toBeGreaterThan(1);
      expect([...codes].every((c) => c === '101010' || c === '010101')).toBe(false);
    });

    test('castByValues validates length=6 and values in 6..9', () => {
      const valid = castByValues([7, 8, 9, 6, 7, 8]);
      expect(valid.method).toBe('manual');
      expect(valid.yaoValues).toEqual([7, 8, 9, 6, 7, 8]);

      expect(() => castByValues([7, 8, 9])).toThrow();
      expect(() => castByValues([7, 8, 9, 6, 7, 8, 7])).toThrow();
      expect(() => castByValues([5, 7, 8, 7, 8, 7])).toThrow();
      expect(() => castByValues([7, 8, 10, 7, 8, 7])).toThrow();
    });
  });

  describe('Zhu Xi 《易学启蒙》考变占 (0..6 moving lines)', () => {
    test('0 moving lines: uses benGua guaCi', () => {
      const res = analyzeZhouyi([7, 8, 7, 8, 7, 8]); // 水火既济 static
      expect(res.changingPositions).toEqual([]);
      expect(res.benGua.shortName).toBe('既济');
      expect(res.zhuXiFocus.primaryTexts.join('\n')).toContain(res.benGua.guaCi);
    });

    test('1 moving line: uses the single moving line yaoCi of benGua', () => {
      const res = analyzeZhouyi([9, 7, 8, 8, 8, 7]); // 山泽损 初爻动 -> 山水蒙
      expect(res.changingPositions).toEqual([1]);
      expect(res.benGua.shortName).toBe('损');
      expect(res.zhiGua.shortName).toBe('蒙');
      expect(res.zhuXiFocus.primaryTexts.join('\n')).toContain(res.benGua.yaoCi[0]);
    });

    test('2 moving lines: uses benGua 2 moving lines, upper line as primary', () => {
      const res = analyzeZhouyi([9, 8, 7, 9, 8, 7]); // pos 1 and 4 move
      expect(res.changingPositions).toEqual([1, 4]);
      expect(res.zhuXiFocus.primaryTexts[0]).toContain(res.benGua.yaoCi[3]); // upper (pos 4) is primary
      expect(res.zhuXiFocus.primaryTexts[1]).toContain(res.benGua.yaoCi[0]); // lower (pos 1) is aux
    });

    test('3 moving lines: uses benGua guaCi (primary) and zhiGua guaCi (secondary)', () => {
      const res = analyzeZhouyi([9, 9, 9, 8, 8, 8]); // 地天泰 1,2,3 move -> 天地否
      expect(res.changingPositions).toEqual([1, 2, 3]);
      expect(res.zhuXiFocus.primaryTexts[0]).toContain(res.benGua.guaCi);
      expect(res.zhuXiFocus.primaryTexts[1]).toContain(res.zhiGua.guaCi);
    });

    test('4 moving lines: uses zhiGua 2 static lines, lower static line as primary', () => {
      const res = analyzeZhouyi([9, 9, 7, 9, 8, 9]); // static pos: 3, 5 -> lower static = 3, upper static = 5
      expect(res.changingPositions).toEqual([1, 2, 4, 6]);
      expect(res.zhuXiFocus.primaryTexts[0]).toContain(res.zhiGua.yaoCi[2]); // pos 3 is primary
      expect(res.zhuXiFocus.primaryTexts[1]).toContain(res.zhiGua.yaoCi[4]); // pos 5 is aux
    });

    test('5 moving lines: uses zhiGua single static line yaoCi', () => {
      const res = analyzeZhouyi([9, 9, 7, 9, 9, 9]); // static pos: 3
      expect(res.changingPositions).toEqual([1, 2, 4, 5, 6]);
      expect(res.zhuXiFocus.primaryTexts.join('\n')).toContain(res.zhiGua.yaoCi[2]);
    });

    test('6 moving lines: 乾 uses 用九, 坤 uses 用六, other hexagrams use zhiGua guaCi', () => {
      const qianAll = analyzeZhouyi([9, 9, 9, 9, 9, 9]);
      expect(qianAll.changingPositions).toEqual([1, 2, 3, 4, 5, 6]);
      expect(qianAll.benGua.shortName).toBe('乾');
      expect(qianAll.zhiGua.shortName).toBe('坤');
      expect(qianAll.zhuXiFocus.primaryTexts.join('\n')).toContain(qianAll.benGua.yongJiu);

      const kunAll = analyzeZhouyi([6, 6, 6, 6, 6, 6]);
      expect(kunAll.changingPositions).toEqual([1, 2, 3, 4, 5, 6]);
      expect(kunAll.benGua.shortName).toBe('坤');
      expect(kunAll.zhiGua.shortName).toBe('乾');
      expect(kunAll.zhuXiFocus.primaryTexts.join('\n')).toContain(kunAll.benGua.yongLiu);

      const taiAll = analyzeZhouyi([9, 9, 9, 6, 6, 6]); // 泰 all 6 move -> 否
      expect(taiAll.changingPositions).toEqual([1, 2, 3, 4, 5, 6]);
      expect(taiAll.benGua.shortName).toBe('泰');
      expect(taiAll.zhiGua.shortName).toBe('否');
      expect(taiAll.zhuXiFocus.primaryTexts.join('\n')).toContain(taiAll.zhiGua.guaCi);
    });
  });
});
