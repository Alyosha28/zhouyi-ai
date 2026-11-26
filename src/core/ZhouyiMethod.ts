import { FortuneResult, ZhouyiHexagram, HexagramLine } from '../interfaces';
import { BaseFortuneMethod } from './FortuneTeller';
import {
  analyzeZhouyi,
  castByCoins,
  castByYarrow,
  HexagramEntry,
  YaoValue,
  ZhouyiAnalysis
} from '../zhouyi';

export interface ZhouyiHexagramWithFullName extends ZhouyiHexagram {
  fullName: string;
}

export class ZhouyiMethod extends BaseFortuneMethod {
  constructor() {
    super('Zhouyi', 'Traditional Chinese Zhouyi divination method');
  }

  async execute(question: string, castMethod: 'coins' | 'yarrow' = 'coins'): Promise<FortuneResult> {
    const cast = castMethod === 'yarrow' ? castByYarrow() : castByCoins();
    const analysis = analyzeZhouyi(cast.yaoValues);
    const originalHexagram = this.toZhouyiHexagram(analysis.benGua, cast.yaoValues, analysis.zhiGua);

    return {
      question,
      answer: this.generateAnswer(analysis),
      method: this.name,
      timestamp: new Date(),
      details: {
        // Top-level fields required by core.test.js and basic-usage.js
        upperTrigram: originalHexagram.upperTrigram,
        lowerTrigram: originalHexagram.lowerTrigram,
        hexagramNumber: originalHexagram.hexagramNumber,
        name: originalHexagram.name,
        fullName: originalHexagram.fullName,
        meaning: originalHexagram.meaning,
        lines: originalHexagram.lines,
        changingLines: originalHexagram.changingLines,
        transformedHexagram: originalHexagram.transformedHexagram,
        // Extended Zhouyi analysis fields
        originalHexagram,
        zhiGua: analysis.zhiGua,
        huGua: analysis.huGua,
        cuoGua: analysis.cuoGua,
        zongGua: analysis.zongGua,
        zhuXiFocus: analysis.zhuXiFocus,
        yaoValues: cast.yaoValues,
        castMethod: cast.method
      }
    };
  }

  coinCastMethod(seed?: string): ZhouyiHexagramWithFullName {
    const cast = castByCoins(seed);
    const analysis = analyzeZhouyi(cast.yaoValues);
    return this.toZhouyiHexagram(analysis.benGua, cast.yaoValues, analysis.zhiGua);
  }

  yarrowStalkMethod(seed?: string): ZhouyiHexagramWithFullName {
    const cast = castByYarrow(seed);
    const analysis = analyzeZhouyi(cast.yaoValues);
    return this.toZhouyiHexagram(analysis.benGua, cast.yaoValues, analysis.zhiGua);
  }

  private toZhouyiHexagram(
    entry: HexagramEntry,
    yaoValues?: YaoValue[],
    zhiEntry?: HexagramEntry
  ): ZhouyiHexagramWithFullName {
    const lines: HexagramLine[] = entry.yaoCi.map((text, idx) => {
      const yao = yaoValues?.[idx];
      const isChanging = yao === 6 || yao === 9;
      return {
        position: idx + 1,
        isChanging,
        text
      };
    });

    const changingLines = lines.filter((l) => l.isChanging).map((l) => l.position);
    const transformedHexagram =
      changingLines.length > 0 && zhiEntry ? this.toZhouyiHexagram(zhiEntry) : undefined;

    return {
      upperTrigram: entry.upperTrigram,
      lowerTrigram: entry.lowerTrigram,
      hexagramNumber: entry.kingWenNumber,
      name: entry.shortName,
      fullName: entry.fullName,
      meaning: entry.guaCi,
      lines,
      changingLines,
      transformedHexagram
    };
  }

  private generateAnswer(analysis: ZhouyiAnalysis): string {
    const { benGua, zhiGua, changingPositions, zhuXiFocus } = analysis;
    const changingInfo =
      changingPositions.length > 0 ? `动爻在第${changingPositions.join('、')}爻，` : '无动爻，';
    const transformedInfo =
      changingPositions.length > 0
        ? `之卦为${zhiGua.fullName}（第${zhiGua.kingWenNumber}卦），${zhiGua.guaCi}`
        : '';

    return `所得卦象为${benGua.fullName}（第${benGua.kingWenNumber}卦），${benGua.guaCi}${changingInfo}${transformedInfo}【${zhuXiFocus.ruleName}】${zhuXiFocus.primaryTexts.join(' ')}`;
  }
}
