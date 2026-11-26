import { escapeHtml } from './ui.js';
import {
  castByCoins,
  castByYarrow,
  castByTime,
  castByValues,
  analyzeZhouyi,
  LiuyaoChartEngine,
  buildLiuyaoEvidence
} from '../dist/zhouyi-engine.js';

const LINE_NAMES = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
const YAO_VALUE_LABELS = {
  6: '老阴(动)',
  7: '少阳(静)',
  8: '少阴(静)',
  9: '老阳(动)'
};
const FUSHEN_STATUS_LABELS = {
  usable: '有用',
  conditional: '条件可用',
  blocked: '伏藏受阻'
};

/**
 * Render a 6-line hexagram SVG with index 5 (上爻) at top and index 0 (初爻) at bottom.
 */
export function renderHexagramSVG(lines, changingLines = [], size = 200) {
  const scale = size / 200;
  const lineHeight = Math.max(4, Math.round(8 * scale));
  const lineGap = Math.max(6, Math.round(14 * scale));
  const lineWidth = Math.round(140 * scale);
  const breakGap = Math.max(8, Math.round(20 * scale));
  const totalHeight = lines.length * (lineHeight + lineGap) - lineGap;
  const startY = (size - totalHeight) / 2;
  const startX = (size - lineWidth) / 2;

  let svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" class="hexagram-svg">`;

  for (let index = lines.length - 1; index >= 0; index--) {
    const isYang = Boolean(lines[index]);
    const rowFromTop = lines.length - 1 - index;
    const y = startY + rowFromTop * (lineHeight + lineGap);
    const isChanging = changingLines.includes(index + 1);
    const color = isChanging ? 'var(--color-cinnabar)' : 'var(--color-ink)';
    const opacity = isChanging ? '1' : '0.85';
    const rx = Math.max(1, Math.round(2 * scale));

    if (isYang) {
      svg += `<rect x="${startX}" y="${y}" width="${lineWidth}" height="${lineHeight}" rx="${rx}" fill="${color}" opacity="${opacity}">`;
      if (isChanging) {
        svg += `<animate attributeName="opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite"/>`;
      }
      svg += `</rect>`;
    } else {
      const halfWidth = (lineWidth - breakGap) / 2;
      svg += `<rect x="${startX}" y="${y}" width="${halfWidth}" height="${lineHeight}" rx="${rx}" fill="${color}" opacity="${opacity}">`;
      if (isChanging) {
        svg += `<animate attributeName="opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite"/>`;
      }
      svg += `</rect>`;
      svg += `<rect x="${startX + halfWidth + breakGap}" y="${y}" width="${halfWidth}" height="${lineHeight}" rx="${rx}" fill="${color}" opacity="${opacity}">`;
      if (isChanging) {
        svg += `<animate attributeName="opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite"/>`;
      }
      svg += `</rect>`;
    }
  }

  svg += '</svg>';
  return svg;
}

function codeToBooleans(code) {
  return code.split('').map(bit => bit === '1');
}

