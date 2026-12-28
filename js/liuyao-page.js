(function () {
  const $ = (selector) => document.querySelector(selector);
  const CLIENT_ID_KEY = 'ziwei_client_id';
  const AUTH_SESSION_KEY = 'wentian-app-auth-session-v1';
  const XU_CONTEXT_KEY = 'wentian-xudashi-context-v1';
  const LIUYAO_DAILY_LIMIT = 3;
  const LIUYAO_TOSS_ANIMATION_MS = 1680;
  const LIUYAO_PULL_MAX = 150;
  const LIUYAO_DRAG_X_MAX = 150;
  const LIUYAO_READY_POWER = 0.10;
  const LIUYAO_DEFAULT_POWER = 0.62;
  const LIUYAO_VALUES = [7, 8, 9, 6];
  const LIUYAO_MANUAL_EMPTY_COINS = [null, null, null];
  const LIUYAO_COIN_FRONT_SRC = '../images/liuyao-coins/qianlong-coin-front.webp';
  const LIUYAO_COIN_BACK_SRC = '../images/liuyao-coins/qianlong-coin-back.webp';
  const LIUYAO_COIN_EDGE_SRC = '../images/liuyao-coins/qianlong-coin-edge.svg';
  const LIUYAO_COIN_TABLE_RX = 0;
  const lineLabels = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
  const trigrams = {
    111: { gua: '乾', name: '天' },
    110: { gua: '兑', name: '泽' },
    101: { gua: '离', name: '火' },
    100: { gua: '震', name: '雷' },
    '011': { gua: '巽', name: '风' },
    '010': { gua: '坎', name: '水' },
    '001': { gua: '艮', name: '山' },
    '000': { gua: '坤', name: '地' },
  };
  const hexPairs = [
    ['乾-乾', '乾为天'], ['坤-坤', '坤为地'], ['坎-震', '水雷屯'], ['艮-坎', '山水蒙'],
    ['坎-乾', '水天需'], ['乾-坎', '天水讼'], ['坤-坎', '地水师'], ['坎-坤', '水地比'],
    ['巽-乾', '风天小畜'], ['乾-兑', '天泽履'], ['坤-乾', '地天泰'], ['乾-坤', '天地否'],
    ['乾-离', '天火同人'], ['离-乾', '火天大有'], ['坤-艮', '地山谦'], ['震-坤', '雷地豫'],
    ['兑-震', '泽雷随'], ['艮-巽', '山风蛊'], ['坤-兑', '地泽临'], ['巽-坤', '风地观'],
    ['离-震', '火雷噬嗑'], ['艮-离', '山火贲'], ['艮-坤', '山地剥'], ['坤-震', '地雷复'],
    ['乾-震', '天雷无妄'], ['艮-乾', '山天大畜'], ['艮-震', '山雷颐'], ['兑-巽', '泽风大过'],
    ['坎-坎', '坎为水'], ['离-离', '离为火'], ['兑-艮', '泽山咸'], ['震-巽', '雷风恒'],
    ['乾-艮', '天山遁'], ['震-乾', '雷天大壮'], ['离-坤', '火地晋'], ['坤-离', '地火明夷'],
    ['巽-离', '风火家人'], ['离-兑', '火泽睽'], ['坎-艮', '水山蹇'], ['震-坎', '雷水解'],
    ['艮-兑', '山泽损'], ['巽-震', '风雷益'], ['兑-乾', '泽天夬'], ['乾-巽', '天风姤'],
    ['兑-坤', '泽地萃'], ['坤-巽', '地风升'], ['兑-坎', '泽水困'], ['坎-巽', '水风井'],
    ['兑-离', '泽火革'], ['离-巽', '火风鼎'], ['震-震', '震为雷'], ['艮-艮', '艮为山'],
    ['巽-艮', '风山渐'], ['震-兑', '雷泽归妹'], ['震-离', '雷火丰'], ['离-艮', '火山旅'],
    ['巽-巽', '巽为风'], ['兑-兑', '兑为泽'], ['巽-坎', '风水涣'], ['坎-兑', '水泽节'],
    ['巽-兑', '风泽中孚'], ['震-艮', '雷山小过'], ['坎-离', '水火既济'], ['离-坎', '火水未济'],
  ];
  const hexMap = Object.fromEntries(hexPairs.map(([key, name], index) => [key, { no: String(index + 1), name }]));
  const state = {
    question: '',
    mode: 'online',
    casts: [],
    manualCoins: Array.from({ length: 6 }, () => LIUYAO_MANUAL_EMPTY_COINS.slice()),
    lastCoins: [],
    error: '',
    statusTone: '',
    questionGate: null,
    gateLoading: false,
    quotaLoading: false,
    quota: { limit: LIUYAO_DAILY_LIMIT, used: 0, remaining: LIUYAO_DAILY_LIMIT },
    tossAnimation: null,
    drag: null,
  };
  let tossFrameId = 0;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[char]));
  }

  function lineType(value) {
    return {
      6: { value: 6, name: '老阴', nature: '阴动', broken: true, moving: true, mark: '×', changesTo: '阳', changedBroken: false, coinText: '反反反' },
      7: { value: 7, name: '少阳', nature: '阳静', broken: false, moving: false, mark: '', changesTo: '阳', changedBroken: false, coinText: '正反反' },
      8: { value: 8, name: '少阴', nature: '阴静', broken: true, moving: false, mark: '', changesTo: '阴', changedBroken: true, coinText: '正正反' },
      9: { value: 9, name: '老阳', nature: '阳动', broken: false, moving: true, mark: '○', changesTo: '阴', changedBroken: true, coinText: '正正正' },
    }[Number(value)] || null;
  }

  function makeCast(options = {}) {
    const coins = Array.from({ length: 3 }, () => (Math.random() < 0.5 ? 2 : 3));
    const value = coins.reduce((sum, coin) => sum + coin, 0);
    return {
      value,
      coins,
      manual: Boolean(options.manual),
      power: Math.round(Number(options.power || LIUYAO_DEFAULT_POWER) * 100),
      at: Date.now(),
      ...lineType(value),
    };
  }

  function makeCastFromCoins(coins, options = {}) {
    const faces = [0, 1, 2].map((index) => Number(coins?.[index]));
    if (faces.some((coin) => coin !== 2 && coin !== 3)) return null;
    const value = faces.reduce((sum, coin) => sum + coin, 0);
    return {
      value,
      coins: faces,
      manual: Boolean(options.manual),
      power: Math.round(Number(options.power || LIUYAO_DEFAULT_POWER) * 100),
      at: Date.now(),
      ...lineType(value),
    };
  }

  function getCoinFaceLabel(coin) {
    return Number(coin) === 3 ? '正' : '反';
  }

  function clamp(value, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.max(min, Math.min(max, number));
  }

  function normalizePowerValue(value) {
    return clamp(Number(value), LIUYAO_READY_POWER, 1) || LIUYAO_DEFAULT_POWER;
  }

  function easeOutCubic(value) {
    const t = clamp(value, 0, 1);
    return 1 - ((1 - t) ** 3);
  }

  function easeInCubic(value) {
    const t = clamp(value, 0, 1);
    return t ** 3;
  }

  function getCoinHome(index) {
    const homes = [
      { x: -112, y: -6, rot: -11 },
      { x: 0, y: 8, rot: 7 },
      { x: 112, y: -4, rot: 4 },
    ];
    return homes[index] || homes[1];
  }

  function makeCoinMotions(coins, power, gesture = {}) {
    const normalizedPower = normalizePowerValue(power);
    const lateral = clamp(gesture.lateral || 0, -LIUYAO_DRAG_X_MAX, LIUYAO_DRAG_X_MAX);
    const pull = clamp(gesture.pull || 0, 0, LIUYAO_PULL_MAX);
    return coins.map((coin, index) => {
      const home = getCoinHome(index);
      const direction = index - 1;
      const finalFace = Number(coin) === 3 ? 0 : 180;
      const turnSign = Math.random() > 0.5 ? 1 : -1;
      const spinTurns = 3 + Math.floor(normalizedPower * 4) + index;
      return {
        coin,
        homeX: home.x,
        homeY: home.y,
        homeRot: home.rot,
        lift: 66 + (normalizedPower * 104) + (pull * 0.35) + (index * 8),
        rise: 34 + (normalizedPower * 58) + (Math.random() * 18),
        travelX: (lateral * 0.52) + (direction * (18 + normalizedPower * 34)) + ((Math.random() - 0.5) * 22),
        sway: (18 + normalizedPower * 28) * (direction || turnSign),
        bounce: 18 + (normalizedPower * 44) + (Math.random() * 12),
        spinX: turnSign * ((2 + Math.floor(normalizedPower * 4) + index) * 360),
        spinY: (spinTurns * 360) + finalFace,
        spinZ: (turnSign * (210 + normalizedPower * 320)) + (direction * 46),
        finalTilt: (Math.random() - 0.5) * 18,
        finalFace,
      };
    });
  }

  function coinStyleVars(index, coin, motion) {
    const home = motion || getCoinHome(index);
    const homeX = Number.isFinite(home.homeX) ? home.homeX : home.x;
    const homeY = Number.isFinite(home.homeY) ? home.homeY : home.y;
    const homeRot = Number.isFinite(home.homeRot) ? home.homeRot : home.rot;
    const faceY = Number(coin) === 3 ? 0 : 180;
    return [
      `--coin-home-x:${homeX}px`,
      `--coin-home-y:${homeY}px`,
      `--coin-x:${homeX}px`,
      `--coin-y:${homeY}px`,
      '--coin-z:0px',
      '--coin-scale:1',
      '--coin-track-rot:0deg',
      '--shadow-opacity:.34',
      '--shadow-scale:1',
      '--shadow-y:0px',
      `--coin-rx:${LIUYAO_COIN_TABLE_RX}deg`,
      `--coin-ry:${faceY}deg`,
      `--coin-rz:${homeRot}deg`,
    ].join(';');
  }

  function cancelTossFrame() {
    if (tossFrameId) window.cancelAnimationFrame(tossFrameId);
    tossFrameId = 0;
  }

  function setCoinMotionVars(token, motion, progress) {
    const flightEnd = 0.64;
    const p = clamp(progress, 0, 1);
    let y;
    if (p < flightEnd) {
      const flight = p / flightEnd;
      y = (-motion.lift * (1 - easeInCubic(flight))) - (motion.rise * Math.sin(flight * Math.PI));
    } else {
      const bounceP = (p - flightEnd) / (1 - flightEnd);
      const decay = (1 - bounceP) ** 1.45;
      y = -Math.abs(Math.sin(bounceP * Math.PI * 3.2)) * motion.bounce * decay;
    }
    const travel = easeOutCubic(Math.min(1, p / 0.78));
    const x = motion.homeX + (motion.travelX * travel) + (Math.sin(p * Math.PI * 2.4) * motion.sway * (1 - p));
    const height = Math.max(0, -y);
    const spin = easeOutCubic(p);
    const bounceWobble = p > flightEnd ? Math.sin(((p - flightEnd) / (1 - flightEnd)) * Math.PI * 5) * 18 * (1 - p) : 0;
    const rx = LIUYAO_COIN_TABLE_RX + (motion.spinX * spin) + bounceWobble;
    const ry = motion.spinY * spin;
    const rz = motion.homeRot + (motion.spinZ * spin) + (motion.finalTilt * travel);
    token.style.setProperty('--coin-x', `${Math.round(x)}px`);
    token.style.setProperty('--coin-y', `${Math.round(motion.homeY + y)}px`);
    token.style.setProperty('--coin-z', `${Math.round(height * 0.74)}px`);
    token.style.setProperty('--coin-scale', String(1 + Math.min(0.18, height / 720)));
    token.style.setProperty('--coin-rx', `${Math.round(rx)}deg`);
    token.style.setProperty('--coin-ry', `${Math.round(ry)}deg`);
    token.style.setProperty('--coin-rz', `${Math.round(rz)}deg`);
    token.style.setProperty('--shadow-opacity', String(Math.max(0.08, 0.36 - (height / 420))));
    token.style.setProperty('--shadow-scale', String(Math.max(0.52, 1 - (height / 520))));
    token.style.setProperty('--shadow-y', `${Math.round(height)}px`);
  }

  function finishTossAnimation(animation) {
    if (state.tossAnimation !== animation) return;
    cancelTossFrame();
    placeNextCast(animation.cast);
    state.tossAnimation = null;
    state.drag = null;
    render();
    if (animation.keyboard && getProgress() < 6) $('#mbpLiuyaoCoinStage')?.focus({preventScroll:true});
  }

  function stepTossAnimation() {
    const animation = state.tossAnimation;
    if (!animation?.active) {
      cancelTossFrame();
      return;
    }
    const stage = $('#mbpLiuyaoCoinStage');
    if (!stage) {
      tossFrameId = window.requestAnimationFrame(stepTossAnimation);
      return;
    }
    const elapsed = performance.now() - animation.startedAt;
    const duration = Math.max(480, animation.duration || LIUYAO_TOSS_ANIMATION_MS);
    if (window.liuyaoTable) {
      const t = elapsed / duration;
      window.liuyaoTable.animate(t);
      const batch = animation.batch;
      // Catch up after a background tab resumes without skipping or re-rolling a line.
      if (batch && batch.length && t >= animation.nextLine) {
        while (batch.length && t >= animation.nextLine) {
          placeNextCast(batch.shift());
          animation.nextLine += .08;
        }
        syncProgress(getProgress());
        renderStack();
      }
    } else stage.querySelectorAll('.mbp-liuyao-coin-token').forEach((token, index) => {
      setCoinMotionVars(token, animation.motions[index], elapsed / duration);
    });
    if (elapsed >= duration) {
      finishTossAnimation(animation);
      return;
    }
    tossFrameId = window.requestAnimationFrame(stepTossAnimation);
  }

  function startTossAnimationLoop() {
    cancelTossFrame();
    tossFrameId = window.requestAnimationFrame(stepTossAnimation);
  }

  function getProgress() {
    return state.casts.filter(Boolean).length;
  }

  function ensureManualRows() {
    if (!Array.isArray(state.manualCoins) || state.manualCoins.length < 6) {
      state.manualCoins = Array.from({ length: 6 }, () => LIUYAO_MANUAL_EMPTY_COINS.slice());
    }
    for (let i = 0; i < 6; i += 1) {
      if (!Array.isArray(state.manualCoins[i])) state.manualCoins[i] = LIUYAO_MANUAL_EMPTY_COINS.slice();
    }
  }

  function questionText() {
    const text = String($('#mbpLiuyaoQuestion')?.value || state.question || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    state.question = text;
    return text;
  }

  function normalizeQuestion(value) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  function getAiBackendBase() {
    const params = new URLSearchParams(window.location.search || '');
    const queryBase = params.get('aiBackendBase') || params.get('apiBase') || '';
    const configBase = window.SITE_CONFIG?.aiBackendBase || '';
    const candidate = queryBase || configBase || 'https://api.yuetianai.com';
    return typeof window.resolveYuetianApiBase === 'function'
      ? window.resolveYuetianApiBase(candidate)
      : 'https://api.yuetianai.com';
  }

  function makeUuid() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
      const value = Math.random() * 16 | 0;
      return (char === 'x' ? value : (value & 0x3 | 0x8)).toString(16);
    });
  }

  function getClientId() {
    try {
      let id = localStorage.getItem(CLIENT_ID_KEY);
      if (!/^[a-zA-Z0-9:_-]{16,96}$/.test(String(id || ''))) {
        id = makeUuid();
        localStorage.setItem(CLIENT_ID_KEY, id);
      }
      return id;
    } catch (_err) {
      return 'anonymous';
    }
  }

  function getStoredAuthToken() {
    try {
      const session = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || 'null');
      return session?.access_token || '';
    } catch (_err) {
      return '';
    }
  }

  function normalizeQuota(raw) {
    if (raw?.testingUnlimited) {
      const limit = Math.max(1, Number(raw?.limit || raw?.dailyLimit || 999));
      const used = Math.max(0, Number(raw?.used ?? raw?.dailyUsed ?? 0));
      return {
        limit,
        used,
        remaining: limit,
        date: String(raw?.date || ''),
        exhausted: false,
        testingUnlimited: true,
        unlimitedUntil: raw?.unlimitedUntil || '',
      };
    }
    const limit = Math.max(1, Number(raw?.limit || raw?.dailyLimit || LIUYAO_DAILY_LIMIT));
    const used = Math.max(0, Number(raw?.used ?? raw?.dailyUsed ?? 0));
    const remaining = Math.max(0, Number(raw?.remaining ?? raw?.dailyRemaining ?? (limit - used)));
    return { limit, used, remaining, date: String(raw?.date || ''), exhausted: remaining <= 0 };
  }

  function normalizeGate(raw, question = state.question) {
    if (!raw || typeof raw !== 'object') return null;
    const gateQuestion = normalizeQuestion(raw.question || '');
    if (gateQuestion && gateQuestion !== normalizeQuestion(question)) return null;
    return {
      question: normalizeQuestion(question),
      allowed: raw.allowed === true,
      reason: normalizeQuestion(raw.reason || (raw.allowed ? '可起卦。' : '问题不清。')).slice(0, 80),
      suggestion: normalizeQuestion(raw.suggestion || '').slice(0, 100),
      labels: Array.isArray(raw.labels) ? raw.labels.map(normalizeQuestion).filter(Boolean).slice(0, 4) : [],
      quota: normalizeQuota(raw.quota || state.quota),
      checkedAt: Date.now(),
    };
  }

  function getGateTags(question = state.question) {
    const normalizedQuestion = normalizeQuestion(question);
    const gate = normalizeGate(state.questionGate, normalizedQuestion);
    const tags = gate?.labels?.length ? gate.labels.slice(0, 3) : ['一事一卦'];
    if (gate?.allowed) return [...tags, '可起卦'].slice(0, 3);
    if (state.gateLoading) return [...tags, '确认中'].slice(0, 3);
    if (!normalizedQuestion) return ['一事一卦'];
    if (gate && !gate.allowed) return [...tags, '请修改'].slice(0, 3);
    return ['一事一卦'];
  }

  function getGateStatus(question = state.question) {
    const normalizedQuestion = normalizeQuestion(question);
    const gate = normalizeGate(state.questionGate, normalizedQuestion);
    if (state.gateLoading) {
      return {
        tone: 'loading',
        badge: '审题中',
        text: state.error || '正在审题',
      };
    }
    if (!gate?.allowed && normalizeQuota(state.quota).remaining <= 0) {
      return {
        tone: 'error',
        badge: '今日已满',
        text: '今日已满，明天再占。',
      };
    }
    if (gate?.allowed) {
      return {
        tone: 'ok',
        badge: '已通过',
        text: gate.reason || '可起卦。',
      };
    }
    if (gate && !gate.allowed) {
      return {
        tone: 'error',
        badge: '未通过',
        text: `${gate.reason || '问题不清。'}${gate.suggestion ? ` ${gate.suggestion}` : ''}`,
      };
    }
    if (!normalizedQuestion) {
      return {
        tone: state.error ? 'error' : 'hint',
        badge: '待审题',
        text: state.error || '提交后起卦',
      };
    }
    return {
      tone: state.statusTone === 'error' ? 'error' : 'hint',
      badge: '待审题',
      text: state.error || '提交后起卦',
    };
  }

  function getGateSubmitMeta(question = state.question) {
    const normalizedQuestion = normalizeQuestion(question);
    const gate = normalizeGate(state.questionGate, normalizedQuestion);
    if (state.gateLoading) return { label: '审题中…', disabled: true, state: 'loading' };
    if (!gate?.allowed && normalizeQuota(state.quota).remaining <= 0) return { label: '今日已满', disabled: true, state: 'rejected' };
    if (gate?.allowed) return { label: '已通过', disabled: true, state: 'approved' };
    if (gate && !gate.allowed) return { label: '重新提交', disabled: !normalizedQuestion, state: 'rejected' };
    return { label: '提交占问', disabled: false, state: 'idle' };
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
    } catch (_err) {
      return null;
    }
  }

  function reviewQuestionLocally(question) {
    const normalizedQuestion = normalizeQuestion(question);
    const compact = normalizedQuestion.replace(/[\s，。！？、,.!?；;：“”"'（）()【】\[\]]+/g, '');
    const fail = (reason, suggestion, labels = ['一事一占']) => ({
      allowed: false,
      normalizedQuestion,
      reason,
      suggestion,
      labels,
    });

    if (!normalizedQuestion) {
      return fail('先写一件事。', '一事一卦。');
    }
    if (/^(随便|随机|娱乐|玩玩|试试|测试|乱点|看看|不知道|无所谓|都行|随便玩玩|随便看看|随机看看|测一下|测测|试一下|试试看|占着玩|测着玩)$/.test(compact)) {
      return fail('问题太散。', '写清对象和结果。', ['问题太散']);
    }
    if (/^(事业|财运|感情|婚姻|健康|工作|学业|运势|赚钱|求财|桃花|考试|合作|项目|网站)(怎么样|如何|好吗|看看|测测|测一下)?$/.test(compact)) {
      return fail('问题太泛。', '具体到一件事。', ['问题太泛']);
    }
    if ((normalizedQuestion.match(/[？?]/g) || []).length > 1 || /同时|另外|还有|顺便|以及/.test(normalizedQuestion)) {
      return fail('一次只问一件。', '删到一个核心问题。', ['一事一占']);
    }

    const hasSpecificSubject = /(我|我们|本人|自己|这个|这件|该|现在|本月|今年|最近|网站|项目|公司|店|生意|工作|客户|合作|合同|订单|产品|账号|平台|考试|考证|证书|证件|驾照|驾考|科目[一二三四1-4]|英语|雅思|托福|四六级|offer|面试|房子|投资|资金|对方|他|她|TA|孩子|家人|父母|伴侣|对象|老板|同事|合伙人)/i.test(normalizedQuestion);
    const hasOutcome = /(能不能|能否|是否|可否|会不会|要不要|该不该|适不适合|可以吗|成不成|有没有|何时|多久|结果|赚钱|盈利|回本|成交|签约|通过|合格|及格|过线|过关|考过|考上|拿证|拿到证|拿到|录取|复合|结婚|分手|离职|跳槽|搬家|买|卖|租|开店|上线|发布|推进|合作|投资|到账|怀孕|好转)/i.test(normalizedQuestion);
    const hasQuestionCue = /[？?]|吗|呢|如何|怎样|怎么样|能|该|是否|可否|会不会|要不要/.test(normalizedQuestion);

    // Short questions about a specific interview or exam can be complete.
    // They still go through remote review and quota checks.
    const shortPassQuestion = /^(?:我)?(?:这次|本次|这场|这周|明天)(?:的)?(?:面试|考试|笔试)(?:能|会|能否|能不能)(?:顺利)?(?:过|通过|及格)(?:吗|么)?$/.test(compact);
    if (!shortPassQuestion && (compact.length < 8 || !hasSpecificSubject || !hasOutcome || !hasQuestionCue)) {
      return fail('问题不够具体。', '写清对象、事件和结果。', ['问题不具体']);
    }
    return {
      allowed: true,
      normalizedQuestion,
      reason: '可起卦。',
      suggestion: '',
      labels: ['一事一占'],
    };
  }

  async function postGateQuestion(question) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = getStoredAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(`${getAiBackendBase()}/api/ai/liuyao-question`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question,
          clientId: getClientId(),
          chatMode: 'liuyao_question_gate',
          divinationContext: { type: 'liuyao_question_gate', question, clientId: getClientId() },
        }),
        signal: controller.signal,
      });
      const contentType = String(response.headers.get('content-type') || '');
      const data = contentType.includes('application/json') ? await response.json() : { reply: await response.text() };
      if (!response.ok || data.error) throw new Error(data.error || `审题服务异常 ${response.status}`);
      return data;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function reviewQuestion(question) {
    const localGate = reviewQuestionLocally(question);
    if (String(window.SITE_CONFIG?.liuyaoQuestionGateMode || 'remote').toLowerCase() === 'local') return localGate;
    if (!localGate.allowed) return localGate;
    try {
      const data = await postGateQuestion(question);
      if (typeof data?.allowed === 'boolean') return data;
      const parsed = parseGateJson(data?.reply);
      if (!parsed) throw new Error('gate parse failed');
      return parsed;
    } catch (_err) {
      const quota = normalizeQuota(state.quota);
      if (quota.remaining > 0) {
        return {
          ...localGate,
          allowed: true,
          normalizedQuestion: localGate.normalizedQuestion || question,
          reason: '可起卦。',
          suggestion: '',
          labels: [...new Set([...(localGate.labels || ['一事一占']), '本地通过'])].slice(0, 4),
          quota,
        };
      }
      return {
        allowed: false,
        normalizedQuestion: question,
        reason: '今日已满，明天再占。',
        suggestion: '',
        labels: ['今日已满'],
        quota,
      };
    }
  }

  async function refreshQuota() {
    if (state.quotaLoading) return;
    state.quotaLoading = true;
    render();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = getStoredAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(`${getAiBackendBase()}/api/ai/liuyao-question`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'quota',
          clientId: getClientId(),
          divinationContext: { type: 'liuyao_quota', clientId: getClientId() },
        }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (data?.quota) state.quota = normalizeQuota(data.quota);
    } catch (_err) {
      // Keep the last known quota label; the server still enforces the hard limit.
    } finally {
      window.clearTimeout(timer);
      state.quotaLoading = false;
      render();
    }
  }

  function lineBit(cast, changed = false) {
    const value = Number(cast?.value);
    if (changed && value === 6) return '1';
    if (changed && value === 9) return '0';
    return value === 7 || value === 9 ? '1' : '0';
  }

  function resolveHex(casts, changed = false) {
    if (!casts || casts.length !== 6 || casts.some((cast) => !cast)) return null;
    const lowerBits = casts.slice(0, 3).map((cast) => lineBit(cast, changed)).join('');
    const upperBits = casts.slice(3, 6).map((cast) => lineBit(cast, changed)).join('');
    const lower = trigrams[lowerBits];
    const upper = trigrams[upperBits];
    const entry = upper && lower ? hexMap[`${upper.gua}-${lower.gua}`] : null;
    return {
      no: entry?.no || '',
      name: entry?.name || `${upper?.name || ''}${lower?.name || ''}`,
      upper,
      lower,
    };
  }

  function getResult() {
    const casts = state.casts;
    if (casts.length !== 6 || casts.some((cast) => !cast)) return null;
    const lines = casts.map((cast, index) => ({ ...lineType(cast.value), ...cast, index, label: lineLabels[index] }));
    return {
      question: state.question,
      createdAt: Date.now(),
      lines,
      primary: resolveHex(casts, false),
      changed: resolveHex(casts, true),
      movingLines: lines.filter((line) => line.moving),
    };
  }

  function formatHexMeta(hex) {
    const noText = hex?.no ? `第${hex.no}卦` : '卦象';
    const upper = hex?.upper?.name || '';
    const lower = hex?.lower?.name || '';
    return `${noText}${upper || lower ? ` · ${upper}上${lower}下` : ''}`;
  }

  function formatMovingText(movingLines, prefix = '') {
    const lines = Array.isArray(movingLines) ? movingLines : [];
    if (!lines.length) return `${prefix}无动爻`;
    return `${prefix}${lines.map((line) => line.label).join('、')}动`;
  }

  function getHexReading(hex) {
    if (!hex) return { summary: '本卦资料待补。', xian: '', hou: '', liu: '', source: '' };
    const master = window.getYijingMasterEntryByName?.(hex.name) || window.getYijingMasterEntryByNum?.(hex.no);
    const guaci = window.getGuaciEntryByName?.(hex.name);
    return {
      summary: master?.summary || guaci?.liu || '此卦重在审时度势，先明当前处境，再定进退。',
      xian: master?.xian || guaci?.xian || '',
      hou: master?.hou || guaci?.hou || '',
      liu: master?.liu || guaci?.liu || '',
      source: master?.source || '',
    };
  }

  function getZhouyiOriginal(hex) {
    const original = window.YUETIAN_ZHOUYI_ORIGINALS?.[Number(hex?.no)];
    return {
      label: original ? '周易原文' : '卦辞待核',
      text: original ? [original.gua, original.xiang].filter(Boolean).join('\n') : '此卦原文尚未校对，先按卦象结构与动爻取用。',
      source: original ? '《周易》卦辞、象辞' : '',
    };
  }

  function firstReadableSentence(text, fallback = '') {
    const source = String(text || '').replace(/原句：/g, '').replace(/讲解：/g, '').replace(/\s+/g, ' ').trim();
    return source.split(/[。！？；]/).find((part) => part.trim().length >= 6)?.trim() || fallback;
  }

  function compactText(text, maxLength = 72) {
    const chars = Array.from(String(text || '').replace(/\s+/g, ' ').trim());
    if (chars.length <= maxLength) return chars.join('');
    return `${chars.slice(0, maxLength).join('')}…`;
  }

  function formatOriginalSource(source) {
    const clean = String(source || '').trim();
    if (!clean || /^output[\\/]/i.test(clean)) return '本地卦辞资料';
    return clean;
  }

  function getHexImageSrc(no) {
    const index = Number(no);
    if (!Number.isInteger(index) || index < 1 || index > 64) return '';
    return `../images/yijing-hexagrams/${String(index).padStart(2, '0')}.webp`;
  }

  function renderCoins() {
    const coins = $('#mbpLiuyaoCoins');
    if (!coins) return;
    const last = state.casts.filter(Boolean).at(-1);
    const animating = state.tossAnimation?.active;
    const progress = getProgress();
    const manual = state.mode === 'manual' && state.manualCoins?.[progress];
    const editing = manual && manual.some(Boolean);
    const values = editing ? manual : animating ? state.tossAnimation.cast.coins
      : (last?.coins || (state.lastCoins.length === 3 ? state.lastCoins : [3, 2, 3]));
    const hasQuestion = Boolean(normalizeQuestion(state.question));
    const questionReady = Boolean(normalizeGate(state.questionGate, state.question)?.allowed);
    const exhausted = normalizeQuota(state.quota).remaining <= 0 && !questionReady;
    const disabled = Boolean(animating) || state.mode !== 'online' || state.gateLoading || exhausted || !hasQuestion || progress >= 6;
    const power = animating ? Math.max(18, Math.min(100, Number(state.tossAnimation.power) || 62)) : 0;
    const pull = state.drag?.pull || 0;
    const lateral = state.drag?.lateral || 0;
    const dragReady = state.drag?.ready;
    const label = state.tossAnimation?.batch ? '正在成卦…' : animating
      ? `铜钱翻转中，落入${lineLabels[progress] || '本爻'}`
      : disabled
        ? (progress >= 6 ? '六爻已成' : exhausted ? '今日已满' : '先提交占问')
        : window.liuyaoTable ? '点击铜钱或上拉投币' : `按住上拉，松手投${lineLabels[progress] || '本爻'}`;
    const table = window.liuyaoTable;
    if (table && questionReady) {
      table.render(values, state.tossAnimation, state.drag);
      if (state.drag) {
        // Do not replace the element holding pointer capture while pulling.
        const stage = $('#mbpLiuyaoCoinStage');
        stage?.classList.add('is-dragging');
        stage?.classList.toggle('is-ready', !!dragReady);
        if (stage) stage.querySelector('strong').textContent = dragReady ? '松手投币' : '向上拉';
        return;
      }
    }
    const dragLift = Math.round(Math.max(0, pull) * 0.62);
    const dragTilt = Math.round(clamp(lateral / 5, -22, 22));
    const dragShadowOpacity = Math.max(0.08, 0.34 - (dragLift / 520)).toFixed(2);
    const dragShadowScale = Math.max(0.54, 1 - (dragLift / 540)).toFixed(2);
    coins.innerHTML = `
        <div class="mbp-liuyao-coin-stage ${animating ? 'is-tossing' : ''} ${disabled ? 'is-disabled' : ''} ${state.drag ? 'is-dragging' : ''} ${dragReady ? 'is-ready' : ''}"
        id="mbpLiuyaoCoinStage"
        role="button"
        tabindex="${disabled ? '-1' : '0'}"
        aria-disabled="${disabled ? 'true' : 'false'}"
        aria-label="${escapeHtml(label)}"
        style="--pull-y:${-pull}px;--drag-offset-x:${Math.round(lateral * .28)}px;--drag-lift:${dragLift}px;--drag-tilt:${dragTilt}deg;--drag-shadow-opacity:${dragShadowOpacity};--drag-shadow-scale:${dragShadowScale};--power:${(power / 100).toFixed(2)};">
        ${table && questionReady ? '' : values.map((coin, index) => `
          <span class="mbp-liuyao-coin-token ${coin === 3 ? 'is-head' : 'is-tail'}" style="${coinStyleVars(index, coin, state.tossAnimation?.motions?.[index])}">
            <span class="mbp-liuyao-coin-shadow" aria-hidden="true"></span>
            <span class="mbp-liuyao-coin ${coin === 3 ? 'is-yang' : 'is-yin'}">
              <img class="mbp-liuyao-coin-face is-front" src="${LIUYAO_COIN_FRONT_SRC}" alt="" aria-hidden="true" loading="eager" decoding="async">
              <img class="mbp-liuyao-coin-face is-back" src="${LIUYAO_COIN_BACK_SRC}" alt="" aria-hidden="true" loading="eager" decoding="async">
              <img class="mbp-liuyao-coin-edge" src="${LIUYAO_COIN_EDGE_SRC}" alt="" aria-hidden="true" loading="eager" decoding="async">
            </span>
            <em>${escapeHtml(coin && (animating || last || state.lastCoins.length) ? getCoinFaceLabel(coin) : '待')}</em>
          </span>
        `).join('')}
        <span class="mbp-liuyao-power"><i></i></span>
        <strong>${escapeHtml(label)}</strong>
      </div>
      <div class="mbp-liuyao-coin-faces">
        <span>${editing ? lineLabels[progress] : last ? `第 ${progress} 爻` : '待投铜钱'}</span>
        ${values.map((coin, index) => `<em class="${coin === 3 ? 'is-head' : 'is-tail'}">${index + 1} ${escapeHtml(coin && (animating || last || state.lastCoins.length) ? getCoinFaceLabel(coin) : '待')}</em>`).join('')}
      </div>
    `;
  }

  function renderStack() {
    const stack = $('#mbpLiuyaoStack');
    if (!stack) return;
    stack.innerHTML = Array.from({ length: 6 }, (_, row) => {
      const index = 5 - row;
      const cast = state.casts[index];
      const type = cast ? lineType(cast.value) : null;
      const lineClass = [
        'mbp-liuyao-line',
        !cast ? 'is-empty' : '',
        type?.broken ? 'is-yin' : '',
        type?.moving ? 'is-moving' : '',
      ].filter(Boolean).join(' ');
      const segments = type?.broken ? '<i></i><i></i>' : '<i></i>';
      const text = type ? `${type.value} ${type.name}${type.mark ? ` ${type.mark}` : ''}` : '未定';
      return `
        <div class="mbp-liuyao-line-row ${type?.moving ? 'is-moving' : ''}">
          <span>${escapeHtml(lineLabels[index])}</span>
          <span class="${lineClass}">${segments}</span>
          <span>${escapeHtml(text)}</span>
        </div>
      `;
    }).join('');
  }

  function renderResult() {
    const box = $('#mbpLiuyaoResult');
    if (!box) return;
    const result = getResult();
    if (!result) {
      forgetReading();
      box.innerHTML = `
        <section class="mbp-liuyao-empty-preview" aria-label="解读结果预览">
          <span>结果预览</span>
          <strong>投满 6 爻后生成</strong>
          <div>
            <em>本卦</em>
            <em>变卦</em>
            <em>动爻</em>
            <em>卦辞</em>
            <em>AI 解卦</em>
          </div>
          <p>先看本卦，再看动爻与变卦。</p>
        </section>
      `;
      return;
    }
    const movingText = formatMovingText(result.movingLines);
    const text = result.question
      ? `${result.question}${/[。！？!?]$/.test(result.question) ? '' : '。'}`
      : '未填写。';
    const primaryOriginal = getZhouyiOriginal(result.primary);
    const changedOriginal = getZhouyiOriginal(result.changed);
    const image = (hex, label) => {
      const src = getHexImageSrc(hex?.no);
      return src ? `<img class="mbp-liuyao-hex-image" src="${escapeHtml(src)}" alt="${escapeHtml(`${label} ${hex?.name || ''}`)}" loading="${window.liuyaoTable ? 'eager' : 'lazy'}">` : '';
    };
    const miniHex = (changed = false) => `
      <span class="mbp-liuyao-minihex" aria-hidden="true">
        ${[5, 4, 3, 2, 1, 0].map((index) => {
          const line = result.lines[index];
          const broken = changed && line?.moving ? line.changedBroken : line?.broken;
          return `<i class="${broken ? 'is-yin' : 'is-yang'} ${line?.moving ? 'is-moving' : ''}"><b></b>${broken ? '<b></b>' : ''}</i>`;
        }).join('')}
      </span>
    `;
    const original = (item) => `
      <div class="mbp-liuyao-original">
        <b>${escapeHtml(item.label)}</b>
        <p>${escapeHtml(item.text)}</p>
        <small>${escapeHtml(item.source)}</small>
      </div>
    `;
    const pairCard = (label, hex, originalItem, changed = false) => `
      <article class="mbp-liuyao-hex-card">
        <span>${escapeHtml(label)}</span>
        <div>
          <strong>${escapeHtml(hex?.name || label)}</strong>
          ${miniHex(changed)}
        </div>
        ${image(hex, label)}
        ${original(originalItem)}
        <em>${escapeHtml(formatHexMeta(hex))}</em>
      </article>
    `;
    box.innerHTML = `
      <section class="mbp-liuyao-result-hero">
        <span>本卦</span>
        <strong>${escapeHtml(result.primary?.name || '本卦')}</strong>
        <em>${escapeHtml(formatHexMeta(result.primary))}</em>
        <b>${escapeHtml(movingText)}</b>
      </section>
      <div class="mbp-liuyao-result-pair">
        ${pairCard('本卦', result.primary, primaryOriginal, false)}
        ${pairCard('变卦', result.changed, changedOriginal, true)}
      </div>
      <article class="mbp-liuyao-reading-card${text.length>34?' long':''}">
        <span>所问之事</span>
        <strong>${escapeHtml(text)}</strong>
      </article>
      <article class="mbp-liuyao-reading-card is-lines">
        <span>六爻明细</span>
        <div>
          ${result.lines.map(line => `
            <em class="${line.moving ? 'moving' : ''}">${escapeHtml(line.label + ' ' + line.value + line.name + (line.mark || ''))}<span>${escapeHtml(line.coins.map(getCoinFaceLabel).join('　'))}</span></em>
          `).join('')}
        </div>
      </article>
      <article class="mbp-liuyao-ai-card">
        <span>AI 解卦</span>
        <strong>${conversation ? "可继续查看本次解读和追问" : "交给许大师解读，使用对话额度"}</strong>
        <p>本卦：${escapeHtml(primaryOriginal.text)}${result.changed?.name !== result.primary?.name ? `<br>变卦：${escapeHtml(changedOriginal.text)}` : ''}</p>
        <button type="button" id="lyReturn" class="ly-tool">返回起卦台</button>
        <button type="button" id="lyRestart" class="ly-tool">重新起卦</button>
        <button type="button" id="mbpLiuyaoAskXu">${conversation ? "继续解卦" : "开始 AI 解卦"}</button>
      </article>
    `;
  }

  function renderModePanel() {
    const panel = $('#mbpLiuyaoModePanel');
    if (!panel) return;
    const progress = getProgress();
    const gate = normalizeGate(state.questionGate, state.question);
    const ready = Boolean(gate?.allowed);
    const exhausted = normalizeQuota(state.quota).remaining <= 0 && !ready;
    const hasQuestion = Boolean(normalizeQuestion(state.question));
    const disabled = state.gateLoading || exhausted || !hasQuestion || !ready;
    const lockText = exhausted
      ? '今日已满，明天再占。'
      : state.gateLoading
        ? '正在审题。'
        : !hasQuestion
          ? '先写一件事。'
          : '先提交占问。';
    const activeHint = !ready && state.error ? state.error : '';
    if (state.mode !== 'manual') {
      panel.innerHTML = `
        <div class="mbp-liuyao-online-card ${disabled ? 'is-locked' : ''}">
          <strong>动态投币</strong>
          <span class="${disabled ? 'is-lock' : ''}">${disabled ? lockText : (activeHint || `投第 ${Math.min(progress + 1, 6)} 爻`)}</span>
        </div>
      `;
      return;
    }
    ensureManualRows();
    while (state.casts.length < 6) state.casts.push(null);
    const activeIndex = state.casts.findIndex((cast) => !cast);
    const complete = activeIndex < 0;
    const currentIndex = complete ? 5 : activeIndex;
    const currentCoins = complete ? [] : state.manualCoins[currentIndex];
    const currentCast = complete ? null : makeCastFromCoins(currentCoins, { manual: true });
    const renderFaceButton = (lineIndex, coinIndex, value, current) => `
      <button type="button"
        class="${current === value ? 'is-active' : ''}"
        data-manual-coin="${value}"
        data-line-index="${lineIndex}"
        data-coin-index="${coinIndex}"
        ${disabled ? 'disabled' : ''}>${escapeHtml(getCoinFaceLabel(value))}</button>
    `;
    panel.innerHTML = `
      <div class="mbp-liuyao-manual-card ${disabled ? 'is-disabled is-locked' : ''}">
        <div class="mbp-liuyao-manual-head">
          <div>
            <span>真实铜钱录入</span>
            <strong>逐爻填三枚铜钱</strong>
          </div>
          <em>${progress}/6</em>
        </div>
        ${complete ? `
          <div class="mbp-liuyao-manual-done">
            <strong>六爻已录完</strong>
            <span>可看本卦、变卦和动爻。</span>
            <button type="button" data-manual-clear-last ${disabled ? 'disabled' : ''}>重录上一爻</button>
          </div>
        ` : `
          <div class="mbp-liuyao-manual-current">
            <div>
              <strong>${escapeHtml(lineLabels[currentIndex])}</strong>
              <em>本爻 ${currentCoins.filter(Boolean).length}/3 枚</em>
            </div>
            <p>${disabled ? lockText : (activeHint || (currentCast ? `本爻：${currentCast.value} ${currentCast.name}` : '依次录入三枚铜钱。'))}</p>
            <div class="mbp-liuyao-manual-coins">
              ${[0, 1, 2].map((coinIndex) => `
                <div>
                  <i>第 ${coinIndex + 1} 枚</i>
                  <span>
                    ${renderFaceButton(currentIndex, coinIndex, 3, currentCoins[coinIndex])}
                    ${renderFaceButton(currentIndex, coinIndex, 2, currentCoins[coinIndex])}
                  </span>
                </div>
              `).join('')}
            </div>
            <div class="mbp-liuyao-manual-actions">
              <button type="button" data-manual-clear-line="${currentIndex}" ${disabled || !currentCoins.some(Boolean) ? 'disabled' : ''}>清空本爻</button>
              <button type="button" data-manual-confirm="${currentIndex}" ${disabled || !currentCast ? 'disabled' : ''}>${currentIndex >= 5 ? '确认成卦' : '确认本爻'}</button>
            </div>
          </div>
        `}
        ${progress ? `
          <div class="mbp-liuyao-manual-history">
            <span>已录入</span>
            <div>${state.casts.map((cast, index) => cast ? `<i>${escapeHtml(`${lineLabels[index]} ${cast.value}${cast.name}${cast.mark || ''}`)}</i>` : '').join('')}</div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function syncProgress(count) {
    const progressText = $('#mbpLiuyaoProgressText');
    const progressBar = $('#mbpLiuyaoProgressBar');
    if (progressText) progressText.textContent = count >= 6 ? '完成' : `${count}/6`;
    if (progressBar) progressBar.style.width = `${Math.min(100, Math.max(0, count / 6 * 100))}%`;
    const hasQuestion = Boolean(String($('#mbpLiuyaoQuestion')?.value || state.question || '').trim());
    document.querySelectorAll('[data-liuyao-step]').forEach((step) => {
      const key = step.dataset.liuyaoStep;
      step.classList.toggle('is-active',
        (key === 'question' && !hasQuestion)
        || (key === 'cast' && hasQuestion && count < 6)
        || (key === 'read' && count >= 6));
    });
  }

  function render() {
    const count = getProgress();
    const toss = $('#mbpLiuyaoToss');
    const auto = $('#mbpLiuyaoAuto');
    const quota = $('#mbpLiuyaoQuota');
    const gateTags = $('#mbpLiuyaoGateTags');
    const gateInline = $('#mbpLiuyaoGateInline');
    const gateBadge = $('#mbpLiuyaoGateBadge');
    const gateStatus = $('#mbpLiuyaoGateStatus');
    const gateSubmit = $('#mbpLiuyaoSubmitQuestion');
    const gate = normalizeGate(state.questionGate, state.question);
    const submitMeta = getGateSubmitMeta();
    const gateStatusMeta = getGateStatus();
    const ready = Boolean(gate?.allowed);
    const exhausted = normalizeQuota(state.quota).exhausted && !ready;
    if (gateTags) {
      gateTags.innerHTML = getGateTags().map((item) => `<span>${escapeHtml(item)}</span>`).join('');
    }
    if (gateBadge) {
      gateBadge.textContent = gateStatusMeta.badge;
      gateBadge.dataset.tone = gateStatusMeta.tone || 'hint';
    }
    if (gateInline) {
      gateInline.dataset.tone = gateStatusMeta.tone || 'hint';
    }
    if (gateStatus) {
      gateStatus.textContent = gateStatusMeta.text;
      gateStatus.dataset.tone = gateStatusMeta.tone || 'hint';
    }
    if (gateSubmit) {
      gateSubmit.textContent = submitMeta.label;
      gateSubmit.disabled = submitMeta.disabled;
      ['is-loading', 'is-approved', 'is-rejected'].forEach((className) => gateSubmit.classList.remove(className));
      if (submitMeta.state === 'loading') gateSubmit.classList.add('is-loading');
      if (submitMeta.state === 'approved') gateSubmit.classList.add('is-approved');
      if (submitMeta.state === 'rejected') gateSubmit.classList.add('is-rejected');
    }
    if (toss) {
      toss.disabled = state.mode !== 'online' || !normalizeQuestion(state.question) || !ready || state.gateLoading || state.tossAnimation?.active || exhausted || count >= 6;
      toss.textContent = state.gateLoading ? '审题中…'
        : !normalizeQuestion(state.question) ? '先写问题'
          : !ready ? '提交占问'
          : state.mode !== 'online' ? '手动录入中'
            : count >= 6 ? '已成卦' : `投第 ${count + 1} 爻`;
      if (exhausted) toss.textContent = '今日已满';
    }
    if (auto) {
      auto.disabled = state.mode !== 'online' || !normalizeQuestion(state.question) || !ready || state.gateLoading || state.tossAnimation?.active || exhausted || count >= 6;
      auto.textContent = exhausted ? '今日已满' : '一键成卦';
    }
    document.querySelectorAll('[data-liuyao-mode]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.liuyaoMode === state.mode);
      if (window.liuyaoTable) button.disabled = Boolean(state.tossAnimation?.active);
    });
    if (quota) {
      const daily = normalizeQuota(state.quota);
      quota.textContent = state.quotaLoading ? '确认中…' : `今日 ${daily.used}/${daily.limit}`;
      quota.classList.toggle('is-empty', daily.remaining <= 0);
    }
    if (window.liuyaoTable) {
      if (ready && state.gateLoading === false && $('#mbpLiuyaoQuestion') !== document.activeElement) {
        $('#mbpLiuyaoQuestion').scrollTop = 0;
      }
      $('#mbpLiuyaoQuestion').readOnly = Boolean(state.tossAnimation?.active);
      $('#lyCapture').disabled = Boolean(state.tossAnimation?.active);
    }
    syncProgress(count);
    renderModePanel();
    renderCoins();
    renderStack();
    renderResult();
  }

  function reset() {
    cancelTossFrame();
    questionText();
    state.casts = [];
    state.manualCoins = Array.from({ length: 6 }, () => LIUYAO_MANUAL_EMPTY_COINS.slice());
    state.lastCoins = [];
    state.error = '';
    state.statusTone = '';
    state.questionGate = null;
    state.gateLoading = false;
    state.tossAnimation = null;
    state.drag = null;
    window.liuyaoTable?.reset();
    render();
  }

  async function submitQuestion() {
    const question = questionText();
    if (!question) {
      state.error = '请先输入想问的事。';
      state.statusTone = 'hint';
      render();
      $('#mbpLiuyaoQuestion')?.focus();
      return false;
    }
    if (normalizeQuota(state.quota).remaining <= 0) {
      state.error = '今日已满，明天再占。';
      state.statusTone = 'error';
      render();
      return false;
    }

    state.gateLoading = true;
    state.error = '正在审题。';
    state.statusTone = 'loading';
    render();
    try {
      const gate = normalizeGate(await reviewQuestion(question), question);
      state.questionGate = gate;
      if (gate?.quota) state.quota = normalizeQuota(gate.quota);
      if (gate?.allowed) {
        state.error = gate.reason || '可起卦。';
        state.statusTone = 'ok';
        return true;
      }
      state.error = `${gate?.reason || '问题不清。'}${gate?.suggestion ? ` ${gate.suggestion}` : ''}`;
      state.statusTone = 'error';
      $('#mbpLiuyaoQuestion')?.focus();
      return false;
    } catch (_err) {
      state.error = '提交失败，请稍后重试。';
      state.statusTone = 'error';
      return false;
    } finally {
      state.gateLoading = false;
      render();
    }
  }

  async function ensureQuestionAllowed() {
    const question = questionText();
    const cached = normalizeGate(state.questionGate, question);
    if (cached?.allowed) {
      state.error = cached.reason || '可起卦。';
      state.statusTone = 'ok';
      return true;
    }
    if (!question) {
      state.error = '先写一件事。';
      state.statusTone = 'hint';
      render();
      $('#mbpLiuyaoQuestion')?.focus();
      return false;
    }
    if (normalizeQuota(state.quota).remaining <= 0) {
      state.error = '今日已满，明天再占。';
      state.statusTone = 'error';
      render();
      return false;
    }
    state.error = cached && cached.allowed === false
      ? '请修改后重提。'
      : '先提交占问。';
    state.statusTone = 'hint';
    render();
    $('#mbpLiuyaoQuestion')?.focus();
    return false;
  }

  function placeNextCast(cast) {
    const index = state.casts.findIndex((item) => !item);
    if (index >= 0) state.casts[index] = cast;
    else state.casts.push(cast);
    state.casts = state.casts.slice(0, 6);
    state.lastCoins = cast.coins;
    return index >= 0 ? index : state.casts.length - 1;
  }

  async function tossLine(power = LIUYAO_DEFAULT_POWER, gesture = {}) {
    if (state.tossAnimation?.active) return;
    if (!await ensureQuestionAllowed()) return;
    if (getProgress() >= 6) return;
    const normalizedPower = normalizePowerValue(typeof power === 'number' ? power : LIUYAO_DEFAULT_POWER);
    state.mode = 'online';
    const cast = makeCast({ power: normalizedPower });
    const lineIndex = state.casts.findIndex((item) => !item);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    state.tossAnimation = {
      active: true,
      cast,
      keyboard: gesture.keyboard,
      lineIndex: lineIndex >= 0 ? lineIndex : getProgress(),
      power: Math.round(normalizedPower * 100),
      startedAt: performance.now(),
      duration: reducedMotion ? 520 : Math.round(LIUYAO_TOSS_ANIMATION_MS + (normalizedPower * 220)),
      motions: makeCoinMotions(cast.coins, normalizedPower, gesture),
    };
    state.lastCoins = cast.coins;
    render();
    startTossAnimationLoop();
  }

  async function autoCast() {
    if (!await ensureQuestionAllowed()) return;
    state.mode = 'online';
    if (window.liuyaoTable && !matchMedia('(prefers-reduced-motion:reduce)').matches && getProgress() < 6) {
      const batch = Array.from({ length: 6 - getProgress() }, () => makeCast());
      const cast = batch.pop();
      state.tossAnimation = {
        active: true, batch, cast, nextLine: 1 - batch.length * .08,
        power: LIUYAO_DEFAULT_POWER * 100, startedAt: performance.now(), duration: 1610,
        motions: makeCoinMotions(cast.coins, LIUYAO_DEFAULT_POWER),
      };
      render();
      startTossAnimationLoop();
      return;
    }
    while (getProgress() < 6) {
      const cast = makeCast();
      placeNextCast(cast);
    }
    render();
  }

  function setMode(mode) {
    if (mode !== 'manual' && mode !== 'online') return;
    state.mode = mode;
    state.error = '';
    state.statusTone = '';
    render();
  }

  async function setManualCoin(lineIndex, coinIndex, face) {
    if (!await ensureQuestionAllowed()) return;
    ensureManualRows();
    const line = Math.max(0, Math.min(5, Math.round(Number(lineIndex) || 0)));
    const coin = Math.max(0, Math.min(2, Math.round(Number(coinIndex) || 0)));
    const value = Number(face) === 2 ? 2 : 3;
    state.mode = 'manual';
    while (state.casts.length < 6) state.casts.push(null);
    state.manualCoins[line][coin] = value;
    state.casts[line] = null;
    state.lastCoins = state.manualCoins[line].filter(Boolean);
    render();
  }

  async function confirmManualLine(lineIndex) {
    if (!await ensureQuestionAllowed()) return;
    ensureManualRows();
    const line = Math.max(0, Math.min(5, Math.round(Number(lineIndex) || 0)));
    const cast = makeCastFromCoins(state.manualCoins[line], { manual: true });
    if (!cast) return;
    state.mode = 'manual';
    while (state.casts.length < 6) state.casts.push(null);
    state.casts[line] = cast;
    state.manualCoins[line] = cast.coins.slice();
    state.lastCoins = cast.coins;
    state.error = line >= 5 ? '六爻已成。' : `已录${lineLabels[line]}，继续${lineLabels[line + 1]}。`;
    state.statusTone = 'ok';
    render();
  }

  function clearManualLine(lineIndex) {
    ensureManualRows();
    const line = Math.max(0, Math.min(5, Math.round(Number(lineIndex) || 0)));
    state.mode = 'manual';
    while (state.casts.length < 6) state.casts.push(null);
    state.manualCoins[line] = LIUYAO_MANUAL_EMPTY_COINS.slice();
    state.casts[line] = null;
    state.lastCoins = [];
    render();
  }

  function clearLastManualLine() {
    ensureManualRows();
    state.mode = 'manual';
    while (state.casts.length < 6) state.casts.push(null);
    for (let line = 5; line >= 0; line -= 1) {
      if (state.casts[line]) {
        state.manualCoins[line] = LIUYAO_MANUAL_EMPTY_COINS.slice();
        state.casts[line] = null;
        state.lastCoins = [];
        render();
        return;
      }
    }
  }

  // The desktop reading stays attached to this cast. Never use a chart or
  // the mobile app's shared sessionStorage slot to resolve its context.
  let conversation = null;

  function chatAccount() {
    try { return JSON.parse(localStorage.getItem(AUTH_SESSION_KEY))?.user?.id || ''; }
    catch (_) { return ''; }
  }

  async function chatToken(chat, signal) {
    let session;
    try { session = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY)); }
    catch (_) { return ''; }
    if (!session?.refresh_token || !session.expires_at || session.expires_at * 1000 > Date.now() + 60000) {
      return session?.access_token || '';
    }
    const response = await fetch(getAiBackendBase() + '/api/auth/refresh', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
      body: JSON.stringify({ refreshToken: session.refresh_token }),
    });
    const data = await response.json();
    if (conversation !== chat || chatAccount() !== chat.account) throw new Error('会话已切换');
    if (session.access_token !== getStoredAuthToken()) return getStoredAuthToken();
    if (!response.ok || !data.session?.access_token || data.session.user?.id !== chat.account) {
      throw new Error('登录已过期，请重新登录。');
    }
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(data.session));
    return data.session.access_token;
  }

  function returnToCast() {
    if (conversation && history.state?.lyXu === conversation.context.recordId) history.back();
    else leaveReading();
  }

  function leaveReading() {
    document.body.classList.remove('ly-talking');
    $('#lyXu').hidden = true;
    $('#mbpLiuyaoBack').textContent = '‹ 返回';
    $('#lyCaptureLabel').textContent = '保存截图';
    $('#mbpLiuyaoAskXu')?.focus({ preventScroll: true });
  }

  function forgetReading() {
    if (!conversation) return;
    conversation.controller?.abort();
    conversation = null;
    leaveReading();
    const ask = $('#mbpLiuyaoAskXu');
    if (ask) {
      ask.textContent = '开始 AI 解卦';
      $('.mbp-liuyao-ai-card strong').textContent = '交给许大师解读，使用对话额度';
    }
    $('#lyXuLog').replaceChildren();
    $('#lyXuInput').value = '';
    $('#lyXuQuota').textContent = '';
  }

  function addTurn(role, text) {
    const log = $('#lyXuLog');
    const row = document.createElement('div');
    row.className = 'ly-' + role;
    row.textContent = text;
    log.append(row);
    log.scrollTop = log.scrollHeight;
    return row;
  }

  function showAnswer(node, text) {
    node.className = 'ly-answer';
    node.replaceChildren();
    // Only bold spans and line breaks are formatted. Model text is never HTML.
    text.split(/(\*\*[^*\n]+\*\*)/g).forEach((part,i) => {
      if (i%2 === 0) node.append(part);
      else {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2,-2);
        node.append(strong);
      }
    });
  }

  function syncChatControls() {
    const input = $('#lyXuInput');
    const busy = Boolean(conversation?.busy);
    $('#lyXuSend').disabled = busy || !input.value.trim();
    for (const button of document.querySelectorAll('#lyXuAsk button')) button.disabled = busy;
    $('#lyXuLog').setAttribute('aria-busy', String(busy));
  }

  function chatPayload(chat, message) {
    const ctx = chat.context;
    const language = {
      responseLanguage: 'zh-Hans', responseLanguageName: 'Simplified Chinese',
      responseLanguageInstruction: 'Return all titles, summaries, sections, and final answers in Simplified Chinese.',
    };
    const question = message || ctx.question;
    let languageCode = 'zh-Hans';
    try { languageCode = localStorage.getItem('wentian-app-language-v1') || languageCode; } catch (_) {}
    if (/(?:英文|英语|英語|in English)/i.test(question) || (/[a-z]{2}/i.test(question) && !/[\u3400-\u9fff]/.test(question))) languageCode = 'en';
    if (/(?:繁体|繁體|in traditional Chinese)/i.test(question)) languageCode = 'zh-Hant';
    if (/(?:简体|簡體|用中文|in simplified Chinese)/i.test(question)) languageCode = 'zh-Hans';
    if (languageCode === 'zh-Hant' || languageCode === 'en') {
      language.responseLanguage = languageCode;
      language.responseLanguageName = languageCode === 'en' ? 'English' : 'Traditional Chinese';
      language.responseLanguageInstruction = 'Return all titles, summaries, sections, and final answers in ' + language.responseLanguageName + '.';
    }
    const data = {
      chartRecordId: ctx.recordId, chatMode: 'liuyao', divinationContext: ctx,
      ...language, extraParams: language, transientState: chat.transient,
    };
    data.chartData = {
      chartRecordId: ctx.recordId, chatMode: data.chatMode, source: '六爻占卜',
      divinationContext: ctx, ...language,
    };
    if (message) {
      data.displayMessage = message;
      data.message = [
        '【六爻占卜追问】',
        '请按六爻占卜专批来断，围绕所问之事、本卦、变卦、动爻和页面初判回答；不要提紫微或命盘。',
        '所问之事：' + ctx.question, '起卦时间：' + ctx.castAtText,
        '本卦：' + ctx.primaryText, '变卦：' + ctx.changedText,
        '动爻：' + ctx.movingText, '六爻：' + ctx.linesText,
        '本卦原文：' + ctx.primaryOriginalText, '变卦原文：' + ctx.changedOriginalText,
        '页面初判：' + ctx.advice,
        '回答格式：先断这件事，再讲变化点，再给应对和取舍。不要说“结合命盘”。',
        '我的追问：' + message,
      ].join('\n');
    }
    return data;
  }

  async function chatRequest(chat, action, message) {
    const controller = new AbortController();
    chat.controller = controller;
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const headers = { 'Content-Type': 'application/json' };
      const client = getClientId();
      if (client !== 'anonymous') headers['X-Wentian-Client-Id'] = client;
      const token = await chatToken(chat, controller.signal);
      if (conversation !== chat || chatAccount() !== chat.account) throw new Error('会话已切换');
      if (token) headers.Authorization = 'Bearer ' + token;
      const response = await fetch(getAiBackendBase() + '/api/ai/chat/' + action, {
        method: 'POST', headers, signal: controller.signal,
        body: JSON.stringify(chatPayload(chat, message)),
      });
      const data = await response.json();
      if (chat !== conversation || chat.account !== chatAccount()) throw new Error('会话已切换');
      const q = data.quota;
      if (q) {
        const daily = q.quotaMode ? q.quotaMode === 'daily' : q.isMember;
        const left = (daily ? q.dailyRemaining : q.lifetimeRemaining) ?? q.remaining;
        $('#lyXuQuota').textContent = q.testingUnlimited ? '体验中'
          : left == null ? '' : '对话剩余 ' + left + ' 次';
      }
      if (!response.ok || data.error) {
        throw new Error(data.code === 'AI_DAILY_GENERATION_LIMIT' ? '今日生成次数已达上限，请明天再试。'
          : response.status === 401 ? '登录已过期，请重新登录。' : '这次没有收到回复，请重试。');
      }
      if (data.transientState) chat.transient = data.transientState;
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function sendReading(text) {
    const chat = conversation;
    const message = text.trim();
    if (!chat || chat.busy || !message || chat.account !== chatAccount()) return;
    chat.busy = true;
    const input = $('#lyXuInput');
    if (input.value.trim() === message) input.value = '';
    syncChatControls();
    const log = $('#lyXuLog');
    const user = addTurn('user', message);
    const row = addTurn('pending', '许大师正在解读…');
    try {
      if (!chat.connected) {
        await chatRequest(chat, 'session');
        if (chat !== conversation) return;
        chat.connected = true;
      }
      window.yuetianTrack?.('ai_question_submit', {surface:'liuyao_desktop', chat_mode:'liuyao'});
      const data = await chatRequest(chat, 'send', message);
      if (chat !== conversation) return;
      const answer = data.reply || data.answer || data.content || data.message;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('暂时没有收到完整解读，请重试。');
      showAnswer(row, answer.trim());
      if (data.quotaExceeded) {
        const member = document.createElement('a');
        member.href = '/yl.html?source=liuyao-desktop#member';
        member.target = '_blank';
        member.rel = 'noopener';
        member.textContent = '查看会员权益';
        row.append(member);
      } else {
        window.yuetianTrack?.('ai_answer_success', {surface:'liuyao_desktop', chat_mode:'liuyao'});
      }
    } catch (err) {
      if (chat !== conversation) return;
      row.className = 'ly-error';
      row.textContent = err.name === 'AbortError' ? '等待超时，请稍后再试。'
        : err instanceof TypeError || err instanceof SyntaxError ? '暂时无法连接，请检查网络后重试。' : err.message;
      if (!input.value.trim()) input.value = message;
    } finally {
      if (chat === conversation) {
        chat.busy = false;
        syncChatControls();
        // Start at this answer, even if it spans several screens.
        if (document.body.classList.contains('ly-talking')) {
          log.scrollTop += user.getBoundingClientRect().top - log.getBoundingClientRect().top - 16;
        }
      }
    }
  }

  function showReadingChat(context) {
    const firstVisit = !conversation;
    if (firstVisit) conversation = {
      context, account: chatAccount(), transient: null, connected: false, busy: false,
    };
    if (history.state?.lyXu !== context.recordId) {
      history.pushState({ lyXu: context.recordId }, '', location.href);
    }
    document.body.classList.add('ly-talking');
    $('#lyXu').hidden = false;
    $('#mbpLiuyaoBack').textContent = '‹ 返回卦象';
    $('#lyCaptureLabel').textContent = '保存卦象';
    $('#mbpLiuyaoAskXu').textContent = '继续解卦';
    $('.mbp-liuyao-ai-card strong').textContent = '可继续查看本次解读和追问';
    $('#lyXuInput').focus({preventScroll:true});
    syncChatControls();
    if (firstVisit) sendReading(context.question);
  }

  function bindReadingChat() {
    $('#lyXuInput').addEventListener('input', syncChatControls);
    $('#lyXuInput').addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      sendReading(event.currentTarget.value);
    });
    $('#lyXuForm').addEventListener('submit', event => {
      event.preventDefault();
      sendReading($('#lyXuInput').value);
    });
    $('#lyXuAsk').addEventListener('click', event => {
      const button = event.target.closest('[data-ask]');
      if (button) sendReading(button.dataset.ask);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.body.classList.contains('ly-talking')) returnToCast();
    });
    window.addEventListener('popstate', event => {
      if (!conversation || !document.body.classList.contains('ly-finished')) return;
      if (event.state?.lyXu === conversation.context.recordId) showReadingChat(conversation.context);
      else leaveReading();
    });
    window.addEventListener('storage', () => {
      if (conversation && conversation.account !== chatAccount()) forgetReading();
    });
  }

  function openXuChat() {
    const result = getResult();
    if (!result) return;
    if (conversation) {
      showReadingChat(conversation.context);
      return;
    }
    const primaryReading = getHexReading(result.primary);
    const changedReading = getHexReading(result.changed);
    const primaryOriginal = getZhouyiOriginal(result.primary);
    const changedOriginal = getZhouyiOriginal(result.changed);
    const movingText = formatMovingText(result.movingLines);
    const context = {
      type: 'liuyao',
      recordId: makeUuid(),
      title: `六爻占卜：${result.primary?.name || '本卦'}${result.movingLines.length ? ` 之 ${result.changed?.name || '变卦'}` : ''}`,
      summaryLine: movingText,
      question: result.question,
      createdAt: Date.now(),
      castAtText: new Date(result.lines[5].at || Date.now()).toLocaleString('zh-CN', { hour12: false }),
      primaryText: `${formatHexMeta(result.primary)} ${result.primary?.name || ''}`,
      changedText: `${formatHexMeta(result.changed)} ${result.changed?.name || ''}`,
      movingText,
      linesText: result.lines.map((line) => `${line.label}:${line.value}${line.name}${line.mark || ''}`).join('；'),
      primaryOriginalText: primaryOriginal.text,
      changedOriginalText: changedOriginal.text,
      primaryTip: firstReadableSentence(primaryReading.summary, '先看本卦所处局面。'),
      changedTip: result.movingLines.length ? firstReadableSentence(changedReading.summary, '变卦看后续走向。') : '无动爻时变卦与本卦同体，重在守当前局面。',
      advice: '先看本卦定当前，动爻看变化，变卦看趋势。',
    };
    if (document.body.classList.contains('ly-finished')) {
      showReadingChat(context);
      return;
    }
    try {
      sessionStorage.setItem(XU_CONTEXT_KEY, JSON.stringify(context));
    } catch (_err) {}
    window.location.href = './wentian-app.html#screen-4';
  }

  async function saveDesktopPicture() {
    const table = window.liuyaoTable;
    if (!table || state.tossAnimation?.active || !state.questionGate?.allowed) return;
    const result = document.body.classList.contains('ly-finished') ? getResult() : null;
    const art = document.querySelectorAll('#mbpLiuyaoResult .mbp-liuyao-hex-image');
    const picture = {
      question: state.question,
      progress: getProgress(),
      moving: result && formatMovingText(result.movingLines),
      lines: lineLabels.map((label, i) => {
        const cast = state.casts[i];
        return { label, ...cast, faces: cast?.coins.map(getCoinFaceLabel).join('   ') };
      }),
      cards: result && [result.primary, result.changed].map((hex, i) => ({
        title: hex.name, meta: formatHexMeta(hex), original: getZhouyiOriginal(hex), art: art[i],
      })),
    };
    if (result && Array.from(art).some(img => !img.complete)) {
      await Promise.race([
        Promise.allSettled(Array.from(art, img => img.decode())),
        new Promise(resolve => setTimeout(resolve, 2000)),
      ]);
    }
    table.savePicture(picture);
  }

  function bindEvents() {
    bindReadingChat();
    $('#lyCapture')?.addEventListener('click', saveDesktopPicture);
    $('#mbpLiuyaoBack')?.addEventListener('click', (event) => {
      if (document.body.classList.contains('ly-talking')) {
        event.preventDefault();
        returnToCast();
        return;
      }
      if (window.history.length > 1) {
        event.preventDefault();
        window.history.back();
      }
    });
    $('#mbpLiuyaoQuestion')?.addEventListener('input', () => {
      const nextQuestion = normalizeQuestion($('#mbpLiuyaoQuestion')?.value || '');
      const hadGate = Boolean(state.questionGate);
      if (state.question !== nextQuestion) {
        window.liuyaoTable?.reset();
        state.drag = null;
      }
      if (state.question !== nextQuestion && state.casts.length) {
        state.casts = [];
        state.manualCoins = Array.from({ length: 6 }, () => LIUYAO_MANUAL_EMPTY_COINS.slice());
        state.lastCoins = [];
      }
      state.question = nextQuestion;
      state.questionGate = null;
      state.error = nextQuestion && hadGate ? '改好后重提。' : '';
      state.statusTone = nextQuestion && hadGate ? 'hint' : '';
      render();
    });
    $('#mbpLiuyaoSubmitQuestion')?.addEventListener('click', submitQuestion);
    $('#mbpLiuyaoToss')?.addEventListener('click', tossLine);
    $('#mbpLiuyaoAuto')?.addEventListener('click', autoCast);
    $('#mbpLiuyaoReset')?.addEventListener('click', reset);
    document.addEventListener('click', (event) => {
      const modeButton = event.target.closest('[data-liuyao-mode]');
      if (modeButton) {
        setMode(modeButton.dataset.liuyaoMode);
        return;
      }
      const manualCoin = event.target.closest('[data-manual-coin]');
      if (manualCoin) {
        setManualCoin(manualCoin.dataset.lineIndex, manualCoin.dataset.coinIndex, manualCoin.dataset.manualCoin);
        return;
      }
      const manualConfirm = event.target.closest('[data-manual-confirm]');
      if (manualConfirm) {
        confirmManualLine(manualConfirm.dataset.manualConfirm);
        return;
      }
      const manualClearLine = event.target.closest('[data-manual-clear-line]');
      if (manualClearLine) {
        clearManualLine(manualClearLine.dataset.manualClearLine);
        return;
      }
      if (event.target.closest('[data-manual-clear-last]')) {
        clearLastManualLine();
        return;
      }
      if (event.target.closest('#mbpLiuyaoAskXu')) {
        openXuChat();
      }
    });
    document.addEventListener('pointerdown', (event) => {
      const stage = event.target.closest('#mbpLiuyaoCoinStage');
      if (event.button !== 0 || !event.isPrimary || !stage || stage.getAttribute('aria-disabled') === 'true' || state.tossAnimation?.active) return;
      state.drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, pull: 0, maxPull: 0, lateral: 0, ready: false };
      stage.setPointerCapture?.(event.pointerId);
      renderCoins();
    });
    document.addEventListener('pointermove', (event) => {
      if (!state.drag || state.drag.id !== event.pointerId) return;
      const pull = Math.max(0, Math.min(LIUYAO_PULL_MAX, Math.round(state.drag.startY - event.clientY)));
      const lateral = clamp(event.clientX - state.drag.startX, -LIUYAO_DRAG_X_MAX, LIUYAO_DRAG_X_MAX);
      state.drag.pull = pull;
      state.drag.lateral = lateral;
      state.drag.maxPull = Math.max(state.drag.maxPull || 0, pull);
      state.drag.ready = state.drag.ready || state.drag.maxPull >= Math.round(LIUYAO_PULL_MAX * LIUYAO_READY_POWER);
      renderCoins();
    });
    document.addEventListener('pointerup', (event) => {
      if (!state.drag || state.drag.id !== event.pointerId) return;
      const peakPull = Math.max(state.drag.pull || 0, state.drag.maxPull || 0);
      const power = Math.max(LIUYAO_READY_POWER, Math.min(1, peakPull / LIUYAO_PULL_MAX));
      const shouldToss = peakPull >= Math.round(LIUYAO_PULL_MAX * LIUYAO_READY_POWER);
      const gesture = { lateral: state.drag.lateral || 0, pull: peakPull };
      state.drag = null;
      if (shouldToss) tossLine(power, gesture);
      else if (window.liuyaoTable && peakPull < 5 && Math.abs(gesture.lateral) < 5) tossLine();
      else renderCoins();
    });
    document.addEventListener('pointercancel', (event) => {
      if (!state.drag || state.drag.id !== event.pointerId) return;
      state.drag = null;
      renderCoins();
    });
    document.addEventListener('keydown', (event) => {
      if (event.target?.id === 'mbpLiuyaoCoinStage' && event.target.getAttribute('aria-disabled') !== 'true' && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        tossLine(LIUYAO_DEFAULT_POWER, {keyboard:true});
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    render();
    if (window.SITE_CONFIG?.liuyaoQuotaRefresh === true) refreshQuota();
  });
}());
