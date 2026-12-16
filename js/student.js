/**
 * 학생 화면 (index.html) — 아이패드
 *
 * 흐름: 학급 코드 → 내 이름 고르기 → 비밀번호(처음엔 스스로 정함) → 홈
 *   [🎄 광장]     가운데 큰 트리. 키노트 PNG(오너먼트·선물) / 카드(학급 전체에게) / 스티커 → 자리 누르기 → 걸기
 *                 선물은 광장 트리에 걸고, 친구 마을로도 배달할 수 있다(배달해도 광장에서 사라지지 않음)
 *   [🏡 내 마을]  내 집 + 미니 트리. 받은 편지는 봉투로 걸리고(열기는 나만), 받은 선물은 트리 아래에 놓인다
 *   [🗺 마을 구경] 친구 마을 둘러보기 → 그 친구에게 편지 쓰기 / 선물 보내기 (친구 마을의 봉투는 봉인돼 보임)
 *
 * 이 기기에 기억하는 것: xt_c(학급 코드), xt_me_{코드}(내 번호)
 * 비밀번호는 학생이 처음 들어올 때 스스로 정한다. 맞아야만 그 이름을 '내 것(claim)'으로 잡을 수 있고,
 * 받은 편지는 claim이 내 기기일 때만 규칙이 읽게 해 준다.
 */
'use strict';

var S = {
  c: '', meta: null, roster: {}, claim: {}, items: {}, inbox: {}, sent: {}, deliv: {}, mailbox: {},
  me: '', tab: 'plaza', visit: '', offs: [], letOffs: []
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
    S.offs.push(FB.on('classes/' + c + '/roster', function (r) { S.roster = r || {}; refresh(); refreshWorld(); }));
    S.offs.push(FB.on('classes/' + c + '/claim', function (cl) {
      S.claim = cl || {};
      // 다른 기기가 내 이름을 비밀번호로 다시 가져가면 이 기기는 나간다
      if (S.me && S.claim[S.me] !== FB.uid) { var was = S.me; S.me = ''; stopLetters(); store('xt_me_' + S.c, null); showNames('다른 기기에서 ' + (S.roster[was] ? S.roster[was].n : '') + ' 이름으로 들어갔어요. 이 기기에서 다시 하려면 비밀번호를 넣어 주세요.'); return; }
      refresh();
    }));
    S.offs.push(FB.on('classes/' + c + '/items', function (it) { S.items = it || {}; refreshWorld(); if (S.me) { renderBoard(); renderMine(); renderActions(); } }));
    // 마을: 배달된 선물(누구나 봄)과 봉투 표시(내용 없음, 누구나 봄)
    S.offs.push(FB.on('classes/' + c + '/deliv', function (d) { S.deliv = d || {}; refreshWorld(); if (S.me) { renderVillages(); renderMine(); } }));
    S.offs.push(FB.on('classes/' + c + '/mailbox', function (m) { S.mailbox = m || {}; refreshWorld(); if (S.me) renderVillages(); }));
    var saved = store('xt_me_' + c);
    FB.get('classes/' + c + '/claim').then(function (cl) {
      if (saved && cl && cl[saved] === FB.uid) { S.me = saved; enterHome(); } else showNames();
    });
  }).catch(function (e) { showCode('연결 오류: ' + (e.code || e.message)); });
}

function stopAll() { if (S.w3) { try { S.w3.dispose(); } catch (e) {} S.w3 = null; var w = $('w3wrap'); if (w) w.remove(); } S.offs.forEach(function (f) { try { f(); } catch (e) {} }); S.offs = []; stopLetters(); }
function stopLetters() { S.letOffs.forEach(function (f) { try { f(); } catch (e) {} }); S.letOffs = []; S.inbox = {}; S.sent = {}; }
function refresh() {
  if (S.me) { renderHead(); renderActions(); renderVillages(); }
  else if ($('names')) { renderNameList(); if ($('cname') && S.meta) $('cname').textContent = S.meta.name; }   // 학급 이름이 늦게 도착해도 채운다
}

