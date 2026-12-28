if (!window.React || !window.ReactDOM) {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = '<div style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:28px;background:#C8B888;color:#2A1810;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;text-align:center;"><div style="max-width:320px;border-radius:24px;background:#F2E8D0;padding:28px 22px;box-shadow:0 12px 32px rgba(60,28,8,.16);"><strong style="display:block;font-size:20px;margin-bottom:10px;">六爻页面加载失败</strong><p style="font-size:15px;line-height:1.7;color:#6A4020;">当前网络没有成功加载页面组件，请刷新重试，或从阅天AI首页重新进入六爻占卜。</p><button type="button" onclick="location.reload()" style="margin-top:18px;border:0;border-radius:999px;background:#5C1008;color:#fff;padding:11px 22px;font-size:15px;font-weight:700;">刷新页面</button></div></div>';
  }
  throw new Error('React runtime failed to load');
}

const {
  useState,
  useEffect,
  useRef,
  useCallback
} = React;

/* ─── Color Tokens ─── */
const C = {
  bg: '#C8B888',
  // rich warm parchment
  surface: '#F2E8D0',
  // deep cream
  primary: '#5C1008',
  // deep burgundy
  primaryDark: '#3E0A05',
  primarySoft: 'rgba(92,16,8,0.10)',
  gold: '#946208',
  // antique gold
  goldDeep: '#724C06',
  goldBg: '#E6D4A8',
  goldBorder: '#C8B46E',
  text: '#1C0A06',
  text2: '#6A4020',
  text3: '#A07840',
  border: 'rgba(100,58,16,0.11)',
  shadow: '0 2px 14px rgba(60,28,8,0.13)'
};
const TOSS_COOLDOWN_MS = 160;
const MOTION_REARM_STILL_MS = 440;
const LIUYAO_DAILY_LIMIT = 3;
const LIUYAO_QUESTION_MAX_LENGTH = 120;
const LIUYAO_CLIENT_ID_KEY = 'ziwei_client_id';
const LIUYAO_STATE_KEY = 'wentian-liuyao-v2-state-v1';
function makeUuid() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : r & 0x3 | 0x8).toString(16);
  });
}
function getClientId() {
  try {
    let id = localStorage.getItem(LIUYAO_CLIENT_ID_KEY);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || '')) {
      id = makeUuid();
      localStorage.setItem(LIUYAO_CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return 'global';
  }
}
function normalizeQuestion(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, LIUYAO_QUESTION_MAX_LENGTH);
}
function normalizeQuota(raw) {
  if (raw?.testingUnlimited) {
    const limit = Math.max(1, Number(raw?.limit || raw?.dailyLimit || 999));
    const used = Math.max(0, Number(raw?.used ?? raw?.dailyUsed ?? 0));
    return {
      limit,
      used,
      remaining: limit,
      dailyLimit: limit,
      dailyUsed: used,
      dailyRemaining: limit,
      date: String(raw?.date || ''),
      exhausted: false,
      testingUnlimited: true,
      syncPending: Boolean(raw?.syncPending),
      syncError: Boolean(raw?.syncError),
      unlimitedUntil: raw?.unlimitedUntil || '',
      checkedAt: Number(raw?.checkedAt) || Date.now()
    };
  }
  const limit = Math.max(1, Number(raw?.limit || raw?.dailyLimit || LIUYAO_DAILY_LIMIT));
  const used = Math.max(0, Number(raw?.used ?? raw?.dailyUsed ?? 0));
  const remaining = Math.max(0, Number(raw?.remaining ?? raw?.dailyRemaining ?? limit - used));
  return {
    limit,
    used,
    remaining,
    date: String(raw?.date || ''),
    exhausted: remaining <= 0,
    syncPending: Boolean(raw?.syncPending),
    syncError: Boolean(raw?.syncError),
    checkedAt: Number(raw?.checkedAt) || Date.now()
  };
}
function formatQuotaTagText(raw) {
  const quota = normalizeQuota(raw);
  const isEn = new URLSearchParams(window.location.search).get('lang') === 'en' || localStorage.getItem('wentian-app-language-v1') === 'en';
  if (quota.syncPending) return isEn ? 'Checking uses…' : '次数同步中…';
  if (quota.syncError) return isEn ? 'Could not check uses' : '次数同步失败';
  if (quota.testingUnlimited) return isEn ? 'Test unlimited' : '测试不限';
  if (quota.remaining <= 0) return isEn ? 'No uses left today' : '今日已用完';
  return isEn ? `${quota.remaining} left today` : `今日还余${quota.remaining}次`;
}
function formatQuotaDetailText(raw) {
  const quota = normalizeQuota(raw);
  const isEn = new URLSearchParams(window.location.search).get('lang') === 'en' || localStorage.getItem('wentian-app-language-v1') === 'en';
  if (quota.syncPending) return isEn ? 'Checking today’s uses before you submit.' : '正在核对今日次数，完成后即可提交。';
  if (quota.syncError) return isEn ? 'Could not check your uses. Retry below; your question is kept.' : '暂时无法核对次数，请点下方重试，已写的问题会保留。';
  if (quota.testingUnlimited) return formatQuotaTagText(quota);
  return isEn ? 'Resets at midnight Beijing time.' : '次数按北京时间零点重置。';
}
function mergeQuota(currentRaw, nextRaw) {
  const next = normalizeQuota(nextRaw);
  if (next.testingUnlimited) return next;
  if (!currentRaw) return next;
  const current = normalizeQuota(currentRaw);
  const sameDate = current.date && next.date && current.date === next.date || !current.date && !next.date;
  return sameDate && next.used < current.used ? current : next;
}
function loadStoredQuota() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LIUYAO_STATE_KEY) || 'null');
    return parsed?.quota ? normalizeQuota(parsed.quota) : normalizeQuota();
  } catch {
    return normalizeQuota();
  }
}
function saveStoredQuota(quota) {
  try {
    localStorage.setItem(LIUYAO_STATE_KEY, JSON.stringify({
      quota: normalizeQuota(quota),
      updatedAt: Date.now()
    }));
  } catch {}
}
function parseGateJson(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fenced ? fenced[1] : raw;
  const start = source.indexOf('{');
  const end = source.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(source.slice(start, end + 1));
  } catch {
    return null;
  }
}
function localQuestionGate(question) {
  const normalizedQuestion = normalizeQuestion(question);
  const compact = normalizedQuestion.replace(/[\s，。！？、,.!?'"“”‘’（）()[\]]+/g, '');
  const fail = (reason, suggestion, retryable = true) => ({
    allowed: false,
    normalizedQuestion,
    reason,
    suggestion,
    retryable,
    labels: ['一事一卦']
  });
  if (!normalizedQuestion) return fail('请先写清楚要问的一件事。', '一句话只问一件具体事情，再起卦。');
  if (compact.length < 4) return fail('问题还不够具体，暂不起卦。', '请写清对象、事件和想看的结果。');
  const hasReadableText = /[\u4e00-\u9fffA-Za-z]/.test(compact);
  const onlyNumbersOrSymbols = !hasReadableText || /^[0-9０-９\-_.:：/\\]+$/.test(compact);
  if (onlyNumbersOrSymbols) {
    return fail('占问内容无效，暂不起卦。', '请用一句完整的话写清楚要问的事，例如：这次面试能通过吗？');
  }
  if (/^(随便|随机|娱乐|玩玩|试试|测试|乱点|看看|测一下|试一试|test|demo|random)$/i.test(compact)) {
    return fail('这个问题太随意，暂不起卦。', '请写清具体对象和想看的结果。');
  }
  const looksLikeCasualChat = /(宝宝|宝贝|亲爱的|老公|老婆|在吗|忙吗|吃了吗|睡了吗|下课了吗|上课了吗|到家了吗|回来了吗|想我吗|爱我吗|有没有空|你是不是|是不是你|是不是在|哈哈|呵呵|嘻嘻|早安|晚安)/i.test(normalizedQuestion);
  const hasDivinationMatter = /(项目|合作|客户|合同|订单|面试|考试|offer|录取|工作|离职|跳槽|创业|开店|上线|发布|推进|签约|回款|到账|投资|财运|感情|婚姻|复合|分手|怀孕|健康|手术|治疗|搬家|买房|卖房|租房|官司|家宅|父母|孩子|伴侣|对象|关系)/i.test(normalizedQuestion);
  if (looksLikeCasualChat && !hasDivinationMatter) {
    return fail('这句话更像日常聊天，不属于正式占问。', '请改成一件需要判断结果的事情，例如：这段关系这个月还能不能推进？');
  }
  const hasQuestionCue = /[？?]|吗|呢|能不能|能否|是否|可否|会不会|要不要|该不该|适不适合|成不成|有没有|如何|怎样|怎么样|结果|通过|合格|及格|过线|过关|考过|考上|拿证|拿到|录取|顺利|成交|签约|复合|结婚|分手|离职|跳槽|搬家|买|卖|租|开店|上线|发布|推进|合作|投资|到账|怀孕|好转/.test(normalizedQuestion);
  if (!hasQuestionCue) {
    return fail('占问还没有明确结果，暂不起卦。', '请写成一句明确的问题，例如：这次面试能通过吗？');
  }
  // Related questions about one event may contain several question marks.
  // Let the server review meaning instead of rejecting punctuation here.
  return {
    allowed: true,
    normalizedQuestion,
    reason: '审题通过，可以起卦。',
    suggestion: '',
    retryable: true,
    labels: ['一事一卦']
  };
}
function getApiBase() {
  return String(window.SITE_CONFIG?.aiBackendBase || 'https://api.yuetianai.com').replace(/\/+$/, '');
}
function getWentianAuthToken() {
  try {
    const session = JSON.parse(localStorage.getItem('wentian-app-auth-session-v1') || 'null');
    return session?.access_token || '';
  } catch {
    return '';
  }
}
async function postJson(path, payload, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('request timeout', 'TimeoutError')), timeoutMs);
  const authToken = getWentianAuthToken();
  const headers = {
    'Content-Type': 'application/json'
  };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  try {
    const res = await fetch(`${getApiBase()}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const contentType = String(res.headers.get('content-type') || '');
    const data = contentType.includes('application/json') ? await res.json() : {
      error: await res.text()
    };
    if (!res.ok || data.error) throw new Error(data.error || `request failed ${res.status}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}
const liuyaoFeatureEventTimes = new Map();
function trackLiuyaoFeatureEvent(action, resultSummary = '', metadata = {}, dedupeKey = '') {
  if (!getWentianAuthToken()) return;
  const key = dedupeKey || `${action}:${resultSummary}`;
  const now = Date.now();
  if (now - (liuyaoFeatureEventTimes.get(key) || 0) < 30000) return;
  liuyaoFeatureEventTimes.set(key, now);
  postJson('/api/analytics/feature-event', {
    feature: 'liuyao',
    action,
    route: '/pages/liuyao-v2.html',
    resultSummary,
    metadata: { ...metadata, source: 'liuyao-v2' }
  }, 6000).catch(() => {});
}
function syncLiuyaoAcquisitionAttribution() {
  const token = getWentianAuthToken();
  const context = window.yuetianGetAnalyticsContext?.();
  if (!token || !context) return;
  postJson('/api/analytics/attribution', context, 6000).catch(() => {});
}
async function loadInitialQuota() {
  // Only retry a read. A question submission can consume a use.
  try { return await refreshRemoteQuota(null, 5500); }
  catch (_) { return refreshRemoteQuota(null, 8500); }
}
async function refreshRemoteQuota(currentQuota, timeout = 10000) {
  const clientId = getClientId();
  const data = await postJson('/api/ai/liuyao-question', {
    action: 'quota',
    clientId,
    divinationContext: {
      type: 'liuyao_quota',
      clientId
    }
  }, timeout);
  if (data?.ok === false || !data?.quota) throw new Error('Quota temporarily unavailable');
  return data?.quota ? mergeQuota(currentQuota, data.quota) : normalizeQuota(currentQuota);
}
async function reviewQuestion(question, currentQuota) {
  const local = localQuestionGate(question);
  if (String(window.SITE_CONFIG?.liuyaoQuestionGateMode || 'remote').toLowerCase() === 'local') {
    return {
      ...local,
      quota: normalizeQuota(currentQuota)
    };
  }
  if (!local.allowed) return {
    ...local,
    quota: normalizeQuota(currentQuota)
  };
  const clientId = getClientId();
  try {
    const data = await postJson('/api/ai/liuyao-question', {
      question,
      clientId,
      chatMode: 'liuyao_question_gate',
      divinationContext: {
        type: 'liuyao_question_gate',
        question,
        clientId,
        recordId: makeUuid()
      }
    }, 35000);
    const gate = typeof data?.allowed === 'boolean' ? data : parseGateJson(data?.reply);
    if (!gate || typeof gate.allowed !== 'boolean' || data?.ok === false) {
      throw new Error('Question review unavailable');
    }
    return {
      ...gate,
      quota: data?.quota || gate.quota || currentQuota
    };
  } catch {
    // A lost response may still have consumed a server-side use. Reconcile it;
    // never turn a timeout into a successful, unmetered divination.
    const quota = await refreshRemoteQuota(currentQuota).catch(() => normalizeQuota(currentQuota));
    return {
      allowed: false,
      normalizedQuestion: question,
      reason: quota.remaining <= 0 ? '今日六爻占卜已满 3 次，明天再起卦。' : '暂未确认审题结果，先不起卦。',
      suggestion: quota.remaining <= 0 ? '' : '问题已保留，请稍后刷新次数再试。',
      retryable: quota.remaining > 0,
      quota
    };
  }
}
const LIUYAO_TYPE_TEXT = {
  6: '老阴',
  7: '少阳',
  8: '少阴',
  9: '老阳'
};
function buildLiuyaoReadingPayload({
  question,
  vals,
  results
}) {
  const hex = getHexInfo(vals);
  const dynamic = getDynamic(vals);
  const changedHex = dynamic.length > 0 ? getChangedHex(vals) : null;
  const lines = vals.map((value, index) => {
    const type = YAO_TYPES[value] || {};
    const source = results?.[index] || {};
    return {
      index: index + 1,
      label: YAO_LABELS[index],
      value,
      type: LIUYAO_TYPE_TEXT[value] || type.name || String(value),
      yinYang: type.isYin ? '阴' : '阳',
      moving: value === 6 || value === 9,
      coins: source.coins || null
    };
  });
  const dynamicLines = dynamic.map(index => lines[index]).filter(Boolean);
  return {
    moduleKey: 'liuyao_reading',
    chartData: {
      type: 'liuyao',
      source: 'liuyao-v2',
      question,
      method: results?.some(item => !item.manual && Array.isArray(item?.coins)) ? 'online_coin' : 'manual',
      hex: {
        number: hex.number,
        name: hex.name,
        fullName: hex.fullName,
        upper: {
          index: hex.upper,
          name: TRIGRAM_NAMES[hex.upper],
          nature: TRIGRAM_NATURE[hex.upper]
        },
        lower: {
          index: hex.lower,
          name: TRIGRAM_NAMES[hex.lower],
          nature: TRIGRAM_NATURE[hex.lower]
        }
      },
      changedHex: changedHex ? {
        number: changedHex.number,
        name: changedHex.name,
        fullName: changedHex.fullName,
        upper: {
          index: changedHex.upper,
          name: TRIGRAM_NAMES[changedHex.upper],
          nature: TRIGRAM_NATURE[changedHex.upper]
        },
        lower: {
          index: changedHex.lower,
          name: TRIGRAM_NAMES[changedHex.lower],
          nature: TRIGRAM_NATURE[changedHex.lower]
        }
      } : null,
      upper: `${TRIGRAM_NAMES[hex.upper]}(${TRIGRAM_NATURE[hex.upper]})`,
      lower: `${TRIGRAM_NAMES[hex.lower]}(${TRIGRAM_NATURE[hex.lower]})`,
      lines,
      dynamicLines,
      generatedAt: new Date().toISOString()
    },
    extraParams: {
      source: 'liuyao-v2',
      liuyao: {
        question,
        lines,
        dynamicLines
      }
    }
  };
}
function flattenReadingResponse(data, fallback) {
  const card = data?.card;
  if (card?.sections?.length) {
    const sections = card.sections.map(item => `${item.title ? `【${item.title}】\n` : ''}${item.content || ''}`.trim()).filter(Boolean);
    if (card.risk) sections.push(`【提醒】\n${card.risk}`);
    return sections.join('\n\n') || fallback;
  }
  return String(data?.finalAnswer || data?.rawResponse || data?.reply || fallback || '').trim();
}
async function fetchLiuyaoReading({
  question,
  vals,
  results
}) {
  const payload = buildLiuyaoReadingPayload({
    question,
    vals,
    results
  });
  return postJson('/api/ai/run', payload, 60000);
}
const YAO_TYPE_INFO = {
  9: {
    name: '老阳',
    dynamic: true,
    mark: '○',
    isYin: false
  },
  8: {
    name: '少阴',
    dynamic: false,
    mark: '',
    isYin: true
  },
  7: {
    name: '少阳',
    dynamic: false,
    mark: '',
    isYin: false
  },
  6: {
    name: '老阴',
    dynamic: true,
    mark: '×',
    isYin: true
  }
};

/* ─── Header ─── */
function Header({
  title,
  onBack,
  rightLabel,
  onRight,
  quota
}) {
  const quotaText = formatQuotaTagText(quota && typeof quota === 'object' ? quota : {
    limit: LIUYAO_DAILY_LIMIT,
    used: Number(quota || 0)
  });
  return /*#__PURE__*/React.createElement("header", {
    style: {
      position: 'sticky',
      top: 0,
      zIndex: 30,
      flexShrink: 0,
      height: 68,
      display: 'grid',
      gridTemplateColumns: '112px 1fr 84px',
      alignItems: 'center',
      padding: '12px 18px 10px',
      borderBottom: '1px solid rgba(194,149,60,.24)',
      background: 'linear-gradient(180deg,#fffdf8 0%,#fbf3e5 100%)',
      boxShadow: '0 8px 18px rgba(126,88,42,.08)'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onBack,
    "aria-label": "\u8FD4\u56DE\u9605\u5929\u9996\u9875",
    style: {
      width: 92,
      height: 38,
      border: '1px solid rgba(194,149,60,.28)',
      borderRadius: 19,
      background: 'linear-gradient(180deg,#fffdf7 0%,#fbf1df 100%)',
      boxShadow: '0 8px 18px rgba(126,88,42,.12), inset 0 1px 0 rgba(255,255,255,.8)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      color: '#96533d',
      fontSize: 14,
      fontWeight: 700,
      cursor: 'pointer',
      padding: 0
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 20 20",
    fill: "none"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M12.5 4.5L7 10l5.5 5.5",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  })), "\u8FD4\u56DE"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 22,
      fontWeight: 900,
      letterSpacing: 0,
      color: '#25221f',
      fontFamily: "'Noto Serif SC','Songti SC',serif",
      whiteSpace: 'nowrap'
    }
  }, title), quota !== undefined && /*#__PURE__*/React.createElement("span", {
    style: {
      height: 22,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 10,
      color: '#9a681c',
      padding: '0 8px',
      background: '#fff5e6',
      borderRadius: 999,
      fontWeight: 900,
      border: '1px solid rgba(210,166,90,.38)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,.72)',
      whiteSpace: 'nowrap'
    }
  }, quotaText)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'flex-end'
    }
  }, rightLabel && /*#__PURE__*/React.createElement("button", {
    onClick: onRight,
    style: {
      minWidth: 58,
      height: 32,
      border: '1px solid rgba(194,149,60,.24)',
      borderRadius: 16,
      background: 'rgba(255,253,248,.78)',
      color: '#9a681c',
      fontSize: 13,
      fontWeight: 800,
      cursor: 'pointer',
      padding: '0 12px'
    }
  }, rightLabel)));
}

