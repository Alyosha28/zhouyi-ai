import { initTheme, showNotification, showLoading, hideLoading } from './modules/ui.js';
import { initHistoryPanel, saveRecord } from './modules/history.js';
import { renderZhouyiResult, renderLiuyaoResult } from './modules/divination.js';
import { calculateBaZi, analyzeWuxing, analyzeYinyang, renderBaziResults } from './modules/bazi.js';
import { initChat, updateChatWelcome } from './modules/ai-chat.js';

let activeMethod = 'zhouyi';
window._activeMethod = activeMethod;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAll);
} else {
  initAll();
}

function initAll() {
  initTheme();
  initHistoryPanel();
  initChat();
  initMethodSelector();
  initLiuyaoControls();
  initCalcButton();
  initShareButtons();
  initAutoResizeTextarea();
  window.doFortune = doFortune;
}

function toggleFieldGroup(el, visible) {
  if (!el) return;
  el.style.display = visible ? 'block' : 'none';
  el.setAttribute('aria-hidden', visible ? 'false' : 'true');
}

function initMethodSelector() {
  const options = document.querySelectorAll('.method-option');
  const zhouyiFields = document.getElementById('zhouyi-fields');
  const liuyaoFields = document.getElementById('liuyao-fields');
  const baziFields = document.getElementById('bazi-fields');

  options.forEach(opt => {
    opt.addEventListener('click', () => {
      options.forEach(o => {
        o.classList.remove('active');
        o.setAttribute('aria-checked', 'false');
      });
      opt.classList.add('active');
      opt.setAttribute('aria-checked', 'true');
      activeMethod = opt.dataset.method;
      window._activeMethod = activeMethod;

      toggleFieldGroup(zhouyiFields, activeMethod === 'zhouyi');
      toggleFieldGroup(liuyaoFields, activeMethod === 'liuyao');
      toggleFieldGroup(baziFields, activeMethod === 'bazi');
    });

    opt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        opt.click();
      }
    });
  });
}

function formatLocalDateTimeInput(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function initLiuyaoControls() {
  const castModeSelect = document.getElementById('liuyao-cast-mode');
  const manualLines = document.getElementById('liuyao-manual-lines');
  const datetimeInput = document.getElementById('liuyao-datetime');
  const nowBtn = document.getElementById('liuyao-now-btn');

  if (castModeSelect && manualLines) {
    const syncManualVisibility = () => {
      toggleFieldGroup(manualLines, castModeSelect.value === 'manual');
    };
    castModeSelect.addEventListener('change', syncManualVisibility);
    syncManualVisibility();
  }

  if (datetimeInput && !datetimeInput.value) {
    datetimeInput.value = formatLocalDateTimeInput(new Date());
  }

  if (nowBtn && datetimeInput) {
    nowBtn.addEventListener('click', () => {
      datetimeInput.value = formatLocalDateTimeInput(new Date());
    });
  }
}

function initCalcButton() {
  const btn = document.getElementById('calc-btn');
  if (btn) btn.addEventListener('click', doFortune);
}

function buildClipboardExportText() {
  const ctx = window._currentDivinationContext;
  const name = document.getElementById('hexagram-name')?.textContent || '';
  const interp = document.getElementById('interpretation')?.textContent || '';
  const advice = document.getElementById('advice')?.textContent || '';

  if (ctx?.method === 'liuyao' && ctx.chart) {
    const { benGua, zhiGua, calendar, lines } = ctx.chart;
    const lineNames = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
    const tableLines = [];
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i];
      const mark = l.isShi ? '[世]' : l.isYing ? '[应]' : '    ';
      const chg = l.changed ? ` -> ${l.changed.liuQin}${l.changed.stem}${l.changed.branch}${l.changed.element}(${l.changed.relationToOriginal})` : '';
      tableLines.push(`${lineNames[i]} ${l.liuShen} ${l.liuQin} ${l.stem}${l.branch}${l.element} ${mark} ${l.wangShuai.strengthTier}${chg}`);
    }
    return [
      `【六爻排盘结果】`,
      ctx.question ? `占问：${ctx.question}` : '',
      `四柱：${calendar.year.ganZhi}年 ${calendar.month.ganZhi}月 ${calendar.day.ganZhi}日 ${calendar.hour.ganZhi}时（节气：${calendar.solarTerm}，日空：${calendar.dayKongWang.join('')}）`,
      `卦象：${benGua.fullName}${zhiGua ? ' 之 ' + zhiGua.fullName : '（静卦）'}`,
      tableLines.join('\n'),
      advice ? `\n提示：${advice}` : '',
      `\n—— 来自 周易算命`
    ].filter(Boolean).join('\n');
  }

  if (ctx?.method === 'zhouyi' && ctx.analysis) {
    const a = ctx.analysis;
    return [
      `【周易64卦推演】`,
      ctx.question ? `占问：${ctx.question}` : '',
      `本卦：${a.benGua.fullName} | 之卦：${a.zhiGua.fullName} | 互卦：${a.huGua.fullName} | 错卦：${a.cuoGua.fullName} | 综卦：${a.zongGua.fullName}`,
      `考变占：${a.zhuXiFocus.ruleName}`,
      `主读：${a.zhuXiFocus.primaryTexts.join('；')}`,
      `\n—— 来自 周易算命`
    ].filter(Boolean).join('\n');
  }

  return `【周易算命结果】\n\n卦象：${name}\n\n解读：${interp}\n\n建议：${advice}\n\n—— 来自 周易算命`;
}