/* ───────── 2. 이름 고르기 + 비밀번호 ───────── */
function showNames(msg) {
  app().innerHTML =
    '<section class="gate card fadein wide">' +
    '<h2 id="cname">' + esc(S.meta ? S.meta.name : '') + '</h2><p class="muted">내 이름을 눌러 주세요.</p>' +
    (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<div class="names" id="names"></div>' +
    '<button class="btn ghost sm" id="other">다른 학급 코드</button></section>';
  $('other').onclick = function () { store('xt_c', null); showCode(); };
  renderNameList();
}
function renderNameList() {
  var box = $('names'); if (!box) return;
  var nos = stuNos(S.roster);   // 🎓 선생님(00)은 로그인 이름에서 뺀다
  if (!nos.length) { box.innerHTML = '<p class="muted">아직 선생님이 명단을 올리지 않았어요.</p>'; return; }
  box.innerHTML = nos.map(function (no) {
    var fresh = !S.claim[no];
    return '<button class="nm' + (fresh ? ' fresh' : '') + '" data-no="' + no + '"><small>' + Number(no) + (fresh ? ' · 처음' : '') + '</small>' + esc(S.roster[no].n) + '</button>';
  }).join('');
  box.querySelectorAll('.nm').forEach(function (b) { b.onclick = function () { askKey(b.dataset.no); }; });
}
/**
 * 비밀번호 (학생이 스스로 정함)
 *  - 아직 아무 기기도 이 이름을 안 잡았으면(claim 없음) → '처음이에요' 새 비밀번호 4자리 두 번 넣기
 *  - 이미 잡혀 있으면 → 내 비밀번호 넣기 (기기를 바꿨을 때)
 *  순서: try(내가 넣은 값) → keys(처음일 때만, 규칙이 '비어 있을 때만' 허락) → claim(규칙이 try===keys 확인)
 *  잊어버리면 선생님이 [비밀번호 초기화] → 다시 정한다.
 */
function askKey(no, forceMode) {
  var n = S.roster[no] ? S.roster[no].n : '';
  var isNew = forceMode ? forceMode === 'new' : !S.claim[no];
  modal('<h3>' + esc(n) + (isNew ? ', 처음 왔어요! 👋' : ' 맞나요?') + '</h3>' +
    (isNew
      ? '<p class="muted">나만 아는 <b>비밀번호 4자리</b>를 정해요. 이 번호가 있어야 내 편지를 나만 볼 수 있어요.<br>🔒 친구에게 알려 주지 마세요. 잊어버리면 선생님께 말해요.</p>' +
        '<input id="key" inputmode="numeric" maxlength="4" placeholder="새 비밀번호" autocomplete="off" class="keyin">' +
        '<input id="key2" inputmode="numeric" maxlength="4" placeholder="한 번 더" autocomplete="off" class="keyin" style="margin-top:10px">'
      : '<p class="muted">내가 정한 <b>비밀번호 4자리</b>를 넣어 주세요.</p>' +
        '<input id="key" inputmode="numeric" maxlength="4" placeholder="비밀번호" autocomplete="off" class="keyin">') +
    '<p class="err hidden" id="kerr"></p>' +
    (isNew ? '' : '<p class="hint">내 이름인데 처음 들어오는 거라면 선생님께 말해 주세요. (누가 내 이름으로 먼저 정했을 수 있어요)</p>') +
    '<div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn red" id="kok">' + (isNew ? '정하고 들어가기' : '확인') + '</button></div>');
  setTimeout(function () { $('key').focus(); }, 50);
  var P = 'classes/' + S.c + '/';
  var ok = function () {
    var k = $('key').value.replace(/\D/g, '');
    if (k.length !== 4) return showErr('숫자 4자리를 넣어 주세요.');
    if (isNew && $('key2').value.replace(/\D/g, '') !== k) { $('key2').value = ''; return showErr('두 번 넣은 번호가 달라요. 다시 넣어 주세요.'); }
    if (isNew && /^(\d)\1{3}$|^(0123|1234|2345|3456|4567|5678|6789|9876|4321)$/.test(k)) return showErr('너무 쉬운 번호예요. 친구가 맞히기 어려운 번호로 정해 주세요.');
    $('kok').disabled = true;
    FB.set(P + 'try/' + FB.uid, k)
      .then(function () {
        if (!isNew) return;
        return FB.set(P + 'keys/' + no, k).catch(function () {
          // keys가 이미 있다 = ① 지난번에 정하다가 중간에 끊겼거나(인터넷·창 닫힘) ② 다른 기기가 먼저 정함.
          // ①이면 방금 넣은 번호가 그 번호와 같을 수 있으니 바로 claim을 시도해 본다(규칙이 try===keys를 확인).
          return FB.set(P + 'claim/' + no, FB.uid).then(function () { return 'DONE'; }, function () {
            throw Object.assign(new Error('TAKEN'), { code: 'TAKEN' });
          });
        });
      })
      .then(function (r) { if (r !== 'DONE') return FB.set(P + 'claim/' + no, FB.uid); })
      .then(function () { S.me = no; store('xt_me_' + S.c, no); closeModal(); enterHome(); toast((isNew ? '비밀번호를 정했어요! ' : '') + '반가워요, ' + n + '! 🎄'); })
      .catch(function (e) {
        $('kok').disabled = false;
        if (e && e.code === 'TAKEN') { closeModal(); askKey(no, 'enter'); return toast('이 이름은 이미 비밀번호가 정해져 있어요. 내가 정한 적이 없다면 선생님께 [초기화]를 부탁하세요.', 6000); }
        $('key').value = ''; if ($('key2')) $('key2').value = '';
        console.warn('비밀번호 저장 실패', e);
        showErr(isNew ? '정하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.' : '비밀번호가 맞지 않아요. 처음 들어왔거나 잊어버렸다면 선생님께 [초기화]를 부탁하세요.');
      });
  };
  function showErr(m) { var e = $('kerr'); e.textContent = m; e.classList.remove('hidden'); var el = $('key'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  $('kok').onclick = ok;
  ['key', 'key2'].forEach(function (id) { if ($(id)) $(id).onkeydown = function (e) { if (e.key === 'Enter') ok(); }; });
}

/* ───────── 3. 홈 ───────── */
function enterHome() {
  app().innerHTML =
    '<header class="top"><div class="who" id="who"></div><nav class="tabs">' +
    '<button data-tab="plaza" class="on">🎄 광장</button>' +
    '<button data-tab="home">🏡 내 마을 <span class="badge hidden" id="unread"></span></button>' +
    '<button data-tab="map">🗺 마을 구경</button></nav></header>' +
    '<main id="pPlaza" class="pane">' +
    '<div class="state hidden" id="state"></div>' +
    '<div class="row between plazahead"><b>🎄 우리 반 광장 트리</b><button class="btn gold sm" id="b3d">🧊 3D 마을로 가기</button></div>' +
    '<div class="board mini" id="board"></div>' +
    '<div class="acts" id="acts"></div>' +
    '<h3 class="sec">내가 올린 것</h3><div class="mine" id="mine"></div>' +
    '</main>' +
    '<main id="pHome" class="pane hidden"></main>' +
    '<main id="pMap" class="pane hidden"></main>';
  app().querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { goTab(b.dataset.tab); }; });
  $('board').innerHTML = boardSkeleton();
  $('b3d').onclick = openWorld;
  renderHead(); renderBoard(); renderActions(); renderMine();
  // 편지: 받은 편지는 내 이름(claim)이 이 기기일 때만 읽힌다
  stopLetters();
  S.letOffs.push(FB.on('classes/' + S.c + '/letters/' + S.me, function (v) { S.inbox = v || {}; renderVillages(); refreshWorld(); }, function () {}));
  S.letOffs.push(FB.on('classes/' + S.c + '/sent/' + S.me, function (v) { S.sent = v || {}; renderVillages(); }, function () {}));
  goTab(S.tab || 'plaza');
  if (want3D()) openWorld();   // 처음엔 3D 마을(내 집 안)에서 시작
}
function goTab(t) {
  S.tab = t; if (t !== 'map') S.visit = '';
  app().querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === t); });
  $('pPlaza').classList.toggle('hidden', t !== 'plaza'); $('pHome').classList.toggle('hidden', t !== 'home'); $('pMap').classList.toggle('hidden', t !== 'map');
  renderVillages();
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
  layoutBoard(layer, S.items);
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
    var sentTo = it.t === 'gift' ? giftSentTo(id) : [];
    return '<div class="mi">' + thumb + '<div><b>' + k.name + '</b>' + (it.hid ? '<small class="err"> 선생님이 숨겼어요</small>' : '') + (it.txt ? '<p>' + esc(it.txt) + '</p>' : '') +
      (sentTo.length ? '<p>🎁 ' + sentTo.map(function (no) { return esc(S.roster[no] ? S.roster[no].n : no); }).join(', ') + ' 마을로 배달했어요</p>' : '') + '</div>' +
      (it.t === 'gift' && isOpen() && sentTo.length < GIFT_SEND_MAX ? '<button class="btn sm green" data-send="' + esc(id) + '">친구 마을로 보내기</button>' : '') +
      (isOpen() && !it.hid ? '<button class="btn sm gold" data-edit="' + esc(id) + '">✏️ 고치기</button>' : '') +
      (isOpen() ? '<button class="btn sm ghost" data-del="' + esc(id) + '">빼기</button>' : '') + '</div>';
  }).join('');
  box.querySelectorAll('[data-send]').forEach(function (b) { b.onclick = function () { sendGift(b.dataset.send, ''); }; });
  box.querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { editMine(b.dataset.edit); }; });
  box.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { removeMine(b.dataset.del); }; });
}
/** 내 작품 빼기 (광장 트리에서) — 친구 마을로 배달한 선물 사본은 남는다 */
async function removeMine(id, after) {
  if (!await AK.confirm('광장 트리에서 뺄까요?\n(친구 마을로 이미 배달한 선물은 그대로 남아요)')) return;
  FB.remove('classes/' + S.c + '/items/' + id).then(function () { toast('뺐어요.'); if (after) after(); }, function () { toast('뺄 수 없어요. 제출이 닫혔을 수 있어요.'); });
}
/** 내 작품 고치기: 그림·글·스티커·자리를 바꾼다 (같은 작품 번호 그대로 → 개수 제한에 안 걸림) */
function editMine(id) {
  var it = S.items[id];
  if (!it || it.no !== S.me) return toast('내 작품만 고칠 수 있어요.');
  if (it.hid) return toast('선생님이 숨긴 작품은 고칠 수 없어요. 선생님께 여쭤 보세요.');
  compose(it.t, id);
}