/* ─── Tab Bar ─── */
function BottomNavIcon({
  kind,
  active
}) {
  const line = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    vectorEffect: 'non-scaling-stroke'
  };
  const dot = {
    fill: 'currentColor',
    stroke: 'none'
  };
  return /*#__PURE__*/React.createElement("svg", {
    width: "34",
    height: "34",
    viewBox: "0 0 40 40",
    fill: "none",
    "aria-hidden": "true",
    focusable: "false",
    style: {
      display: 'block',
      filter: active ? 'drop-shadow(0 7px 10px rgba(163,49,41,.16))' : 'none'
    }
  }, active && /*#__PURE__*/React.createElement("circle", {
    cx: "20",
    cy: "20",
    r: "16",
    fill: "#fff2d9",
    stroke: "#d19b43",
    strokeWidth: "1.2"
  }), kind === 'archive' ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M13 9.5h15.5l2 2V31H13c-2 0-3.5-1.4-3.5-3.5V13c0-2.1 1.4-3.5 3.5-3.5Z",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M28.5 9.5v6H31",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M14.5 17.5h9M14.5 22.5h11M14.5 27.5h7",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M10 13.2c2.8 1.4 5.6 1.4 8.4 0",
    ...line
  })) : kind === 'ai' ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("circle", {
    cx: "20",
    cy: "20",
    r: "10.5",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M20 7.5c6.5 3.2 7.1 8.7.9 12.4-6.2 3.8-5.7 9.2 1.1 12.6",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M20 7.5c-6.5 3.2-7.1 8.7-.9 12.4 6.2 3.8 5.7 9.2-1.1 12.6",
    ...line
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "20",
    cy: "13.2",
    r: "1.7",
    ...dot
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "20",
    cy: "26.8",
    r: "1.7",
    ...dot
  }), /*#__PURE__*/React.createElement("path", {
    d: "M10.4 20h19.2",
    ...line
  })) : kind === 'mine' ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M20 9.2c3.4 0 6.1 2.7 6.1 6s-2.7 6-6.1 6-6.1-2.7-6.1-6 2.7-6 6.1-6Z",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M10.8 31.5c2.1-5.4 5.2-8 9.2-8s7.1 2.6 9.2 8",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M11.8 31.5h16.4",
    ...line
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "27.8",
    cy: "9.8",
    r: "1.2",
    ...dot
  })) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("circle", {
    cx: "20",
    cy: "20",
    r: "12.5",
    ...line
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "20",
    cy: "20",
    r: "4.2",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M20 6.5v5M20 28.5v5M6.5 20h5M28.5 20h5",
    ...line
  }), /*#__PURE__*/React.createElement("path", {
    d: "M11.8 28.2 28.2 11.8",
    ...line
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "29",
    cy: "27",
    r: "1.3",
    ...dot
  })));
}

