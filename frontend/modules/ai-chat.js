import { showNotification, formatMarkdown, escapeHtml } from './ui.js';
import {
  buildLiuyaoPrompt,
  buildZhouyiPrompt,
  auditLiuyaoReport,
  buildAuditCorrectionPrompt
} from '../dist/zhouyi-engine.js';

const API_BASE = 'https://api.deepseek.com/v1';
const API_TIMEOUT = 45000;

let currentApiKey = '';
let isChatting = false;

export function initChat() {
  const apiKeyInput = document.getElementById('api-key');
  if (apiKeyInput) {
    currentApiKey = apiKeyInput.value.trim();
    apiKeyInput.addEventListener('input', () => {
      currentApiKey = apiKeyInput.value.trim();
    });
  }

  const sendBtn = document.getElementById('chat-send-btn');
  const chatInput = document.getElementById('chat-input');

  if (sendBtn) sendBtn.addEventListener('click', sendChatMessage);
  if (chatInput) {
    chatInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
      }
    });
  }

  const deepAnalysisBtn = document.getElementById('ai-deep-analysis-btn');
  if (deepAnalysisBtn) {
    deepAnalysisBtn.addEventListener('click', askAIDeepAnalysis);
  }
}

export function updateChatWelcome(activeMethod, question) {
  const messages = document.getElementById('chat-messages');
  const badge = document.getElementById('chat-audit-badge');
  if (badge) {
    badge.style.display = 'none';
    badge.textContent = '';
    badge.className = 'audit-badge';
  }

  const methodNames = {
    zhouyi: '周易64卦',
    liuyao: '六爻占卜',
    bazi: '八字测算'
  };

  let text = `您好！我是您的AI命理师。您刚刚通过「${methodNames[activeMethod] || '占卜'}」`;
  if (question) text += `咨询了「${question}」的问题`;
  text += '。当前卦盘已锁定，后续追问均基于此同一原盘解析，不会重起新卦。';

  if (messages) {
    messages.innerHTML = `
      <div class="chat-message ai">
        <div class="chat-avatar" aria-hidden="true">易</div>
        <div class="chat-bubble" id="chat-welcome">${escapeHtml(text)}</div>
      </div>
    `;
  }
}

function updateAuditBadge(status, text) {
  const badge = document.getElementById('chat-audit-badge');
  if (!badge) return;
  badge.style.display = 'inline-flex';
  badge.className = `audit-badge ${status}`;
  badge.textContent = text;
}

export async function sendChatMessage() {
  const input = document.getElementById('chat-input');
  const btn = document.getElementById('chat-send-btn');
  const userMessage = input.value.trim();

  if (!userMessage) {
    showNotification('请输入您的问题', 'warning');
    return;
  }
  if (!currentApiKey) {
    showNotification('请先输入 DeepSeek API Key', 'warning');
    return;
  }
  if (isChatting) return;

  isChatting = true;
  btn.disabled = true;
  input.value = '';
  input.style.height = 'auto';

  appendChatMessage('user', userMessage);
  const typingId = appendTypingIndicator();

  try {
    const ctx = window._currentDivinationContext;
    const { messages, mode } = buildMessagesForContext(ctx, userMessage);
    let response = await callDeepSeekMessages(messages);
    let auditNote = '';

    if (mode === 'liuyao' && ctx?.evidence) {
      let audit = auditLiuyaoReport(response, ctx.evidence);
      if (!audit.passed) {
        updateAuditBadge('corrected', `↻ 检出 ${audit.violations.length} 项事实偏差，自动修正中...`);
        const correctionPrompt = buildAuditCorrectionPrompt(audit.violations);
        const retryMessages = [
          ...messages,
          { role: 'assistant', content: response },
          { role: 'user', content: correctionPrompt }
        ];
        response = await callDeepSeekMessages(retryMessages);
        audit = auditLiuyaoReport(response, ctx.evidence);
        if (audit.passed) {
          updateAuditBadge('corrected', '✓ 自动纠偏后事实校验通过');
          auditNote = '事实校验：初稿检出排盘事实偏差，已自动修正并通过校验。';
        } else {
          updateAuditBadge('warning', `⚠ 仍有 ${audit.violations.length} 项事实提示`);
          auditNote = `事实校验提示：${audit.violations.map(v => v.message).join('；')}`;
        }
      } else {
        updateAuditBadge('passed', '✓ 事实校验通过');
        auditNote = '事实校验：卦名、世应、六冲六合与动变方向校验通过。';
      }
    }

    if (ctx) {
      ctx.hasInitialInterpretation = true;
      ctx.lastAiSummary = response.slice(0, 600);
    }

    removeTypingIndicator(typingId);
    appendChatMessage('ai', response, auditNote);
  } catch (error) {
    removeTypingIndicator(typingId);
    appendChatMessage('ai', `抱歉，AI 解读服务暂时不可用。错误信息：${error.message}`);
    showNotification(error.message, 'error');
  } finally {
    isChatting = false;
    btn.disabled = false;
    input.focus();
  }
}