function parseCastDateTime(inputStr) {
  if (!inputStr) return new Date();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(inputStr.trim());
  if (match) {
    const [, y, m, d, hh, mm, ss = '0'] = match;
    const parsed = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const fallback = new Date(inputStr);
  if (Number.isNaN(fallback.getTime())) {
    throw new Error('起卦时间格式无效，请重新选择');
  }
  return fallback;
}

function renderDerivedHexCard(role, hex, changingPositions = [], note = '', isPrimary = false) {
  const miniSvg = renderHexagramSVG(codeToBooleans(hex.code), changingPositions, 88);
  const palaceInfo = `${hex.palace}宫(${hex.palaceElement}) · 第${hex.kingWenNumber}卦`;
  return `
    <div class="derived-hex-card ${isPrimary ? 'is-primary' : ''}">
      <div class="derived-hex-role">${escapeHtml(role)}</div>
      <div class="derived-hex-svg">${miniSvg}</div>
      <div class="derived-hex-name">${escapeHtml(hex.fullName)}</div>
      <div class="derived-hex-meta">${escapeHtml(note || palaceInfo)}</div>
      <div class="derived-hex-ci">${escapeHtml(hex.guaCi)}</div>
    </div>
  `;
}

export function renderZhouyiResult() {
  const mode = document.getElementById('zhouyi-cast-mode')?.value || 'yarrow';
  const question = (document.getElementById('question')?.value || '').trim();

  const castResult = mode === 'coins' ? castByCoins() : castByYarrow();
  const analysis = analyzeZhouyi(castResult.yaoValues);
  const { benGua, zhiGua, huGua, cuoGua, zongGua, changingPositions, zhuXiFocus } = analysis;

  const svg = renderHexagramSVG(codeToBooleans(benGua.code), changingPositions);
  document.getElementById('hexagram-svg').innerHTML = svg;
  document.getElementById('hexagram-name').textContent =
    changingPositions.length > 0 && zhiGua.kingWenNumber !== benGua.kingWenNumber
      ? `${benGua.fullName} 之 ${zhiGua.fullName}`
      : `${benGua.fullName}（第${benGua.kingWenNumber}卦）`;
  document.getElementById('hexagram-meaning').textContent =
    `${benGua.palace}宫(${benGua.palaceElement}) · ${benGua.guaCi}`;

  // Derived hexagrams: 本/之/互/错/综
  const derivedGrid = document.getElementById('zhouyi-derived-grid');
  if (derivedGrid) {
    const zhiNote = changingPositions.length === 0
      ? '六爻不变，同本卦'
      : `动第${changingPositions.join('、')}爻`;
    derivedGrid.innerHTML = [
      renderDerivedHexCard('本卦', benGua, changingPositions, `${mode === 'coins' ? '三钱起卦' : '大衍蓍草'} · 第${benGua.kingWenNumber}卦`, true),
      renderDerivedHexCard('之卦', zhiGua, [], zhiNote),
      renderDerivedHexCard('互卦', huGua, [], `二三四/三四五爻互`),
      renderDerivedHexCard('错卦', cuoGua, [], `六爻阴阳全反`),
      renderDerivedHexCard('综卦', zongGua, [], `六爻上下颠倒`)
    ].join('');
  }

  // Zhu Xi 《易学启蒙》考变占主读高亮
  const zhuXiBox = document.getElementById('zhouyi-zhuxi-focus');
  if (zhuXiBox) {
    const primaryHtml = zhuXiFocus.primaryTexts
      .map(t => `<div class="zhuxi-text-item primary">★ 主占：${escapeHtml(t)}</div>`)
      .join('');
    const secondaryHtml = zhuXiFocus.secondaryTexts
      .map(t => `<div class="zhuxi-text-item secondary">参看：${escapeHtml(t)}</div>`)
      .join('');
    zhuXiBox.innerHTML = `
      <div class="zhuxi-header">
        <span class="zhuxi-badge">朱熹《易学启蒙》考变占</span>
        <span class="zhuxi-rule-name">${escapeHtml(zhuXiFocus.ruleName)}</span>
      </div>
      <div class="zhuxi-summary">${escapeHtml(zhuXiFocus.summary)}</div>
      <div class="zhuxi-texts-group">${primaryHtml}${secondaryHtml}</div>
    `;
  }

  // Six YaoCi list (初爻 -> 上爻, highlighting changing positions)
  const yaoCiList = document.getElementById('zhouyi-yaoci-list');
  if (yaoCiList) {
    let itemsHtml = benGua.yaoCi.map((ci, idx) => {
      const pos = idx + 1;
      const isChg = changingPositions.includes(pos);
      const yaoVal = castResult.yaoValues[idx];
      return `
        <div class="yaoci-item ${isChg ? 'is-changing' : ''}">
          <span class="yaoci-pos">${LINE_NAMES[idx]} [${YAO_VALUE_LABELS[yaoVal]}]${isChg ? ' ◆变' : ''}</span>
          <span>${escapeHtml(ci)}</span>
        </div>
      `;
    }).join('');
    if (benGua.yongJiu) {
      itemsHtml += `<div class="yaoci-item ${changingPositions.length === 6 ? 'is-changing' : ''}"><span class="yaoci-pos">用九</span><span>${escapeHtml(benGua.yongJiu)}</span></div>`;
    }
    if (benGua.yongLiu) {
      itemsHtml += `<div class="yaoci-item ${changingPositions.length === 6 ? 'is-changing' : ''}"><span class="yaoci-pos">用六</span><span>${escapeHtml(benGua.yongLiu)}</span></div>`;
    }
    yaoCiList.innerHTML = itemsHtml;
  }

  const interpretationText = [
    question ? `【所问】${question}` : '',
    `【本卦】${benGua.fullName}（${benGua.guaCi}）`,
    `【大象】${benGua.xiangCi}`,
    `【变占主断】${zhuXiFocus.summary}`,
    `【起卦轨迹】${castResult.trace.join(' | ')}`
  ].filter(Boolean).join('\n');

  document.getElementById('interpretation').textContent = interpretationText;
  document.getElementById('advice').textContent = `${benGua.xiangCi}\n主读经文：${zhuXiFocus.primaryTexts.join('；')}`;

  document.getElementById('bazi-result').classList.remove('show');
  document.getElementById('bazi-result-hexagram').style.display = 'block';
  document.getElementById('zhouyi-result-section').style.display = 'block';
  document.getElementById('liuyao-result-section').style.display = 'none';
  document.getElementById('result-details').style.display = 'grid';

  window._currentDivinationContext = {
    method: 'zhouyi',
    question,
    castMode: mode,
    castResult,
    analysis,
    chartSnapshot: {
      benGua: benGua.fullName,
      zhiGua: zhiGua.fullName,
      huGua: huGua.fullName,
      cuoGua: cuoGua.fullName,
      zongGua: zongGua.fullName,
      changingPositions,
      yaoValues: castResult.yaoValues,
      zhuXiRule: zhuXiFocus.ruleName,
      primaryTexts: zhuXiFocus.primaryTexts
    },
    createdAt: new Date().toISOString()
  };

  return {
    method: 'zhouyi',
    name: benGua.fullName,
    meaning: zhuXiFocus.ruleName,
    interpretation: interpretationText
  };
}

function formatWangShuaiCell(ws) {
  const badges = [`月${ws.monthState}`, ws.strengthTier];
  if (ws.isMonthJian) badges.push('月建');
  if (ws.isMonthBroken) badges.push(ws.monthBreakStatus === 'fake_break' ? '假月破' : '月破');
  if (ws.isDayJian) badges.push('日建');
  if (ws.isHiddenMove) badges.push('暗动');
  if (ws.isDayBroken) badges.push('日破');
  if (ws.isDayHarmony) badges.push('日合');
  if (ws.isKong) badges.push(ws.kongStatus === 'fake_kong' ? '假空' : '真空');
  if (ws.changShengOnMonth !== '平') badges.push(`月${ws.changShengOnMonth}`);
  if (ws.changShengOnDay !== '平') badges.push(`日${ws.changShengOnDay}`);
  return badges.join(' · ');
}

function formatChangedRelationCell(changed) {
  if (!changed) return '—';
  const tags = [changed.relationToOriginal];
  if (changed.jinTui && changed.jinTui !== '无') tags.push(changed.jinTui);
  if (changed.changedKong) tags.push('化空');
  if (changed.changedMonthBreak) tags.push('化月破');
  if (changed.changedDayBreak) tags.push('化日破');
  if (changed.changedTomb) tags.push('化墓');
  if (changed.changedJue) tags.push('化绝');
  if (changed.changedClashOriginal) tags.push('反吟冲');
  if (changed.changedHarmonyOriginal) tags.push('化合');
  return tags.join(' · ');
}

export function renderLiuyaoResult() {
  const castMode = document.getElementById('liuyao-cast-mode')?.value || 'coins';
  const category = document.getElementById('liuyao-category')?.value || 'auto';
  const datetimeStr = document.getElementById('liuyao-datetime')?.value || '';
  const question = (document.getElementById('question')?.value || '').trim();

  const castDate = parseCastDateTime(datetimeStr);

  let castResult;
  if (castMode === 'time') {
    castResult = castByTime(castDate);
  } else if (castMode === 'manual') {
    const manualVals = [0, 1, 2, 3, 4, 5].map(idx => {
      const sel = document.getElementById(`liuyao-line-${idx}`);
      return Number(sel ? sel.value : 7);
    });
    castResult = castByValues(manualVals);
  } else {
    castResult = castByCoins();
  }

  const chart = LiuyaoChartEngine.analyze({
    yaoValues: castResult.yaoValues,
    date: castDate,
    question,
    category
  });
  const evidence = buildLiuyaoEvidence(chart, { question, category });

  const { benGua, zhiGua, calendar, lines, patterns, guaShen } = chart;

  // Header SVG + Hexagram summary
  const svg = renderHexagramSVG(codeToBooleans(benGua.code), patterns.movingPositions);
  document.getElementById('hexagram-svg').innerHTML = svg;
  document.getElementById('hexagram-name').textContent = zhiGua
    ? `${benGua.fullName} 之 ${zhiGua.fullName}`
    : `${benGua.fullName}（静卦）`;
  document.getElementById('hexagram-meaning').textContent =
    `${benGua.palace}宫(${benGua.palaceElement}) · 第${benGua.kingWenNumber}卦 · 世在${LINE_NAMES[benGua.shiPos - 1]} / 应在${LINE_NAMES[benGua.yingPos - 1]}`;

  // 四柱 / 旬空 / 节气 header
  const calHeader = document.getElementById('liuyao-calendar-header');
  if (calHeader) {
    const { solarDate, lunarDate, year, month, day, hour, dayKongWang, monthKongWang, solarTerm } = calendar;
    const dateText = `${solarDate.year}-${String(solarDate.month).padStart(2, '0')}-${String(solarDate.day).padStart(2, '0')} ${String(solarDate.hour).padStart(2, '0')}:${String(solarDate.minute).padStart(2, '0')}`;
    const patternTags = [];
    if (patterns.benLiuChong) patternTags.push('本卦六冲');
    if (patterns.benLiuHe) patternTags.push('本卦六合');
    if (patterns.zhiLiuChong) patternTags.push('之卦六冲');
    if (patterns.zhiLiuHe) patternTags.push('之卦六合');
    if (patterns.chongHeTransition !== '无') patternTags.push(patterns.chongHeTransition);
    if (patterns.youHun) patternTags.push('游魂卦');
    if (patterns.guiHun) patternTags.push('归魂卦');
    if (patterns.fanYin.hasFanYin) patternTags.push('反吟');
    if (patterns.fuYin.hasFuYin) patternTags.push('伏吟');
    patterns.sanHeGroups.forEach(g => patternTags.push(`${g.branches.join('')}三合${g.targetElement}(${g.status})`));

    calHeader.innerHTML = `
      <div class="liuyao-pillars-row">
        <div class="liuyao-pillars-title">
          ${escapeHtml(year.ganZhi)}年 · ${escapeHtml(month.ganZhi)}月 · ${escapeHtml(day.ganZhi)}日 · ${escapeHtml(hour.ganZhi)}时
        </div>
        <div class="liuyao-meta-tags">
          <span class="liuyao-tag">公历 ${escapeHtml(dateText)}</span>
          <span class="liuyao-tag">农历 ${escapeHtml(lunarDate.yearInChinese)}年${escapeHtml(lunarDate.monthInChinese)}月${escapeHtml(lunarDate.dayInChinese)}</span>
          <span class="liuyao-tag">节气：${escapeHtml(solarTerm || '—')}</span>
          <span class="liuyao-tag accent">日空：${escapeHtml(dayKongWang.join(''))}</span>
          <span class="liuyao-tag">月空：${escapeHtml(monthKongWang.join(''))}</span>
          <span class="liuyao-tag">卦身：${escapeHtml(guaShen.branch)}(${escapeHtml(guaShen.element)})</span>
        </div>
      </div>
      <div class="liuyao-meta-tags">
        ${patternTags.length > 0
          ? patternTags.map(t => `<span class="liuyao-tag accent">${escapeHtml(t)}</span>`).join('')
          : '<span class="liuyao-tag">常规格局</span>'}
      </div>
    `;
  }

  // Traditional Liuyao chart table: top-to-bottom 上爻(index 5) -> 初爻(index 0)
  const tbody = document.getElementById('liuyao-chart-tbody');
  if (tbody) {
    const rowsHtml = [];
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      const posName = LINE_NAMES[i];
      const yaoGlyph = line.yinYang === 'yang' ? '▅▅▅▅▅' : '▅▅　▅▅';
      const moveTag = line.isChanging ? (line.yaoValue === 9 ? '○ 老阳动' : '× 老阴动') : (line.yaoValue === 7 ? '少阳静' : '少阴静');
      const fuText = line.fuShen
        ? `${line.fuShen.liuQin} ${line.fuShen.stem}${line.fuShen.branch}${line.fuShen.element}<br><span class="muted">${line.fuShen.flyHideRelation}·${FUSHEN_STATUS_LABELS[line.fuShen.status] || line.fuShen.status}</span>`
        : '—';
      const shiYingHtml = line.isShi
        ? '<span class="shi-ying-badge shi">世</span>'
        : line.isYing
          ? '<span class="shi-ying-badge ying">应</span>'
          : '—';
      const changedText = line.changed
        ? `${line.changed.liuQin} ${line.changed.stem}${line.changed.branch}${line.changed.element}`
        : '—';
      const dongBianText = formatChangedRelationCell(line.changed);
      const rowClasses = [
        line.isChanging ? 'is-moving' : '',
        line.isShi ? 'is-shi' : ''
      ].filter(Boolean).join(' ');

      rowsHtml.push(`
        <tr class="${rowClasses}">
          <td>${escapeHtml(line.liuShen)}</td>
          <td>${fuText}</td>
          <td>${escapeHtml(line.stem + line.branch + line.element)}</td>
          <td><strong>${escapeHtml(line.liuQin)}</strong></td>
          <td>
            <div class="yao-symbol ${line.isChanging ? 'moving' : ''}">${yaoGlyph}</div>
            <div class="muted">${escapeHtml(posName)} · ${escapeHtml(moveTag)}</div>
          </td>
          <td>${shiYingHtml}</td>
          <td>${escapeHtml(formatWangShuaiCell(line.wangShuai))}</td>
          <td>${escapeHtml(changedText)}</td>
          <td>${escapeHtml(dongBianText)}</td>
        </tr>
      `);
    }
    tbody.innerHTML = rowsHtml.join('');
  }

  // 用神原忌仇 card
  const yongShenCard = document.getElementById('liuyao-yongshen-card');
  if (yongShenCard) {
    const ys = evidence.yongShen;
    if (ys.status === 'need_clarification') {
      yongShenCard.innerHTML = `
        <h4>用神与原忌仇</h4>
        <div class="liuyao-clarification-box">
          <strong>需要明确占问事项</strong>
          <p>${escapeHtml(ys.clarificationPrompt || '请输入具体占卜问题或选择「占问门类」，以便准确选取用神。')}</p>
        </div>
      `;
    } else {
      const primaryText = ys.primary
        ? `${ys.primary.liuQin} ${ys.primary.branch}(${ys.primary.element}) · ${ys.primary.position ? LINE_NAMES[ys.primary.position - 1] : ys.primary.source} · ${ys.primary.strengthTier || ''}`
        : `目标用神「${ys.targetRelative || '—'}」未在本卦明现`;
      const chainHtml = evidence.godChain.map(g => {
        const instText = g.instances.length > 0
          ? g.instances.map(inst => `${inst.position ? LINE_NAMES[inst.position - 1] : inst.source}${inst.branch}(${inst.strengthTier || ''}${inst.statusTags.length ? '/' + inst.statusTags.join(',') : ''})`).join('；')
          : '卦中未见';
        return `<li><strong>${escapeHtml(g.role)}</strong>（${escapeHtml(g.relative)}/${escapeHtml(g.element)}）：${escapeHtml(instText)}</li>`;
      }).join('');

      yongShenCard.innerHTML = `
        <h4>用神与原忌仇（门类：${escapeHtml(evidence.category)}）</h4>
        <p><strong>主用神：</strong>${escapeHtml(primaryText)}</p>
        ${ys.primary?.selectionReason ? `<p class="muted">取用依据：${escapeHtml(ys.primary.selectionReason)}</p>` : ''}
        <ul>${chainHtml}</ul>
      `;
    }
  }

  // 格局与特殊关系 card
  const patternsCard = document.getElementById('liuyao-patterns-card');
  if (patternsCard) {
    const activeItems = patterns.activeSummary.length > 0
      ? patterns.activeSummary.map(s => `<li>${escapeHtml(s)}</li>`).join('')
      : '<li>无特殊冲合反伏格局</li>';
    const reductionsHtml = evidence.conditionReductions.length > 0
      ? evidence.conditionReductions.map(r => `<li><strong>${escapeHtml(r.title)}</strong>：${escapeHtml(r.effect)}</li>`).join('')
      : '';
    patternsCard.innerHTML = `
      <h4>格局与世应关系</h4>
      <p>${escapeHtml(evidence.thingVsSelf.summary)}</p>
      <ul>${activeItems}${reductionsHtml}</ul>
    `;
  }

  // 应期与边界 card
  const yingQiCard = document.getElementById('liuyao-yingqi-card');
  if (yingQiCard) {
    const yqHtml = evidence.yingQiCandidates.length > 0
      ? evidence.yingQiCandidates.map(y => `<li><strong>${escapeHtml(y.timing)}</strong>（${escapeHtml(y.priority)}）：${escapeHtml(y.basis)}</li>`).join('')
      : '<li class="muted">需先明确用神或动静条件后再定应期窗口</li>';
    const limHtml = evidence.limitations.length > 0
      ? `<p class="muted" style="margin-top:8px;">推演边界：${escapeHtml(evidence.limitations.join('；'))}</p>`
      : '';
    yingQiCard.innerHTML = `
      <h4>应期候选与边界</h4>
      <ul>${yqHtml}</ul>
      ${limHtml}
    `;
  }

  const interpretationText = [
    question ? `【所问】${question}` : '',
    `【四柱】${calendar.year.ganZhi}年 ${calendar.month.ganZhi}月 ${calendar.day.ganZhi}日 ${calendar.hour.ganZhi}时（节气：${calendar.solarTerm}，日空：${calendar.dayKongWang.join('')}）`,
    `【卦象】${benGua.fullName}${zhiGua ? ' 之 ' + zhiGua.fullName : '（静卦）'}（${benGua.palace}宫${benGua.palaceElement}，世${LINE_NAMES[benGua.shiPos - 1]}应${LINE_NAMES[benGua.yingPos - 1]}）`,
    evidence.yongShen.status === 'need_clarification'
      ? `【待明确】${evidence.yongShen.clarificationPrompt}`
      : `【用神】${evidence.yongShen.primary ? `${evidence.yongShen.primary.liuQin}${evidence.yongShen.primary.branch}(${evidence.yongShen.primary.element})` : evidence.yongShen.targetRelative}`,
    `【世应】${evidence.thingVsSelf.summary}`
  ].filter(Boolean).join('\n');

  document.getElementById('interpretation').textContent = interpretationText;
  document.getElementById('advice').textContent = evidence.yingQiCandidates.length > 0
    ? `应期参考：${evidence.yingQiCandidates.map(y => `${y.timing}(${y.basis})`).join('；')}`
    : (evidence.yongShen.clarificationPrompt || benGua.xiangCi);

  document.getElementById('bazi-result').classList.remove('show');
  document.getElementById('bazi-result-hexagram').style.display = 'block';
  document.getElementById('zhouyi-result-section').style.display = 'none';
  document.getElementById('liuyao-result-section').style.display = 'block';
  document.getElementById('result-details').style.display = 'grid';

  window._currentDivinationContext = {
    method: 'liuyao',
    question,
    category: evidence.category,
    castMode,
    castResult,
    chart,
    evidence,
    chartSnapshot: {
      benGua: benGua.fullName,
      zhiGua: zhiGua ? zhiGua.fullName : null,
      shiPos: benGua.shiPos,
      yingPos: benGua.yingPos,
      yaoValues: castResult.yaoValues,
      fourPillars: `${calendar.year.ganZhi} ${calendar.month.ganZhi} ${calendar.day.ganZhi} ${calendar.hour.ganZhi}`,
      dayKongWang: calendar.dayKongWang,
      solarTerm: calendar.solarTerm
    },
    createdAt: new Date().toISOString()
  };

  return {
    method: 'liuyao',
    name: zhiGua ? `${benGua.fullName} 之 ${zhiGua.fullName}` : benGua.fullName,
    meaning: `${benGua.palace}宫 · 世${LINE_NAMES[benGua.shiPos - 1]}应${LINE_NAMES[benGua.yingPos - 1]}`,
    changingLines: patterns.movingPositions,
    interpretation: interpretationText
  };
}