function TabBar() {
  const go = route => {
    window.location.href = `./wentian-app.html#${route}`;
  };
  const tabs = [{
    label: '首页',
    route: 'screen-1',
    active: true,
    kind: 'home'
  }, {
    label: '档案',
    route: 'screen-25',
    kind: 'archive'
  }, {
    label: '阅天AI',
    route: 'screen-3',
    kind: 'ai'
  }, {
    label: '我的',
    route: 'screen-31',
    kind: 'mine'
  }];
  return /*#__PURE__*/React.createElement("nav", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      flexShrink: 0,
      minHeight: '89px',
      borderTop: '1px solid rgba(232,222,205,.9)',
      background: 'linear-gradient(180deg,rgba(255,255,255,.98),rgba(255,250,241,.98))',
      boxShadow: '0 -4px 14px rgba(62,38,18,.07)',
      padding: '6px 0 max(8px, env(safe-area-inset-bottom))',
      zIndex: 25
    },
    "aria-label": "\u9605\u5929\u5E95\u90E8\u5BFC\u822A"
  }, tabs.map(t => /*#__PURE__*/React.createElement("button", {
    key: t.label,
    type: "button",
    onClick: () => go(t.route),
    "aria-current": t.active ? 'page' : undefined,
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      minWidth: 0,
      minHeight: 72,
      border: 0,
      background: 'transparent',
      color: t.active ? '#a33129' : '#8c857b',
      cursor: 'pointer',
      padding: '0 2px'
    }
  }, /*#__PURE__*/React.createElement(BottomNavIcon, {
    kind: t.kind,
    active: t.active
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      lineHeight: 1.08,
      fontWeight: t.active ? 800 : 500
    }
  }, t.label), /*#__PURE__*/React.createElement("i", {
    "aria-hidden": "true",
    style: {
      width: 18,
      height: 3,
      borderRadius: 999,
      background: t.active ? '#a33129' : 'transparent',
      opacity: .72,
      marginTop: 4
    }
  }))));
}

