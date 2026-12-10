/**
 * 우리 반 크리스마스트리 — 공통 도구 (학생·TV·교사 화면이 함께 쓴다)
 *
 *  - 시작 신호(fbReady), 연결 표시, 알림(toast), 저장(store), 글자 안전하게(esc)
 *  - 트리 판(board) 좌표: 모든 작품 위치는 판 크기에 대한 비율(x, y = 0~1)로 저장한다
 *    → TV(큰 화면)와 아이패드 미니 트리가 같은 좌표를 쓴다
 *  - 작품 그리기(itemHTML), 걸 수 있는 자리 판단(zoneOK)
 *  - 그림 손질(prepImage): 흰 배경 지우기 → 빈 테두리 자르기 → 작게 줄이기 (Firebase 무료 용량 안에서 쓰려고)
 */
'use strict';

/* ── 시작 신호: fb.js(모듈)가 연결을 마치면 풀린다 ── */
var fbReady = new Promise(function (res, rej) { window.__fbResolve = res; window.__fbReject = rej; });
function setConn(ok) { var c = document.getElementById('conn'); if (c) c.classList.toggle('bad', !ok); }
window.setConn = setConn;

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function store(k, v) {
  try {
    if (v === undefined) { var s = localStorage.getItem(k); return s == null ? null : JSON.parse(s); }
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  } catch (e) { return null; }
}
function toast(msg, ms) {
  var t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add('hidden'); }, ms || 3200);
}
function qs(k) { return new URLSearchParams(location.search).get(k); }
/** 지금 주소의 폴더 (index.html, tree.html 주소를 만들 때) */
function baseURL() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
/** 다른 화면 주소: 기본 Firebase가 아니면 ?fb= 를 붙여 준다 */
function pageURL(page, params) {
  var p = new URLSearchParams(params || {});
  if (window.FB && window.FB.fbParam) p.set('fb', window.FB.fbParam);
  var s = p.toString();
  return baseURL() + page + (s ? '?' + s : '');
}
function timeAgo(t) {
  var d = Math.max(0, (Date.now() - (t || 0)) / 1000);
  if (d < 60) return '방금';
  if (d < 3600) return Math.floor(d / 60) + '분 전';
  if (d < 86400) return Math.floor(d / 3600) + '시간 전';
  var dt = new Date(t); return (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일';
}

/** Firebase 연결 실패 화면 */
function fbFail(err) {
  var code = String(err && (err.code || err.message) || err);
  var msg = code === 'NO_CONFIG'
    ? '이 주소에는 Firebase 연결 정보가 없어요. 선생님이 알려 준 주소(QR)로 다시 들어와 주세요. (선생님이라면 setup.html에서 연결부터 해 주세요)'
    : /operation-not-allowed|admin-restricted/.test(code)
      ? 'Firebase에서 "익명 로그인"이 꺼져 있어요. 설정 안내 2단계를 확인해 주세요.'
      : '연결하지 못했어요 (' + code + '). 인터넷을 확인하고 새로고침해 주세요.';
  document.body.innerHTML = '<div class="fail"><div class="fail-ico">🎄</div><h2>연결할 수 없어요</h2><p>' + esc(msg) + '</p>' +
    '<button class="btn red" onclick="location.reload()">새로고침</button></div>';
}

/* ────────────────────────────────────────────────────────────
 *  트리 판 (16:9)
 *  트리 그림(img/tree.png, 800×1000)은 판 높이의 92%, 위에서 4% 자리, 가운데.
 *  그림 안에서 실제 나무가 있는 곳: 꼭대기(400,180) ~ 아래 끝(y 900), 아래 반폭 380
 * ──────────────────────────────────────────────────────────── */
/** 🎓 선생님 집: 명단의 '00'번은 선생님(학생들이 편지를 보낼 수 있는 선생님 마을). 로그인 이름 목록에는 안 나온다 */
var TEACHER_NO = '00', TEACHER_NAME = '선생님';
function stuNos(roster) { return Object.keys(roster || {}).filter(function (no) { return no !== TEACHER_NO; }).sort(); }
function noLabel(no) { return no === TEACHER_NO ? '🎓' : Number(no) + '.'; }

/** 💬 편지 대화 묶기: 받은 편지(inbox)와 보낸 편지(sent)를 rid(답장한 편지 id)로 이어 '편지 → 답장 → 편지 → 답장' 대화로 만든다.
 *  - 답장 편지는 rid = 답장한 편지의 id (받은 쪽·보낸 쪽 모두 같은 id로 저장되므로 양쪽에서 이어진다)
 *  - 선생님 답장 'r'+id 는 rid가 없어도 id 로 이어 준다(예전 데이터)
 *  반환: [{ root, other(상대 번호), name(상대 이름), msgs:[{id, mine, txt, at, name, no, rid, read}] }] (첫 편지 시각 순) */
function buildThreads(inbox, sent) {
  var all = {};
  Object.keys(inbox || {}).forEach(function (id) { var L = inbox[id]; all[id] = { id: id, mine: false, no: L.from, name: L.fn, txt: L.txt, at: L.at || 0, rid: L.rid || (id.charAt(0) === 'r' && L.from === TEACHER_NO ? id.slice(1) : ''), read: !!L.read }; });
  Object.keys(sent || {}).forEach(function (id) { var L = sent[id]; if (all[id]) return; all[id] = { id: id, mine: true, no: L.to, name: L.tn, txt: L.txt, at: L.at || 0, rid: L.rid || '' }; });
  function root(m) { var seen = {}; while (m.rid && all[m.rid] && !seen[m.id]) { seen[m.id] = 1; m = all[m.rid]; } return m.rid && !all[m.rid] ? m.rid : m.id; }
  var th = {};
  Object.keys(all).forEach(function (id) { var m = all[id], r = root(m); (th[r] = th[r] || { root: r, other: m.no, name: m.name, msgs: [] }).msgs.push(m); });
  return Object.keys(th).map(function (k) { var t = th[k]; t.msgs.sort(function (a, b) { return a.at - b.at; }); t.first = t.msgs[0].at; t.last = t.msgs[t.msgs.length - 1]; return t; })
    .sort(function (a, b) { return a.first - b.first; });
}
/** 이 편지가 들어 있는 대화 찾기 */
function threadOf(threads, id) { for (var i = 0; i < threads.length; i++) if (threads[i].msgs.some(function (m) { return m.id === id; })) return threads[i]; return null; }

var BOARD = { W: 1920, H: 1080 };
var TREE = (function () {
  var h = BOARD.H * 0.92, w = h * 0.8;
  return { left: (BOARD.W - w) / 2, top: BOARD.H * 0.04, w: w, h: h };
})();

/** 종류별 정보: 이름, 판 너비 대비 크기(%), 한 사람이 낼 수 있는 기본 개수 */
var KINDS = {
  orn:  { name: '오너먼트', ico: '🎄', w: 6.4, max: 3 },
  gift: { name: '받고 싶은 선물', ico: '🎁', w: 8.2, max: 2 },
  card: { name: '카드', ico: '💌', w: 9.5, max: 1 },
  stk:  { name: '스티커', ico: '⭐', w: 4.2, max: 2 }
};
/** 배경 스티커 (그림 파일 없이 이모지로 — 아이패드·TV 모두 잘 보임) */
var STICKERS = ['❄️', '⭐', '🌙', '🛷', '🦌', '⛄', '🎅', '🔔', '🍪', '🕯️', '🧦', '🎶'];
var CARD_COLORS = ['#fff6d8', '#ffe3e3', '#e3f4ea', '#e6efff', '#f3e6ff'];

/** 판 좌표(0~1) → 트리 그림 안 좌표(800×1000 기준) */
function toTreeXY(x, y) {
  return { ix: (x * BOARD.W - TREE.left) / TREE.w * 800, iy: (y * BOARD.H - TREE.top) / TREE.h * 1000 };
}
/** 이 종류를 여기에 걸어도 되나? → '' 이면 OK, 아니면 안내 문구 */
function zoneOK(kind, x, y) {
  if (x < 0.03 || x > 0.97 || y < 0.04 || y > 0.97) return '판 가장자리 말고 조금 안쪽을 눌러 주세요.';
  if (kind === 'orn') {
    var p = toTreeXY(x, y);
    if (p.iy < 215 || p.iy > 860) return '오너먼트는 트리 가지 위를 눌러 주세요.';
    var half = (p.iy - 180) / (900 - 180) * 380 * 0.9;
    if (Math.abs(p.ix - 400) > half) return '오너먼트는 트리 가지 위를 눌러 주세요.';
    return '';
  }
  if (kind === 'gift') return (y >= 0.82 && x >= 0.12 && x <= 0.88) ? '' : '선물은 트리 아래 눈밭을 눌러 주세요.';
  return '';
}

/** 작품 하나 → 판 위 HTML. opt.name: 이름표 보이기, opt.mine: 내 것 강조, opt.cls: 추가 클래스 */
function itemHTML(id, it, opt) {
  opt = opt || {};
  var k = KINDS[it.t] || KINDS.orn;
  var cls = 'it it-' + it.t + (opt.mine ? ' mine' : '') + (it.hid ? ' hid' : '') + (opt.cls ? ' ' + opt.cls : '');
  var st = 'left:' + (it.x * 100) + '%;top:' + (it.y * 100) + '%;width:' + (k.w * (it.s || 1)) + '%;';
  var inner = '';
  if (it.t === 'orn' || it.t === 'gift') inner = '<img src="' + esc(it.img) + '" alt="' + esc(it.n) + '의 ' + k.name + '" draggable="false">';
  else if (it.t === 'card') inner = '<div class="note" style="background:' + esc(it.c || CARD_COLORS[0]) + '"><p>' + esc(it.txt) + '</p><b>' + esc(it.n) + '</b></div>';
  else inner = '<span class="stk">' + esc(it.e || '⭐') + '</span>';
  var tag = (opt.name && (it.t === 'orn' || it.t === 'gift')) ? '<i class="tag">' + esc(it.n) + '</i>' : '';
  if (it.t === 'orn') inner = '<span class="hook"></span>' + inner;
  return '<div class="' + cls + '" data-id="' + esc(id) + '" style="' + st + '">' + inner + tag + '</div>';
}

/** 판 뼈대 (배경 + 트리). 작품은 .layer 안에 그린다 */
function boardSkeleton(extra) {
  return '<div class="sky"></div><div class="ground"></div>' +
    '<img class="treeimg" src="img/tree.png" alt="크리스마스트리" draggable="false" style="left:' + (TREE.left / BOARD.W * 100) + '%;top:' + (TREE.top / BOARD.H * 100) + '%;height:' + (TREE.h / BOARD.H * 100) + '%">' +
    '<div class="layer"></div>' + (extra || '');
}
/** 판 위에 작품 목록 그리기 (겹침 순서: 스티커 → 선물 → 오너먼트 → 카드) */
var Z = { stk: 1, gift: 2, orn: 3, card: 4 };
/** 🎄 오너먼트를 트리 어느 쪽에 걸까 (3D에서 트리 둘레 어디에 보일지) — f: 0 앞 · 1 오른쪽 · 2 뒤 · 3 왼쪽 */
var ORN_FACES = [['0', '⬆️ 앞'], ['1', '➡️ 오른쪽'], ['2', '⬇️ 뒤'], ['3', '⬅️ 왼쪽']];

/** 💌 2D 판에서 카드가 겹치지 않게: 트리 양옆 빈 곳(왼쪽 2줄·오른쪽 2줄 × 7칸)에 올린 순서대로,
 *  학생이 누른 자리와 가장 가까운 빈칸에 붙인다. 칸이 모자라면 원래 자리 그대로. */
var CARD_COLS = [0.065, 0.175, 0.825, 0.935];
function cardSlots(items) {
  var ids = Object.keys(items || {}).filter(function (id) { var it = items[id]; return it && it.t === 'card' && !it.hid; })
    .sort(function (a, b) { return (items[a].at || 0) - (items[b].at || 0) || (a < b ? -1 : 1); });
  var slots = [];
  CARD_COLS.forEach(function (x) { for (var r = 0; r < 7; r++) slots.push({ x: x, y: 0.1 + r * 0.135, used: false }); });
  var out = {};
  ids.forEach(function (id) {
    var it = items[id], best = null, bd = 1e9;
    slots.forEach(function (s) { if (s.used) return; var dx = (s.x - it.x) * 16, dy = (s.y - it.y) * 9, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = s; } });
    if (best) { best.used = true; out[id] = { x: best.x, y: best.y }; }
  });
  return out;
}
/** 🎄 오너먼트 자동 배치(2D 판): 트리 삼각형 안 후보점 중에서, 이미 걸린 오너먼트와 '가장 먼' 곳을
 *  올린 순서대로 하나씩 고른다(가장 먼 점 고르기). 앞사람 자리는 그대로라 새 작품이 와도 덜 흔들린다. */
