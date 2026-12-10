/**
 * 교사 화면 (teacher.html)
 *
 *  - 교사 비밀번호: hosts/{내 uid}에 입력값을 쓰고, 규칙이 secret/pin과 같으면 '교사'로 인정(골든벨과 같은 방식)
 *  - 학급 만들기(코드 4자리) · 명단 올리기 · 학생 비밀번호 상태 보기·초기화 (비밀번호는 학생이 스스로 정함)
 *  - 작품 관리(숨기기·빼기), 편지 신고 확인, 제출 열기/닫기 · 편지 켜기/끄기 · 트리 잠그기 · 개수 제한
 *
 *  🔒 편지 내용은 교사도 읽을 수 없다(규칙이 받는 학생 기기에게만 열어 줌). 학생이 '선생님께 알리기'를 누른 편지만 reports로 온다.
 */
'use strict';

var T = { classes: {}, c: '', meta: null, roster: {}, claim: {}, deliv: {}, items: {}, reports: {}, tab: 'roster', offs: [] };
var main = function () { return $('main'); };

fbReady.then(boot, fbFail);

function boot() {
  FB.get('classList').then(function (v) { T.classes = v || {}; home(); }, function () { login(); });
}

/* ───────── 로그인 ───────── */
function login(msg) {
  main().innerHTML = '<section class="card login fadein"><div class="big-ico">🎄</div><h1>선생님 화면</h1>' +
    '<p class="muted">교사 비밀번호를 넣어 주세요.</p>' + (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<input id="pin" type="password" placeholder="비밀번호 (4자 이상)" autocomplete="current-password">' +
    '<div class="row"><button class="btn red big" id="in">들어가기</button><button class="btn ghost" id="first">처음 비밀번호 정하기</button></div>' +
    '<p class="hint">이 Firebase를 처음 쓰면 [처음 비밀번호 정하기]를 눌러요. 잊어버리면 Firebase 콘솔 → Realtime Database → 데이터에서 <code>secret</code>을 지우고 다시 정해요.</p></section>';
  var go = function () {
    var p = $('pin').value.trim(); if (p.length < 4) return toast('4자 이상 넣어 주세요.');
    FB.set('hosts/' + FB.uid, p).then(function () { return FB.get('classList'); })
      .then(function (v) { T.classes = v || {}; home(); }, function () { login('비밀번호가 맞지 않아요.'); });
  };
  $('in').onclick = go; $('pin').onkeydown = function (e) { if (e.key === 'Enter') go(); };
  $('first').onclick = function () {
    var p = $('pin').value.trim(); if (p.length < 4) return toast('정할 비밀번호를 4자 이상 넣어 주세요.');
    FB.set('hosts/' + FB.uid, p).then(function () { return FB.set('secret/pin', p); })
      .then(function () { toast('비밀번호를 정했어요!'); return FB.get('classList'); })
      .then(function (v) { T.classes = v || {}; home(); }, function () { login('이미 비밀번호가 정해져 있어요. 그 비밀번호로 들어가 주세요.'); });
  };
}

/* ───────── 학급 목록 ───────── */
function home() {
  stop();
  var ids = Object.keys(T.classes).sort(function (a, b) { return (T.classes[b].created || 0) - (T.classes[a].created || 0); });
  main().innerHTML = '<header class="thead"><h1>🎄 우리 반 크리스마스트리 <small>선생님 화면</small></h1></header>' +
    '<section class="card"><h2>학급 만들기</h2><div class="row"><input id="cname" placeholder="예: 5학년 1반" maxlength="30" style="flex:1"><button class="btn red" id="mk">만들기</button></div></section>' +
    '<section class="card"><h2>내 학급</h2><div class="clist">' + (ids.length ? ids.map(function (c) {
      return '<button class="cl" data-c="' + c + '"><b>' + esc(T.classes[c].name) + '</b><span>코드 ' + c + '</span></button>';
    }).join('') : '<p class="muted">아직 없어요. 위에서 학급을 만들어 주세요.</p>') + '</div></section>';
  $('mk').onclick = makeClass;
  main().querySelectorAll('.cl').forEach(function (b) { b.onclick = function () { openClass(b.dataset.c); }; });
}
function makeClass() {
  var name = $('cname').value.trim(); if (!name) return toast('학급 이름을 넣어 주세요.');
  var code; for (var i = 0; i < 50; i++) { code = String(1000 + Math.floor(Math.random() * 9000)); if (!T.classes[code]) break; }
  var now = Date.now();
  var up = {};
  up['classes/' + code + '/meta'] = { name: name, open: true, letters: true, locked: false, created: now, lim: { orn: 3, gift: 2, card: 1, stk: 2 } };
  up['classList/' + code] = { name: name, created: now };
  FB.update('', up).then(function () { T.classes[code] = { name: name, created: now }; toast('학급을 만들었어요! 명단을 올려 주세요.'); openClass(code); }, function (e) { toast('만들지 못했어요: ' + (e.code || e.message)); });
}

/* ───────── 학급 화면 ───────── */
function stop() { T.offs.forEach(function (f) { try { f(); } catch (e) {} }); T.offs = []; }
function openClass(c) {
  stop(); T.c = c; T.tab = T.tab || 'roster';
  main().innerHTML = '<header class="thead"><button class="btn ghost sm" id="back">← 학급 목록</button><h1 id="ctitle"></h1></header>' +
    '<nav class="ttabs">' +
    [['roster', '👥 명단·비밀번호'], ['items', '🎄 작품 관리'], ['reports', '🚨 편지 신고'], ['set', '⚙️ 설정·주소']].map(function (t) {
      return '<button data-t="' + t[0] + '"' + (T.tab === t[0] ? ' class="on"' : '') + '>' + t[1] + '<span class="badge hidden" id="b_' + t[0] + '"></span></button>';
    }).join('') + '</nav><section id="pane"></section>';
  $('back').onclick = function () { FB.get('classList').then(function (v) { T.classes = v || {}; home(); }); };
  main().querySelectorAll('.ttabs button').forEach(function (b) { b.onclick = function () { T.tab = b.dataset.t; main().querySelectorAll('.ttabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); render(); }; });
  var P = 'classes/' + c + '/';
  T.offs.push(FB.on(P + 'meta', function (v) { T.meta = v; if (!v) return home(); $('ctitle').innerHTML = esc(v.name) + ' <small>코드 ' + c + '</small>'; if (T.tab === 'set') render(); }));
  T.offs.push(FB.on(P + 'roster', function (v) { T.roster = v || {}; if (T.tab === 'roster') render(); }));
  T.offs.push(FB.on(P + 'claim', function (v) { T.claim = v || {}; if (T.tab === 'roster') render(); }));
  T.offs.push(FB.on(P + 'items', function (v) { T.items = v || {}; badge('items', Object.keys(T.items).length); if (T.tab === 'items') render(); }));
  T.offs.push(FB.on(P + 'deliv', function (v) { T.deliv = v || {}; if (T.tab === 'items') render(); }));
  T.offs.push(FB.on(P + 'reports', function (v) { T.reports = v || {}; var n = Object.keys(T.reports).length; badge('reports', n, true); if (T.tab === 'reports') render(); }));
}
function badge(t, n, hot) { var b = $('b_' + t); if (!b) return; b.textContent = n; b.classList.toggle('hidden', !n); b.classList.toggle('hot', !!hot); }
function render() {
  var p = $('pane'); if (!p) return;
  if (T.tab === 'roster') renderRoster(p);
  else if (T.tab === 'items') renderItems(p);
  else if (T.tab === 'reports') renderReports(p);
  else renderSet(p);
}

/* 명단 + 비밀번호 상태 (비밀번호는 학생이 처음 들어올 때 스스로 정한다 — 교사는 초기화만) */
function renderRoster(p) {
  var nos = Object.keys(T.roster).sort();
  var done = nos.filter(function (no) { return T.claim[no]; }).length;
  p.innerHTML = '<div class="grid2">' +
    '<section class="card"><h2>명단 올리기</h2><p class="muted small">한 줄에 한 명씩. 번호를 앞에 쓰면 그 번호로(예: <code>3 김민지</code>), 안 쓰면 순서대로 1, 2, 3…</p>' +
    '<textarea id="rtext" rows="12" placeholder="김민지&#10;이준호&#10;박서연">' + esc(nos.map(function (no) { return Number(no) + ' ' + T.roster[no].n; }).join('\n')) + '</textarea>' +
    '<div class="row"><button class="btn red" id="rsave">명단 저장</button><span class="muted small">이름이 같은 학생은 비밀번호·접속을 그대로 둬요.</span></div></section>' +
    '<section class="card"><div class="row between"><h2>비밀번호 정한 학생 ' + done + ' / ' + nos.length + '</h2>' +
    (done < nos.length ? '<button class="btn sm gold" id="rkall">아직인 학생 모두 초기화</button>' : '') + '</div>' +
    '<p class="hint">💡 처음인데 "비밀번호가 맞지 않아요"가 뜨면: 정하다가 끊겼거나 친구가 이름을 잘못 눌러 먼저 정한 경우예요. ' +
    '아직 못 들어간 학생은 [아직인 학생 모두 초기화]를 누른 뒤 다시 정하게 해 주세요. 친구 이름으로 잘못 들어간 학생이 있으면 그 이름도 [초기화].</p>' +
    '<p class="muted small">학생이 처음 들어올 때 <b>나만 아는 비밀번호 4자리</b>를 스스로 정해요. 아이패드를 바꿔도 그 번호로 다시 들어와요. ' +
    '잊어버렸거나, 다른 친구가 먼저 그 이름으로 정한 것 같으면 [초기화]를 눌러 주세요. (비밀번호는 선생님도 볼 수 없어요)</p>' +
    '<table class="tbl"><thead><tr><th>번호</th><th>이름</th><th>비밀번호</th><th></th></tr></thead><tbody>' +
    nos.map(function (no) {
      return '<tr><td>' + Number(no) + '</td><td>' + esc(T.roster[no].n) + '</td><td>' + (T.claim[no] ? '✅ 정함' : '<span class="muted">아직</span>') + '</td>' +
        '<td><button class="btn sm ghost" data-rk="' + no + '">초기화</button></td></tr>';
    }).join('') + '</tbody></table></section></div>';
  $('rsave').onclick = saveRoster;
  // '아직'인 학생(접속 기기 없음)의 남은 비밀번호를 한 번에 지운다 — 들어와 있는 학생은 건드리지 않음
  if ($('rkall')) $('rkall').onclick = function () {
    var todo = nos.filter(function (no) { return !T.claim[no]; });
    if (!confirm('아직 못 들어간 학생 ' + todo.length + '명의 비밀번호를 초기화할까요?\n이미 들어간 학생은 그대로예요.')) return;
    var up = {}; todo.forEach(function (no) { up['keys/' + no] = null; });
    FB.update('classes/' + T.c, up).then(function () { toast(todo.length + '명을 초기화했어요. 다시 비밀번호를 정하게 해 주세요.'); }, function () { toast('초기화하지 못했어요. 다시 눌러 주세요.'); });
  };
  p.querySelectorAll('[data-rk]').forEach(function (b) {
    b.onclick = function () {
      var no = b.dataset.rk;
      if (!confirm(T.roster[no].n + ' 학생의 비밀번호를 초기화할까요?\n지금 접속한 기기는 나가고, 학생이 다음에 들어올 때 새 비밀번호를 정해요. (받은 편지는 그대로 남아요)')) return;
      var up = {}; up['keys/' + no] = null; up['claim/' + no] = null;
      FB.update('classes/' + T.c, up).then(function () { toast('초기화했어요. 학생이 들어와서 새 비밀번호를 정하면 돼요.'); });
    };
  });
}
function saveRoster() {
  var lines = $('rtext').value.split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  var roster = {}, seq = 0, bad = [];
  lines.forEach(function (ln) {
    var m = ln.match(/^(\d{1,2})[\s.,)번]+(.+)$/), no, n;
    if (m) { no = Number(m[1]); n = m[2].trim(); } else { no = seq + 1; n = ln; }
    seq = Math.max(seq, no);
    n = n.replace(/[.#$\[\]\/]/g, '').slice(0, 12);
    if (!n || no < 1 || no > 99) { bad.push(ln); return; }
    var key = String(no).padStart(2, '0');
    if (roster[key]) { bad.push(ln + ' (번호 겹침)'); return; }
    roster[key] = { n: n };
  });
  if (bad.length) return toast('이 줄을 확인해 주세요:\n' + bad.slice(0, 3).join('\n'), 5000);
  if (!Object.keys(roster).length) return toast('명단이 비어 있어요.');
  // 이름이 바뀌었거나 빠진 번호는 비밀번호·접속을 지운다 (번호가 다른 학생에게 넘어가면 안 되니까)
  // 비밀번호(keys)는 교사도 읽을 수 없어서, 바뀐 번호만 골라 지운다
  var up = { roster: roster };
  Object.keys(T.roster).forEach(function (no) {
    if (!roster[no] || roster[no].n !== T.roster[no].n) { up['keys/' + no] = null; up['claim/' + no] = null; }
  });
  FB.update('classes/' + T.c, up).then(function () { toast('명단을 저장했어요. 학생들이 처음 들어올 때 비밀번호를 정해요.'); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
}

/* 작품 관리 */
function renderItems(p) {
  var ids = Object.keys(T.items).sort(function (a, b) { return (T.items[b].at || 0) - (T.items[a].at || 0); });
  var cnt = { orn: 0, gift: 0, card: 0, stk: 0 }; ids.forEach(function (id) { cnt[T.items[id].t] = (cnt[T.items[id].t] || 0) + 1; });
  p.innerHTML = '<section class="card"><div class="row between"><h2>작품 ' + ids.length + '개</h2><span class="muted">' +
    Object.keys(cnt).map(function (t) { return KINDS[t].ico + ' ' + KINDS[t].name + ' ' + cnt[t]; }).join(' · ') + '</span></div>' +
    '<p class="muted small">숨기면 TV 트리와 학생 화면에서 사라져요(학생은 \'숨겨졌어요\'라고 봐요). 빼기는 완전히 지워요.</p>' +
    '<div class="igrid">' + (ids.length ? ids.map(function (id) {
      var it = T.items[id], k = KINDS[it.t] || KINDS.orn;
      var th = it.img ? '<img src="' + esc(it.img) + '" alt="">' : it.t === 'card' ? '<div class="tn" style="background:' + esc(it.c) + '">' + esc(it.txt) + '</div>' : '<div class="tn big">' + esc(it.e) + '</div>';
      return '<div class="ic' + (it.hid ? ' hid' : '') + '"><div class="ith checker">' + th + '</div><b>' + esc(it.n) + '</b><small>' + k.ico + ' ' + k.name + ' · ' + timeAgo(it.at) + '</small>' +
        '<div class="row"><button class="btn sm" data-hid="' + esc(id) + '">' + (it.hid ? '보이기' : '숨기기') + '</button><button class="btn sm ghost" data-del="' + esc(id) + '">빼기</button></div></div>';
    }).join('') : '<p class="muted">아직 올라온 작품이 없어요.</p>') + '</div></section>';
  // 친구 마을로 배달된 선물 (광장 트리와 따로 저장됨 — 광장에서 빼도 마을엔 남는다)
  var dl = [];
  Object.keys(T.deliv).forEach(function (to) { Object.keys(T.deliv[to] || {}).forEach(function (id) { dl.push({ to: to, id: id, d: T.deliv[to][id] }); }); });
  dl.sort(function (a, b) { return (b.d.at || 0) - (a.d.at || 0); });
  p.insertAdjacentHTML('beforeend', '<section class="card"><h2>🎁 친구 마을로 배달된 선물 ' + dl.length + '개</h2>' +
    '<p class="muted small">광장 트리의 선물을 친구 마을에도 보낸 것이에요. 여기서 빼면 그 친구 마을에서만 사라져요.</p><div class="igrid">' +
    (dl.length ? dl.map(function (x) {
      return '<div class="ic"><div class="ith checker"><img src="' + esc(x.d.img) + '" alt=""></div><b>' + esc(x.d.fn) + ' → ' + esc(T.roster[x.to] ? T.roster[x.to].n : x.to) + '</b><small>' + timeAgo(x.d.at) + '</small>' +
        '<div class="row"><button class="btn sm ghost" data-ddel="' + esc(x.to + '/' + x.id) + '">빼기</button></div></div>';
    }).join('') : '<p class="muted">아직 배달된 선물이 없어요.</p>') + '</div></section>');
  p.querySelectorAll('[data-ddel]').forEach(function (b) { b.onclick = function () { if (confirm('친구 마을에서 이 선물을 뺄까요?')) FB.remove('classes/' + T.c + '/deliv/' + b.dataset.ddel); }; });
  p.querySelectorAll('[data-hid]').forEach(function (b) { b.onclick = function () { var id = b.dataset.hid; FB.set('classes/' + T.c + '/items/' + id + '/hid', T.items[id].hid ? null : true); }; });
  p.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { if (confirm('이 작품을 트리에서 완전히 뺄까요?')) FB.remove('classes/' + T.c + '/items/' + b.dataset.del); }; });
}

/* 편지 신고 */
function renderReports(p) {
  var ids = Object.keys(T.reports).sort(function (a, b) { return (T.reports[b].at || 0) - (T.reports[a].at || 0); });
  p.innerHTML = '<section class="card"><h2>🚨 학생이 알린 편지 ' + ids.length + '통</h2>' +
    '<p class="muted small">편지는 받는 학생만 볼 수 있어요. 학생이 \'선생님께 알리기\'를 누른 편지만 여기에 와요. 확인하고 이야기를 나눈 뒤 [확인 완료]를 눌러 주세요.</p>' +
    (ids.length ? ids.map(function (id) {
      var r = T.reports[id];
      return '<div class="rp"><div class="rph"><b>' + esc(r.fn) + ' → ' + esc(r.tn) + '</b><small>' + timeAgo(r.lat || r.at) + ' 보냄 · ' + timeAgo(r.at) + ' 알림</small></div>' +
        '<p>' + esc(r.txt).replace(/\n/g, '<br>') + '</p><button class="btn sm" data-ok="' + esc(id) + '">확인 완료</button></div>';
    }).join('') : '<p class="muted">알린 편지가 없어요. 😊</p>') + '</section>';
  p.querySelectorAll('[data-ok]').forEach(function (b) { b.onclick = function () { FB.remove('classes/' + T.c + '/reports/' + b.dataset.ok); }; });
}

/* 설정·주소 */
function renderSet(p) {
  var m = T.meta || {}, L = m.lim || {};
  var stu = pageURL('index.html', { c: T.c }), tv = pageURL('tree.html', { c: T.c });
  var par = pageURL('tree.html', { c: T.c, view: 1 }), parNo = pageURL('tree.html', { c: T.c, view: 1, nm: 0 });
  p.innerHTML = '<div class="grid2">' +
    '<section class="card"><h2>진행</h2>' +
    tog('open', '작품 제출 열기', '끄면 학생이 새로 올리거나 뺄 수 없어요.', m.open === true) +
    tog('letters', '편지 보내기 켜기', '끄면 새 편지를 못 보내요. 받은 편지는 계속 읽을 수 있어요.', m.letters === true) +
    tog('locked', '트리 잠그기 (감상 모드)', '켜면 모든 제출이 멈추고 트리가 그대로 고정돼요.', m.locked === true) +
    '<h3>한 사람이 낼 수 있는 개수</h3><div class="lims">' + ['orn', 'gift', 'card', 'stk'].map(function (t) {
      return '<label>' + KINDS[t].ico + ' ' + KINDS[t].name + '<input type="number" min="0" max="9" data-lim="' + t + '" value="' + (L[t] != null ? L[t] : KINDS[t].max) + '"></label>';
    }).join('') + '</div></section>' +
    '<section class="card"><h2>주소</h2>' +
    '<p><b>학생(아이패드)</b></p><div class="qrrow"><div id="qr"></div><div><code class="url">' + esc(stu) + '</code><button class="btn sm" id="cpS">주소 복사</button></div></div>' +
    '<p><b>교실 TV 트리</b></p><div class="row"><a class="btn red" href="' + esc(tv) + '" target="_blank">📺 TV 트리 열기</a><button class="btn sm" id="cpT">주소 복사</button></div>' +
    '<p><b>👪 학부모 감상 페이지</b> <span class="muted small">보기만 할 수 있어요. 편지는 내용·봉투 수·도착 소식까지 하나도 안 나와요.</span></p>' +
    '<div class="row"><a class="btn" href="' + esc(par) + '" target="_blank">👀 미리 보기</a><button class="btn sm" id="cpP">주소 복사</button><button class="btn sm ghost" id="cpPn">이름 숨긴 주소 복사</button></div>' +
    '<p class="muted small">이름 숨긴 주소는 작품·카드·집 이름이 \'3번\'처럼 번호로 나와요. 주소를 아는 사람은 누구나 볼 수 있으니 알림장·학급 밴드 등 학부모님께만 보내 주세요.</p>' +
    '<h3 class="danger">학급 지우기</h3><p class="muted small">명단·작품·편지가 모두 지워져요. 되돌릴 수 없어요.</p><button class="btn ghost sm" id="del">이 학급 지우기</button></section></div>';
  try { new QRCode($('qr'), { text: stu, width: 150, height: 150, correctLevel: QRCode.CorrectLevel.M }); } catch (e) {}
  p.querySelectorAll('[data-tog]').forEach(function (i) { i.onchange = function () { FB.set('classes/' + T.c + '/meta/' + i.dataset.tog, i.checked); }; });
  p.querySelectorAll('[data-lim]').forEach(function (i) { i.onchange = function () { var v = Math.max(0, Math.min(9, Number(i.value) || 0)); FB.set('classes/' + T.c + '/meta/lim/' + i.dataset.lim, v); }; });
  $('cpS').onclick = function () { navigator.clipboard.writeText(stu).then(function () { toast('학생 주소를 복사했어요.'); }); };
  $('cpT').onclick = function () { navigator.clipboard.writeText(tv).then(function () { toast('TV 주소를 복사했어요.'); }); };
  $('cpP').onclick = function () { navigator.clipboard.writeText(par).then(function () { toast('학부모 감상 주소를 복사했어요.'); }); };
  $('cpPn').onclick = function () { navigator.clipboard.writeText(parNo).then(function () { toast('이름 숨긴 감상 주소를 복사했어요.'); }); };
  $('del').onclick = function () {
    var v = prompt('정말 지우려면 학급 코드 ' + T.c + ' 를 입력해 주세요.');
    if (v !== T.c) return;
    var up = {}; up['classes/' + T.c] = null; up['classList/' + T.c] = null;
    var c = T.c; stop();
    FB.update('', up).then(function () { delete T.classes[c]; toast('지웠어요.'); home(); });
  };
}
function tog(k, label, hint, on) {
  return '<label class="tg"><input type="checkbox" data-tog="' + k + '"' + (on ? ' checked' : '') + '><span class="sw"></span><span><b>' + label + '</b><small>' + hint + '</small></span></label>';
}