/* ─── Step 0: Question ─── */
// The question and all six casts work even while the optional renderer loads.
function useShellScene(holder, scene, setFlat, previous) {
  const latest = useRef(previous);
  latest.current = previous;
  useEffect(() => {
    const element = holder.current;
    function start() {
      if (scene.current || !element?.clientHeight || !window.THREE || !window.TurtleScene) return;
      try {
        scene.current = window.TurtleScene(element);
        if (latest.current?.coins) scene.current.showResult(latest.current.coins);
        setFlat(false);
      } catch (_) {
        scene.current?.dispose();
        scene.current = null;
        element.replaceChildren();
        setFlat(true);
      }
    }
    window.addEventListener('liuyao-three-ready', start);
    start();
    if (!scene.current) setFlat(true);
    return () => {
      window.removeEventListener('liuyao-three-ready', start);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
}

function QuietShell(){
  const holder=useRef(null), scene=useRef(null);
  const [flat,setFlat]=useState(false);
  useShellScene(holder,scene,setFlat);
  const en=document.documentElement.lang==='en'||new URLSearchParams(location.search).get('lang')==='en';
  return React.createElement('button',{type:'button',className:'quiet-shell',disabled:flat,
    onClick:()=>scene.current?.nudge(.48,.86),'aria-label':en?'Touch the shell':'轻触龟甲，不消耗次数'},
    React.createElement('span',{className:'shell-window',ref:holder}),
    flat&&React.createElement('img',{src:'../images/wentian-prototype-assets/01-feature-liuyao-amber.webp',alt:''}),
    React.createElement('span',{className:'shell-caption'},en?'Focus on one question':'定一念 · 一事一卦'));
}

function QuestionStep({
  question,
  setQuestion,
  onSubmit,
  onQuotaRetry,
  reviewing,
  gateMessage,
  quota
}) {
  const en=document.documentElement.lang==='en'||new URLSearchParams(location.search).get('lang')==='en';
  const field=useRef(null);
  const valid = question.trim().length >= 4;
  const quotaInfo = normalizeQuota(quota);
  const disabled = reviewing || quotaInfo.syncPending || (!quotaInfo.syncError && (!valid || quotaInfo.remaining <= 0));
  return /*#__PURE__*/React.createElement("div", {
    className: "quiet-question",
    style: {
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      padding: '18px 20px 24px'
    }
  }, React.createElement(QuietShell), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 24,
      fontWeight: 700,
      fontFamily: "'Noto Serif SC',serif",
      color: C.text,
      lineHeight: 1.4,
      marginBottom: 6
    }
  }, "\u4F60\u60F3\u95EE\u4EC0\u4E48\uFF1F"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 14,
      color: C.text2,
      marginBottom: 18
    }
  }, en?"Focus on one question.":"静下心，写下你最想问的一件事。"), /*#__PURE__*/React.createElement("div", {
    style: {
      background: C.surface,
      borderRadius: 16,
      padding: '14px 16px 10px',
      boxShadow: C.shadow,
      display: 'flex',
      flexDirection: 'column',
      height: 128,
      flexShrink: 0
    }
  }, /*#__PURE__*/React.createElement("textarea", {
    ref: field,
    readOnly: reviewing,
    value: question,
    onChange: e => setQuestion(e.target.value),
    placeholder: "\u4F8B\u5982\uFF1A\u8FD9\u5468\u9762\u8BD5\u80FD\u987A\u5229\u901A\u8FC7\u5417\uFF1F",
    autoFocus: false,
    rows: 3,
    maxLength: LIUYAO_QUESTION_MAX_LENGTH,
    style: {
      fontFamily: 'inherit',
      fontSize: 16,
      lineHeight: 1.55,
      border: 'none',
      outline: 'none',
      resize: 'none',
      background: 'transparent',
      color: C.text,
      flex: 1,
      width: '100%',
      minHeight: 0
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems:'center',
      marginTop: 6
    }
  }, !question ? React.createElement("button", {
    type:"button",className:"question-example",disabled:reviewing,
    onClick:()=>{
      const sample=en?"Will I pass my interview this week?":"这周面试能顺利通过吗？";
      setQuestion(sample);
      field.current?.focus();
      requestAnimationFrame(()=>field.current?.select());
    }
  },en?"Use example":"填入示例") : React.createElement("span",{style:{fontSize:12,color:C.text2}},!valid?(en?"At least 4 characters":"至少写 4 个字"):""), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      color: valid ? C.gold : C.text3,
      transition: 'color 0.2s'
    }
  }, question.length, " \u5B57"))), /*#__PURE__*/React.createElement("div", {
    style: {
      minHeight: 42,
      padding: '10px 2px 0',
      color: gateMessage?.tone === 'error' ? '#8e2f25' : gateMessage?.tone === 'ok' ? C.goldDeep : C.text2,
      fontSize: 12,
      lineHeight: 1.55
    }
  }, reviewing ? /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 7
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "liuyao-thinking-dot"
  }), "\u5927\u6A21\u578B\u6B63\u5728\u5BA1\u9898\uFF0C\u8BF7\u7A0D\u5019") : gateMessage?.text || formatQuotaDetailText(quotaInfo)), /*#__PURE__*/React.createElement("button", {
    onClick: quotaInfo.syncError ? onQuotaRetry : onSubmit,
    disabled: disabled,
    style: {
      width: '100%',
      padding: '15px 0',
      marginTop: 10,
      borderRadius: 14,
      border: 'none',
      background: !disabled ? `linear-gradient(135deg,${C.primary} 0%,#A33020 100%)` : '#DDD0C0',
      color: !disabled ? '#fff' : C.text3,
      fontSize: 17,
      fontWeight: 600,
      cursor: !disabled ? 'pointer' : 'default',
      letterSpacing: 2,
      transition: 'all 0.25s',
      boxShadow: !disabled ? '0 4px 18px rgba(107,29,16,0.3)' : 'none',
      fontFamily: 'inherit'
    }
  }, reviewing ? /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "liuyao-review-spinner"
  }), "\u5BA1\u9898\u4E2D") : quotaInfo.syncPending ? '正在核对次数' : quotaInfo.syncError ? '重试次数同步' : quotaInfo.remaining <= 0 ? '今日已用完，明天再来' : '提交占问'));
}

/* ─── Trigram marks and 3D casting ─── */
const el = React.createElement;
function InkHeader({title, back, action, label, saved}) {
  const icon = path => el('svg',{width:24,height:24,viewBox:'0 0 24 24',fill:saved?'currentColor':'none',stroke:'currentColor',strokeWidth:1.8,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true},el('path',{d:path}));
  return el('div',{className:'ink-head'},
    el('button',{'aria-label':'返回',onClick:back},icon('M15 4 7 12l8 8')),
    el('h1',null,title),
    (action || label) && el('button',{onClick:action,disabled:!action,'aria-label':label || (saved?'取消收藏':'收藏本卦'),'aria-pressed':saved},
      label || icon('M5 3h14v18l-7-5-7 5z')));
}

function inkLine(value, changed, key) {
  const type = YAO_TYPE_INFO[value];
  const broken = type && (changed && type.dynamic ? !type.isYin : type.isYin);
  return el('i',{key,style:{'--line':key||0},className:'ink-line'+(type?.dynamic?' moving':'')+(value?'':' blank')},
    el('b'), broken && el('b'));
}

