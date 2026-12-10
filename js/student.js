/**
 * 학생 화면 (index.html) — 아이패드
 *
 * 흐름: 학급 코드 → 내 이름 고르기 → 개인 번호(4자리) → 홈
 *   홈 [🎄 트리 꾸미기] 키노트에서 저장한 PNG 올리기 / 카드 / 스티커 → 미니 트리에서 자리 누르기 → 제출
 *   홈 [✉️ 편지함]     친구에게 편지 보내기 · 받은 편지 읽기(나만 볼 수 있음) · 신고
 *
 * 이 기기에 기억하는 것: xt_c(학급 코드), xt_me_{코드}(내 번호)
 * 개인 번호는 선생님이 나눠 준 카드에 있다. 맞아야만 그 이름을 '내 것(claim)'으로 잡을 수 있고,
 * 받은 편지는 claim이 내 기기일 때만 규칙이 읽게 해 준다.
 */
'use strict';

var S = {
  c: '', meta: null, roster: {}, claim: {}, items: {}, inbox: {}, sent: {},
  me: '', tab: 'tree', offs: [], letOffs: []
};
var app = function () { return $('app'); };

fbReady.then(start, fbFail);

function start() {
  var c = (qs('c') || store('xt_c') || '').replace(/\D/g, '');
  if (c.length === 4) openClass(c); else showCode();
}

