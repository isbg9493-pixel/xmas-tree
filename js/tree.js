/**
 * TV 트리 화면 (tree.html?c=학급코드) — 교실 TV·전자칠판
 *
 *  - 처음 열 때는 지금까지 걸린 작품을 조용히 다 그린다
 *  - 그 뒤 새로 들어온 작품은 위에서 내려와 흔들리며 걸린다 + 반짝 + 종소리 + "○○의 오너먼트가 걸렸어요!"
 *  - 카드를 누르면 크게 보기, 눈 내리기, 이름표 켜기/끄기, 학생 입장 QR, 전체 화면
 *  - 숨긴 작품(hid)은 그리지 않는다. 편지는 TV에 절대 나오지 않는다(읽을 권한도 없음).
 *  - 🧊 3D 광장(js/plaza3d.js, three.js): WebGL이 되면 광장·마을 지도를 3D로 보여 준다(지도 = 카메라가 하늘로). 안 되면 2D 그대로.
 *    주소에 ?2d=1 을 붙이면 2D로 강제. 2D 판은 숨겨 둔 채 계속 돌려 배너·소리·순서 처리에 쓴다.
 *  - 🗺 마을 지도: 가운데 광장 트리 둘레에 학생 마을(집)이 빙 둘러 있다. 집마다 💌 봉투 수 · 🎁 받은 선물 수
 *    선물이 배달되거나 편지가 도착하면 배너 + (지도에서) 그 집이 통통 튄다. 편지 내용·보낸 사람은 나오지 않는다.
 */
'use strict';

/* 👪 감상 페이지(학부모용): tree.html?c=코드&view=1  — 보기만. 입장 QR 없음, 편지 소식·봉투 수 없음.
 *    &nm=0 이면 이름도 숨김(작품 이름표·카드 보낸 사람·집 이름 → '1번' 같은 번호) */
var VIEW = qs('view') === '1', NONAME = VIEW && qs('nm') === '0';
function maskItems(items) {
  if (!NONAME) return items || {};
  var out = {}; Object.keys(items || {}).forEach(function (id) { var it = Object.assign({}, items[id]); it.n = Number(it.no) + '번'; out[id] = it; }); return out;
}
function maskRoster(r) {
  if (!NONAME) return r || {};
  var out = {}; Object.keys(r || {}).forEach(function (no) { out[no] = { n: no === TEACHER_NO ? TEACHER_NAME : Number(no) + '번' }; }); return out;
}
/* 📱 휴대폰 화면(좁거나 가로로 눕혀 낮은 화면): 버튼은 그림만, QR은 처음에 접어 둠, 3D는 가볍게 */
var PHONE = window.matchMedia && matchMedia('(max-width: 760px), (max-height: 500px)').matches;
/** 버튼 글자 바꾸기 — 그림 글자와 설명(.bl)을 나눠 두어 휴대폰에서는 그림만 보이게 */
function setBtn(id, ico, label) { var b = $(id); if (!b) return; b.innerHTML = ico + '<span class="bl"> ' + label + '</span>'; b.setAttribute('aria-label', label); b.title = label; }
var V = { p3: null, c: '', meta: null, items: {}, shown: {}, first: true, roster: {}, deliv: {}, mailbox: {}, seenD: null, seenM: null, view: 'plaza', names: store('xt_tv_names') !== false, queue: [], busy: false };

fbReady.then(start, fbFail);