function ShakeScene({ onlinePhase, coins, results, onTrigger, onTossComplete, shakeReady,
  onEnableShake, question, onBack, onReset, onManual, onRead }) {
  const count = results.length;
  const done = count === 6;
  const busy = onlinePhase !== 'idle';
  const mount = useRef(null);
  const scene = useRef(null);
  const audio = useRef(null);
  const drag = useRef(null);
  const locked = useRef(false);
  const armed = useRef(true);
  const [flat,setFlat] = useState(false);
  const [denied,setDenied] = useState(false);
  const [waiting,setWaiting] = useState(false);
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;

  useShellScene(mount,scene,setFlat,results[count-1]);

  const trigger = useCallback(() => {
    if (busy || done || locked.current || document.hidden) return;
    locked.current = true;
    armed.current = false;
    drag.current = null;
    setWaiting(false);
    try {
      if (!audio.current && window.DivinationAudio) audio.current = new window.DivinationAudio();
      audio.current?.resume?.();
    } catch (_) {}
    onTrigger();
  }, [busy,done,onTrigger]);

  // A new movement needs a quiet interval first. Keep sampling during the throw
  // so one sustained shake can never emit two lines, even on slow devices.
  useEffect(() => {
    if (!shakeReady || done) return;
    let last, lastTime = 0, still = 0, power = 0, lastImpulse = 0;
    function motion(e) {
      const a = e.accelerationIncludingGravity || e.acceleration;
      if (!a || a.x == null || document.hidden) return;
      const now = performance.now();
      const prev = last, dt = now-lastTime;
      last = {x:a.x,y:a.y,z:a.z};
      lastTime = now;
      if (!prev || dt > 350) { power=0; still=0; return; }
      const dx=a.x-prev.x, dy=a.y-prev.y;
      const jerk = Math.hypot(dx,dy,a.z-prev.z);
      if (jerk < 1.8) {
        if (!still) still=now;
        if (now-still > MOTION_REARM_STILL_MS && !armed.current) {
          armed.current=true;
          setWaiting(false);
        }
      } else still=0;
      if (locked.current || busy || drag.current) return;
      if (!armed.current) {
        if (jerk > 5) setWaiting(true);
        return;
      }
      if (jerk < 3) return;
      if (now-lastImpulse > 350) power=0;
      lastImpulse=now;
      power=Math.min(1,power+Math.max(0,jerk-4)/19);
      if (!reduced) scene.current?.nudge(Math.atan2(dy,dx),Math.min(1,jerk/18));
      if (power >= .92) trigger();
    }
    window.addEventListener('devicemotion', motion);
    return () => window.removeEventListener('devicemotion', motion);
  },[shakeReady,done,busy,trigger,reduced]);

  useEffect(() => {
    if (!busy) { locked.current=false; return; }
    if (!coins) return;
    let active = true;
    const timers = [];
    const later = (fn,time) => timers.push(setTimeout(fn,time));
    function feedback(sound) {
      try { audio.current?.[sound]?.(); } catch (_) {}
    }
    function finish() {
      if (!active) return;
      active=false;
      timers.forEach(clearTimeout);
      scene.current?.showResult(coins);
      feedback('settle');
      try { window.Haptic?.settle?.(); } catch (_) {}
      onTossComplete(coins);
    }
    if (reduced || !scene.current) {
      later(finish, reduced ? 180 : 650);
    } else {
      feedback('shake');
      later(()=>feedback('pour'),490);
      later(()=>feedback('spin'),1020);
      later(finish,2450);
      scene.current.toss(coins,finish);
    }
    return () => { active=false; timers.forEach(clearTimeout); };
  },[coins,busy,onTossComplete,reduced]);

  const previous = results[count-1];
  const spinning = busy && !!coins;
  const enable = async () => {
    if (!await onEnableShake()) setDenied(true);
  };
  const manual = count===0;
  const back = () => {
    if (busy) return;
    if (count && !confirm('离开后将清除本次起卦记录，确定离开？')) return;
    onBack();
  };
  const hint = done || spinning ? '' : waiting ? '停一下，再摇动' :
    denied ? '未获摇动权限，可点按起卦' : shakeReady ? '轻摇手机，或点下方按钮' : '点龟甲或下方按钮';
  return el('main',{className:'ink-screen ink-cast'},
    el(InkHeader,{title:'摇卦',back,action:busy?null:manual?onManual:()=>confirm('清除这次起卦记录并重新提问？') && onReset(),label:manual?'手动起卦':'重来'}),
    el('h2',{className:'ink-question'+(question.length>24?' long':'')},question),
    el('p',{className:'ink-count'},done?'六爻已成':('第'+'一二三四五六'[count]+'爻')),
    el('div',{className:'ink-stage'+(spinning?' rolling':'')},
      el('div',{className:'ink-mount',ref:mount}),
      flat && el('div',{className:'ink-flat'},el('img',{className:'ink-tray',src:'../images/liuyao-tray.webp',alt:''}),previous && !spinning && el('div',null,previous.coins.map((face,i)=>
        el('img',{key:i,alt:face?'正':'反',src:'../images/liuyao-coins/qianlong-coin-'+(face?'front':'back')+'.webp'})))),
      el('button',{className:'ink-gesture','aria-label':'点按或拖动龟甲摇一爻',disabled:busy||done,
        onPointerDown:e=>{
          if (!e.isPrimary || e.button!==0) return;
          drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
          e.currentTarget.setPointerCapture?.(e.pointerId);
        },
        onPointerMove:e=>{
          const d=drag.current;
          if (!d || d.id!==e.pointerId) return;
          const x=e.clientX-d.x,y=e.clientY-d.y, power=Math.hypot(x,y)/54;
          if (!reduced) scene.current?.nudge(Math.atan2(y,x),Math.min(1,power));
          if (power>=1) trigger();
        },
        onPointerUp:e=>{if(drag.current?.id===e.pointerId) trigger();},
        onPointerCancel:()=>{drag.current=null;},
        onClick:e=>{if(e.detail===0) trigger();}
      })),
    el('div',{className:'ink-status','aria-live':'polite'},previous && !spinning ?
      YAO_LABELS[count-1]+'　'+previous.coins.map(c=>c?'正':'反').join('  ')+'　'+previous.value+' '+YAO_TYPES[previous.value].name : '　'),
    el('div',{className:'ink-track','aria-label':'已完成 '+count+' 爻'},YAO_LABELS.map((label,i)=>
      el('div',{className:i===count?'current':'',key:label},inkLine(results[i]?.value,false,results[i]?.value||0),label))),
    el('div',{className:'ink-hint'},hint,
      !shakeReady && !denied && !done && typeof DeviceMotionEvent!=='undefined' &&
        el('button',{disabled:busy,onClick:enable},'开启摇一摇')),
    el('div',{className:'ink-foot'},el('button',{className:'ink-main',onClick:done?onRead:trigger,disabled:busy},
      done?'查看卦象解读':busy?'摇卦中…':'摇一爻')));
}

/* ─── Manual Cast (compact — hex + labels inline) ─── */
function ManualCast({
  results,
  onConfirmYao,
  onUndoLast
}) {
  const cur = results.length;
  const done = cur >= 6;
  const [coins, setCoins] = useState([null, null, null]);
  useEffect(() => {
    setCoins([null, null, null]);
  }, [cur]);
  const toggle = i => setCoins(prev => {
    const n = [...prev];
    n[i] = n[i] === null ? true : n[i] === true ? false : null;
    return n;
  });
  const allSet = coins.every(c => c !== null);
  const yaoValue = allSet ? coins.reduce((s, c) => s + (c ? 3 : 2), 0) : null;
  const yaoType = yaoValue ? YAO_TYPE_INFO[yaoValue] : null;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: C.surface,
      borderRadius: 18,
      overflow: 'hidden',
      boxShadow: C.shadow
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '11px 18px',
      borderBottom: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 14,
      fontWeight: 700,
      color: C.text
    }
  }, done ? '六爻录入完成' : `录入${YAO_LABELS[cur]}`), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10
    }
  }, results.length > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: onUndoLast,
    style: {
      background: 'none',
      border: `1px solid ${C.goldBorder}`,
      padding: '3px 10px',
      borderRadius: 14,
      fontSize: 11,
      color: C.gold,
      cursor: 'pointer',
      fontFamily: 'inherit'
    }
  }, "\u64A4\u56DE"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      color: C.gold,
      padding: '2px 10px',
      background: C.goldBg,
      borderRadius: 14,
      fontWeight: 700,
      border: `1px solid ${C.goldBorder}`
    }
  }, cur, "/6"))), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '8px 18px 6px'
    }
  }, [5, 4, 3, 2, 1, 0].map(i => {
    const r = results[i];
    const t = r ? YAO_TYPE_INFO[r.value] : null;
    const isCurrent = i === cur && !done;
    const col = r ? t.dynamic ? C.gold : C.text : isCurrent ? C.goldBorder : C.border;
    return /*#__PURE__*/React.createElement("div", {
      key: i,
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '5px 8px',
        borderRadius: 8,
        marginBottom: 1,
        background: isCurrent ? C.goldBg : 'transparent',
        transition: 'background 0.25s'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 11,
        width: 28,
        color: isCurrent ? C.gold : r ? C.text3 : C.border,
        fontWeight: isCurrent ? 700 : 400,
        flexShrink: 0,
        textAlign: 'right'
      }
    }, YAO_LABELS[i]), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 8,
        flex: 1,
        alignItems: 'center'
      }
    }, t?.isYin ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1,
        height: 5,
        background: col,
        borderRadius: 2.5,
        transition: 'background 0.3s'
      }
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1,
        height: 5,
        background: col,
        borderRadius: 2.5,
        transition: 'background 0.3s'
      }
    })) : /*#__PURE__*/React.createElement("div", {
      style: {
        flex: 1,
        height: 5,
        background: col,
        borderRadius: 2.5,
        transition: 'background 0.3s'
      }
    })), /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 11,
        width: 62,
        textAlign: 'right',
        flexShrink: 0,
        color: r ? t.dynamic ? C.gold : C.text2 : isCurrent ? C.gold : C.border,
        fontWeight: r && t.dynamic ? 700 : 400
      }
    }, r ? `${r.value}${t.name}${t.mark}` : isCurrent ? '← 录入' : '—'));
  })), !done ? /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '10px 18px 16px',
      borderTop: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 10,
      marginBottom: 10
    }
  }, [0, 1, 2].map(i => {
    const v = coins[i];
    return /*#__PURE__*/React.createElement("button", {
      key: i,
      onClick: () => toggle(i),
      style: {
        flex: 1,
        height: 54,
        borderRadius: 10,
        background: v === true ? 'linear-gradient(135deg,#D4B050,#9A6E20)' : v === false ? C.goldBg : '#EAE0CC',
        color: v === true ? '#fff' : v === false ? C.gold : C.text3,
        fontSize: v === null ? 22 : 17,
        fontWeight: 700,
        fontFamily: "'Noto Serif SC',serif",
        cursor: 'pointer',
        transition: 'all 0.18s',
        border: v === null ? `1.5px dashed ${C.border}` : 'none',
        boxShadow: v === true ? '0 3px 12px rgba(160,110,32,0.28)' : 'none'
      }
    }, v === true ? '正' : v === false ? '反' : '？');
  })), allSet && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      padding: '7px 12px',
      background: C.goldBg,
      borderRadius: 8,
      marginBottom: 10
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 13,
      color: C.text2
    }
  }, YAO_LABELS[cur]), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 13,
      fontWeight: 700,
      color: C.gold
    }
  }, yaoValue, " \xB7 ", yaoType?.name, yaoType?.mark)), /*#__PURE__*/React.createElement("button", {
    onClick: () => allSet && onConfirmYao({
      coins,
      value: yaoValue
    }),
    disabled: !allSet,
    style: {
      width: '100%',
      padding: '13px 0',
      borderRadius: 10,
      border: 'none',
      background: allSet ? `linear-gradient(135deg,${C.primary},#A33020)` : '#E0D4BC',
      color: allSet ? '#fff' : C.text3,
      fontSize: 15,
      fontWeight: 600,
      cursor: allSet ? 'pointer' : 'default',
      transition: 'all 0.2s',
      fontFamily: 'inherit',
      boxShadow: allSet ? '0 3px 12px rgba(92,16,8,0.22)' : 'none'
    }
  }, "\u786E\u8BA4 \xB7 \u4E0B\u4E00\u723B")) : /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '12px 18px 16px',
      borderTop: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onUndoLast,
    style: {
      width: '100%',
      padding: '12px 0',
      borderRadius: 10,
      border: `1px solid ${C.goldBorder}`,
      background: C.goldBg,
      color: C.gold,
      fontSize: 15,
      fontWeight: 600,
      cursor: 'pointer',
      fontFamily: 'inherit'
    }
  }, "\u91CD\u5F55\u4E0A\u4E00\u723B")));
}