export function askAIDeepAnalysis() {
  const activeMethod = window._activeMethod || 'zhouyi';
  const question = (document.getElementById('question')?.value || '').trim();
  const deepAnalysisQuestion = activeMethod === 'bazi'
    ? '请详细分析这个八字命盘，包括：1. 日主强弱分析 2. 格局判断 3. 喜用神分析 4. 大运流年建议 5. 事业财运感情健康建议'
    : `请依锁定原盘详细解读此${activeMethod === 'zhouyi' ? '周易卦象' : '六爻卦象'}（针对「${question || '当前所占'}」给出完整分析与行动建议）。`;

  const chatSection = document.getElementById('ai-chat-section');
  if (chatSection) chatSection.style.display = 'block';
  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.value = deepAnalysisQuestion;
    chatInput.focus();
  }
  showNotification('已为您准备好深度分析问题，点击发送即可', 'success');
}

function appendChatMessage(role, content, auditNote = '') {
  const messages = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.className = `chat-message ${role}`;
  const noteHtml = auditNote ? `<div class="msg-audit-note">${escapeHtml(auditNote)}</div>` : '';
  div.innerHTML = `
    <div class="chat-avatar" aria-hidden="true">${role === 'ai' ? '易' : '我'}</div>
    <div class="chat-bubble">${formatMarkdown(content)}${noteHtml}</div>
  `;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function appendTypingIndicator() {
  const messages = document.getElementById('chat-messages');
  const id = 'typing-' + Date.now();
  const div = document.createElement('div');
  div.id = id;
  div.className = 'chat-message ai';
  div.innerHTML = `
    <div class="chat-avatar" aria-hidden="true">易</div>
    <div class="chat-bubble">
      <div class="typing-indicator"><span></span><span></span><span></span></div>
    </div>
  `;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
  return id;
}

function removeTypingIndicator(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function buildMessagesForContext(ctx, userQuestion) {
  if (ctx?.method === 'liuyao' && ctx.evidence) {
    const isFollowUp = Boolean(ctx.hasInitialInterpretation);
    const prompt = buildLiuyaoPrompt(
      ctx.evidence,
      isFollowUp
        ? { followUpQuestion: userQuestion, previousSummary: ctx.lastAiSummary || '' }
        : { followUpQuestion: userQuestion !== ctx.question ? userQuestion : undefined }
    );
    return {
      mode: 'liuyao',
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user }
      ]
    };
  }

  if (ctx?.method === 'zhouyi' && ctx.analysis) {
    const effectiveQuestion = ctx.question || userQuestion;
    const prompt = buildZhouyiPrompt(ctx.analysis, effectiveQuestion);
    const userContent = ctx.hasInitialInterpretation
      ? `${prompt.user}\n\n【前序解读摘要（已锁定原卦）】\n${ctx.lastAiSummary || ''}\n\n【用户追问（请基于同一原卦回答）】\n${userQuestion}`
      : `${prompt.user}\n\n【补充提问】\n${userQuestion}`;
    return {
      mode: 'zhouyi',
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: userContent }
      ]
    };
  }

  if (ctx?.method === 'bazi' && ctx.baZi) {
    const { baZi, wuxing, yinyang, gender, birthdate, birthhour } = ctx;
    const baziContext = [
      `四柱：${baZi.year.stem}${baZi.year.branch}年 ${baZi.month.stem}${baZi.month.branch}月 ${baZi.day.stem}${baZi.day.branch}日 ${baZi.hour.stem}${baZi.hour.branch}时`,
      `性别：${gender === 'male' ? '男' : '女'} | 出生日期：${birthdate || '-'} ${birthhour ?? ''}时`,
      wuxing?.summary || '',
      yinyang?.summary || '',
      ctx.question ? `初始问题：${ctx.question}` : '',
      ctx.hasInitialInterpretation && ctx.lastAiSummary ? `前序分析摘要：${ctx.lastAiSummary}` : ''
    ].filter(Boolean).join('\n');

    return {
      mode: 'bazi',
      messages: [
        {
          role: 'system',
          content: '你是一位精通《渊海子平》《三命通会》的专业八字命理师。请严格基于传入的四柱干支与五行阴阳分析进行深入解答，不得篡改四柱，保持客观理性，用中文回答。'
        },
        {
          role: 'user',
          content: `${baziContext}\n\n用户提问：${userQuestion}`
        }
      ]
    };
  }

  return {
    mode: 'general',
    messages: [
      {
        role: 'system',
        content: '你是一位精通周易、六爻、八字的传统命理顾问。请用中文专业、理性地回答用户问题。'
      },
      {
        role: 'user',
        content: userQuestion
      }
    ]
  };
}

async function callDeepSeekMessages(messages) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT);

  try {
    const response = await fetch(`${API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${currentApiKey}`,
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages,
        temperature: 0.5,
        max_tokens: 2500
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      if (response.status === 401) throw new Error('API Key 无效，请检查您的 DeepSeek API Key');
      if (response.status === 429) throw new Error('请求过于频繁，请稍后再试');
      if (response.status >= 500) throw new Error('DeepSeek 服务器暂时不可用，请稍后再试');
      throw new Error(`API 请求失败：${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      throw new Error('API 返回数据格式异常');
    }

    return data.choices[0].message.content;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') throw new Error('请求超时，请检查网络连接后重试');
    if (error.message.includes('fetch') || error.message.includes('network')) {
      throw new Error('网络连接失败，请检查网络后重试');
    }
    throw error;
  }
}