function start() {
  var c = (qs('c') || '').replace(/\D/g, '');
  if (c.length !== 4) return askCode();
  V.c = c;
  if (VIEW) {
    // 감상 페이지: 입장 QR·이름표 버튼 숨김, 화면 위에 '감상' 표시
    document.body.classList.add('viewmode');
    ['bQr', 'join'].forEach(function (id) { if ($(id)) $(id).classList.add('hidden'); });
    if (NONAME) { V.names = false; if ($('bName')) $('bName').classList.add('hidden'); }
  }
  $('board').innerHTML = boardSkeleton('<canvas id="snow"></canvas><div class="fxl" id="fxl"></div>');
  $('board').classList.toggle('names', V.names);
  snow();
  FB.on('classes/' + c + '/meta', function (m) {
    V.meta = m;
    if (!m) { $('title').textContent = '없는 학급이에요'; return; }
    $('title').textContent = m.name + ' 크리스마스트리' + (VIEW ? ' 👪 감상' : '');
    $('lock').classList.toggle('hidden', !m.locked);
  });
  FB.on('classes/' + c + '/items', function (it) { V.items = maskItems(it); sync(); });
  FB.on('classes/' + c + '/roster', function (r) { V.roster = maskRoster(r); renderMap(); });
  FB.on('classes/' + c + '/deliv', function (d) { V.deliv = d || {}; newsDeliv(); renderMap(); });
  // 편지는 감상 페이지에 아무것도 나오지 않는다(봉투 수·도착 소식도 X)
  if (!VIEW) FB.on('classes/' + c + '/mailbox', function (m) { V.mailbox = m || {}; newsMail(); renderMap(); });
  $('bMap').onclick = function () {
    if (V.p3 && V.p3.getMode() === 'walk') setWalk(false);   // 둘러보기 중이면 먼저 끝내고 지도로
    V.view = V.view === 'plaza' ? 'map' : 'plaza';
    if (V.p3) { V.p3.setView(V.view); renderCardWall(); }
    else { $('board').classList.toggle('hidden', V.view !== 'plaza'); $('map').classList.toggle('hidden', V.view !== 'map'); }
    if (V.view === 'plaza') setBtn('bMap', '🗺', '마을 지도'); else setBtn('bMap', '🎄', '광장 트리');
    renderMap();
  };
  var url = pageURL('index.html', { c: c });
  $('qrUrl').textContent = '학급 코드 ' + c;
  try { new QRCode($('qr'), { text: url, width: 150, height: 150, correctLevel: QRCode.CorrectLevel.M }); } catch (e) {}
  $('bName').onclick = function () { V.names = !V.names; store('xt_tv_names', V.names); $('board').classList.toggle('names', V.names); if (V.p3) V.p3.setNames(V.names); };
  if (window.createPlaza) start3D(); else window.addEventListener('plaza3d-ready', start3D, { once: true });
  // 휴대폰에서는 QR이 트리를 많이 가리니 처음엔 접어 둔다(📱 버튼으로 펼침)
  if (PHONE && !VIEW) $('join').classList.add('hidden');
  $('bWalk').onclick = function () { setWalk(!(V.p3 && V.p3.getMode() === 'walk')); };
  $('bQr').onclick = function () { $('join').classList.toggle('hidden'); $('bQr').classList.toggle('on', !$('join').classList.contains('hidden')); };
  $('bQr').classList.toggle('on', !$('join').classList.contains('hidden'));
  // 전체 화면: 아이폰 사파리처럼 지원하지 않는 기기에서는 버튼을 숨긴다(눌러도 아무 일이 없어 헷갈림)
  var de = document.documentElement;
  if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled) || !(de.requestFullscreen || de.webkitRequestFullscreen)) $('bFull').classList.add('hidden');
  $('bFull').onclick = function () {
    var on = document.fullscreenElement || document.webkitFullscreenElement;
    if (!on) (de.requestFullscreen || de.webkitRequestFullscreen).call(de);
    else (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  };
  $('bSound').onclick = function () { SFX.unlock(); SFX.chime(); $('bSound').classList.add('on'); setBtn('bSound', '🔔', '소리 켜짐'); };
  $('board').addEventListener('click', function (e) {
    var el = e.target.closest('.it-card'); if (!el) return;
    var it = V.items[el.dataset.id]; if (!it) return;
    bigCard(it);
  });
}

function askCode() {
  document.body.innerHTML = '<div class="fail"><div class="fail-ico">🎄</div><h2>학급 코드를 넣어 주세요</h2><input id="cc" inputmode="numeric" maxlength="4" style="max-width:200px;text-align:center;font-size:28px"><button class="btn red big" id="ok">트리 열기</button></div>';
  $('ok').onclick = function () { var v = $('cc').value.replace(/\D/g, ''); if (v.length === 4) location.href = pageURL('tree.html', { c: v }); };
}