var _ornCand2D = null;
function ornSlots2D(items) {
  if (!_ornCand2D) {
    _ornCand2D = [];
    for (var y = 0.17; y <= 0.8; y += 0.022) for (var x = 0.3; x <= 0.7; x += 0.012) if (!zoneOK('orn', x, y)) {
      // 가장자리에서 조금 안쪽만 (그림이 트리 밖으로 삐져나가지 않게)
      var p = toTreeXY(x, y), half = (p.iy - 180) / (900 - 180) * 380 * 0.9;
      if (Math.abs(p.ix - 400) <= half - 22 && p.iy >= 240 && p.iy <= 840) _ornCand2D.push({ x: x, y: y });
    }
  }
  return farthestPick(items, _ornCand2D, function (a, b) { var dx = (a.x - b.x) * 16, dy = (a.y - b.y) * 9; return dx * dx + dy * dy; }, { x: 0.5, y: 0.55 });
}
/** 공통: 올린 순서대로 후보점 중 '이미 고른 점들과 가장 먼 점'을 하나씩 고른다 (첫 개는 start에 가장 가까운 점) */
function farthestPick(items, cand, dist, start, kind) {
  kind = kind || 'orn';
  var ids = Object.keys(items || {}).filter(function (id) { var it = items[id]; return it && it.t === kind && !it.hid; })
    .sort(function (a, b) { return (items[a].at || 0) - (items[b].at || 0) || (a < b ? -1 : 1); });
  var out = {}, best = cand.map(function () { return Infinity; });
  ids.forEach(function (id, n) {
    var bi = 0, bv = -Infinity;
    for (var i = 0; i < cand.length; i++) {
      var v = n === 0 ? -dist(cand[i], start) : best[i];
      if (v > bv + 1e-9) { bv = v; bi = i; }
    }
    var c = cand[bi]; out[id] = c;
    if (n >= cand.length) return;   // 후보보다 많으면 겹쳐 놓기
    for (var j = 0; j < cand.length; j++) { var d = dist(cand[j], c); if (d < best[j]) best[j] = d; }
  });
  return out;
}
/** 🎁 선물 후보점(2D): 트리 아래 눈밭 — 양옆 카드 칸은 비워 둔다 */
var _giftCand2D = null, _stkCand2D = null;
function giftSlots2D(items) {
  if (!_giftCand2D) { _giftCand2D = []; for (var y = 0.86; y <= 0.95; y += 0.045) for (var x = 0.25; x <= 0.75; x += 0.025) _giftCand2D.push({ x: x, y: y }); }
  return farthestPick(items, _giftCand2D, function (a, b) { var dx = (a.x - b.x) * 16, dy = (a.y - b.y) * 9; return dx * dx + dy * dy; }, { x: 0.5, y: 0.9 }, 'gift');
}
/** ⭐ 스티커 후보점(2D): 트리 밖 하늘(트리 삼각형·카드 칸·눈밭 제외) */
function stkSlots2D(items) {
  if (!_stkCand2D) {
    _stkCand2D = [];
    for (var y = 0.08; y <= 0.76; y += 0.04) for (var x = 0.25; x <= 0.75; x += 0.022) {
      var p = toTreeXY(x, y), half = (p.iy - 180) / (900 - 180) * 380 * 0.9;
      if (p.iy < 150 || Math.abs(p.ix - 400) > half + 45) _stkCand2D.push({ x: x, y: y });
    }
  }
  return farthestPick(items, _stkCand2D, function (a, b) { var dx = (a.x - b.x) * 16, dy = (a.y - b.y) * 9; return dx * dx + dy * dy; }, { x: 0.3, y: 0.2 }, 'stk');
}
/** 판(.layer) 안의 카드·오너먼트·선물·스티커를 자동 자리로 옮긴다 */
function layoutBoard(layer, items) {
  layoutCards(layer, items);
  if (!layer) return;
  [['orn', ornSlots2D], ['gift', giftSlots2D], ['stk', stkSlots2D]].forEach(function (k) {
    var sl = k[1](items);
    layer.querySelectorAll('.it-' + k[0] + '[data-id]').forEach(function (el) {
      var p = sl[el.getAttribute('data-id')]; if (!p) return;
      el.style.left = (p.x * 100) + '%'; el.style.top = (p.y * 100) + '%';
    });
  });
}
/** 판(.layer) 안의 카드 요소들을 cardSlots 자리로 옮긴다 */
function layoutCards(layer, items) {
  if (!layer) return;
  var sl = cardSlots(items);
  layer.querySelectorAll('.it-card[data-id]').forEach(function (el) {
    var p = sl[el.getAttribute('data-id')]; if (!p) return;
    el.style.left = (p.x * 100) + '%'; el.style.top = (p.y * 100) + '%';
  });
}