/* ───────── 1. 학급 코드 ───────── */
function showCode(msg) {
  stopAll();
  app().innerHTML =
    '<section class="gate card fadein">' +
    '<div class="gate-ico">🎄</div><h1>우리 반 크리스마스트리</h1>' +
    '<p class="muted">선생님이 알려 준 학급 코드 4자리를 넣어 주세요.</p>' +
    '<input id="code" inputmode="numeric" maxlength="4" placeholder="예: 1234" autocomplete="off">' +
    (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<button class="btn red big" id="go">들어가기</button></section>';
  $('code').focus();
  var go = function () { var v = $('code').value.replace(/\D/g, ''); if (v.length !== 4) return toast('숫자 4자리를 넣어 주세요.'); openClass(v); };
  $('go').onclick = go;
  $('code').onkeydown = function (e) { if (e.key === 'Enter') go(); };
}

function openClass(c) {
  FB.get('classes/' + c + '/meta').then(function (meta) {
    if (!meta) { store('xt_c', null); return showCode('그런 학급 코드가 없어요. 다시 확인해 주세요.'); }
    S.c = c; store('xt_c', c);
    stopAll();
    S.offs.push(FB.on('classes/' + c + '/meta', function (m) { S.meta = m; if (!m) return showCode('학급이 닫혔어요.'); refresh(); }));
    S.offs.push(FB.on('classes/' + c + '/roster', function (r) { S.roster = r || {}; refresh(); }));
    S.offs.push(FB.on('classes/' + c + '/claim', function (cl) {
      S.claim = cl || {};
      // 다른 기기가 내 이름을 개인 번호로 다시 가져가면 이 기기는 나간다
      if (S.me && S.claim[S.me] !== FB.uid) { var was = S.me; S.me = ''; stopLetters(); store('xt_me_' + S.c, null); showNames('다른 기기에서 ' + (S.roster[was] ? S.roster[was].n : '') + ' 이름으로 들어갔어요. 이 기기에서 다시 하려면 개인 번호를 넣어 주세요.'); return; }
      refresh();
    }));
    S.offs.push(FB.on('classes/' + c + '/items', function (it) { S.items = it || {}; if (S.me) { renderBoard(); renderMine(); renderActions(); } }));
    var saved = store('xt_me_' + c);
    FB.get('classes/' + c + '/claim').then(function (cl) {
      if (saved && cl && cl[saved] === FB.uid) { S.me = saved; enterHome(); } else showNames();
    });
  }).catch(function (e) { showCode('연결 오류: ' + (e.code || e.message)); });
}

function stopAll() { S.offs.forEach(function (f) { try { f(); } catch (e) {} }); S.offs = []; stopLetters(); }
function stopLetters() { S.letOffs.forEach(function (f) { try { f(); } catch (e) {} }); S.letOffs = []; S.inbox = {}; S.sent = {}; }
function refresh() { if (S.me) { renderHead(); renderActions(); renderLetters(); } else if ($('names')) renderNameList(); }

/* ───────── 2. 이름 고르기 + 개인 번호 ───────── */
function showNames(msg) {
  app().innerHTML =
    '<section class="gate card fadein wide">' +
    '<h2>' + esc(S.meta ? S.meta.name : '') + '</h2><p class="muted">내 이름을 눌러 주세요.</p>' +
    (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<div class="names" id="names"></div>' +
    '<button class="btn ghost sm" id="other">다른 학급 코드</button></section>';
  $('other').onclick = function () { store('xt_c', null); showCode(); };
  renderNameList();
}
function renderNameList() {
  var box = $('names'); if (!box) return;
  var nos = Object.keys(S.roster).sort();
  if (!nos.length) { box.innerHTML = '<p class="muted">아직 선생님이 명단을 올리지 않았어요.</p>'; return; }
  box.innerHTML = nos.map(function (no) {
    var taken = S.claim[no] && S.claim[no] !== FB.uid;
    return '<button class="nm' + (taken ? ' taken' : '') + '" data-no="' + no + '"><small>' + Number(no) + '</small>' + esc(S.roster[no].n) + '</button>';
  }).join('');
  box.querySelectorAll('.nm').forEach(function (b) { b.onclick = function () { askKey(b.dataset.no); }; });
}
function askKey(no) {
  var n = S.roster[no] ? S.roster[no].n : '';
  modal('<h3>' + esc(n) + ' 맞나요?</h3>' +
    '<p class="muted">선생님이 준 카드의 <b>개인 번호 4자리</b>를 넣어 주세요. 이 번호가 있어야 내 편지를 나만 볼 수 있어요.</p>' +
    '<input id="key" inputmode="numeric" maxlength="4" placeholder="개인 번호" autocomplete="off" class="keyin">' +
    '<p class="err hidden" id="kerr"></p>' +
    '<div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn red" id="kok">확인</button></div>');
  setTimeout(function () { $('key').focus(); }, 50);
  var ok = function () {
    var k = $('key').value.replace(/\D/g, '');
    if (k.length !== 4) return showErr('숫자 4자리를 넣어 주세요.');
    $('kok').disabled = true;
    FB.set('classes/' + S.c + '/try/' + FB.uid, k)
      .then(function () { return FB.set('classes/' + S.c + '/claim/' + no, FB.uid); })
      .then(function () { S.me = no; store('xt_me_' + S.c, no); closeModal(); enterHome(); toast('반가워요, ' + n + '! 🎄'); })
      .catch(function () { $('kok').disabled = false; showErr('개인 번호가 맞지 않아요. 카드를 다시 확인해 주세요.'); $('key').value = ''; });
  };
  function showErr(m) { var e = $('kerr'); e.textContent = m; e.classList.remove('hidden'); $('key').classList.remove('shake'); void $('key').offsetWidth; $('key').classList.add('shake'); }
  $('kok').onclick = ok;
  $('key').onkeydown = function (e) { if (e.key === 'Enter') ok(); };
}

/* ───────── 3. 홈 ───────── */
function enterHome() {
  app().innerHTML =
    '<header class="top"><div class="who" id="who"></div><nav class="tabs">' +
    '<button data-tab="tree" class="on">🎄 트리 꾸미기</button>' +
    '<button data-tab="mail">✉️ 편지함 <span class="badge hidden" id="unread"></span></button></nav></header>' +
    '<main id="pTree" class="pane">' +
    '<div class="state hidden" id="state"></div>' +
    '<div class="board mini" id="board"></div>' +
    '<div class="acts" id="acts"></div>' +
    '<h3 class="sec">내가 올린 것</h3><div class="mine" id="mine"></div>' +
    '</main>' +
    '<main id="pMail" class="pane hidden"></main>';
  app().querySelectorAll('.tabs button').forEach(function (b) {
    b.onclick = function () { S.tab = b.dataset.tab; app().querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); $('pTree').classList.toggle('hidden', S.tab !== 'tree'); $('pMail').classList.toggle('hidden', S.tab !== 'mail'); renderLetters(); };
  });
  $('board').innerHTML = boardSkeleton();
  renderHead(); renderBoard(); renderActions(); renderMine();
  // 편지: 받은 편지는 내 이름(claim)이 이 기기일 때만 읽힌다
  stopLetters();
  S.letOffs.push(FB.on('classes/' + S.c + '/letters/' + S.me, function (v) { S.inbox = v || {}; renderLetters(); }, function () {}));
  S.letOffs.push(FB.on('classes/' + S.c + '/sent/' + S.me, function (v) { S.sent = v || {}; renderLetters(); }, function () {}));
}
function myName() { return S.roster[S.me] ? S.roster[S.me].n : ''; }
function isOpen() { return S.meta && S.meta.open === true && S.meta.locked !== true; }
function lim(t) { var L = (S.meta && S.meta.lim) || {}; return L[t] != null ? L[t] : KINDS[t].max; }
function myCount(t) { return Object.keys(S.items).filter(function (id) { var it = S.items[id]; return it && it.no === S.me && it.t === t; }).length; }

function renderHead() {
  if (!$('who')) return;
  $('who').innerHTML = '<b>' + esc(myName()) + '</b><span class="muted"> · ' + esc(S.meta ? S.meta.name : '') + '</span>';
  var st = $('state');
  if (st) {
    var msg = !S.meta ? '' : S.meta.locked ? '🔒 트리를 잠갔어요. 이제 감상만 할 수 있어요.' : S.meta.open !== true ? '⏸ 지금은 선생님이 제출을 닫아 두었어요.' : '';
    st.textContent = msg; st.classList.toggle('hidden', !msg);
  }
}
function renderBoard() {
  var b = $('board'); if (!b) return;
  var layer = b.querySelector('.layer');
  layer.innerHTML = sortItems(S.items).filter(function (id) { return !S.items[id].hid; }).map(function (id) {
    return itemHTML(id, S.items[id], { mine: S.items[id].no === S.me });
  }).join('');
}
function renderActions() {
  var a = $('acts'); if (!a) return;
  var open = isOpen();
  a.innerHTML = ['orn', 'gift', 'card', 'stk'].map(function (t) {
    var n = myCount(t), m = lim(t), full = n >= m;
    return '<button class="act act-' + t + '" data-t="' + t + '"' + (!open || full ? ' disabled' : '') + '>' +
      '<span class="ai">' + KINDS[t].ico + '</span><b>' + KINDS[t].name + '</b><small>' + n + ' / ' + m + (full ? ' 다 냈어요' : '') + '</small></button>';
  }).join('');
  a.querySelectorAll('.act').forEach(function (b) { b.onclick = function () { compose(b.dataset.t); }; });
}
function renderMine() {
  var box = $('mine'); if (!box) return;
  var ids = sortItems(S.items).filter(function (id) { return S.items[id].no === S.me; });
  if (!ids.length) { box.innerHTML = '<p class="muted">아직 없어요. 위 버튼으로 첫 작품을 걸어 보세요!</p>'; return; }
  box.innerHTML = ids.map(function (id) {
    var it = S.items[id], k = KINDS[it.t];
    var thumb = it.img ? '<img src="' + esc(it.img) + '" alt="">' : it.t === 'card' ? '<span class="mc" style="background:' + esc(it.c) + '">💌</span>' : '<span class="mc">' + esc(it.e) + '</span>';
    return '<div class="mi">' + thumb + '<div><b>' + k.name + '</b>' + (it.hid ? '<small class="err"> 선생님이 숨겼어요</small>' : '') + (it.txt ? '<p>' + esc(it.txt) + '</p>' : '') + '</div>' +
      (isOpen() ? '<button class="btn sm ghost" data-del="' + esc(id) + '">빼기</button>' : '') + '</div>';
  }).join('');
  box.querySelectorAll('[data-del]').forEach(function (b) {
    b.onclick = function () {
      if (!confirm('트리에서 뺄까요?')) return;
      FB.remove('classes/' + S.c + '/items/' + b.dataset.del).then(function () { toast('뺐어요.'); }, function () { toast('뺄 수 없어요. 제출이 닫혔을 수 있어요.'); });
    };
  });
}

/* ───────── 4. 작품 올리기 (오너먼트·선물·카드·스티커) ───────── */
function compose(t) {
  if (!isOpen()) return toast('지금은 제출이 닫혀 있어요.');
  if (myCount(t) >= lim(t)) return toast(KINDS[t].name + '은(는) ' + lim(t) + '개까지 낼 수 있어요.');
  var C = { t: t, img: '', ratio: 1, file: null, x: null, y: null, txt: '', c: CARD_COLORS[0], e: '' };
  var top = '';
  if (t === 'orn' || t === 'gift') {
    top = '<div class="guide">📱 키노트에서 그린 슬라이드 → <b>…(동작) → 내보내기 → 이미지 → PNG</b> → <b>이미지 저장</b>으로 사진에 저장했다면, 아래에서 그 그림을 골라요.</div>' +
      '<label class="pick btn green big"><input type="file" accept="image/*" id="file" hidden>🖼 내 그림 고르기</label>' +
      '<div class="prev hidden" id="prev"><div class="checker"><img id="pimg" alt="미리보기"></div>' +
      '<label class="tog"><input type="checkbox" id="rmw" checked> 흰 배경 지우기</label></div>';
  } else if (t === 'card') {
    top = '<textarea id="txt" maxlength="60" rows="3" placeholder="트리 옆에 붙일 짧은 카드 (60자까지) — 예: 메리 크리스마스! 모두 고마워 🎄"></textarea>' +
      '<div class="row colors" id="colors">' + CARD_COLORS.map(function (c, i) { return '<button class="cc' + (i ? '' : ' on') + '" data-c="' + c + '" style="background:' + c + '" aria-label="카드 색"></button>'; }).join('') + '</div>' +
      '<p class="hint">💡 카드는 반 친구 모두가 봐요. 한 사람에게만 보낼 말은 ✉️ 편지함에 써요.</p>';
  } else {
    top = '<div class="stks" id="stks">' + STICKERS.map(function (e) { return '<button class="sk" data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>';
  }
  var where = t === 'orn' ? '트리 <b>가지 위</b>를 눌러 걸 자리를 골라요.' : t === 'gift' ? '트리 <b>아래 눈밭</b>을 눌러 놓을 자리를 골라요.' : '붙이고 싶은 자리를 눌러요.';
  modal('<h3>' + KINDS[t].ico + ' ' + KINDS[t].name + ' 올리기</h3>' + top +
    '<h4 class="sec">자리 고르기</h4><p class="muted small">' + where + '</p>' +
    '<div class="board mini pickb zone-' + t + '" id="pb">' + boardSkeleton('<div class="ghost hidden" id="ghost"></div>') + '</div>' +
    '<p class="err hidden" id="cerr"></p>' +
    '<div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn red big" id="send" disabled>트리에 걸기 🎄</button></div>');

  var pb = $('pb');
  pb.querySelector('.layer').innerHTML = sortItems(S.items).filter(function (id) { return !S.items[id].hid; }).map(function (id) { return itemHTML(id, S.items[id], {}); }).join('');
  var err = function (m) { var e = $('cerr'); e.textContent = m || ''; e.classList.toggle('hidden', !m); };
  var ready = function () {
    var ok = C.x != null && (t === 'orn' || t === 'gift' ? !!C.img : t === 'card' ? !!C.txt.trim() : !!C.e);
    $('send').disabled = !ok;
  };
  var drawGhost = function () {
    var g = $('ghost');
    if (C.x == null) { g.classList.add('hidden'); return; }
    var fake = { t: t, x: C.x, y: C.y, img: C.img || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', txt: C.txt || '…', c: C.c, e: C.e || '⭐', n: myName() };
    g.outerHTML = itemHTML('ghost', fake, { cls: 'ghost pop', mine: true }).replace('data-id="ghost"', 'id="ghost" data-id="ghost"');
  };

  pb.addEventListener('click', function (e) {
    var r = pb.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    var why = zoneOK(t, x, y);
    if (why) { err(why); pb.classList.remove('shake'); void pb.offsetWidth; pb.classList.add('shake'); return; }
    err(''); C.x = Math.round(x * 10000) / 10000; C.y = Math.round(y * 10000) / 10000;
    drawGhost(); ready();
  });

  if (t === 'orn' || t === 'gift') {
    var redo = function () {
      if (!C.file) return;
      loadImageFile(C.file).then(function (im) {
        var r = prepImage(im, $('rmw').checked);
        if (r.err) { err(r.err); return; }
        C.img = r.url; C.ratio = r.ratio; $('pimg').src = r.url; $('prev').classList.remove('hidden'); err(''); drawGhost(); ready();
      }).catch(function (e) { err(e.message); });
    };
    $('file').onchange = function () { C.file = this.files && this.files[0]; redo(); };
    $('rmw').onchange = redo;
  } else if (t === 'card') {
    $('txt').oninput = function () { C.txt = this.value; drawGhost(); ready(); };
    $('colors').querySelectorAll('.cc').forEach(function (b) { b.onclick = function () { C.c = b.dataset.c; $('colors').querySelectorAll('.cc').forEach(function (x) { x.classList.toggle('on', x === b); }); drawGhost(); }; });
  } else {
    $('stks').querySelectorAll('.sk').forEach(function (b) { b.onclick = function () { C.e = b.dataset.e; $('stks').querySelectorAll('.sk').forEach(function (x) { x.classList.toggle('on', x === b); }); drawGhost(); ready(); }; });
  }

  $('send').onclick = function () {
    if (myCount(t) >= lim(t)) return err(KINDS[t].name + '은(는) ' + lim(t) + '개까지예요.');
    var btn = $('send'); btn.disabled = true; btn.textContent = '거는 중…';
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var it = { no: S.me, n: myName(), uid: FB.uid, t: t, x: C.x, y: C.y, at: FB.ts() };
    if (C.img) it.img = C.img;
    if (t === 'card') { it.txt = C.txt.trim().slice(0, 60); it.c = C.c; }
    if (t === 'stk') it.e = C.e;
    FB.set('classes/' + S.c + '/items/' + id, it).then(function () {
      closeModal(); toast('트리에 걸었어요! 교실 화면을 보세요 ✨');
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = '트리에 걸기 🎄';
      err(/permission/i.test(String(e.code || e.message)) ? '올릴 수 없어요. 제출이 닫혔거나 그림이 너무 커요.' : '인터넷이 불안정해요. 다시 눌러 주세요.');
    });
  };
}

/* ───────── 5. 편지함 (받은 편지는 나만 볼 수 있음) ───────── */
function renderLetters() {
  var unread = Object.keys(S.inbox).filter(function (id) { return S.inbox[id] && !S.inbox[id].read; }).length;
  var bd = $('unread'); if (bd) { bd.textContent = unread; bd.classList.toggle('hidden', !unread); }
  var p = $('pMail'); if (!p || S.tab !== 'mail') return;
  var on = S.meta && S.meta.letters === true;
  var inIds = Object.keys(S.inbox).sort(function (a, b) { return (S.inbox[b].at || 0) - (S.inbox[a].at || 0); });
  var sentIds = Object.keys(S.sent).sort(function (a, b) { return (S.sent[b].at || 0) - (S.sent[a].at || 0); });
  p.innerHTML =
    '<div class="mailhead"><div><h2>✉️ ' + esc(myName()) + '의 편지함</h2><p class="muted small">🔒 받은 편지는 나만 볼 수 있어요. 선생님도 열어 볼 수 없어요.</p></div>' +
    (on ? '<button class="btn red big" id="write">편지 쓰기</button>' : '<p class="state">⏸ 지금은 선생님이 편지 보내기를 닫아 두었어요.</p>') + '</div>' +
    '<h3 class="sec">받은 편지 ' + inIds.length + '통</h3>' +
    '<div class="letters">' + (inIds.length ? inIds.map(function (id) {
      var L = S.inbox[id];
      return '<button class="env' + (L.read ? '' : ' new') + '" data-in="' + esc(id) + '"><span class="ei">' + (L.read ? '📭' : '💌') + '</span><b>' + esc(L.fn) + '</b><small>' + timeAgo(L.at) + '</small></button>';
    }).join('') : '<p class="muted">아직 받은 편지가 없어요.</p>') + '</div>' +
    '<h3 class="sec">보낸 편지 ' + sentIds.length + '통</h3>' +
    '<div class="sentl">' + (sentIds.length ? sentIds.map(function (id) {
      var L = S.sent[id];
      return '<div class="sl"><b>To. ' + esc(L.tn) + '</b><span>' + esc(L.txt) + '</span><small>' + timeAgo(L.at) + '</small></div>';
    }).join('') : '<p class="muted">아직 보낸 편지가 없어요.</p>') + '</div>';
  if ($('write')) $('write').onclick = function () { writeLetter(''); };
  p.querySelectorAll('[data-in]').forEach(function (b) { b.onclick = function () { readLetter(b.dataset.in); }; });
}

function writeLetter(to) {
  if (!(S.meta && S.meta.letters === true)) return toast('지금은 편지를 보낼 수 없어요.');
  var opts = Object.keys(S.roster).sort().filter(function (no) { return no !== S.me; })
    .map(function (no) { return '<option value="' + no + '"' + (no === to ? ' selected' : '') + '>' + Number(no) + '. ' + esc(S.roster[no].n) + '</option>'; }).join('');
  modal('<h3>✉️ 편지 쓰기</h3>' +
    '<label class="lbl">받는 사람<select id="to"><option value="">누구에게 보낼까요?</option>' + opts + '</select></label>' +
    '<div class="paper"><textarea id="ltxt" maxlength="300" rows="7" placeholder="고마웠던 일, 응원하는 말, 새해에 바라는 점을 적어 보세요."></textarea><div class="from">From. ' + esc(myName()) + '</div></div>' +
    '<p class="muted small"><span id="cnt">0</span> / 300자 · 보낸 사람 이름이 함께 가요. 받는 친구만 읽을 수 있어요.</p>' +
    '<div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn red big" id="lsend">보내기 💌</button></div>');
  $('ltxt').oninput = function () { $('cnt').textContent = this.value.length; };
  $('lsend').onclick = function () {
    var toNo = $('to').value, txt = $('ltxt').value.trim();
    if (!toNo) return toast('받는 사람을 골라 주세요.');
    if (!txt) return toast('편지 내용을 써 주세요.');
    var btn = $('lsend'); btn.disabled = true;
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var up = {};
    up['letters/' + toNo + '/' + id] = { from: S.me, fn: myName(), txt: txt, at: FB.ts() };
    up['sent/' + S.me + '/' + id] = { to: toNo, tn: S.roster[toNo].n, txt: txt, at: FB.ts() };
    FB.update('classes/' + S.c, up).then(function () {
      closeModal(); toast(S.roster[toNo].n + '에게 편지를 보냈어요 💌');
    }).catch(function () { btn.disabled = false; toast('보내지 못했어요. 편지 보내기가 닫혔거나 인터넷이 불안정해요.'); });
  };
}

function readLetter(id) {
  var L = S.inbox[id]; if (!L) return;
  if (!L.read) FB.update('classes/' + S.c + '/letters/' + S.me + '/' + id, { read: true }).catch(function () {});
  modal('<div class="openenv pop"><div class="paper read"><p class="to">To. ' + esc(myName()) + '</p><p class="body">' + esc(L.txt).replace(/\n/g, '<br>') + '</p><p class="from">From. ' + esc(L.fn) + '</p><small class="muted">' + timeAgo(L.at) + '</small></div></div>' +
    '<div class="row end">' +
    '<button class="btn ghost sm" id="rep">🚨 선생님께 알리기</button>' +
    (S.meta && S.meta.letters === true ? '<button class="btn green" id="ans">답장 쓰기</button>' : '') +
    '<button class="btn" data-close>닫기</button></div>');
  if ($('ans')) $('ans').onclick = function () { closeModal(); writeLetter(L.from); };
  $('rep').onclick = function () {
    if (!confirm('이 편지가 속상하거나 불편했나요?\n선생님께 이 편지를 보여 드릴까요?')) return;
    var rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    FB.set('classes/' + S.c + '/reports/' + rid, { to: S.me, tn: myName(), from: L.from, fn: L.fn, txt: L.txt, at: FB.ts(), lat: L.at || 0 })
      .then(function () { toast('선생님께 알렸어요. 혼자 고민하지 않아도 돼요.'); }, function () { toast('알리지 못했어요. 선생님께 직접 말씀드려 주세요.'); });
  };
}

/* ───────── 창(모달) ───────── */
function modal(html) {
  closeModal();
  var m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = '<div class="sheet"><button class="x" data-close aria-label="닫기">✕</button>' + html + '</div>';
  m.addEventListener('click', function (e) { if (e.target === m || e.target.hasAttribute('data-close')) closeModal(); });
  document.body.appendChild(m);
}
function closeModal() { var m = $('modal'); if (m) m.remove(); }
