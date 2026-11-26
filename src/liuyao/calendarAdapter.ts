import { Solar } from 'lunar-javascript';
import type { SolarDate } from '../interfaces';
import type { DiZhi, GanZhiCalendar, GanZhiPillar, TianGan } from './types';
import { BRANCH_ELEMENT, DIZHI_LIST, STEM_ELEMENT, TIANGAN_LIST } from './calculators/najiaCalculator';

function assertStem(ch: string): TianGan {
  if (!TIANGAN_LIST.includes(ch as TianGan)) {
    throw new Error(`Invalid TianGan: ${ch}`);
  }
  return ch as TianGan;
}

function assertBranch(ch: string): DiZhi {
  if (!DIZHI_LIST.includes(ch as DiZhi)) {
    throw new Error(`Invalid DiZhi: ${ch}`);
  }
  return ch as DiZhi;
}

function parsePillar(ganZhi: string): GanZhiPillar {
  if (!ganZhi || ganZhi.length < 2) {
    throw new Error(`Invalid GanZhi string: ${ganZhi}`);
  }
  const stem = assertStem(ganZhi.charAt(0));
  const branch = assertBranch(ganZhi.charAt(1));
  return {
    stem,
    branch,
    stemElement: STEM_ELEMENT[stem],
    branchElement: BRANCH_ELEMENT[branch],
    ganZhi: `${stem}${branch}`
  };
}

/** Compute the two XunKong branches for any stem+branch pillar. */
export function computeXunKong(stem: TianGan, branch: DiZhi): [DiZhi, DiZhi] {
  const s = TIANGAN_LIST.indexOf(stem);
  const b = DIZHI_LIST.indexOf(branch);
  const k1 = DIZHI_LIST[(b - s + 10 + 12) % 12];
  const k2 = DIZHI_LIST[(b - s + 11 + 12) % 12];
  return [k1, k2];
}

function normalizeSolarInput(date?: Date | SolarDate): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  if (!date) {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds()
    };
  }
  if (date instanceof Date) {
    if (Number.isNaN(date.getTime())) {
      throw new Error('Invalid Date provided to resolveGanZhiCalendar');
    }
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds()
    };
  }
  const { year, month, day, hour, minute = 0, second = 0 } = date;
  if (![year, month, day, hour, minute, second].every(Number.isFinite)) {
    throw new Error('Invalid SolarDate fields provided to resolveGanZhiCalendar');
  }
  return { year, month, day, hour, minute, second };
}

/**
 * Resolve solar-term-accurate Four Pillars, XunKong, and current JieQi via lunar-javascript.
 */
export function resolveGanZhiCalendar(
  date?: Date | SolarDate,
  options?: { lateZiRollover?: boolean }
): GanZhiCalendar {
  const solarDate = normalizeSolarInput(date);
  const solar = Solar.fromYmdHms(
    solarDate.year,
    solarDate.month,
    solarDate.day,
    solarDate.hour,
    solarDate.minute,
    solarDate.second
  );
  const lunar = solar.getLunar();
  const eightChar = lunar.getEightChar();

  const sect = options?.lateZiRollover === false ? 2 : 1;
  eightChar.setSect(sect);

  const yearPillar = parsePillar(eightChar.getYear());
  const monthPillar = parsePillar(eightChar.getMonth());
  const dayPillar = parsePillar(eightChar.getDay());
  const hourPillar = parsePillar(eightChar.getTime());

  const prevJieQi = lunar.getPrevJieQi(true);
  const solarTerm = prevJieQi ? prevJieQi.getName() : '';

  const rawLunarMonth = lunar.getMonth();

  return {
    solarDate,
    lunarDate: {
      year: lunar.getYear(),
      month: Math.abs(rawLunarMonth),
      day: lunar.getDay(),
      isLeap: rawLunarMonth < 0,
      yearInChinese: lunar.getYearInChinese(),
      monthInChinese: lunar.getMonthInChinese(),
      dayInChinese: lunar.getDayInChinese()
    },
    year: yearPillar,
    month: monthPillar,
    day: dayPillar,
    hour: hourPillar,
    dayKongWang: computeXunKong(dayPillar.stem, dayPillar.branch),
    monthKongWang: computeXunKong(monthPillar.stem, monthPillar.branch),
    solarTerm,
    ruleMeta: {
      dayBoundary: sect === 1 ? 'sect1_late_zi_rollover' : 'sect2_same_day',
      monthBoundary: 'solar_term'
    }
  };
}