/** 작품 모양 표시(자리·글·그림이 바뀌면 달라짐) — TV·3D가 '고친 작품'을 알아보고 다시 그리게 */
function itemSig(it) {
  var im = it.img || '';
  return [it.x, it.y, it.s || 1, it.f || 0, it.txt || '', it.c || '', it.e || '', im.length, im.slice(-24)].join('|');
}
function sortItems(items) {
  return Object.keys(items || {}).filter(function (id) { return items[id] && items[id].t; })
    .sort(function (a, b) { var A = items[a], B = items[b]; return (Z[A.t] - Z[B.t]) || ((A.at || 0) - (B.at || 0)); });
}

/* ────────────────────────────────────────────────────────────
 *  그림 손질: 키노트에서 PNG로 저장한 그림(또는 사진)을 트리에 걸 수 있게
 *   1) 너무 크면 줄여서 작업 (최대 700px)
 *   2) 흰 배경 지우기: 가장자리에서 이어진 하얀 부분만 투명하게 (그림 안의 흰색은 남김)
 *   3) 투명한 테두리를 잘라 내고 최대 320px로 줄여 PNG 글자(dataURL)로
 * ──────────────────────────────────────────────────────────── */
function loadImageFile(file) {
  return new Promise(function (res, rej) {
    var url = URL.createObjectURL(file);
    var im = new Image();
    im.onload = function () { res(im); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); };
    im.onerror = function () { rej(new Error('그림 파일을 열 수 없어요. PNG나 JPG 그림을 골라 주세요.')); };
    im.src = url;
  });
}
function prepImage(im, removeWhite) {
  var MAXW = 700, sc = Math.min(1, MAXW / Math.max(im.naturalWidth, im.naturalHeight));
  var w = Math.max(1, Math.round(im.naturalWidth * sc)), h = Math.max(1, Math.round(im.naturalHeight * sc));
  var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  var cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(im, 0, 0, w, h);
  var d = cx.getImageData(0, 0, w, h), px = d.data;

  // 이미 투명 배경이면(네 귀퉁이가 투명) 흰색 지우기를 건너뛴다
  function a(x, y) { return px[(y * w + x) * 4 + 3]; }
  var alreadyClear = a(0, 0) < 20 && a(w - 1, 0) < 20 && a(0, h - 1) < 20 && a(w - 1, h - 1) < 20;

  if (removeWhite && !alreadyClear) {
    var seen = new Uint8Array(w * h), stack = [];
    var isBg = function (i) { var r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], mn = Math.min(r, g, b), mx = Math.max(r, g, b); return px[i * 4 + 3] < 20 || (mn >= 228 && mx - mn <= 28); };
    for (var x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
    for (var y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
    while (stack.length) {
      var i = stack.pop();
      if (seen[i] || !isBg(i)) continue;
      seen[i] = 1; px[i * 4 + 3] = 0;
      var xx = i % w, yy = (i / w) | 0;
      if (xx > 0) stack.push(i - 1); if (xx < w - 1) stack.push(i + 1);
      if (yy > 0) stack.push(i - w); if (yy < h - 1) stack.push(i + w);
    }
    // 가장자리 부드럽게: 지운 곳 옆의 밝은 점은 반투명으로 (흰 테두리 띠가 남지 않게)
    for (var j = 0; j < w * h; j++) {
      if (seen[j] || px[j * 4 + 3] === 0) continue;
      var jx = j % w, jy = (j / w) | 0;
      var near = (jx > 0 && seen[j - 1]) || (jx < w - 1 && seen[j + 1]) || (jy > 0 && seen[j - w]) || (jy < h - 1 && seen[j + w]);
      if (!near) continue;
      var mn2 = Math.min(px[j * 4], px[j * 4 + 1], px[j * 4 + 2]);
      if (mn2 > 170) px[j * 4 + 3] = Math.round(px[j * 4 + 3] * Math.max(0, Math.min(1, (255 - mn2) / 85)));
    }
    cx.putImageData(d, 0, 0);
  }

  // 투명 테두리 자르기
  var x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (var yy2 = 0; yy2 < h; yy2++) for (var xx2 = 0; xx2 < w; xx2++) {
    if (px[(yy2 * w + xx2) * 4 + 3] > 16) { if (xx2 < x0) x0 = xx2; if (xx2 > x1) x1 = xx2; if (yy2 < y0) y0 = yy2; if (yy2 > y1) y1 = yy2; }
  }
  if (x1 < 0) return { err: '그림이 거의 비어 있어요. 다른 그림을 골라 주세요.' };
  var pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  var cw = x1 - x0 + 1, ch = y1 - y0 + 1;

  var out = function (max) {
    var s2 = Math.min(1, max / Math.max(cw, ch));
    var o = document.createElement('canvas'); o.width = Math.max(1, Math.round(cw * s2)); o.height = Math.max(1, Math.round(ch * s2));
    var ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high';
    ox.drawImage(cv, x0, y0, cw, ch, 0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  };
  var url = out(320);
  if (url.length > 380000) url = out(240);
  if (url.length > 380000) url = out(180);
  return { url: url, ratio: ch / cw, removed: removeWhite && !alreadyClear };
}

/* ── 작은 효과음 (TV에서 오너먼트가 걸릴 때) — 파일 없이 WebAudio로 ── */
var SFX = (function () {
  var ac = null;
  function ctx() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return ac; }
  function tone(f, t0, dur, vol, type) {
    var c = ctx(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, c.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, c.currentTime + t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
  }
  return {
    unlock: function () { var c = ctx(); if (c && c.state === 'suspended') c.resume(); },
    chime: function () { [1318, 1568, 2093].forEach(function (f, i) { tone(f, i * 0.09, 0.9, 0.12, 'triangle'); }); },
    soft: function () { tone(880, 0, 0.4, 0.08, 'sine'); }
  };
})();

/* ────────────────────────────────────────────────────────────
 *  🏡 마을: 광장(큰 트리) 둘레에 학생마다 작은 마을이 있다
 *   - 마을 미니 트리에는 받은 편지가 봉투로 걸리고(열기는 주인만), 받은 선물은 트리 아래에 놓인다
 *   - 봉투 표시(mailbox)는 누구나 보지만 내용·보낸 사람은 없다. 내용(letters)은 받는 사람만 읽는다
 * ──────────────────────────────────────────────────────────── */
var HOUSE_COLORS = ['#c8102e', '#1f6b4a', '#2e6fb7', '#8c1c2b', '#e3a72f', '#7b4fa3', '#d9622b', '#2a8c8c'];
var GIFT_SEND_MAX = 3;   // 선물 하나를 보낼 수 있는 친구 수

/** 작은 집 그림 (번호마다 지붕 색이 다르다) */
function houseSVG(no) {
  var c = HOUSE_COLORS[(Number(no) || 0) % HOUSE_COLORS.length];
  return '<svg viewBox="0 0 120 110" class="house" aria-hidden="true">' +
    '<rect x="18" y="48" width="84" height="58" rx="4" fill="#fff6e6" stroke="#6b4423" stroke-width="3"/>' +
    '<path d="M8 52 L60 12 L112 52 Z" fill="' + c + '" stroke="#5a1a1a" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M14 50 Q60 30 106 50" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".95"/>' +
    '<rect x="78" y="20" width="12" height="22" fill="#8a5a3a"/>' +
    '<rect x="48" y="70" width="24" height="36" rx="3" fill="#8a5a3a"/><circle cx="67" cy="89" r="2" fill="#f2c14e"/>' +
    '<rect x="26" y="62" width="16" height="16" rx="2" fill="#ffe08a" stroke="#6b4423" stroke-width="2"/>' +
    '<rect x="80" y="62" width="16" height="16" rx="2" fill="#ffe08a" stroke="#6b4423" stroke-width="2"/></svg>';
}
/* 마을 미니 트리 위 봉투 자리 / 트리 아래 선물 자리 (마을 장면 크기에 대한 %) */
var ENV_SLOTS = [[50, 30], [43, 42], [57, 41], [37, 55], [50, 52], [63, 54], [32, 67], [44, 65], [56, 66], [68, 67], [40, 77], [60, 77], [50, 40], [50, 72]];
var GIFT_SLOTS = [[50, 92], [36, 93], [64, 93], [24, 94], [76, 94], [43, 96], [57, 96], [14, 95], [86, 95], [30, 97]];

/**
 * 마을 장면 HTML
 *  v = { no, name, envs:[{id, mine:true/false, isNew}], gifts:[{id, img, fn}], owner:true/false }
 *  주인이 아니면 봉투는 '봉인'된 모양(내용·보낸 사람 없음)
 */
function villageHTML(v) {
  var envs = v.envs || [], gifts = v.gifts || [];
  var e = envs.slice(0, ENV_SLOTS.length).map(function (x, i) {
    var p = ENV_SLOTS[i];
    return '<button class="venv' + (x.isNew ? ' new' : '') + (v.owner ? ' open' : ' sealed') + '" data-env="' + esc(x.id) + '" style="left:' + p[0] + '%;top:' + p[1] + '%" aria-label="편지">' +
      '<span class="str"></span>💌</button>';
  }).join('');
  if (envs.length > ENV_SLOTS.length) e += '<span class="vmore" style="left:50%;top:84%">💌 +' + (envs.length - ENV_SLOTS.length) + '</span>';
  var g = gifts.slice(0, GIFT_SLOTS.length).map(function (x, i) {
    var p = GIFT_SLOTS[i];
    return '<button class="vgift" data-gift="' + esc(x.id) + '" style="left:' + p[0] + '%;top:' + p[1] + '%"><img src="' + esc(x.img) + '" alt="' + esc(x.fn) + '가 보낸 선물"></button>';
  }).join('');
  if (gifts.length > GIFT_SLOTS.length) g += '<span class="vmore" style="left:90%;top:80%">🎁 +' + (gifts.length - GIFT_SLOTS.length) + '</span>';
  return '<div class="village" data-no="' + esc(v.no) + '">' +
    '<div class="vsky"></div><div class="vground"></div>' +
    '<div class="vhouse">' + houseSVG(v.no) + '</div>' +
    '<img class="vtree" src="img/tree.png" alt="" draggable="false">' +
    '<div class="vsign">' + esc(v.name) + '네 마을</div>' + e + g + '</div>';
}

/* ── 고운 말 점검: 친구 기분을 상하게 할 수 있는 말을 미리 걸러 낸다 (완벽하진 않음 — 신고 기능이 함께 있다) ── */
var BAD_WORDS = ['바보', '멍청', '병신', '븅신', '빙신', 'ㅂㅅ', 'ㅄ', '시발', '씨발', '씨빨', 'ㅅㅂ', 'ㅆㅂ', '개새', '개색', '새끼', 'ㅅㄲ', '꺼져', 'ㄲㅈ', '닥쳐', 'ㄷㅊ', '죽어', '죽을래', '뒤져', '지랄', 'ㅈㄹ', '미친', 'ㅁㅊ', '찐따', '못생겼', '좆', 'ㅗ', '엿먹', '꼴보기', '재수없', '싸가지', '느금', '니애미', '애미', '애비', '패드립', '한심', '쓰레기', '등신', '또라이', '돌아이'];
/** 걸리는 말이 있으면 그 말을, 없으면 '' */
function badWord(text) {
  var t = String(text || '').replace(/[\s.,!?~^*_\-]/g, '');
  for (var i = 0; i < BAD_WORDS.length; i++) if (t.indexOf(BAD_WORDS[i]) >= 0) return BAD_WORDS[i];
  return '';
}