/* ─── Cast Step ─── */
function CastStep({
  question,
  method,
  setMethod,
  manualResults,
  onManualConfirm,
  onManualUndo
}) {
  const canSwitch = manualResults.length === 0;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      padding: '8px 20px 28px',
      display: 'flex',
      flexDirection: 'column',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      background: C.surface,
      padding: '6px 10px',
      borderRadius: 24,
      boxShadow: C.shadow,
      maxWidth: '100%'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      fontWeight: 900,
      color: C.goldDeep,
      background: 'rgba(148,98,8,0.10)',
      border: '1px solid rgba(148,98,8,0.12)',
      borderRadius: 999,
      padding: '2px 6px',
      lineHeight: 1.1,
      whiteSpace: 'nowrap',
      flexShrink: 0
    }
  }, "\u6240\u5360\u4E4B\u4E8B"), /*#__PURE__*/React.createElement("div", {
    style: {
      width: 6,
      height: 6,
      borderRadius: '50%',
      background: C.gold,
      flexShrink: 0
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      color: C.text2,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap'
    }
  }, question)), /*#__PURE__*/React.createElement("div", {
    style: {
      background: C.surface,
      borderRadius: 15,
      padding: '10px 12px',
      boxShadow: C.shadow
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 13,
      fontWeight: 700,
      color: C.text
    }
  }, "\u8D77\u5366\u65B9\u5F0F"), !canSwitch && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      color: C.text3
    }
  }, method === 'coin' ? '在线投币' : '手动起卦')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 7
    }
  }, ['coin', 'manual'].map(m => {
    const active = method === m;
    return /*#__PURE__*/React.createElement("button", {
      key: m,
      onClick: () => canSwitch && setMethod(m),
      style: {
        flex: 1,
        padding: '8px 0',
        borderRadius: 10,
        background: active ? C.goldBg : 'transparent',
        border: active ? `1.5px solid ${C.goldBorder}` : `1px solid ${C.border}`,
        color: active ? C.gold : C.text3,
        fontSize: 13,
        fontWeight: active ? 800 : 500,
        cursor: canSwitch ? 'pointer' : 'default',
        transition: 'all 0.2s',
        fontFamily: 'inherit'
      }
    }, m === 'coin' ? '在线投币' : '手动起卦');
  }))), React.createElement(ManualCast, {
    results: manualResults,
    onConfirmYao: onManualConfirm,
    onUndoLast: onManualUndo
  }));
}

/* ─── Typing Text ─── */
function makeLiuyaoFollowupContext({ recordId, question, vals, results, reading = '' }) {
  const chart = buildLiuyaoReadingPayload({ question, vals, results }).chartData;
  const movingText = chart.dynamicLines.map(line => line.label).join('、') || '无动爻';
  return {
    type: 'liuyao', recordId, question,
    title: `六爻占卜：${chart.hex.fullName}${chart.changedHex ? ` 之 ${chart.changedHex.fullName}` : ''}`,
    summaryLine: movingText,
    createdAt: chart.generatedAt,
    castAtText: chart.generatedAt,
    primaryOriginalText: Object.values(window.YUETIAN_ZHOUYI_ORIGINALS?.[chart.hex.number] || {}).join('\n'),
    changedOriginalText: Object.values(window.YUETIAN_ZHOUYI_ORIGINALS?.[chart.changedHex?.number] || {}).join('\n'),
    primaryText: `第${chart.hex.number}卦 ${chart.hex.fullName}`,
    changedText: chart.changedHex ? `第${chart.changedHex.number}卦 ${chart.changedHex.fullName}` : '',
    movingText,
    linesText: chart.lines.map(line => `${line.label}:${line.value}${line.type}`).join('；'),
    advice: String(reading).slice(0, 6000),
  };
}

const readingCache = new WeakMap();
function shelfKey() {
  const session = JSON.parse(localStorage.getItem('wentian-app-auth-session-v1') || 'null');
  return 'liuyao-saved-v1:' + (session?.user?.id || 'guest');
}
function savedReadings() {
  try {
    const items=JSON.parse(localStorage.getItem(shelfKey()) || '[]');
    return items.filter(x=>x.results?.length===6 && x.results.every(row=>YAO_TYPES[row.value] && row.coins?.length===3));
  } catch (_) { return []; }
}
function Shelf({onSelect,back}) {
  const records=savedReadings();
  return el('main',{className:'ink-screen'},
    el(InkHeader,{title:'本机收藏',back}),
    el('div',{className:'ink-scroll ink-shelf'},records.map(item=>
      el('button',{key:item.id,onClick:()=>onSelect(item)},el('b',null,item.question),
        el('span',null,getHexInfo(item.results.map(r=>r.value)).fullName+'　'+new Date(item.at).toLocaleDateString()))),
    !records.length && '还没有收藏的卦象'));
}

