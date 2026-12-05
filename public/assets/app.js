/* 汇率转换 — 零依赖单页应用
 * 实时汇率：同源边缘代理 → open.er-api.com → Frankfurter(ECB)
 * 历史数据：Frankfurter（ECB 参考汇率，工作日更新）
 */
(function () {
  'use strict';

  /* ==================== 常量 ==================== */
  var LS = { theme: 'fx:theme', prefs: 'fx:prefs:v1', cache: 'fx:cache:v1' };

  var FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", '
    + '"Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';

  var NAME = {
    USD: '美元', CNY: '人民币', EUR: '欧元', JPY: '日元', GBP: '英镑', HKD: '港币',
    TWD: '新台币', AUD: '澳元', CAD: '加元', CHF: '瑞士法郎', SGD: '新加坡元',
    KRW: '韩元', THB: '泰铢', MYR: '林吉特', RUB: '卢布', INR: '印度卢比',
    AED: '迪拉姆', NZD: '新西兰元', SEK: '瑞典克朗', NOK: '挪威克朗', DKK: '丹麦克朗',
    PHP: '菲律宾比索', VND: '越南盾', IDR: '印尼盾', TRY: '土耳其里拉',
    BRL: '巴西雷亚尔', MXN: '墨西哥比索', ZAR: '南非兰特', SAR: '沙特里亚尔',
    PLN: '波兰兹罗提', CZK: '捷克克朗', HUF: '福林', ILS: '以色列谢克尔',
    EGP: '埃及镑', PKR: '巴基斯坦卢比', BDT: '孟加拉塔卡', NGN: '奈拉',
    UAH: '格里夫纳', KZT: '坚戈', QAR: '卡塔尔里亚尔', KWD: '科威特第纳尔',
    MOP: '澳门元', BND: '文莱元', ISK: '冰岛克朗', RON: '罗马尼亚列伊',
    ARS: '阿根廷比索', CLP: '智利比索', COP: '哥伦比亚比索', PEN: '秘鲁索尔'
  };

  var COMMON = [
    'USD', 'CNY', 'EUR', 'JPY', 'GBP', 'HKD', 'TWD', 'AUD', 'CAD', 'CHF', 'SGD',
    'KRW', 'THB', 'MYR', 'RUB', 'INR', 'AED', 'NZD', 'SEK', 'NOK', 'DKK', 'PHP',
    'VND', 'IDR', 'TRY', 'BRL', 'MXN', 'ZAR', 'SAR', 'PLN'
  ];

  // Frankfurter 覆盖的币种（ECB 参考汇率）
  var FRANKFURTER = {};
  ('AUD BGN BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN '
    + 'MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR').split(' ').forEach(function (c) {
      FRANKFURTER[c] = 1;
    });

  var QUICK = [100, 500, 1000, 5000, 10000];
  var RANGES = [
    { d: 7, label: '7天' },
    { d: 30, label: '30天' },
    { d: 90, label: '90天' },
    { d: 365, label: '1年' }
  ];

  var RATE_SOURCES = [
    {
      id: 'edge',
      url: function () { return './api/rates'; },
      parse: function (j) {
        return j && j.rates ? { base: j.base || 'USD', rates: j.rates, date: j.date || '' } : null;
      }
    },
    {
      id: 'er-api',
      url: function () { return 'https://open.er-api.com/v6/latest/USD'; },
      parse: function (j) {
        if (!j || j.result !== 'success' || !j.rates) return null;
        return { base: j.base_code || 'USD', rates: j.rates, date: toDay(j.time_last_update_utc) };
      }
    },
    {
      id: 'frankfurter',
      url: function () { return 'https://api.frankfurter.dev/v1/latest?base=USD'; },
      parse: function (j) {
        if (!j || !j.rates) return null;
        return { base: j.base || 'USD', rates: j.rates, date: j.date || '' };
      }
    }
  ];

  /* ==================== 状态 ==================== */
  var state = {
    amount: 100,
    from: 'USD',
    to: 'CNY',
    range: 30,
    rates: null,     // { base, R, ts, date, source }
    codes: COMMON.slice(),
    hist: null,      // [{date, v}]
    histToken: 0,
    edgeOk: null,    // null 未探测 / false 不可用
    codesKey: ''
  };

  var histCache = {};
  var hoverIdx = -1;
  var geo = null;

  /* ==================== 工具 ==================== */
  function el(id) { return document.getElementById(id); }

  function toDay(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v).slice(0, 10);
    return d.toISOString().slice(0, 10);
  }

  function fmtNum(n, d) {
    try {
      return new Intl.NumberFormat('zh-CN', {
        minimumFractionDigits: d, maximumFractionDigits: d
      }).format(n);
    } catch (e) { return String(n); }
  }

  function smartFmt(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var a = Math.abs(n), d;
    if (a === 0) d = 2;
    else if (a < 0.001) d = 8;
    else if (a < 0.01) d = 6;
    else if (a < 1) d = 4;
    else if (a < 100) d = 3;
    else d = 2;
    return fmtNum(n, d);
  }

  function decFmt(v) {
    var a = Math.abs(v), d;
    if (a >= 1000) d = 2;
    else if (a >= 100) d = 3;
    else if (a >= 1) d = 4;
    else if (a >= 0.01) d = 5;
    else d = 7;
    return fmtNum(v, d);
  }

  function parseAmount(s) {
    var v = parseFloat(String(s).replace(/,/g, '').replace(/[^\d.\-]/g, ''));
    return isFinite(v) ? v : 0;
  }

  function currName(c) {
    if (NAME[c]) return NAME[c];
    try {
      if (typeof Intl !== 'undefined' && Intl.DisplayNames) {
        var n = new Intl.DisplayNames(['zh-CN'], { type: 'currency' }).of(c);
        if (n && n !== c) return n;
      }
    } catch (e) { /* noop */ }
    return '';
  }

  function label(c) {
    var n = currName(c);
    return n ? c + ' · ' + n : c;
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { /* noop */ }
    return null;
  }

  function fetchJSON(url, ms) {
    return new Promise(function (resolve, reject) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctl) ctl.abort();
        reject(new Error('timeout'));
      }, ms || 8000);

      fetch(url, {
        signal: ctl ? ctl.signal : undefined,
        headers: { Accept: 'application/json' }
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) {
        clearTimeout(timer);
        resolve(j);
      }).catch(function (e) {
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  /* ==================== 汇率数据 ==================== */
  function normalize(base, rates) {
    var R = {}, keys = Object.keys(rates || {});
    for (var i = 0; i < keys.length; i++) {
      var v = Number(rates[keys[i]]);
      if (isFinite(v) && v > 0) R[keys[i].toUpperCase()] = v;
    }
    R[base] = 1;
    if (!R.USD) R.USD = 1;
    return R;
  }

  function loadRates(opts) {
    opts = opts || {};

    var cached = readCache();
    if (cached) {
      state.rates = cached;
      applyCodes();
      render(false);
    }

    var i = 0;
    function next() {
      var sources = RATE_SOURCES.filter(function (s) {
        return !(s.id === 'edge' && state.edgeOk === false);
      });

      if (i >= sources.length) {
        setBadge(state.rates ? '离线 · 数据来自缓存' : '汇率获取失败', true);
        if (!state.hist) loadHistory();
        checkAlerts();
        return;
      }

      var src = sources[i++];
      fetchJSON(src.url(), 9000).then(function (j) {
        var res = src.parse(j);
        if (!res) throw new Error('bad payload');
        var R = normalize(res.base, res.rates);
        if (Object.keys(R).length < 20) throw new Error('too few rates');

        if (src.id === 'edge') state.edgeOk = true;
        state.rates = {
          base: 'USD', R: R, ts: Date.now(),
          date: res.date || toDay(new Date()), source: src.id
        };
        writeCache(state.rates);
        applyCodes();
        render(false);
        setBadge('');
        if (!opts.skipHistory) loadHistory();
        checkAlerts();
      }).catch(function () {
        if (src.id === 'edge') state.edgeOk = false;
        next();
      });
    }
    next();
  }

  function readCache() {
    try {
      var c = JSON.parse(store(LS.cache) || 'null');
      if (!c || !c.R || !c.ts) return null;
      if (Date.now() - c.ts > 3 * 864e5) return null;
      return c;
    } catch (e) { return null; }
  }

  function writeCache(obj) {
    try {
      store(LS.cache, JSON.stringify(obj));
    } catch (e) { /* quota exceeded */ }
  }

  /* ==================== 货币列表 ==================== */
  function applyCodes() {
    var avail = state.rates ? state.rates.R : null;
    var seen = {};
    var list = [];

    COMMON.forEach(function (c) {
      if (!avail || avail[c]) { seen[c] = 1; list.push(c); }
    });

    if (avail) {
      Object.keys(avail).forEach(function (c) {
        if (!seen[c] && /^[A-Z]{3}$/.test(c)) { seen[c] = 1; list.push(c); }
      });
    }

    var common = list.filter(function (c) { return COMMON.indexOf(c) > -1; });
    var rest = list.filter(function (c) { return COMMON.indexOf(c) === -1; }).sort();
    state.codes = common.concat(rest);

    var key = state.codes.join(',');
    if (key !== state.codesKey) {
      state.codesKey = key;
      buildSelect(el('from'), state.from);
      buildSelect(el('to'), state.to);
    } else {
      el('from').value = state.from;
      el('to').value = state.to;
    }
  }

  function buildSelect(sel, value) {
    if (!sel) return;
    var frag = document.createDocumentFragment();
    var g1 = document.createElement('optgroup');
    g1.label = '常用货币';
    var g2 = document.createElement('optgroup');
    g2.label = '全部货币';

    state.codes.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c;
      o.textContent = label(c);
      (COMMON.indexOf(c) > -1 ? g1 : g2).appendChild(o);
    });

    if (g1.children.length) frag.appendChild(g1);
    if (g2.children.length) frag.appendChild(g2);
    sel.textContent = '';
    sel.appendChild(frag);

    if (value && state.codes.indexOf(value) === -1) {
      var extra = document.createElement('option');
      extra.value = value;
      extra.textContent = label(value);
      sel.appendChild(extra);
    }
    sel.value = value || state.codes[0];
  }

  function setCurrency(which, code) {
    if (!code) return;
    if (which === 'from') state.from = code;
    else state.to = code;
    savePrefs();
    render(false);
    loadHistory();
  }

  /* ==================== 渲染 ==================== */
  function rateOf(c) {
    if (!state.rates) return 0;
    var v = state.rates.R[c];
    return typeof v === 'number' && v > 0 ? v : 0;
  }

  function convert(amount, from, to) {
    var rf = rateOf(from), rt = rateOf(to);
    if (!rf || !rt) return NaN;
    return amount / rf * rt;
  }

  function render(animate) {
    var out = el('result');
    var val = convert(state.amount, state.from, state.to);
    var text = isFinite(val) ? smartFmt(val) : '—';

    if (out.textContent !== text) {
      out.textContent = text;
      if (animate) {
        out.classList.remove('flash');
        void out.offsetWidth;
        out.classList.add('flash');
      }
    }

    // 单位汇率
    var rl = el('rateLine');
    var unit = convert(1, state.from, state.to);
    if (isFinite(unit) && unit > 0) {
      rl.textContent = '1 ' + state.from + ' = ' + smartFmt(unit) + ' ' + state.to;
    } else if (!state.rates) {
      rl.textContent = '正在获取汇率…';
    } else {
      rl.textContent = '该货币对暂不可用';
    }

    // 更新时间
    var up = el('updated');
    if (state.rates) {
      var d = new Date(state.rates.ts);
      var hh = ('0' + d.getHours()).slice(-2);
      var mm = ('0' + d.getMinutes()).slice(-2);
      up.textContent = '更新于 ' + hh + ':' + mm + (state.rates.date ? ' · ' + state.rates.date : '');
    } else {
      up.textContent = '—';
    }

    // 图表副标题
    el('chartSub').textContent = state.from + ' / ' + state.to
      + ' · 近 ' + state.range + ' 天';

    // 快捷金额高亮
    var chips = document.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].classList.toggle('active', Number(chips[i].getAttribute('data-v')) === state.amount);
    }

    // 扩展区域
    renderStar();
    renderFavs();
    renderMulti();
  }

  function setBadge(text, warn) {
    var b = el('netBadge');
    if (!text) {
      b.hidden = true;
      b.textContent = '';
      return;
    }
    b.hidden = false;
    b.textContent = text;
    b.classList.toggle('warn', !!warn);
  }

  /* ==================== 历史数据 ==================== */
  function loadHistory() {
    var from = state.from, to = state.to;
    var key = from + '>' + to + ':' + state.range;

    el('chartStat').hidden = true;

    if (!FRANKFURTER[from] || !FRANKFURTER[to]) {
      state.hist = null;
      geo = null;
      hoverIdx = -1;
      showChartState('该货币对暂无免费历史数据\nECB 参考汇率仅覆盖 30 种主要货币');
      return;
    }

    if (histCache[key]) {
      state.hist = histCache[key];
      hoverIdx = -1;
      drawChart();
      return;
    }

    var token = ++state.histToken;
    state.hist = null;
    geo = null;
    hoverIdx = -1;
    showChartState('加载中…');

    var end = new Date();
    var start = new Date(end.getTime() - state.range * 864e5);

    // 有边缘代理时优先走同源，失败再直连上游
    var chain = [];
    if (state.edgeOk) {
      chain.push({
        url: './api/history?from=' + from + '&to=' + to + '&days=' + state.range,
        pick: function (j) {
          if (!j || !j.rates) return null;
          var out = [];
          Object.keys(j.rates).sort().forEach(function (dt) {
            var v = j.rates[dt];
            if (typeof v === 'number' && isFinite(v)) out.push({ date: dt, v: v });
          });
          return out;
        }
      });
    }
    chain.push({
      url: 'https://api.frankfurter.dev/v1/' + toDay(start) + '..' + toDay(end)
        + '?base=' + from + '&symbols=' + to,
      pick: function (j) {
        if (!j || !j.rates) return null;
        var out = [];
        Object.keys(j.rates).sort().forEach(function (dt) {
          var v = j.rates[dt] && j.rates[dt][to];
          if (typeof v === 'number' && isFinite(v)) out.push({ date: dt, v: v });
        });
        return out;
      }
    });

    var i = 0;
    function tryNext() {
      if (token !== state.histToken) return;
      if (i >= chain.length) {
        state.hist = null;
        showChartState('历史数据加载失败\n请检查网络后重试');
        return;
      }
      var src = chain[i++];
      fetchJSON(src.url, 13000).then(function (j) {
        var pts = src.pick(j);
        if (!pts || pts.length < 2) throw new Error('empty');
        if (token !== state.histToken) return;
        histCache[key] = pts;
        state.hist = pts;
        drawChart();
      }).catch(tryNext);
    }
    tryNext();
  }

  function showChartState(msg) {
    var box = el('chartState');
    box.hidden = false;
    box.textContent = msg;
    var c = el('chart');
    if (c.clientWidth) {
      var ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    }
  }

  function hideChartState() {
    el('chartState').hidden = true;
  }

  /* ==================== 图表绘制 ==================== */
  function drawChart() {
    var pts = state.hist;
    var c = el('chart');
    if (!pts || pts.length < 2) return;
    hideChartState();

    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var pad = { t: 16, r: 8, b: 24, l: 54 };
    var iw = w - pad.l - pad.r;
    var ih = h - pad.t - pad.b;

    var rawMin = Infinity, rawMax = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      if (pts[i].v < rawMin) rawMin = pts[i].v;
      if (pts[i].v > rawMax) rawMax = pts[i].v;
    }
    var span = rawMax - rawMin || Math.max(rawMax * 0.01, 0.0001);
    var min = rawMin - span * 0.2;
    var max = rawMax + span * 0.2;

    var X = function (i) { return pad.l + iw * i / (pts.length - 1); };
    var Y = function (v) { return pad.t + ih * (1 - (v - min) / (max - min)); };

    geo = { X: X, Y: Y, pad: pad, w: w, h: h, pts: pts };

    var cText = cssVar('--muted');
    var cBorder = cssVar('--border');
    var cAccent = cssVar('--accent');
    var cSurface = cssVar('--surface');

    // ---- 网格 + Y 轴刻度 ----
    ctx.font = '10.5px ' + FONT_STACK;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var lines = 4;
    for (var g = 0; g <= lines; g++) {
      var gy = pad.t + ih * g / lines;
      var gv = max - (max - min) * g / lines;
      ctx.strokeStyle = cBorder;
      ctx.globalAlpha = g === lines ? 0.85 : 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy + 0.5);
      ctx.lineTo(w - pad.r, gy + 0.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = cText;
      ctx.fillText(decFmt(gv), pad.l - 8, gy);
    }

    // ---- 面积 ----
    var grad = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
    grad.addColorStop(0, hexA(cAccent, 0.24));
    grad.addColorStop(1, hexA(cAccent, 0));

    ctx.beginPath();
    ctx.moveTo(X(0), Y(pts[0].v));
    for (var p = 1; p < pts.length; p++) ctx.lineTo(X(p), Y(pts[p].v));
    ctx.lineTo(X(pts.length - 1), h - pad.b);
    ctx.lineTo(X(0), h - pad.b);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // ---- 折线 ----
    ctx.beginPath();
    ctx.moveTo(X(0), Y(pts[0].v));
    for (var q = 1; q < pts.length; q++) ctx.lineTo(X(q), Y(pts[q].v));
    ctx.strokeStyle = cAccent;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // ---- 末点 ----
    var lx = X(pts.length - 1), ly = Y(pts[pts.length - 1].v);
    ctx.beginPath();
    ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = hexA(cAccent, 0.16);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = cAccent;
    ctx.fill();

    // ---- X 轴 ----
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = cText;
    var ticks = w < 420 ? 3 : 4;
    for (var t = 0; t < ticks; t++) {
      var idx = Math.round((pts.length - 1) * t / (ticks - 1));
      var tx = Math.min(Math.max(X(idx), pad.l + 16), w - pad.r - 16);
      ctx.fillText(shortDate(pts[idx].date), tx, h - pad.b + 7);
    }

    // ---- 悬停态 ----
    if (hoverIdx >= 0 && hoverIdx < pts.length) {
      var hp = pts[hoverIdx];
      var hx = X(hoverIdx), hy = Y(hp.v);

      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = cText;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, pad.t);
      ctx.lineTo(hx, h - pad.b);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fillStyle = cAccent;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = cSurface;
      ctx.stroke();

      var l1 = hp.date;
      var l2 = decFmt(hp.v) + ' ' + state.to;
      ctx.font = '10.5px ' + FONT_STACK;
      var tw = ctx.measureText(l1).width;
      ctx.font = '600 11.5px ' + FONT_STACK;
      tw = Math.max(tw, ctx.measureText(l2).width) + 18;
      var th = 40;
      var bx = hx + 12;
      if (bx + tw > w - 2) bx = hx - tw - 12;
      var by = Math.min(Math.max(hy - th / 2, pad.t), h - pad.b - th);

      roundRect(ctx, bx, by, tw, th, 8);
      ctx.fillStyle = cSurface;
      ctx.fill();
      ctx.strokeStyle = cBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '10.5px ' + FONT_STACK;
      ctx.fillStyle = cText;
      ctx.fillText(l1, bx + 9, by + 7);
      ctx.font = '600 11.5px ' + FONT_STACK;
      ctx.fillStyle = cAccent;
      ctx.fillText(l2, bx + 9, by + 21);
    }

    // ---- 区间统计 ----
    var first = pts[0].v, last = pts[pts.length - 1].v;
    var pct = first ? (last - first) / first * 100 : 0;
    var stat = el('chartStat');
    stat.hidden = false;
    stat.textContent = '区间 ' + (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%'
      + '　高 ' + decFmt(rawMax) + '　低 ' + decFmt(rawMin) + '　' + pts.length + ' 个交易日';
  }

  function shortDate(d) {
    var s = String(d);
    return s.length >= 10 ? s.slice(5).replace('-', '/') : s;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function hexA(color, alpha) {
    var c = String(color || '').trim();
    if (c.charAt(0) === '#') {
      var hex = c.slice(1);
      if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      var n = parseInt(hex, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }
    return c;
  }

  /* ==================== 扩展：收藏 / 多币种 / 提醒 ==================== */
  var EX = 'fx:extras:v1';
  var DEFAULT_TARGETS = ['CNY', 'EUR', 'JPY', 'GBP', 'HKD', 'KRW'];
  var extras = { favs: [], targets: [], alerts: [] };

  function isCode(c) { return typeof c === 'string' && /^[A-Z]{3}$/.test(c); }

  function validPair(p) { return p && isCode(p.from) && isCode(p.to) && p.from !== p.to; }

  function validAlert(a) {
    return a && isCode(a.from) && isCode(a.to) && a.from !== a.to
      && (a.dir === 'above' || a.dir === 'below')
      && typeof a.value === 'number' && isFinite(a.value) && a.value > 0;
  }

  function loadExtras() {
    try {
      var v = JSON.parse(store(EX) || 'null');
      if (v && typeof v === 'object') {
        extras.favs = Array.isArray(v.favs) ? v.favs.filter(validPair).slice(0, 12) : [];
        extras.targets = Array.isArray(v.targets) ? v.targets.filter(isCode).slice(0, 20) : [];
        extras.alerts = Array.isArray(v.alerts) ? v.alerts.filter(validAlert).slice(0, 20) : [];
      }
    } catch (e) { /* noop */ }

    if (!extras.targets.length) {
      extras.targets = DEFAULT_TARGETS.filter(function (c) { return c !== state.from; });
    }
  }

  function saveExtras() {
    try { store(EX, JSON.stringify(extras)); } catch (e) { /* noop */ }
  }

  /* ---- toast ---- */
  var toastTimer = null;
  function toast(msg) {
    var t = el('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 4200);
  }

  /* ---- 收藏货币对 ---- */
  function isFav(f, t) {
    return extras.favs.some(function (p) { return p.from === f && p.to === t; });
  }

  function toggleFav() {
    if (isFav(state.from, state.to)) {
      extras.favs = extras.favs.filter(function (p) {
        return !(p.from === state.from && p.to === state.to);
      });
    } else {
      if (extras.favs.length >= 12) { toast('收藏最多 12 组'); return; }
      extras.favs.unshift({ from: state.from, to: state.to });
    }
    saveExtras();
    renderStar();
    renderFavs(true);
  }

  function renderStar() {
    var b = el('favBtn');
    if (!b) return;
    var on = isFav(state.from, state.to);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function renderFavs(force) {
    var box = el('favs');
    if (!box) return;

    var sig = extras.favs.map(function (p) { return p.from + p.to; }).join(',')
      + '|' + state.from + state.to;
    if (!force && box.getAttribute('data-sig') === sig) return;
    box.setAttribute('data-sig', sig);

    box.textContent = '';
    if (!extras.favs.length) { box.hidden = true; return; }
    box.hidden = false;

    extras.favs.forEach(function (p) {
      var wrap = document.createElement('div');
      wrap.className = 'fav' + (p.from === state.from && p.to === state.to ? ' active' : '');

      var apply = document.createElement('button');
      apply.type = 'button';
      apply.className = 'fav-apply';
      apply.textContent = p.from + ' / ' + p.to;
      apply.title = label(p.from) + ' → ' + label(p.to);
      apply.addEventListener('click', function () {
        state.from = p.from;
        state.to = p.to;
        el('from').value = p.from;
        el('to').value = p.to;
        savePrefs();
        render(true);
        loadHistory();
      });

      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'fav-rm';
      rm.textContent = '×';
      rm.setAttribute('aria-label', '删除收藏 ' + p.from + '/' + p.to);
      rm.addEventListener('click', function (e) {
        e.stopPropagation();
        extras.favs = extras.favs.filter(function (q) { return q !== p; });
        saveExtras();
        renderStar();
        renderFavs(true);
        toast('已取消收藏 ' + p.from + '/' + p.to);
      });

      wrap.appendChild(apply);
      wrap.appendChild(rm);
      box.appendChild(wrap);
    });
  }

  /* ---- 多币种换算 ---- */
  function renderMulti() {
    var box = el('multiList');
    if (!box) return;

    var targets = extras.targets.filter(function (c) {
      return c !== state.from && rateOf(c) > 0;
    });
    var sig = targets.join(',');

    if (box.getAttribute('data-sig') !== sig) {
      box.setAttribute('data-sig', sig);
      box.textContent = '';

      if (!targets.length) {
        var empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = '还没有添加币种';
        box.appendChild(empty);
      }

      targets.forEach(function (c) {
        var row = document.createElement('div');
        row.className = 'multi-row';
        row.setAttribute('data-code', c);

        var code = document.createElement('span');
        code.className = 'multi-code';
        code.textContent = c;
        var nm = currName(c);
        if (nm) {
          var em = document.createElement('em');
          em.textContent = nm;
          code.appendChild(em);
        }

        var val = document.createElement('span');
        val.className = 'multi-val';
        val.textContent = '—';

        var x = document.createElement('button');
        x.type = 'button';
        x.className = 'row-x';
        x.textContent = '×';
        x.setAttribute('aria-label', '移除 ' + c);
        x.addEventListener('click', function () {
          extras.targets = extras.targets.filter(function (k) { return k !== c; });
          saveExtras();
          renderMulti();
        });

        row.appendChild(code);
        row.appendChild(val);
        row.appendChild(x);
        box.appendChild(row);
      });
    }

    var rows = box.querySelectorAll('.multi-row');
    for (var i = 0; i < rows.length; i++) {
      var code = rows[i].getAttribute('data-code');
      var v = convert(state.amount, state.from, code);
      var cell = rows[i].querySelector('.multi-val');
      if (cell) cell.textContent = isFinite(v) ? smartFmt(v) : '—';
    }

    el('multiSub').textContent = state.amount > 0
      ? fmtNum(state.amount, 0) + ' ' + state.from + ' 可兑换'
      : '输入金额后自动换算';
  }

  function initTargetAdd() {
    var picker = el('targetPicker');
    var sel = el('targetSelect');
    if (!picker || !sel) return;

    el('addTarget').addEventListener('click', function () {
      if (!picker.hidden) { picker.hidden = true; return; }

      var used = {};
      extras.targets.forEach(function (c) { used[c] = 1; });
      used[state.from] = 1;

      var pool = state.codes.filter(function (c) { return !used[c]; });
      if (!pool.length) { toast('所有币种均已添加'); return; }

      sel.textContent = '';
      var ph = document.createElement('option');
      ph.value = '';
      ph.textContent = '选择币种…';
      sel.appendChild(ph);
      pool.forEach(function (c) {
        var o = document.createElement('option');
        o.value = c;
        o.textContent = label(c);
        sel.appendChild(o);
      });

      picker.hidden = false;
      sel.focus();
    });

    sel.addEventListener('change', function () {
      var v = sel.value;
      picker.hidden = true;
      if (!v) return;
      if (extras.targets.indexOf(v) === -1) {
        extras.targets.push(v);
        saveExtras();
      }
      sel.value = '';
      renderMulti();
    });

    sel.addEventListener('blur', function () {
      setTimeout(function () { if (!sel.value) picker.hidden = true; }, 130);
    });
  }

  /* ---- 汇率提醒 ---- */
  function fillAlertSelects() {
    var codes = state.codes.length ? state.codes : COMMON;
    [el('alertFrom'), el('alertTo')].forEach(function (sel) {
      sel.textContent = '';
      codes.forEach(function (c) {
        var o = document.createElement('option');
        o.value = c;
        o.textContent = label(c);
        sel.appendChild(o);
      });
    });
    el('alertFrom').value = state.from;
    el('alertTo').value = state.to;
  }

  function syncAlertLabels() {
    el('alertFromLbl').textContent = el('alertFrom').value;
    el('alertToLbl').textContent = el('alertTo').value;
  }

  function requestNotifyPermission() {
    try {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
    } catch (e) { /* noop */ }
  }

  function renderAlerts() {
    var box = el('alertList');
    if (!box) return;
    box.textContent = '';

    if (!extras.alerts.length) {
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '暂无提醒，点击右上角新建';
      box.appendChild(empty);
      el('alertSub').textContent = '达到目标汇率时提醒';
      return;
    }

    el('alertSub').textContent = extras.alerts.length + ' 条提醒';

    extras.alerts.forEach(function (a) {
      var row = document.createElement('div');
      row.className = 'alert-row' + (a.triggered ? ' done' : '');

      var body = document.createElement('div');
      body.className = 'alert-body';

      var cond = document.createElement('div');
      cond.className = 'alert-cond';
      cond.appendChild(document.createTextNode(a.from + ' / ' + a.to + ' '));
      var b = document.createElement('b');
      b.textContent = (a.dir === 'above' ? '≥ ' : '≤ ') + smartFmt(a.value);
      cond.appendChild(b);

      var meta = document.createElement('div');
      meta.className = 'alert-meta';
      if (a.triggered) {
        meta.textContent = '已触发' + (a.hitValue ? ' · 触发值 ' + smartFmt(a.hitValue) : '');
      } else {
        var now = convert(1, a.from, a.to);
        meta.textContent = '当前 ' + (isFinite(now) ? smartFmt(now) : '—') + ' · 监控中';
      }

      body.appendChild(cond);
      body.appendChild(meta);

      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'row-x';
      x.textContent = '×';
      x.style.opacity = '1';
      x.setAttribute('aria-label', '删除提醒 ' + a.from + '/' + a.to);
      x.addEventListener('click', function () {
        extras.alerts = extras.alerts.filter(function (q) { return q !== a; });
        saveExtras();
        renderAlerts();
      });

      row.appendChild(body);
      row.appendChild(x);
      box.appendChild(row);
    });
  }

  function initAlertForm() {
    var form = el('alertForm');
    if (!form) return;

    el('alertToggle').addEventListener('click', function () {
      if (!form.hidden) { form.hidden = true; return; }

      fillAlertSelects();
      el('alertDir').value = 'above';
      var u = convert(1, state.from, state.to);
      el('alertValue').value = isFinite(u) && u > 0
        ? String(Number((u * 1.02).toFixed(4)))
        : '';
      syncAlertLabels();
      form.hidden = false;
      el('alertValue').focus();
      el('alertValue').select();
    });

    el('alertFrom').addEventListener('change', syncAlertLabels);
    el('alertTo').addEventListener('change', syncAlertLabels);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var from = el('alertFrom').value;
      var to = el('alertTo').value;
      var val = parseFloat(String(el('alertValue').value).replace(/[^\d.]/g, ''));

      if (!isCode(from) || !isCode(to)) { toast('请选择货币对'); return; }
      if (from === to) { toast('源货币与目标货币不能相同'); return; }
      if (!isFinite(val) || val <= 0) { toast('请输入有效的目标汇率'); return; }
      if (extras.alerts.length >= 20) { toast('最多 20 条提醒'); return; }

      extras.alerts.unshift({
        id: 'a' + Date.now().toString(36),
        from: from,
        to: to,
        dir: el('alertDir').value === 'below' ? 'below' : 'above',
        value: val,
        createdAt: Date.now(),
        triggered: false
      });
      saveExtras();
      form.hidden = true;
      renderAlerts();
      requestNotifyPermission();
      toast('提醒已创建');
      checkAlerts();
    });
  }

  function checkAlerts() {
    if (!state.rates || !extras.alerts.length) return;
    var changed = false;

    extras.alerts.forEach(function (a) {
      if (a.triggered) return;
      var r = convert(1, a.from, a.to);
      if (!isFinite(r) || r <= 0) return;

      var hit = a.dir === 'above' ? r >= a.value : r <= a.value;
      if (!hit) return;

      a.triggered = true;
      a.hitValue = r;
      a.triggeredAt = Date.now();
      changed = true;
      notifyAlert(a, r);
    });

    if (changed) {
      saveExtras();
      renderAlerts();
    }
  }

  function notifyAlert(a, r) {
    var msg = a.from + '/' + a.to + ' 已' + (a.dir === 'above' ? '升破' : '跌破')
      + ' ' + smartFmt(a.value) + '，当前 ' + smartFmt(r);
    toast(msg);
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('汇率提醒 · ' + a.from + '/' + a.to, { body: msg, tag: a.id });
      }
    } catch (e) { /* noop */ }
  }

  function initExtras() {
    el('favBtn').addEventListener('click', toggleFav);
    initTargetAdd();
    initAlertForm();
    renderStar();
    renderFavs(true);
    renderMulti();
    renderAlerts();
  }

  /* ==================== 主题 ==================== */
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(mode) {
    var dark = mode === 'dark'
      || (mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#080b11' : '#f3f5f9');
    store(LS.theme, mode);
    if (state.hist) setTimeout(drawChart, 60);
  }

  /* ==================== 偏好 ==================== */
  function savePrefs() {
    try {
      store(LS.prefs, JSON.stringify({
        from: state.from, to: state.to, amount: state.amount, range: state.range
      }));
    } catch (e) { /* noop */ }
  }

  function loadPrefs() {
    try {
      var p = JSON.parse(store(LS.prefs) || 'null');
      if (!p) return;
      if (typeof p.from === 'string' && /^[A-Z]{3}$/.test(p.from)) state.from = p.from;
      if (typeof p.to === 'string' && /^[A-Z]{3}$/.test(p.to)) state.to = p.to;
      if (typeof p.amount === 'number' && isFinite(p.amount) && p.amount >= 0) state.amount = p.amount;
      if ([7, 30, 90, 365].indexOf(p.range) > -1) state.range = p.range;
    } catch (e) { /* noop */ }
  }

  /* ==================== UI ==================== */
  function initQuick() {
    var box = el('quick');
    QUICK.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.setAttribute('data-v', String(v));
      b.textContent = fmtNum(v, 0);
      b.addEventListener('click', function () {
        state.amount = v;
        el('amount').value = String(v);
        savePrefs();
        render(true);
      });
      box.appendChild(b);
    });
  }

  function initRanges() {
    var box = el('ranges');
    RANGES.forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (r.d === state.range ? ' active' : '');
      b.textContent = r.label;
      b.setAttribute('data-d', String(r.d));
      b.addEventListener('click', function () {
        state.range = r.d;
        for (var i = 0; i < box.children.length; i++) {
          box.children[i].classList.toggle('active', Number(box.children[i].getAttribute('data-d')) === r.d);
        }
        savePrefs();
        render(false);
        loadHistory();
      });
      box.appendChild(b);
    });
  }

  function initEvents() {
    var amount = el('amount');
    amount.value = String(state.amount);

    amount.addEventListener('input', function () {
      var raw = amount.value.replace(/[^\d.]/g, '');
      var parts = raw.split('.');
      if (parts.length > 2) raw = parts[0] + '.' + parts.slice(1).join('');
      if (raw !== amount.value) amount.value = raw;
      state.amount = parseAmount(raw);
      savePrefs();
      render(false);
    });

    amount.addEventListener('blur', function () {
      if (amount.value === '') {
        amount.value = '0';
        state.amount = 0;
        render(false);
      }
    });

    el('from').addEventListener('change', function (e) {
      setCurrency('from', e.target.value);
    });

    el('to').addEventListener('change', function (e) {
      setCurrency('to', e.target.value);
    });

    el('swap').addEventListener('click', function () {
      var a = state.from;
      state.from = state.to;
      state.to = a;
      el('from').value = state.from;
      el('to').value = state.to;
      var btn = el('swap');
      btn.classList.add('spin');
      setTimeout(function () { btn.classList.remove('spin'); }, 380);
      savePrefs();
      render(true);
      loadHistory();
    });

    el('themeBtn').addEventListener('click', function () {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });

    // 图表悬停
    var canvas = el('chart');
    function pick(px) {
      if (!geo) return -1;
      var rect = canvas.getBoundingClientRect();
      var x = px - rect.left;
      var pts = geo.pts, best = 0, bd = Infinity;
      for (var i = 0; i < pts.length; i++) {
        var d = Math.abs(geo.X(i) - x);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }

    canvas.addEventListener('mousemove', function (e) {
      var i = pick(e.clientX);
      if (i !== -1 && i !== hoverIdx) { hoverIdx = i; drawChart(); }
    });

    canvas.addEventListener('mouseleave', function () {
      if (hoverIdx !== -1) { hoverIdx = -1; drawChart(); }
    });

    canvas.addEventListener('touchstart', function (e) {
      if (!e.touches.length) return;
      var i = pick(e.touches[0].clientX);
      if (i !== -1) { hoverIdx = i; drawChart(); }
    }, { passive: true });

    // 快捷键 S 交换
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (e.key === 's' || e.key === 'S') el('swap').click();
    });

    // 尺寸变化重绘
    var rt = null;
    function relayout() {
      clearTimeout(rt);
      rt = setTimeout(function () {
        if (state.hist) drawChart();
      }, 90);
    }
    if (window.ResizeObserver) {
      new ResizeObserver(relayout).observe(canvas.parentNode);
    } else {
      window.addEventListener('resize', relayout);
    }

    // 跟随系统主题（仅在 auto 模式下）
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onScheme = function () {
      if ((store(LS.theme) || 'auto') === 'auto') applyTheme('auto');
    };
    if (mq.addEventListener) mq.addEventListener('change', onScheme);
    else if (mq.addListener) mq.addListener(onScheme);

    window.addEventListener('online', function () {
      setBadge('');
      loadRates();
    });
    window.addEventListener('offline', function () {
      setBadge('离线 · 使用缓存', true);
    });
  }

  /* ==================== 启动 ==================== */
  function boot() {
    loadPrefs();
    loadExtras();
    applyTheme(store(LS.theme) || 'auto');
    initQuick();
    initRanges();
    applyCodes();
    initEvents();
    initExtras();
    render(false);

    if (!navigator.onLine) setBadge('离线 · 使用缓存', true);
    loadRates();

    // 汇率按日更新，定时拉取用于驱动提醒检查
    setInterval(function () { loadRates({ skipHistory: true }); }, 5 * 60 * 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