function initShareButtons() {
  const textBtn = document.getElementById('share-text-btn');
  const imageBtn = document.getElementById('share-image-btn');

  if (textBtn) {
    textBtn.addEventListener('click', () => {
      const text = buildClipboardExportText();
      navigator.clipboard.writeText(text).then(() => {
        showNotification('结果已复制到剪贴板', 'success');
      }).catch(() => {
        showNotification('复制失败，请手动复制', 'error');
      });
    });
  }

  if (imageBtn) {
    imageBtn.addEventListener('click', () => {
      showNotification('图片分享功能开发中，请先使用文本分享', 'warning');
    });
  }
}

function initAutoResizeTextarea() {
  const textarea = document.getElementById('chat-input');
  if (!textarea) return;
  textarea.addEventListener('input', () => {
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
  });
}

function doFortune() {
  const question = document.getElementById('question').value.trim();
  const apiKey = document.getElementById('api-key').value.trim();
  const result = document.getElementById('result');

  result.classList.remove('show');
  document.getElementById('ai-chat-section').style.display = 'none';
  document.getElementById('share-actions').style.display = 'none';

  if (activeMethod === 'bazi') {
    const birthdate = document.getElementById('birthdate').value;
    const birthhour = parseInt(document.getElementById('birthhour').value, 10);

    if (!birthdate) {
      showNotification('请选择出生日期', 'warning');
      document.getElementById('birthdate').focus();
      return;
    }

    const [year, month, day] = birthdate.split('-').map(Number);
    const today = new Date();
    const birthDate = new Date(year, month - 1, day);

    if (birthDate > today) {
      showNotification('出生日期不能是未来日期', 'warning');
      return;
    }

    if (year < 1900) {
      showNotification('请选择1900年之后的日期', 'warning');
      return;
    }

    showLoading('八字排盘中...');

    try {
      const baZi = calculateBaZi(year, month, day, birthhour);
      const wuxing = analyzeWuxing(baZi);
      const yinyang = analyzeYinyang(baZi);
      document.getElementById('zhouyi-result-section').style.display = 'none';
      document.getElementById('liuyao-result-section').style.display = 'none';
      renderBaziResults(baZi, wuxing, yinyang);

      window._currentDivinationContext = {
        method: 'bazi',
        question,
        baZi,
        wuxing,
        yinyang,
        gender: document.getElementById('gender')?.value || 'male',
        birthdate,
        birthhour,
        createdAt: new Date().toISOString()
      };

      saveRecord({
        method: 'bazi',
        summary: `日主${baZi.day.stem}${baZi.day.branch}，${wuxing.strongest}旺${wuxing.weakest}弱`
      });

      document.getElementById('share-actions').style.display = 'flex';
      updateChatWelcome('bazi', question);
      if (apiKey) {
        document.getElementById('ai-chat-section').style.display = 'block';
      }
    } catch (error) {
      showNotification(error.message, 'error');
    } finally {
      hideLoading();
    }
    return;
  }

  showLoading('起卦中...');

  setTimeout(() => {
    try {
      let record;
      if (activeMethod === 'zhouyi') {
        record = renderZhouyiResult();
      } else {
        record = renderLiuyaoResult();
      }

      document.getElementById('timestamp').textContent = new Date().toLocaleString('zh-CN');
      document.getElementById('confidence').textContent = activeMethod === 'liuyao' ? '专业排盘' : '经典推演';
      result.classList.add('show');

      saveRecord({
        method: activeMethod,
        summary: record.name + ' - ' + (record.meaning || '')
      });

      document.getElementById('share-actions').style.display = 'flex';
      updateChatWelcome(activeMethod, question);
      if (apiKey) {
        document.getElementById('ai-chat-section').style.display = 'block';
      }
    } catch (error) {
      showNotification('占卜过程出错：' + error.message, 'error');
    } finally {
      hideLoading();
    }
  }, 400);
}