/** Firebase 목록과 화면을 맞춘다: 새 것은 애니메이션 줄에, 사라진 것은 지움 */
function sync() {
  var layer = $('board').querySelector('.layer');
  var ids = sortItems(V.items).filter(function (id) { return !V.items[id].hid; });
  var keep = {};
  ids.forEach(function (id) { keep[id] = 1; });
  // 사라졌거나 숨긴 것 지우기
  Object.keys(V.shown).forEach(function (id) { if (!keep[id]) { var el = layer.querySelector('[data-id="' + String(id).replace(/"/g, "") + '"]'); if (el) el.remove(); delete V.shown[id]; } });
  ids.forEach(function (id) {
    var sig = itemSig(V.items[id]);
    if (V.shown[id]) {
      // 학생이 고친 작품: 같은 자리 요소를 새 모양으로 바꾼다(떨어지는 효과 없이 살짝 반짝)
      if (V.shown[id] !== sig) {
        V.shown[id] = sig;
        var old = layer.querySelector('[data-id="' + String(id).replace(/"/g, "") + '"]');
        if (old) old.outerHTML = itemHTML(id, V.items[id], { name: true, cls: 'pop' });
      }
      return;
    }
    V.shown[id] = sig;
    if (V.first) layer.insertAdjacentHTML('beforeend', itemHTML(id, V.items[id], { name: true }));
    else V.queue.push(id);
  });
  if (V.p3) { V.p3.setItems(V.items, { animate: !V.first }); renderCardWall(); }
  if (V.first) { V.first = false; reorder(); }
  layoutBoard(layer, V.items);
  count();
  pump();
}
/** 겹침 순서 다시 맞추기 (스티커 → 선물 → 오너먼트 → 카드) */
function reorder() {
  var layer = $('board').querySelector('.layer');
  sortItems(V.items).forEach(function (id) { var el = layer.querySelector('[data-id="' + String(id).replace(/"/g, "") + '"]'); if (el) layer.appendChild(el); });
}
/** 새 작품을 하나씩 (여러 명이 동시에 내도 차례로 보이게) */
function pump() {
  if (V.busy || !V.queue.length) return;
  var id = V.queue.shift(), it = V.items[id];
  if (!it || it.hid) return pump();
  V.busy = true;
  var layer = $('board').querySelector('.layer');
  layer.insertAdjacentHTML('beforeend', itemHTML(id, it, { name: true, cls: 'arrive arrive-' + it.t }));
  reorder(); layoutBoard(layer, V.items);
  sparkle(it);
  SFX.chime();
  banner(it);
  setTimeout(function () {
    var el = layer.querySelector('[data-id="' + String(id).replace(/"/g, "") + '"]');
    if (el) el.classList.remove('arrive', 'arrive-' + it.t);
    V.busy = false; pump();
  }, V.queue.length > 3 ? 900 : 1800);
}
function sparkle(it) {
  var f = $('fxl'); if (!f) return;
  for (var i = 0; i < 14; i++) {
    var s = document.createElement('i');
    s.className = 'spk';
    var a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 5;
    s.style.left = (it.x * 100) + '%'; s.style.top = (it.y * 100 + (it.t === 'orn' ? 3 : 0)) + '%';
    s.style.setProperty('--dx', (Math.cos(a) * d) + 'cqw'); s.style.setProperty('--dy', (Math.sin(a) * d) + 'cqw');
    s.textContent = ['✦', '✧', '★', '❄'][i % 4];
    f.appendChild(s);
    setTimeout(function (el) { el.remove(); }.bind(null, s), 1500);
  }
}
function banner(it) {
  var b = $('banner');
  b.innerHTML = '✨ <b>' + esc(it.n) + '</b>의 ' + (KINDS[it.t] || KINDS.orn).name + (it.t === 'stk' ? '가' : '이(가)') + ' 걸렸어요!';
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function count() {
  var c = { orn: 0, gift: 0, card: 0, stk: 0 };
  Object.keys(V.items).forEach(function (id) { var it = V.items[id]; if (it && !it.hid && c[it.t] != null) c[it.t]++; });
  $('count').innerHTML = '🎄 ' + c.orn + ' · 🎁 ' + c.gift + ' · 💌 ' + c.card + ' · ⭐ ' + c.stk;
}
function bigCard(it) {
  showModal('<div class="bigcard pop" style="background:' + esc(it.c || CARD_COLORS[0]) + '"><p>' + esc(it.txt) + '</p><b>From. ' + esc(it.n) + '</b></div>');
}
/** 둘러보기에서 오너먼트·선물·스티커를 누르면 크게 보기 */
function bigArt(it) {
  var k = KINDS[it.t] || KINDS.orn;
  var body = it.img ? '<img src="' + esc(it.img) + '" alt="">' : '<div class="bigemo">' + esc(it.e || '⭐') + '</div>';
  showModal('<div class="bigart pop checker">' + body + '<b>' + k.ico + ' ' + esc(it.n) + '의 ' + k.name + '</b></div>');
}
function showModal(html) {
  var old = $('modal'); if (old) old.remove();   // 여러 번 눌러도 창이 쌓이지 않게
  var m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = html;
  m.onclick = function () { m.remove(); };
  document.body.appendChild(m);
}
/** 🚶 둘러보기 켜기/끄기 — 마을 지도였다면 광장으로 돌아와서 시작 */
function setWalk(on) {
  if (!V.p3) return;
  if (on && V.view === 'map') { V.view = 'plaza'; V.p3.setView('plaza'); setBtn('bMap', '🗺', '마을 지도'); }
  V.p3.setMode(on ? 'walk' : 'orbit');
  document.body.classList.toggle('walking', on);
  $('bWalk').classList.toggle('on', on);
  if (on) setBtn('bWalk', '↩', '자동 보기'); else setBtn('bWalk', '🚶', '둘러보기');
  renderCardWall();
}

/* ── 눈 내리기 (판 위 캔버스) ── */
function snow() {
  var cv = $('snow'), cx = cv.getContext('2d'), fl = [];
  function size() { var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = r.width * dpr; cv.height = r.height * dpr; }
  size(); window.addEventListener('resize', size);
  for (var i = 0; i < 90; i++) fl.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.0006 + Math.random() * 0.0012, w: Math.random() * 6 });
  (function tick() {
    var W = cv.width, H = cv.height, k = W / 1000;
    cx.clearRect(0, 0, W, H); cx.fillStyle = 'rgba(255,255,255,.85)';
    fl.forEach(function (f) {
      f.y += f.v; f.w += 0.01; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      cx.beginPath(); cx.arc((f.x + Math.sin(f.w) * 0.004) * W, f.y * H, f.r * k, 0, 6.283); cx.fill();
    });
    requestAnimationFrame(tick);
  })();
}

/* ── 🗺 마을 지도: 광장 트리 둘레에 집을 타원으로 배치 ── */
function cnt(obj) { return Object.keys(obj || {}).length; }
function renderMap(bounce) {
  if (V.p3) { V.p3.setVillages(V.roster, VIEW ? null : V.mailbox, V.deliv); if (bounce) V.p3.bounceHouse(bounce); return; }
  var m = $('map'); if (!m || V.view !== 'map') return;
  var nos = Object.keys(V.roster).sort(), n = nos.length || 1;
  var html = '<div class="sky"></div><div class="ground"></div>' +
    '<div class="plaza"><img src="img/tree.png" alt="광장 트리"><b>🎄 광장</b></div>';
  html += nos.map(function (no, i) {
    var a = -Math.PI / 2 + (i + 0.5) * 2 * Math.PI / n;
    var x = 50 + Math.cos(a) * 41, y = 50 + Math.sin(a) * 37;
    return '<div class="mh' + (bounce === no ? ' bounce' : '') + '" data-no="' + no + '" style="left:' + x + '%;top:' + y + '%">' + houseSVG(no) +
      '<b>' + esc(V.roster[no].n) + '</b><small>' + (VIEW ? '' : '💌 ' + cnt(V.mailbox[no]) + ' · ') + '🎁 ' + cnt(V.deliv[no]) + '</small></div>';
  }).join('');
  m.innerHTML = html;
}
/** 새로 생긴 배달·편지만 골라 소식 띄우기 (처음 불러올 때는 조용히) */
function flat(obj) { var out = {}; Object.keys(obj || {}).forEach(function (to) { Object.keys(obj[to] || {}).forEach(function (id) { out[to + '/' + id] = obj[to][id]; }); }); return out; }
function newsDeliv() {
  var f = flat(V.deliv);
  if (V.seenD) Object.keys(f).forEach(function (k) {
    if (V.seenD[k]) return;
    var to = k.split('/')[0], d = f[k];
    say('🎁 <b>' + esc(d.fn) + '</b> → <b>' + esc(V.roster[to] ? V.roster[to].n : '') + '</b> 마을로 선물 배달!');
    if (V.view === 'map' || V.p3) renderMap(to);
  });
  V.seenD = f;
}
function newsMail() {
  var f = flat(V.mailbox);
  if (V.seenM) Object.keys(f).forEach(function (k) {
    if (V.seenM[k]) return;
    var to = k.split('/')[0];
    say('💌 <b>' + esc(V.roster[to] ? V.roster[to].n : '') + '</b> 마을 트리에 편지가 도착했어요!');
    if (V.view === 'map' || V.p3) renderMap(to);
  });
  V.seenM = f;
}
function say(html) {
  var b = $('banner'); b.innerHTML = html;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  SFX.soft();
}

/* ── 💌 3D 광장의 카드 벽: 3D 안에서는 카드가 겹쳐 보이니, 화면 양옆에 겹치지 않게 줄 세워 보여 준다 ── */
function renderCardWall() {
  var w = $('cardwall');
  if (!w) { w = document.createElement('div'); w.id = 'cardwall'; w.className = 'cardwall'; w.innerHTML = '<div class="cw cw-l"></div><div class="cw cw-r"></div>'; $('p3').appendChild(w); }
  var ids = Object.keys(V.items).filter(function (id) { var it = V.items[id]; return it.t === 'card' && !it.hid; })
    .sort(function (a, b) { return (V.items[a].at || 0) - (V.items[b].at || 0); });
  // 둘러보기 중에는 카드가 3D 카드 정원에 서 있으니 카드 벽은 숨김
  w.classList.toggle('hidden', !V.p3 || V.view !== 'plaza' || !ids.length || V.p3.getMode() === 'walk');
  var half = Math.ceil(ids.length / 2);
  var html = function (id) { var it = V.items[id]; return '<button class="cwc" data-id="' + esc(id) + '" style="background:' + esc(it.c || CARD_COLORS[0]) + '"><p>' + esc(it.txt) + '</p><b>' + esc(it.n) + '</b></button>'; };
  // 많아지면 글자를 줄인다 (한쪽 13장까지 들어가게)
  w.style.setProperty('--cwn', Math.max(5, half));
  w.querySelector('.cw-l').innerHTML = ids.slice(0, half).map(html).join('');
  w.querySelector('.cw-r').innerHTML = ids.slice(half).map(html).join('');
  w.querySelectorAll('.cwc').forEach(function (b) { b.onclick = function () { bigCard(V.items[b.dataset.id]); }; });
}

/* ── 🧊 3D 광장 켜기: 2D 판·지도는 숨기고(계속 돌림) 3D 장면을 띄운다 ── */
function start3D() {
  if (V.p3 || !window.createPlaza || !V.c) return;
  try {
    $('p3').classList.remove('hidden');
    // 휴대폰: 화소 배율을 1.5로 낮춰 배터리·발열을 줄이고, 세로 화면에서도 트리·마을이 잘리지 않게 시야를 넓힘(fitAspect)
    V.p3 = window.createPlaza($('p3'), {
      names: V.names, onCard: bigCard, cards: false, fitAspect: true, maxDpr: PHONE ? 1.5 : 2,
      // 🚶 둘러보기: 친구 집 거실은 손님 보기(owner=false) → 봉투는 mailbox(표시)만, 편지 내용은 TV가 읽지도 않음
      tour: !!window.buildInterior, buildInterior: window.buildInterior,
      getState: function () { return { roster: V.roster, items: V.items, mailbox: VIEW ? {} : V.mailbox, deliv: V.deliv }; },
      onArt: bigArt,
      onGift: function (img, fn) { showModal('<div class="bigart pop checker"><img src="' + esc(img) + '" alt=""><b>🎁 From. ' + esc(fn) + '</b></div>'); },
      onSealed: function (name) { toast('🔒 편지는 ' + name + '만 열 수 있어요. 선생님도 못 읽어요.'); }
    });
    if (V.p3.getMode) $('bWalk').classList.remove('hidden');
    $('board').classList.add('hidden'); $('map').classList.add('hidden');
    V.p3.setItems(V.items, { animate: false });
    V.p3.setVillages(V.roster, VIEW ? null : V.mailbox, V.deliv);
    if (V.view === 'map') V.p3.setView('map');
    renderCardWall();
  } catch (e) {
    console.warn('3D 광장을 켜지 못해 2D로 보여 줘요', e);
    V.p3 = null; $('p3').classList.add('hidden'); $('board').classList.toggle('hidden', V.view !== 'plaza'); $('map').classList.toggle('hidden', V.view !== 'map');
  }
}