function ResultStep({question,results,back,record,method}) {
  const vals=results.map(item=>item.value);
  const hex=getHexInfo(vals), dyn=getDynamic(vals), changed=dyn.length?getChangedHex(vals):null;
  const [entry]=useState(()=>{
    if (record) return record;
    if (!readingCache.has(results)) readingCache.set(results,{id:makeUuid(),question,results,at:Date.now(),mode:method==='manual'?'manual':'online_coin'});
    return readingCache.get(results);
  });
  const [tab,setTab]=useState(0);
  const [saved,setSaved]=useState(()=>savedReadings().some(r=>r.id===entry.id));
  const [notice,setNotice]=useState('');
  const [reading,setReading]=useState(entry.reading || '');
  const [failure,setFailure]=useState(!!entry.failed);
  const [retry,setRetry]=useState(0);
  const [loading,setLoading]=useState(!entry.reading);
  const scroll=useRef(null);
  const tabs=useRef(null);
  useEffect(()=>{
    if (entry.reading) return;
    let active=true;
    setLoading(true);
    setFailure(false);
    // A return from the same six completed casts reuses the pending request or its answer.
    if (!entry.pending) entry.pending=fetchLiuyaoReading({question,vals,results}).then(data=>{
      const text=flattenReadingResponse(data,'');
      if (!text) throw new Error('empty');
      entry.reading=text;
      entry.failed=false;
    }).catch(()=>{
      entry.reading=genAIText(hex,changed,dyn,question);
      entry.failed=true;
    }).finally(()=>{
      delete entry.pending;
      trackLiuyaoFeatureEvent('completed','第'+hex.number+'卦 '+hex.name+(entry.failed?' · 基础解读完成':' · AI解读完成'),{
        hexagram:hex.number+' '+hex.name,mode:entry.mode||'online_coin'
      },'result:'+entry.id);
    });
    entry.pending.then(()=>{
      if (!active) return;
      setFailure(entry.failed);
      setReading(entry.reading);
      setLoading(false);
    });
    return ()=>{active=false;};
  },[entry,retry]);
  useEffect(()=>{
    if (!notice) return;
    const t=setTimeout(()=>setNotice(''),2100);
    return ()=>clearTimeout(t);
  },[notice]);

  const save=()=>{
    if (loading) {setNotice('解读完成后可收藏');return;}
    try {
      const rest=savedReadings().filter(r=>r.id!==entry.id);
      if (!saved) rest.unshift(entry);
      localStorage.setItem(shelfKey(),JSON.stringify(rest));
      setNotice(saved?'已取消收藏':'已收藏到本机');
      setSaved(!saved);
    } catch (_) {setNotice('本机存储不可用');}
  };
  const follow=()=>{
    const context=makeLiuyaoFollowupContext({recordId:entry.id,question,vals,results,reading});
    context.castAtText=new Date(entry.at).toLocaleString('zh-CN',{hour12:false});
    try {
      sessionStorage.setItem('wentian-xudashi-context-v1',JSON.stringify(context));
      // Some mobile browsers evict the result page while the chat is open.
      // Keep only a reference in history and a single, tab-local snapshot.
      try {
        sessionStorage.setItem('liuyao-chat-return', JSON.stringify({
          owner:shelfKey(), entry:{...entry,reading}, fromShelf:!!record
        }));
        history.replaceState({...history.state,liuyaoReturn:entry.id},'');
      } catch (_) { /* Chat still works without a restoration cache. */ }
      window.location.href='./wentian-app.html#screen-4';
    } catch (_) { setNotice('请允许浏览器存储后再追问'); }
  };
  const diagram=(info,isChanged)=>el('div',{className:'ink-hex'},
    el('h3',null,(isChanged?'变卦':'本卦')+' · '+info.fullName),
    el('div',{className:'ink-lines','aria-label':info.fullName},
      [5,4,3,2,1,0].map(i=>inkLine(vals[i],isChanged,i))));
  const originals=info=>{
    const source=window.YUETIAN_ZHOUYI_ORIGINALS?.[info.number];
    return el('section',{key:info.number},el('h3',null,'第'+info.number+'卦　'+info.fullName),
      source ? el(React.Fragment,null,el('p',null,source.gua),el('p',null,source.xiang)) :
        el('p',null,'原文未加载，请检查网络。'));
  };
  const ai=el('div',{className:'ink-reading','aria-live':'polite'},
    loading ? el('p',{className:'ink-loading'},el('span',{className:'liuyao-thinking-dot'}),'许大师正在解读…') :
    el(React.Fragment,null,
      failure && el('div',{className:'ink-failure'},'解读暂未完成，先看卦象记录。',
        el('button',{onClick:()=>{delete entry.reading;setRetry(n=>n+1);}},'重试')),
      reading.split(/\n+/).filter(Boolean).map((line,i)=>{
        const title=line.match(/^【(.+)】$/) || line.match(/^#{1,4}\s+(.+)/);
        if(title) return el('h3',{key:i},title[1]);
        return el('p',{key:i},line.split(/(\*\*[^*]+\*\*)/).map((part,n)=>n%2?el('strong',{key:n},part.slice(2,-2)):part));
      })));
  const details=el('div',{className:'ink-table'},results.map(({value,coins},i)=>
    el('div',{className:YAO_TYPES[value].changes?'moving':'',key:i},el('b',null,YAO_LABELS[i]),inkLine(value),
      el('span',null,value+' '+YAO_TYPES[value].name+YAO_TYPE_INFO[value].mark),el('span',null,coins.map(face=>face?'正':'反').join(' ')))));
  return el('main',{className:'ink-screen'},
    el(InkHeader,{title:'六爻详解',back,action:save,saved}),
    notice && el('div',{role:'status',className:'ink-notice'},notice),
    el('div',{className:'ink-scroll',ref:scroll},
      el('h2',{className:'ink-question'+(question.length>24?' long':'')},question),
      el('div',{className:'ink-land'},
        el('div',{className:'ink-pair'},diagram(hex,false),
          changed && el('svg',{width:32,height:26,viewBox:'0 0 32 26',fill:'none','aria-hidden':true},
            el('path',{d:'M2 13h27M20 4l9 9-9 9',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round'})),
          changed && diagram(changed,true)),
        el('p',{className:'ink-moving'},dyn.length?dyn.map(i=>YAO_LABELS[i]).join('、')+'动':'静卦 · 无动爻')),
      el('div',{className:'ink-tabs',ref:tabs,role:'tablist','aria-label':'解读选项'},
        ['许大师解读','周易原文','六爻明细'].map((name,i)=>el('button',{
          key:name,id:'ink-tab-'+i,role:'tab','aria-selected':tab===i,'aria-controls':'ink-panel',
          onClick:()=>{
            if (tabs.current.getBoundingClientRect().top<=scroll.current.getBoundingClientRect().top+1) {
              scroll.current.scrollTop=tabs.current.offsetTop;
            }
            setTab(i);
          }
        },name))),
      el('div',{className:'ink-panel',role:'tabpanel',id:'ink-panel','aria-labelledby':'ink-tab-'+tab},
        tab===0?ai:tab===1?el('div',null,originals(hex),changed&&originals(changed)):details)),
    el('div',{className:'ink-foot'},
      el('button',{className:'ink-main',disabled:loading,onClick:follow},
        el('svg',{width:23,height:23,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,'aria-hidden':true},
          el('path',{d:'M6 19l-3 2 1-5a9 9 0 1 1 4 3zM8 11h1m2 0h2m2 0h1'})),
        '追问许大师')));
}

/* ─── Root App ─── */
function takeChatReturn() {
  try {
    const id=history.state?.liuyaoReturn;
    if (!id || performance.getEntriesByType('navigation')[0]?.type!=='back_forward') return null;
    const saved=JSON.parse(sessionStorage.getItem('liuyao-chat-return') || 'null');
    const entry=saved?.entry;
    if (entry?.id!==id || saved.owner!==shelfKey() || !entry.reading ||
        !Array.isArray(entry.results) || entry.results.length!==6 ||
        !entry.results.every(row=>YAO_TYPES[row.value] && Array.isArray(row.coins) && row.coins.length===3)) return null;
    sessionStorage.removeItem('liuyao-chat-return');
    readingCache.set(entry.results,entry);
    return saved;
  } catch (_) { return null; }
}
function App() {
  const [restored]=useState(takeChatReturn);
  const cast=restored?.fromShelf ? null : restored?.entry;
  const [step, setStep] = useState(restored?.fromShelf?3:cast?2:0);
  const [selected,setSelected]=useState(restored?.fromShelf?restored.entry:null);
  const [hasSaved,setHasSaved]=useState(()=>savedReadings().length>0);
  const toStart=()=>{setHasSaved(savedReadings().length>0);setStep(0);};
  const [question, setQuestion] = useState(cast?.question || '');
  const [method, setMethod] = useState(cast?.mode==='manual'?'manual':'coin');
  const [onlineResults, setOnlineResults] = useState(method==='coin' && cast ? cast.results : []);
  const onlineCur = onlineResults.length;
  const [onlinePhase, setOnlinePhase] = useState('idle');
  const [onlineCoins, setOnlineCoins] = useState(null);
  const [manualResults, setManualResults] = useState(method==='manual' && cast ? cast.results : []);
  const [shakeReady, setShakeReady] = useState(false);
  const [quota, setQuota] = useState(() => ({ ...loadStoredQuota(), syncPending: true }));
  const [questionGate, setQuestionGate] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const readOnce = useRef(!!cast);
  const tossInFlightRef = useRef(false);
  const tossCooldownRef = useRef(null);
  useEffect(() => {
    trackLiuyaoFeatureEvent('opened', '进入功能', {}, 'open');
    syncLiuyaoAcquisitionAttribution();
  }, []);
  useEffect(() => {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') {
      setShakeReady(true);
    }
  }, []);
  useEffect(() => {
    return () => {
      if (tossCooldownRef.current) clearTimeout(tossCooldownRef.current);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    loadInitialQuota().then(nextQuota => {
      if (!alive) return;
      setQuota({ ...nextQuota, syncPending: false, syncError: false });
      saveStoredQuota(nextQuota);
    }).catch(() => { if (alive) setQuota(current => ({ ...current, syncPending: false, syncError: true })); });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    setQuestionGate(null);
  }, [question]);
  const handleQuotaRetry = useCallback(async () => {
    setQuota(current => ({ ...current, syncPending: true, syncError: false }));
    try {
      const nextQuota = await refreshRemoteQuota(null);
      setQuota({ ...nextQuota, syncPending: false, syncError: false });
      saveStoredQuota(nextQuota);
    } catch {
      setQuota(current => ({ ...current, syncPending: false, syncError: true }));
    }
  }, []);
  const enableShake = useCallback(async () => {
    try {
      window.DivinationAudio?.unlock?.();
    } catch (e) {}
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const p = await DeviceMotionEvent.requestPermission();
        if (p === 'granted') {setShakeReady(true);return true;}
      } catch (e) {}
    } else if (typeof DeviceMotionEvent !== 'undefined') {
      setShakeReady(true);
      return true;
    }
    return false;
  }, []);
  const handleBack = () => {
    if (step === 1) {
      if (manualResults.length && !confirm('离开后将清除本次起卦记录，确定离开？')) return;
      handleReset();
      setQuestion(question);
      return;
    }
    if (step > 0) {
      setStep(s => s - 1);
      return;
    }
    if (document.referrer && document.referrer.includes(window.location.origin)) {
      window.history.back();
      return;
    }
    window.location.href = './wentian-app.html#screen-1';
  };
  const handleReset = () => {
    tossInFlightRef.current = false;
    if (tossCooldownRef.current) clearTimeout(tossCooldownRef.current);
    toStart();
    setQuestion('');
    setMethod('coin');
    setOnlineResults([]);
    setOnlinePhase('idle');
    setOnlineCoins(null);
    setManualResults([]);
    setQuestionGate(null);
    setReviewing(false);
  };
  const handleQuestionSubmit = useCallback(async () => {
    try {
      window.DivinationAudio?.unlock?.();
    } catch (e) {}
    const clean = normalizeQuestion(question);
    if (!clean || reviewing) return;
    const quotaInfo = normalizeQuota(quota);
    if (quotaInfo.remaining <= 0) {
      setQuestionGate({
        allowed: false,
        reason: '今日六爻占卜已满 3 次，明天再起卦。',
        suggestion: '',
        retryable: false,
        quota: quotaInfo
      });
      return;
    }
    setQuestion(clean);
    setReviewing(true);
    setQuestionGate({
      allowed: false,
      reason: '正在审题，合格后才能起卦。',
      suggestion: '',
      retryable: true,
      quota: quotaInfo,
      loading: true
    });
    try {
      const result = await reviewQuestion(clean, quotaInfo);
      const nextQuota = result?.quota ? mergeQuota(quotaInfo, result.quota) : quotaInfo;
      setQuota(nextQuota);
      saveStoredQuota(nextQuota);
      setQuestionGate(result);
      if (result?.allowed) {
        setOnlineResults([]);
        setOnlinePhase('idle');
        setOnlineCoins(null);
        setManualResults([]);
        setStep(1);
      }
    } finally {
      setReviewing(false);
    }
  }, [question, reviewing, quota]);
  const handleToss = useCallback(() => {
    if (tossInFlightRef.current || onlinePhase !== 'idle' || onlineCur >= 6 || step !== 1 || method !== 'coin') return;
    readOnce.current = false;
    tossInFlightRef.current = true;
    const c = [Math.random() > 0.5, Math.random() > 0.5, Math.random() > 0.5];
    setOnlineCoins(c);
    setOnlinePhase('shaking');
  }, [onlinePhase, onlineCur, step, method]);

  // Called by the 3D scene once the coins have settled
  const handleTossComplete = useCallback(c => {
    if (!tossInFlightRef.current) return;
    tossInFlightRef.current = false;
    const val = c.reduce((s, h) => s + (h ? 3 : 2), 0);
    setOnlineResults(p => p.length < 6 ? [...p,{coins:c,value:val}] : p);
    setOnlineCoins(null);
    if (tossCooldownRef.current) clearTimeout(tossCooldownRef.current);
    tossCooldownRef.current = setTimeout(() => {
      setOnlinePhase('idle');
      tossCooldownRef.current = null;
    }, TOSS_COOLDOWN_MS);
  }, []);
  useEffect(()=>{
    if (step!==1 || onlineCur!==6 || onlinePhase!=='idle' || readOnce.current) return;
    const timer=setTimeout(()=>{readOnce.current=true;setStep(2);},520);
    return ()=>clearTimeout(timer);
  },[step,onlineCur,onlinePhase]);
  const handleManualConfirm = yaoObj => {
    const newR = [...manualResults, {...yaoObj,manual:true}];
    setManualResults(newR);
  };
  if (selected) return el(ResultStep,{record:selected,question:selected.question,results:selected.results,back:()=>setSelected(null)});
  if (step===3) return el(Shelf,{back:toStart,onSelect:setSelected});
  if (step===2) return el(ResultStep,{question,results:method==='coin'?onlineResults:manualResults,back:handleBack,method});
  if (step===1 && method==='coin') return el(ShakeScene,{
    onlinePhase,coins:onlineCoins,results:onlineResults,onTrigger:handleToss,onTossComplete:handleTossComplete,
    question,shakeReady,onEnableShake:enableShake,onBack:handleBack,onManual:()=>setMethod('manual'),
    onReset:handleReset,onRead:()=>{readOnce.current=true;setStep(2);}
  });
  const titles = ['六爻占卜', '起卦', '解卦'];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      height: '100dvh',
      minHeight: '100dvh',
      background: C.bg,
      overflow: 'hidden',
      paddingTop: 'env(safe-area-inset-top, 0px)'
    }
  }, /*#__PURE__*/React.createElement(Header, {
    title: titles[step],
    onBack: handleBack,
    rightLabel: step > 0 ? '重来' : hasSaved ? '收藏' : undefined,
    onRight: step > 0 ? ()=>{if (!manualResults.length || confirm('清除这次起卦记录并重新提问？')) handleReset();} : ()=>setStep(3),
    quota: quota
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      WebkitOverflowScrolling: 'touch',
      display: 'flex',
      flexDirection: 'column'
    }
  }, step === 0 && /*#__PURE__*/React.createElement(QuestionStep, {
    question: question,
    setQuestion: value => {setQuestion(value);setQuestionGate(null);},
    onSubmit: handleQuestionSubmit,
    onQuotaRetry: handleQuotaRetry,
    reviewing: reviewing,
    quota: quota,
    gateMessage: questionGate ? {
      tone: questionGate.loading ? 'hint' : questionGate.allowed ? 'ok' : 'error',
      text: `${questionGate.reason || ''}${questionGate.suggestion ? ` ${questionGate.suggestion}` : ''}`
    } : null
  }), step === 1 && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(CastStep, {
    question: question,
    method: method,
    setMethod: setMethod,
    manualResults: manualResults,
    onManualConfirm: handleManualConfirm,
    onManualUndo: () => setManualResults(p => p.slice(0, -1))
  }), method === 'manual' && manualResults.length >= 6 && /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '0 20px 28px'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setStep(2),
    style: {
      width: '100%',
      padding: '16px 0',
      borderRadius: 14,
      border: 'none',
      background: `linear-gradient(135deg,${C.primary},#A33020)`,
      color: '#fff',
      fontSize: 17,
      fontWeight: 600,
      cursor: 'pointer',
      letterSpacing: 1.5,
      boxShadow: '0 4px 18px rgba(107,29,16,0.3)',
      fontFamily: 'inherit'
    }
  }, "\u67E5\u770B\u5366\u8C61\u89E3\u8BFB")))), /*#__PURE__*/React.createElement(TabBar, null));
}
ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(App, null));