/* ───────── 4. 작품 올리기 (오너먼트·선물·카드·스티커) ───────── */
/** 자동 배치 작품의 저장용 기본 자리(규칙이 x·y를 요구) — 화면에서는 자동 자리로 다시 놓인다 */
var AUTO_XY = { orn: [0.5, 0.55], gift: [0.5, 0.9], stk: [0.3, 0.2] };
function compose(t, editId) {
  if (!isOpen()) return toast('지금은 제출이 닫혀 있어요.');
  var old = editId ? S.items[editId] : null;   // 고치기 모드면 원래 작품
  if (editId && !old) return toast('그 작품이 이미 빠졌어요.');
  if (!old && myCount(t) >= lim(t)) return toast(KINDS[t].name + '은(는) ' + lim(t) + '개까지 낼 수 있어요.');
  var C = old ? { t: t, img: old.img || '', ratio: 1, file: null, x: old.x, y: old.y, txt: old.txt || '', c: old.c || CARD_COLORS[0], e: old.e || '' }
              : { t: t, img: '', ratio: 1, file: null, x: AUTO_XY[t] ? AUTO_XY[t][0] : null, y: AUTO_XY[t] ? AUTO_XY[t][1] : null, txt: '', c: CARD_COLORS[0], e: '' };
  var top = '';
  if (t === 'orn' || t === 'gift') {
    top = '<div class="guide">📱 키노트에서 그린 슬라이드 → <b>…(동작) → 내보내기 → 이미지 → PNG</b> → <b>이미지 저장</b>으로 사진에 저장했다면, 아래에서 그 그림을 골라요.</div>' +
      '<label class="pick btn green big"><input type="file" accept="image/*" id="file" hidden>' + (old ? '🖼 다른 그림으로 바꾸기' : '🖼 내 그림 고르기') + '</label>' +
      '<div class="prev' + (old ? '' : ' hidden') + '" id="prev"><div class="checker"><img id="pimg" alt="미리보기"' + (old ? ' src="' + esc(old.img) + '"' : '') + '></div>' +
      '<label class="tog' + (old ? ' hidden' : '') + '" id="rmwl"><input type="checkbox" id="rmw" checked> 흰 배경 지우기</label></div>' +
      (old && t === 'gift' ? '<p class="hint">💡 그림을 바꿔도 친구 마을로 이미 배달한 선물은 예전 그림 그대로예요.</p>' : '') +
      (t === 'gift' && !old ? '<label class="lbl">🎁 친구 마을로도 보내기 <small class="muted">(선택 · 광장 트리에도 그대로 걸려요)</small><select id="gto"><option value="">보내지 않기</option>' + friendOptions('') + '</select></label>' : '');
  } else if (t === 'card') {
    top = '<p class="guide">💌 카드는 <b>우리 반 모두에게</b> 하고 싶은 말이에요. 광장 트리에 붙어서 반 친구 모두가 봐요.</p>' +
      '<textarea id="txt" maxlength="60" rows="3" placeholder="학급 전체에게 하고 싶은 말 (60자까지) — 예: 1년 동안 모두 고마웠어! 메리 크리스마스 🎄">' + esc(C.txt) + '</textarea>' +
      '<div class="row colors" id="colors">' + CARD_COLORS.map(function (c, i) { return '<button class="cc' + (c === C.c ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '" aria-label="카드 색"></button>'; }).join('') + '</div>' +
      '<p class="hint">💡 한 친구에게만 하고 싶은 말은 🏡 내 마을 → 편지 쓰기로 보내요.</p>';
  } else {
    top = '<div class="stks" id="stks">' + STICKERS.map(function (e) { return '<button class="sk' + (e === C.e ? ' on' : '') + '" data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>';
  }
  // 🎄 오너먼트는 트리 어느 쪽에 걸지도 고른다 (3D 광장에서 트리 둘레에 보임)
  C.f = old && old.f != null ? Number(old.f) : 0;
  var faceHTML = false ? '<h4 class="sec">트리 어느 쪽에 걸까요?</h4><div class="row faces" id="faces">' +
    ORN_FACES.map(function (f) { return '<button class="btn sm ' + (Number(f[0]) === C.f ? 'gold' : 'ghost') + '" data-f="' + f[0] + '">' + f[1] + '</button>'; }).join('') +
    '</div><p class="muted small">3D 광장 트리는 빙 둘러 볼 수 있어요. 친구들과 다른 쪽에 걸면 트리가 더 풍성해져요!</p>' : '';
  var where = t === 'orn' ? '그쪽 가지 위를 눌러 높이와 자리를 골라요.' : t === 'gift' ? '트리 <b>아래 눈밭</b>을 눌러 놓을 자리를 골라요.' : t === 'card' ? '붙이고 싶은 쪽을 눌러요. 카드는 친구 카드와 겹치지 않게 트리 옆 빈칸에 자동으로 정리돼요.' : '붙이고 싶은 자리를 눌러요.';
  if (old) where = '지금 자리에 그대로 두려면 누르지 않아도 돼요. 옮기려면 ' + where;
  modal('<h3>' + KINDS[t].ico + ' ' + KINDS[t].name + (old ? ' 고치기 ✏️' : ' 올리기') + '</h3>' + top + faceHTML +
    (t === 'orn' ? '<p class="hint">✨ 오너먼트는 트리의 빈 곳을 찾아 <b>자동으로</b> 걸려요. 친구 오너먼트와 겹치지 않게 트리 전체에 골고루 걸려요!</p>' :
     t === 'gift' ? '<p class="hint">✨ 선물은 트리 둘레 바닥의 빈 곳에 <b>자동으로</b> 놓여요. 친구 선물과 겹치지 않게 골고루!</p>' :
     t === 'stk' ? '<p class="hint">✨ 스티커는 트리 둘레 하늘의 빈 곳에 <b>자동으로</b> 둥실 떠요!</p>' : '') +
    '<h4 class="sec' + (t !== 'card' ? ' hidden' : '') + '">' + (old ? '자리 옮기기' : '자리 고르기') + '</h4><p class="muted small' + (t !== 'card' ? ' hidden' : '') + '">' + where + '</p>' +
    '<div class="board mini pickb zone-' + t + (t !== 'card' ? ' hidden' : '') + '" id="pb">' + boardSkeleton('<div class="ghost hidden" id="ghost"></div>') + '</div>' +
    '<p class="err hidden" id="cerr"></p>' +
    '<div class="row end">' + (old ? '<button class="btn ghost" id="cdel">🗑 빼기</button>' : '') + '<button class="btn ghost" data-close>취소</button><button class="btn red big" id="send" disabled>' + (old ? '고치기 완료 ✏️' : '트리에 걸기 🎄') + '</button></div>');
  if (old) $('cdel').onclick = function () { removeMine(editId, closeModal); };
  if ($('faces')) $('faces').querySelectorAll('[data-f]').forEach(function (b) {
    b.onclick = function () {
      C.f = Number(b.dataset.f);
      $('faces').querySelectorAll('[data-f]').forEach(function (x) { x.className = 'btn sm ' + (x === b ? 'gold' : 'ghost'); });
    };
  });

  var pb = $('pb');
  // 고치는 중인 작품은 판에서 빼고, 대신 반투명 '미리보기(ghost)'로 보여 준다
  pb.querySelector('.layer').innerHTML = sortItems(S.items).filter(function (id) { return !S.items[id].hid && id !== editId; }).map(function (id) { return itemHTML(id, S.items[id], {}); }).join('');
  layoutBoard(pb.querySelector('.layer'), S.items);
  var err = function (m) { var e = $('cerr'); e.textContent = m || ''; e.classList.toggle('hidden', !m); };
  var ready = function () {
    var ok = C.x != null && (t === 'orn' || t === 'gift' ? !!C.img : t === 'card' ? !!C.txt.trim() : !!C.e);
    $('send').disabled = !ok;
  };
  var sendLabel = old ? '고치기 완료 ✏️' : '트리에 걸기 🎄';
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
        C.img = r.url; C.ratio = r.ratio; $('pimg').src = r.url; $('prev').classList.remove('hidden'); $('rmwl').classList.remove('hidden'); err(''); drawGhost(); ready();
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

  if (old) { drawGhost(); ready(); }   // 고치기: 원래 자리·모양을 미리 보여 주고 바로 저장할 수 있게

  $('send').onclick = function () {
    if (!old && myCount(t) >= lim(t)) return err(KINDS[t].name + '은(는) ' + lim(t) + '개까지예요.');
    if (t === 'card') { var bw = badWord(C.txt); if (bw) return err('"' + bw + '" 같은 말은 친구 기분을 상하게 할 수 있어요. 고운 말로 바꿔 주세요.'); }
    var gto = (t === 'gift' && $('gto')) ? $('gto').value : '';
    var btn = $('send'); btn.disabled = true; btn.textContent = old ? '고치는 중…' : '거는 중…';
    var id = old ? editId : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    // 고칠 때는 올린 시각(at)·크기(s)를 그대로 둬서 겹침 순서가 바뀌지 않게 한다
    var it = { no: S.me, n: myName(), uid: FB.uid, t: t, x: C.x, y: C.y, at: old ? old.at : FB.ts() };
    if (old && old.s != null) it.s = old.s;
    if (C.img) it.img = C.img;
    if (t === 'card') { it.txt = C.txt.trim().slice(0, 60); it.c = C.c; }
    if (t === 'stk') it.e = C.e;
    FB.set('classes/' + S.c + '/items/' + id, it).then(function () {
      closeModal();
      var face = t === 'orn' ? id : 0;   // 3D: 자동으로 걸린 자리 쪽에 선다
      if (old) { toast('고쳤어요! 교실 화면에도 바로 바뀌어요 ✏️'); if (S.w3) setTimeout(function () { S.w3.showOnTree(face); }, 150); return; }
      if (S.w3) setTimeout(function () { S.w3.showOnTree(face); }, 150);   // 3D: 광장 트리 앞에서 내 작품이 걸리는 걸 본다
      if (gto) return deliver(id, C.img, gto).then(function () { toast('광장 트리에 걸고 ' + S.roster[gto].n + ' 마을로도 배달했어요 🎁'); }, function () { toast('트리에는 걸었는데 배달은 못 했어요. 내가 올린 것에서 다시 보내 주세요.'); });
      toast('트리에 걸었어요! 교실 화면을 보세요 ✨');
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = sendLabel;
      err(/permission/i.test(String(e.code || e.message)) ? '올릴 수 없어요. 제출이 닫혔거나 그림이 너무 커요.' : '인터넷이 불안정해요. 다시 눌러 주세요.');
    });
  };
}

/* ───────── 5. 마을: 내 마을 · 마을 구경 · 선물 배달 · 편지 ───────── */
function friendOptions(sel, exclude) {
  exclude = exclude || [];
  return Object.keys(S.roster).sort().filter(function (no) { return no !== S.me && exclude.indexOf(no) < 0; })
    .map(function (no) { return '<option value="' + no + '"' + (no === sel ? ' selected' : '') + '>' + noLabel(no) + ' ' + esc(S.roster[no].n) + '</option>'; }).join('');
}
/** 이 선물을 이미 배달한 친구 번호들 */
function giftSentTo(gid) {
  var out = [];
  Object.keys(S.deliv).forEach(function (to) { var d = S.deliv[to] || {}; Object.keys(d).forEach(function (id) { if (d[id] && d[id].gid === gid && d[id].from === S.me) out.push(to); }); });
  return out;
}
/** 선물 배달: 친구 마을(deliv/{친구})에 그림 사본을 놓는다. 광장 트리의 선물은 그대로 */
function deliver(gid, img, to) {
  var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return FB.set('classes/' + S.c + '/deliv/' + to + '/' + id, { from: S.me, fn: myName(), gid: gid, img: img, at: FB.ts() });
}
/** 선물 보내기 창: gid가 있으면 그 선물을, 없으면 내 선물 중에서 고른다. to가 있으면 받는 친구 고정 */
function sendGift(gid, to) {
  if (!isOpen()) return toast('지금은 보낼 수 없어요.');
  var mine = sortItems(S.items).filter(function (id) { return S.items[id].no === S.me && S.items[id].t === 'gift'; });
  if (!mine.length) return toast('먼저 🎄 광장에서 받고 싶은 선물을 그려 걸어 주세요!');
  if (!gid) gid = mine[0];
  modal('<h3>🎁 친구 마을로 선물 보내기</h3>' +
    '<p class="muted small">광장 트리에 건 내 선물을 친구 마을에도 배달해요. 광장 트리에서는 사라지지 않아요. (선물 하나당 ' + GIFT_SEND_MAX + '명까지)</p>' +
    '<div class="gpick" id="gpick">' + mine.map(function (id) { return '<button class="gp' + (id === gid ? ' on' : '') + '" data-g="' + esc(id) + '"><img src="' + esc(S.items[id].img) + '" alt="내 선물"></button>'; }).join('') + '</div>' +
    '<label class="lbl">받는 친구<select id="sto"></select></label>' +
    '<p class="err hidden" id="serr"></p>' +
    '<div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn red big" id="sgo">배달하기 🎁</button></div>');
  var fill = function () {
    var sent = giftSentTo(gid);
    $('sto').innerHTML = '<option value="">누구에게 보낼까요?</option>' + friendOptions(to, sent);
    var full = sent.length >= GIFT_SEND_MAX;
    $('sgo').disabled = full;
    var e = $('serr'); e.textContent = full ? '이 선물은 벌써 ' + GIFT_SEND_MAX + '명에게 보냈어요. 다른 선물을 골라 주세요.' : ''; e.classList.toggle('hidden', !full);
  };
  $('gpick').querySelectorAll('.gp').forEach(function (b) { b.onclick = function () { gid = b.dataset.g; $('gpick').querySelectorAll('.gp').forEach(function (x) { x.classList.toggle('on', x === b); }); fill(); }; });
  fill();
  $('sgo').onclick = function () {
    var toNo = $('sto').value; if (!toNo) return toast('받는 친구를 골라 주세요.');
    var btn = $('sgo'); btn.disabled = true;
    deliver(gid, S.items[gid].img, toNo).then(function () { closeModal(); toast(S.roster[toNo].n + ' 마을로 선물을 배달했어요 🎁'); },
      function () { btn.disabled = false; toast('보내지 못했어요. 제출이 닫혔거나 인터넷이 불안정해요.'); });
  };
}

/** 한 학생 마을의 봉투·선물 목록 (owner면 내 편지함 기준, 아니면 봉투 표시만) */
function villageData(no) {
  var owner = no === S.me;
  var envs;
  if (owner) {
    envs = Object.keys(S.inbox).sort(function (a, b) { return (S.inbox[a].at || 0) - (S.inbox[b].at || 0); })
      .map(function (id) { return { id: id, isNew: !S.inbox[id].read }; });
  } else {
    var mb = S.mailbox[no] || {};
    envs = Object.keys(mb).sort(function (a, b) { return (mb[a].at || 0) - (mb[b].at || 0); }).map(function (id) { return { id: id }; });
  }
  var dv = S.deliv[no] || {};
  var gifts = Object.keys(dv).sort(function (a, b) { return (dv[a].at || 0) - (dv[b].at || 0); }).map(function (id) { return { id: id, img: dv[id].img, fn: dv[id].fn }; });
  return { no: no, name: S.roster[no] ? S.roster[no].n : '', envs: envs, gifts: gifts, owner: owner };
}
function renderVillages() {
  var unread = Object.keys(S.inbox).filter(function (id) { return S.inbox[id] && !S.inbox[id].read; }).length;
  var bd = $('unread'); if (bd) { bd.textContent = unread; bd.classList.toggle('hidden', !unread); }
  if (S.tab === 'home') renderHome();
  if (S.tab === 'map') { if (S.visit) renderVisit(S.visit); else renderMap(); }
}
function lettersOn() { return S.meta && S.meta.letters === true; }
function pdfOn() { return !S.meta || S.meta.pdf !== false; }

/* ───────── 📕 크리스마스 선물 PDF (js/giftpdf.js) ─────────
 *  광장 트리·오너먼트·카드(모두 공통) + 내가 받은/보낸 편지(나만). 이 기기 안에서 만든다(편지는 나만 읽을 수 있으니까). */
function makePDF() {
  if (!pdfOn()) return toast('지금은 선생님이 선물 PDF를 닫아 두었어요.');
  if (!window.buildGiftPDF) return toast('잠시 후 다시 눌러 주세요.');
  modal('<div class="pdfwait"><div class="big">📕</div><h3>나만의 크리스마스 선물 PDF를 만들고 있어요</h3><p class="muted" id="pstep">준비 중…</p><p class="muted small">광장 트리·우리 반 오너먼트·카드와 내가 주고받은 편지가 들어가요. 편지는 이 아이패드 안에서만 만들어져요.</p></div>');
  buildGiftPDF({ cls: S.meta ? S.meta.name : '', who: myName(), items: S.items, inbox: S.inbox, sent: S.sent, roster: S.roster, deliv: S.deliv,
    onStep: function (n, t) { var el = $('pstep'); if (el) el.textContent = n + ' / ' + t + '쪽 만드는 중…'; }
  }).then(function (pdf) {
    S.lastPDF = pdf;
    modal('<div class="pdfwait"><div class="big">🎁</div><h3>다 만들었어요!</h3><p class="muted">[PDF 열기]를 누른 뒤 <b>공유 → 파일에 저장</b>으로 보관하거나 부모님께 보여 드려요.</p></div>' +
      '<div class="row end"><button class="btn" data-close>닫기</button><button class="btn red big" id="popen">📕 PDF 열기</button></div>');
    $('popen').onclick = function () { saveGiftPDF(pdf, myName() + '의 크리스마스 선물.pdf'); };
  }, function (err) {
    console.warn('PDF 실패', err);
    modal('<h3>PDF를 만들지 못했어요</h3><p class="muted">인터넷 연결을 확인하고 다시 눌러 주세요.</p><div class="row end"><button class="btn" data-close>닫기</button></div>');
  });
}

/* 🏡 내 마을 */
function renderHome() {
  var p = $('pHome'); if (!p) return;
  var v = villageData(S.me);
  var sentIds = Object.keys(S.sent).sort(function (a, b) { return (S.sent[b].at || 0) - (S.sent[a].at || 0); });
  p.innerHTML =
    '<div class="vhead"><div><h2>🏡 ' + esc(myName()) + '네 마을</h2><p class="muted small">💌 받은 편지가 미니 트리에 걸려요. 눌러서 읽어요 — <b>나만</b> 열 수 있어요. 🎁 친구가 보낸 선물은 트리 아래에 놓여요.</p></div>' +
    '<div class="row">' + (lettersOn() ? '<button class="btn red" id="write">✉️ 편지 쓰기</button>' : '') + '<button class="btn green" id="gsend">🎁 선물 보내기</button>' + (pdfOn() ? '<button class="btn gold" id="gpdf">📕 선물 PDF</button>' : '') + '</div></div>' +
    (lettersOn() ? '' : '<p class="state">⏸ 지금은 선생님이 편지 보내기를 닫아 두었어요. 받은 편지는 계속 읽을 수 있어요.</p>') +
    '<div class="vwrap">' + villageHTML(v) + '</div>' +
    '<p class="muted small center">받은 편지 ' + v.envs.length + '통 · 받은 선물 ' + v.gifts.length + '개</p>' +
    '<h3 class="sec">보낸 편지 ' + sentIds.length + '통</h3>' +
    '<div class="sentl">' + (sentIds.length ? sentIds.map(function (id) {
      var L = S.sent[id];
      return '<div class="sl"><b>To. ' + esc(L.tn) + '</b><span>' + esc(L.txt) + '</span><small>' + timeAgo(L.at) + '</small></div>';
    }).join('') : '<p class="muted">아직 보낸 편지가 없어요. 🗺 마을 구경에서 친구 마을에 놀러 가 편지를 써 보세요!</p>') + '</div>';
  if ($('write')) $('write').onclick = function () { writeLetter(''); };
  $('gsend').onclick = function () { sendGift('', ''); };
  if ($('gpdf')) $('gpdf').onclick = makePDF;
  p.querySelectorAll('[data-env]').forEach(function (b) { b.onclick = function () { readLetter(b.dataset.env); }; });
  p.querySelectorAll('[data-gift]').forEach(function (b) { b.onclick = function () { showGift(S.me, b.dataset.gift); }; });
}
function showGift(no, id) {
  var d = (S.deliv[no] || {})[id]; if (!d) return;
  modal('<div class="giftview pop"><img src="' + esc(d.img) + '" alt="선물"><p><b>' + esc(d.fn) + '</b>' + (no === S.me ? '이(가) 나에게 보낸 선물이에요 🎁' : '이(가) 보낸 선물') + '</p><small class="muted">' + timeAgo(d.at) + '</small></div>' +
    '<div class="row end"><button class="btn" data-close>닫기</button></div>');
}

/* 🗺 마을 구경 */
function renderMap() {
  var p = $('pMap'); if (!p) return;
  var nos = Object.keys(S.roster).sort();
  p.innerHTML = '<div class="vhead"><div><h2>🗺 크리스마스 마을</h2><p class="muted small">가운데 광장에는 우리 반 큰 트리, 둘레에는 친구들 마을이 있어요. 마을을 눌러 놀러 가 보세요!</p></div></div>' +
    '<div class="vmap">' + nos.map(function (no) {
      var v = villageData(no);
      return '<button class="vcard' + (no === S.me ? ' me' : '') + '" data-v="' + no + '">' + houseSVG(no) + '<b>' + esc(v.name) + (no === S.me ? ' (나)' : '') + '</b><small>💌 ' + v.envs.length + ' · 🎁 ' + v.gifts.length + '</small></button>';
    }).join('') + '</div>';
  p.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { if (b.dataset.v === S.me) return goTab('home'); S.visit = b.dataset.v; renderVisit(S.visit); }; });
}
function renderVisit(no) {
  var p = $('pMap'); if (!p) return;
  if (!S.roster[no]) { S.visit = ''; return renderMap(); }
  var v = villageData(no);
  p.innerHTML = '<div class="vhead"><div><button class="btn ghost sm" id="back">← 마을 지도</button><h2>🏡 ' + esc(v.name) + '네 마을에 놀러 왔어요</h2>' +
    '<p class="muted small">💌 봉투는 ' + esc(v.name) + '만 열 수 있어요. 🎁 선물은 누구나 구경할 수 있어요.</p></div>' +
    '<div class="row">' + (lettersOn() ? '<button class="btn red" id="vwrite">✉️ ' + esc(v.name) + '에게 편지</button>' : '') + '<button class="btn green" id="vgift">🎁 선물 보내기</button></div></div>' +
    '<div class="vwrap">' + villageHTML(v) + '</div>' +
    '<p class="muted small center">편지 ' + v.envs.length + '통 · 선물 ' + v.gifts.length + '개</p>';
  $('back').onclick = function () { S.visit = ''; renderMap(); };
  if ($('vwrite')) $('vwrite').onclick = function () { writeLetter(no); };
  $('vgift').onclick = function () { sendGift('', no); };
  p.querySelectorAll('[data-env]').forEach(function (b) { b.onclick = function () { toast('🔒 ' + v.name + '만 열어 볼 수 있는 편지예요.'); }; });
  p.querySelectorAll('[data-gift]').forEach(function (b) { b.onclick = function () { showGift(no, b.dataset.gift); }; });
}

/* ✉️ 편지 쓰기 — 대화 예절 안내 + 고운 말 점검 + 다시 읽었어요 확인 */
function writeLetter(to) {
  if (!lettersOn()) return toast('지금은 편지를 보낼 수 없어요.');
  modal('<h3>✉️ 편지 쓰기</h3>' +
    '<div class="manners"><b>💛 편지 예절</b><ul>' +
    '<li>받는 친구의 마음을 생각하며 써요.</li>' +
    '<li>놀리는 말, 비꼬는 말, 외모·별명 이야기는 쓰지 않아요.</li>' +
    '<li>고마운 일, 응원하는 말, 새해 바람처럼 따뜻한 말을 담아요.</li>' +
    '<li>내가 받아도 기분 좋은 편지인지 보내기 전에 다시 읽어요.</li></ul></div>' +
    '<label class="lbl">받는 사람<select id="to"><option value="">누구에게 보낼까요?</option>' + friendOptions(to) + '</select></label>' +
    '<div class="paper"><textarea id="ltxt" maxlength="300" rows="7" placeholder="예) ○○아, 모둠 활동 때 항상 도와줘서 고마웠어! 새해에도 같이 즐겁게 지내자."></textarea><div class="from">From. ' + esc(myName()) + '</div></div>' +
    '<p class="muted small"><span id="cnt">0</span> / 300자 · 보낸 사람 이름이 함께 가요. 받는 친구만 읽을 수 있어요.</p>' +
    '<label class="tog chk"><input type="checkbox" id="reread"> 친구 기분을 상하게 하는 말이 없는지 다시 읽었어요.</label>' +
    '<p class="err hidden" id="lerr"></p>' +
    '<div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn red big" id="lsend">보내기 💌</button></div>');
  var lerr = function (m) { var e = $('lerr'); e.textContent = m; e.classList.toggle('hidden', !m); };
  $('ltxt').oninput = function () { $('cnt').textContent = this.value.length; var bw = badWord(this.value); lerr(bw ? '"' + bw + '" 같은 말은 친구 기분을 상하게 할 수 있어요. 고운 말로 바꿔 볼까요?' : ''); };
  $('lsend').onclick = function () {
    var toNo = $('to').value, txt = $('ltxt').value.trim();
    if (!toNo) return toast('받는 사람을 골라 주세요.');
    if (!txt) return toast('편지 내용을 써 주세요.');
    var bw = badWord(txt); if (bw) return lerr('"' + bw + '" 같은 말이 있어요. 고운 말로 바꿔 주세요.');
    if (!$('reread').checked) return lerr('보내기 전에 한 번 더 읽고, 확인 칸에 체크해 주세요.');
    var btn = $('lsend'); btn.disabled = true;
    sendLetter(toNo, txt, '').then(function () { closeModal(); toast(S.roster[toNo].n + ' 마을 트리에 편지가 걸렸어요 💌'); },
      function () { btn.disabled = false; toast('보내지 못했어요. 편지 보내기가 닫혔거나 인터넷이 불안정해요.'); });
  };
}
/** 편지 보내기 (rid = 답장하는 편지 id, 새 편지면 '') — letters+sent 한 번에 → 봉투 표시 */
function sendLetter(toNo, txt, rid) {
  var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var up = {}, L = { from: S.me, fn: myName(), txt: txt, at: FB.ts() }, M = { to: toNo, tn: S.roster[toNo].n, txt: txt, at: FB.ts() };
  if (rid) { L.rid = rid; M.rid = rid; }
  up['letters/' + toNo + '/' + id] = L;
  up['sent/' + S.me + '/' + id] = M;
  return FB.update('classes/' + S.c, up)
    // 봉투 표시는 편지가 저장된 뒤에 (규칙이 '그 편지가 있는지' 확인한다). 내용·보낸 사람은 없다
    .then(function () { return FB.set('classes/' + S.c + '/mailbox/' + toNo + '/' + id, { at: FB.ts() }).catch(function () {}); })
    .then(function () { return id; });
}

/** 💬 편지 열기 = 대화 창: 편지 → 답장 → 편지 → 답장 … (상대는 왼쪽, 나는 오른쪽), 맨 아래에 댓글처럼 답장 달기 */
function readLetter(id) {
  var T = threadOf(buildThreads(S.inbox, S.sent), id); if (!T) return;
  // 이 대화에서 내가 받은 편지는 모두 읽음으로
  T.msgs.forEach(function (m) { if (!m.mine && !m.read) FB.update('classes/' + S.c + '/letters/' + S.me + '/' + m.id, { read: true }).catch(function () {}); });
  var other = T.other, otherName = S.roster[other] ? S.roster[other].n : T.name, isT = other === TEACHER_NO;
  modal('<h3>💬 ' + (isT ? '🎓 선생님' : esc(otherName)) + '와(과) 주고받은 편지</h3>' +
    '<div class="thread" id="thr">' + T.msgs.map(function (m) {
      return '<div class="bub ' + (m.mine ? 'me' : 'you') + (!m.mine && m.no === TEACHER_NO ? ' tch' : '') + (m.id === id ? ' focus' : '') + '">' +
        '<div class="bh">' + (m.mine ? 'To. ' + esc(m.name) : 'From. ' + (m.no === TEACHER_NO ? '🎓 ' : '') + esc(m.name)) + (m.rid ? ' <i>↩ 답장</i>' : '') + '</div>' +
        '<p>' + esc(m.txt).replace(/\n/g, '<br>') + '</p><small>' + timeAgo(m.at) +
        (!m.mine && m.no !== TEACHER_NO ? ' · <button class="lnk" data-rep="' + esc(m.id) + '">🚨 선생님께 알리기</button>' : '') + '</small></div>';
    }).join('') + '</div>' +
    (lettersOn() ? '<div class="reply"><textarea id="rtxt" maxlength="300" rows="3" placeholder="' + esc(otherName) + '에게 답장 달기 (300자까지)"></textarea>' +
      '<label class="tog chk small"><input type="checkbox" id="rre"> 친구 기분을 상하게 하는 말이 없는지 다시 읽었어요.</label><p class="err hidden" id="rerr"></p>' +
      '<div class="row end"><button class="btn" data-close>닫기</button><button class="btn red" id="rsend">답장 달기 ↩</button></div></div>'
      : '<p class="muted small">지금은 선생님이 편지 보내기를 닫아 두었어요.</p><div class="row end"><button class="btn" data-close>닫기</button></div>'));
  var thr = $('thr'); thr.scrollTop = thr.scrollHeight;
  thr.querySelectorAll('[data-rep]').forEach(function (b) {
    b.onclick = async function () {
      var L = S.inbox[b.dataset.rep]; if (!L) return;
      if (!await AK.confirm('이 편지가 속상하거나 불편했나요?\n선생님께 이 편지를 보여 드릴까요?')) return;
      var rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      FB.set('classes/' + S.c + '/reports/' + rid, { to: S.me, tn: myName(), from: L.from, fn: L.fn, txt: L.txt, at: FB.ts(), lat: L.at || 0 })
        .then(function () { toast('선생님께 알렸어요. 혼자 고민하지 않아도 돼요.'); }, function () { toast('알리지 못했어요. 선생님께 직접 말씀드려 주세요.'); });
    };
  });
  if (!$('rsend')) return;
  var rerr = function (m) { var e = $('rerr'); e.textContent = m; e.classList.toggle('hidden', !m); };
  $('rtxt').oninput = function () { var bw = badWord(this.value); rerr(bw ? '"' + bw + '" 같은 말은 친구 기분을 상하게 할 수 있어요.' : ''); };
  $('rsend').onclick = function () {
    var txt = $('rtxt').value.trim();
    if (!txt) return toast('답장을 써 주세요.');
    var bw = badWord(txt); if (bw) return rerr('"' + bw + '" 같은 말이 있어요. 고운 말로 바꿔 주세요.');
    if (!$('rre').checked) return rerr('보내기 전에 한 번 더 읽고, 확인 칸에 체크해 주세요.');
    if (!S.roster[other]) return toast('받을 사람이 명단에 없어요.');
    var btn = $('rsend'); btn.disabled = true;
    // 대화의 마지막 편지에 답장으로 이어 붙인다
    sendLetter(other, txt, T.last.id).then(function (nid) { toast('답장을 달았어요 ↩'); setTimeout(function () { readLetter(nid); }, 300); },
      function () { btn.disabled = false; toast('보내지 못했어요. 편지 보내기가 닫혔거나 인터넷이 불안정해요.'); });
  };
}

/* ───────── 🧊 3D 마을 (내 집 안에서 시작 → 밖으로 나가 1인칭으로 걷기) ─────────
 *  js/world3d.js가 3D를 그리고, 버튼을 누르면 여기의 창(편지 읽기·올리기·보내기)을 연다.
 *  2D 화면은 그대로 아래에 있다 — [📋 2D 화면]으로 언제든 바꿀 수 있고, 이 기기에 기억한다(xt_2d).
 */
function want3D() { return store('xt_2d') !== true && !/[?&]2d=1/.test(location.search); }
function openWorld() {
  if (S.w3 || $('w3wrap')) return;
  store('xt_2d', null);
  var wrap = document.createElement('div'); wrap.className = 'w3wrap'; wrap.id = 'w3wrap';
  wrap.innerHTML = '<p class="w3load" id="w3load">🎄 크리스마스 마을로 가는 중…</p>';
  document.body.appendChild(wrap);
  Promise.all([import(new URL('js/world3d.js?v=20261213s', location.href).href), import(new URL('js/plaza3d.js?v=20261213s', location.href).href)]).then(function (mods) {
    if (!$('w3wrap')) return;
    if (!mods[1].webglOK()) throw new Error('NO_WEBGL');
    S.w3 = mods[0].createWorld(wrap, {
      me: S.me,
      getState: function () { return { roster: S.roster, items: S.items, deliv: S.deliv, mailbox: S.mailbox, inbox: S.inbox }; },
      onReadLetter: readLetter,
      onSealed: function (name) { toast('🔒 ' + name + '만 열어 볼 수 있는 편지예요.'); },
      onShowGift: showGift,
      onCompose: chooseKind,
      onWrite: function (no) { writeLetter(no || ''); },
      onSendGift: function (no) { sendGift('', no || ''); },
      onCard: function (it) { toast('💌 ' + it.n + ': ' + it.txt, 5000); },
      onEdit: editMine,
      on2D: closeWorld,
      onPdf: pdfOn() ? makePDF : null
    });
    var l = $('w3load'); if (l) l.remove();
  }).catch(function (e) {
    console.warn('3D 마을을 열지 못했어요', e);
    var l = $('w3load'); if (l) l.textContent = '이 기기에서는 3D 마을을 열 수 없어요. 2D 화면으로 볼게요.';
    setTimeout(closeWorld, 1800);
  });
}
function closeWorld() {
  if (S.w3) { try { S.w3.dispose(); } catch (e) {} S.w3 = null; }
  var w = $('w3wrap'); if (w) w.remove();
  store('xt_2d', true);
}
function refreshWorld() { if (S.w3) { try { S.w3.refresh(); } catch (e) { console.warn(e); } } }
/** 3D에서 [🎨 작품 올리기] → 무엇을 올릴지 고르기 */
function chooseKind() {
  if (!isOpen()) return toast('지금은 선생님이 제출을 닫아 두었어요.');
  modal('<h3>🎨 무엇을 올릴까요?</h3><div class="acts">' + ['orn', 'gift', 'card', 'stk'].map(function (t) {
    var n = myCount(t), m = lim(t), full = n >= m;
    return '<button class="act act-' + t + '" data-t="' + t + '"' + (full ? ' disabled' : '') + '><span class="ai">' + KINDS[t].ico + '</span><b>' + KINDS[t].name + '</b><small>' + n + ' / ' + m + '</small></button>';
  }).join('') + '</div><p class="muted small">걸 자리는 다음 화면의 작은 트리 판에서 콕 눌러 골라요.</p>' + mineMini());
  $('modal').querySelectorAll('.act').forEach(function (b) { b.onclick = function () { compose(b.dataset.t); }; });
  $('modal').querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { editMine(b.dataset.edit); }; });
  $('modal').querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { removeMine(b.dataset.del, chooseKind); }; });
}
/** 3D 창 안의 '내가 올린 것' (고치기·빼기) */
function mineMini() {
  var ids = sortItems(S.items).filter(function (id) { return S.items[id].no === S.me; });
  if (!ids.length) return '';
  return '<h4 class="sec">✏️ 내가 올린 것 고치기 · 빼기</h4><p class="muted small">광장에서 내 작품을 콕 눌러도 고칠 수 있어요.</p><div class="mine">' + ids.map(function (id) {
    var it = S.items[id];
    var thumb = it.img ? '<img src="' + esc(it.img) + '" alt="">' : it.t === 'card' ? '<span class="mc" style="background:' + esc(it.c) + '">💌</span>' : '<span class="mc">' + esc(it.e) + '</span>';
    return '<div class="mi">' + thumb + '<div><b>' + KINDS[it.t].name + '</b>' + (it.hid ? '<small class="err"> 선생님이 숨겼어요</small>' : '') + (it.txt ? '<p>' + esc(it.txt) + '</p>' : '') + '</div>' +
      (!it.hid ? '<button class="btn sm gold" data-edit="' + esc(id) + '">✏️ 고치기</button>' : '') +
      '<button class="btn sm ghost" data-del="' + esc(id) + '">빼기</button></div>';
  }).join('') + '</div>';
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
