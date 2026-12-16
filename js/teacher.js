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

var T = { classes: {}, c: '', meta: null, roster: {}, claim: {}, deliv: {}, items: {}, reports: {}, mail: {}, drafts: {}, tab: 'roster', offs: [] };
var main = function () { return $('main'); };

/* 🛡️ 보안 규칙 도우미 (js/rules-card.js): 최신인지 확인 + 규칙 복사 + Firebase 규칙 화면 바로가기. 규칙을 바꾸면 RULES_VER 와 database.rules.json 의 _rv 를 함께 올린다 */
var RULES_VER = 'r20261213a';
function rulesCard(el) { if (window.RulesCard && window.FB) RulesCard.mount({ ver: RULES_VER, projectId: FB.projectId, dbURL: FB.dbURL, card: el || null, get: function (p) { return FB.get(p); } }); }
fbReady.then(function (fb) { rulesCard(null); return boot(fb); }, fbFail);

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
    [['roster', '👥 명단·비밀번호'], ['items', '🎄 작품 관리'], ['mail', '💌 선생님 우편함'], ['reports', '🚨 편지 신고'], ['set', '⚙️ 설정·주소']].map(function (t) {
      return '<button data-t="' + t[0] + '"' + (T.tab === t[0] ? ' class="on"' : '') + '>' + t[1] + '<span class="badge hidden" id="b_' + t[0] + '"></span></button>';
    }).join('') + '</nav><section id="pane"></section>';
  $('back').onclick = function () { FB.get('classList').then(function (v) { T.classes = v || {}; home(); }); };
  main().querySelectorAll('.ttabs button').forEach(function (b) { b.onclick = function () { T.tab = b.dataset.t; main().querySelectorAll('.ttabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); render(); }; });
  var P = 'classes/' + c + '/';
  T.offs.push(FB.on(P + 'meta', function (v) { T.meta = v; if (!v) return home(); $('ctitle').innerHTML = esc(v.name) + ' <small>코드 ' + c + '</small>'; if (T.tab === 'set') render(); }));
  T.offs.push(FB.on(P + 'roster', function (v) {
    T.roster = v || {};
    // 🎓 선생님 집(00)이 없으면 만든다 → 학생들이 선생님께도 편지를 보낼 수 있다
    if (Object.keys(T.roster).length && !T.roster[TEACHER_NO]) FB.set(P + 'roster/' + TEACHER_NO, { n: TEACHER_NAME }).catch(function () {});
    if (T.tab === 'roster') render();
  }));
  // 💌 선생님께 온 편지 (선생님만 읽을 수 있음 — 규칙: letters/00 은 교사 기기만)
  T.offs.push(FB.on(P + 'letters/' + TEACHER_NO, function (v) {
    T.mail = v || {};
    badge('mail', Object.keys(T.mail).filter(function (id) { return !T.mail[id].re; }).length, true);
    if (T.tab === 'mail') render();
  }, function () {}));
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
  else if (T.tab === 'mail') renderMail(p);
  else renderSet(p);
}

/* 명단 + 비밀번호 상태 (비밀번호는 학생이 처음 들어올 때 스스로 정한다 — 교사는 초기화만) */
function renderRoster(p) {
  var nos = stuNos(T.roster);   // 🎓 선생님(00)은 명단 표에서 뺀다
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
  if ($('rkall')) $('rkall').onclick = async function () {
    var todo = nos.filter(function (no) { return !T.claim[no]; });
    if (!await AK.confirm('아직 못 들어간 학생 ' + todo.length + '명의 비밀번호를 초기화할까요?\n이미 들어간 학생은 그대로예요.')) return;
    var up = {}; todo.forEach(function (no) { up['keys/' + no] = null; });
    FB.update('classes/' + T.c, up).then(function () { toast(todo.length + '명을 초기화했어요. 다시 비밀번호를 정하게 해 주세요.'); }, function () { toast('초기화하지 못했어요. 다시 눌러 주세요.'); });
  };
  p.querySelectorAll('[data-rk]').forEach(function (b) {
    b.onclick = async function () {
      var no = b.dataset.rk;
      if (!await AK.confirm(T.roster[no].n + ' 학생의 비밀번호를 초기화할까요?\n지금 접속한 기기는 나가고, 학생이 다음에 들어올 때 새 비밀번호를 정해요. (받은 편지는 그대로 남아요)')) return;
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
  roster[TEACHER_NO] = { n: TEACHER_NAME };   // 🎓 선생님 집은 늘 남긴다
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
    '<div class="row"><button class="btn gold sm" id="zipOrn">📥 오너먼트 그림 한꺼번에 받기</button><button class="btn sm" id="zipAll">📥 오너먼트·선물 모두 (종류별 폴더)</button>' +
    '<span class="muted small">ZIP 파일 하나로 받아요. 파일 이름 = 번호_이름_순서.png (투명 배경 그대로, 숨긴 작품은 빠져요)</span></div>' +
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
  // 📥 그림 한꺼번에 받기
  [['zipOrn', ['orn'], '오너먼트'], ['zipAll', ['orn', 'gift'], '오너먼트·선물']].forEach(function (z) {
    var b = $(z[0]); if (!b) return;
    b.onclick = function () {
      var label = b.textContent; b.disabled = true; b.textContent = '묶는 중…';
      buildWorksZip(T.items, T.roster, z[1]).then(function (r) {
        b.disabled = false; b.textContent = label;
        if (!r) { toast('받을 그림이 아직 없어요.'); return; }
        var a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = ((T.meta && T.meta.name) || '우리 반') + ' ' + z[2] + ' 그림.zip';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        toast('그림 ' + r.n + '개를 내려받았어요.');
      }, function (e) { console.warn(e); b.disabled = false; b.textContent = label; toast('만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'); });
    };
  });
  p.querySelectorAll('[data-ddel]').forEach(function (b) { b.onclick = async function () { if (await AK.confirm('친구 마을에서 이 선물을 뺄까요?')) FB.remove('classes/' + T.c + '/deliv/' + b.dataset.ddel); }; });
  p.querySelectorAll('[data-hid]').forEach(function (b) { b.onclick = function () { var id = b.dataset.hid; FB.set('classes/' + T.c + '/items/' + id + '/hid', T.items[id].hid ? null : true); }; });
  p.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = async function () { if (await AK.confirm('이 작품을 트리에서 완전히 뺄까요?')) FB.remove('classes/' + T.c + '/items/' + b.dataset.del); }; });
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

/* ───────── 💌 선생님 우편함: 학생들이 선생님께 보낸 편지 → 답장 ─────────
 *  답장은 그 학생의 편지함(letters/{학생}/r{원래 id})에 '선생님' 이름으로 들어가고, 학생 마을 트리에 금색 봉투로 걸린다.
 *  같은 편지에 답장을 고쳐 다시 보내면 같은 자리(r{id})를 덮어쓴다. 보낸 답장은 원래 편지의 re 에 남긴다.
 *  [AI 도우미용 복사] → Claude 같은 AI에게 붙여 넣어 답장 초안을 받고 → [초안 한꺼번에 붙여넣기]로 칸을 채운 뒤 직접 읽고 보낸다.
 */
/** 선생님 우편함을 대화로: 학생 편지(왼쪽) ↔ 선생님 답장(오른쪽, 원래 편지의 re) */
function mailThreads() {
  var sent = {};
  Object.keys(T.mail).forEach(function (id) { var L = T.mail[id]; if (L.re) sent['r' + id] = { to: L.from, tn: L.fn, txt: L.re, at: L.reAt || L.at, rid: id }; });
  return { threads: buildThreads(T.mail, sent), sent: sent };
}
function mailIds() { return Object.keys(T.mail).sort(function (a, b) { return (T.mail[a].at || 0) - (T.mail[b].at || 0); }); }
/** 답장을 기다리는 대화(마지막이 학생 편지)의 마지막 편지 id 목록 */
function awaiting() { return mailThreads().threads.filter(function (t) { return !t.last.mine; }).map(function (t) { return t.last.id; }); }
function renderMail(p) {
  var mt = mailThreads(), ths = mt.threads.slice().sort(function (a, b) { return (b.last.mine ? 0 : 1) - (a.last.mine ? 0 : 1) || a.first - b.first; });
  var todo = awaiting().length;
  p.innerHTML = '<section class="card"><div class="row between"><h2>💌 선생님께 온 편지 ' + mailIds().length + '통 <small class="muted">(답장 기다림 ' + todo + ')</small></h2>' +
    '<div class="row"><button class="btn sm" id="mcopy">📋 AI 도우미용 복사</button><button class="btn sm" id="mpaste">📥 초안 한꺼번에 붙여넣기</button>' +
    '<button class="btn sm red" id="msendall">✉️ 채운 답장 모두 보내기</button><button class="btn sm gold" id="mpdf">📕 우편함 PDF</button></div></div>' +
    mergeBox() +
    '<p class="hint">💡 학생 화면 편지 받는 사람에 <b>🎓 선생님</b>이 생겼어요. 학생 편지는 왼쪽, 선생님 답장은 오른쪽 — 맨 아래 칸에 댓글처럼 답장을 달아요. 답장은 학생 마을 트리에 <b>금색 봉투</b>로 걸리고 학생 선물 PDF에도 들어가요.</p>' +
    (ths.length ? ths.map(function (t) {
      var last = t.last, wait = !last.mine;
      // 답장 칸: 기다리는 대화면 마지막 학생 편지에, 아니면 마지막 학생 편지의 답장을 고치기
      var target = wait ? last.id : (last.rid || '');
      var v = T.drafts[target] != null ? T.drafts[target] : (wait ? '' : last.txt);
      return '<div class="mailc' + (wait ? '' : ' done') + '"><div class="row between"><b>' + esc(t.name) + '</b><small class="muted">' + (wait ? '✉️ 답장 기다림' : '✅ 답장함') + '</small></div>' +
        '<div class="tthread">' + t.msgs.map(function (m) {
          return '<div class="tb ' + (m.mine ? 'me' : 'you') + '"><b>' + (m.mine ? '🎓 선생님' : esc(m.name)) + '</b><p>' + esc(m.txt).replace(/\n/g, '<br>') + '</p><small>' + timeAgo(m.at) + '</small></div>';
        }).join('') + '</div>' +
        (target ? '<textarea data-re="' + esc(target) + '" rows="3" maxlength="600" placeholder="' + esc(t.name) + '에게 답장 달기 (600자까지)">' + esc(v) + '</textarea>' +
          '<div class="row end"><button class="btn sm red" data-send="' + esc(target) + '">' + (wait ? '답장 달기 ↩' : '답장 고쳐 보내기') + '</button></div>' : '') + '</div>';
    }).join('') : '<p class="muted">아직 선생님께 온 편지가 없어요.</p>') + '</section>';
  p.querySelectorAll('[data-merge]').forEach(function (b) { b.onclick = function () { mergeTeacher(b.dataset.merge); }; });
  p.querySelectorAll('[data-re]').forEach(function (t) { t.oninput = function () { T.drafts[t.dataset.re] = t.value; }; });
  p.querySelectorAll('[data-send]').forEach(function (b) {
    b.onclick = function () {
      var id = b.dataset.send, ta = p.querySelector('[data-re="' + id + '"]'), txt = (ta ? ta.value : '').trim();
      if (!txt) return toast('답장을 써 주세요.');
      b.disabled = true;
      sendReply(id, txt).then(function () { delete T.drafts[id]; toast(T.mail[id].fn + '에게 답장을 보냈어요 ✉️'); }, function (e) { b.disabled = false; toast('보내지 못했어요: ' + (e.code || e.message)); });
    };
  });
  $('mcopy').onclick = function () {
    var ids = awaiting(); if (!ids.length) return toast('답장을 기다리는 편지가 없어요.');
    var txt = '아래는 초등학교 5학년 학생들이 크리스마스에 담임 선생님께 쓴 편지입니다. 담임 선생님이 되어 각 학생에게 따뜻한 답장을 써 주세요.\n' +
      '- 편지 내용에 맞춰 구체적으로, 5학년이 읽기 쉬운 다정한 말투(학생 이름 부르기)로 3~5문장\n' +
      '- \'이전 대화\'가 있으면 이어지는 답장이 되게 써 주세요\n' +
      '- 꼭 아래 형식 그대로, 번호마다 한 덩어리로 답해 주세요:\n[1] 답장 내용\n[2] 답장 내용\n\n' +
      ids.map(function (id, i) {
        var t = threadOf(mt.threads, id), prev = t.msgs.slice(0, -1);
        return '[' + (i + 1) + '] 보낸 학생: ' + T.mail[id].fn + '\n' +
          (prev.length ? '(이전 대화) ' + prev.map(function (m) { return (m.mine ? '선생님: ' : '학생: ') + m.txt; }).join(' / ') + '\n' : '') + T.mail[id].txt;
      }).join('\n\n');
    navigator.clipboard.writeText(txt).then(function () { toast('답장 기다리는 편지 ' + ids.length + '통을 복사했어요. AI에게 붙여 넣어 답장 초안을 받아 보세요.'); }, function () { toast('복사하지 못했어요.'); });
  };
  $('mpaste').onclick = function () {
    modalT('<h3>📥 답장 초안 붙여넣기</h3><p class="muted small">[1] 답장… [2] 답장… 형식의 글을 붙여 넣으면 번호에 맞는 칸이 채워져요(📋 복사할 때의 번호 순서). 보내기 전에 꼭 읽어 보고 고쳐 주세요.</p>' +
      '<textarea id="pall" rows="12" style="width:100%"></textarea><div class="row end"><button class="btn ghost" data-x>취소</button><button class="btn red" id="pok">칸 채우기</button></div>', function (m) {
      m.querySelector('#pok').onclick = function () {
        var ids = awaiting(), n = 0;
        m.querySelector('#pall').value.split(/\n?\s*\[(\d+)\]\s*/).forEach(function (part, i, arr) {
          if (i % 2 === 1) { var k = Number(part) - 1, body = (arr[i + 1] || '').trim(); if (ids[k] && body) { T.drafts[ids[k]] = body.slice(0, 600); n++; } }
        });
        m.remove(); render(); toast(n + '칸을 채웠어요. 읽어 보고 보내 주세요.');
      };
    });
  };
  $('msendall').onclick = async function () {
    var ids = Object.keys(T.drafts).filter(function (id) { var d = T.drafts[id]; return T.mail[id] && d != null && d.trim() && d.trim() !== T.mail[id].re; });
    if (!ids.length) return toast('새로 채운 답장이 없어요.');
    if (!await AK.confirm('답장 ' + ids.length + '통을 보낼까요? 모두 읽어 보셨나요?')) return;
    ids.reduce(function (pr, id) { return pr.then(function () { return sendReply(id, T.drafts[id].trim()).then(function () { delete T.drafts[id]; }); }); }, Promise.resolve())
      .then(function () { toast(ids.length + '통을 보냈어요 ✉️'); render(); }, function () { toast('일부를 보내지 못했어요. 다시 눌러 주세요.'); });
  };
  $('mpdf').onclick = function () {
    toast('PDF를 만드는 중이에요…', 4000);
    buildGiftPDF({ teacher: true, cls: T.meta ? T.meta.name : '', who: TEACHER_NAME, items: T.items, roster: T.roster, deliv: T.deliv, inbox: T.mail, sent: mailThreads().sent })
      .then(function (pdf) { saveGiftPDF(pdf, (T.meta ? T.meta.name : '') + ' 선생님 우편함.pdf'); }, function () { toast('PDF를 만들지 못했어요.'); });
  };
}
/* ── 🔁 명단에 '학생'으로 넣어 둔 선생님 계정 → 진짜 🎓 선생님 집(00)으로 합치기 ──
 *  그 번호로 온 편지·봉투·선물, 그 번호가 보낸 편지를 모두 00으로 옮기고, 명단에서 그 학생 번호를 뺀다.
 *  이름에 '선생님'이 들어간 명단만 보여 준다(다른 학생 편지를 실수로 열지 않게). */
function mergeCands() { return stuNos(T.roster).filter(function (no) { return /선생님|교사|담임/.test(T.roster[no].n); }); }
function mergeBox() {
  var c = mergeCands(); if (!c.length) return '';
  return '<div class="mergebox"><b>🔁 명단에 학생으로 들어 있는 선생님 계정이 있어요</b><p class="muted small">그 계정으로 받은 편지·선물과 보낸 편지를 모두 이 우편함(🎓 선생님 집)으로 옮기고, 명단에서는 뺍니다. 아이들이 그 계정에 쓴 편지도 여기서 읽고 답장할 수 있어요.</p>' +
    c.map(function (no) { return '<button class="btn sm gold" data-merge="' + no + '">' + Number(no) + '번 ' + esc(T.roster[no].n) + ' → 🎓 선생님으로 바꾸기</button>'; }).join(' ') + '</div>';
}
async function mergeTeacher(no) {
  var nm = T.roster[no] ? T.roster[no].n : '';
  if (!await AK.confirm(Number(no) + '번 "' + nm + '" 계정을 🎓 선생님 집으로 합칠까요?\n받은 편지·선물·보낸 편지가 모두 선생님 우편함으로 옮겨지고, 명단에서 ' + Number(no) + '번이 빠져요.\n(그 계정이 올린 작품은 광장 트리에 그대로 남아요)')) return;
  var P = 'classes/' + T.c + '/', TN = TEACHER_NO;
  toast('옮기는 중이에요…', 4000);
  // 1) 이 기기를 그 번호의 기기로 잡아야 그 편지함을 읽을 수 있다
  FB.set(P + 'claim/' + no, FB.uid)
    .then(function () { return Promise.all(['letters/', 'sent/', 'mailbox/', 'deliv/'].map(function (k) { return FB.get(P + k + no).catch(function () { return null; }); })); })
    .then(function (r) {
      var inbox = r[0] || {}, sent = r[1] || {}, mb = r[2] || {}, dv = r[3] || {};
      var up = {};
      // 받은 편지 → 선생님 우편함 / 보낸 아이의 '보낸 편지' 기록도 받는 사람을 선생님으로
      Object.keys(inbox).forEach(function (id) {
        var L = inbox[id];
        up['letters/' + TN + '/' + id] = { from: L.from, fn: L.fn, txt: L.txt, at: L.at || 0, read: !!L.read };
        if (L.from && L.from !== TN) { up['sent/' + L.from + '/' + id + '/to'] = TN; up['sent/' + L.from + '/' + id + '/tn'] = TEACHER_NAME; }
      });
      Object.keys(mb).forEach(function (id) { up['mailbox/' + TN + '/' + id] = mb[id]; });
      Object.keys(dv).forEach(function (id) { up['deliv/' + TN + '/' + id] = dv[id]; });
      // 그 계정이 아이들에게 보낸 편지 → 보낸 사람을 🎓 선생님으로 (금색 편지로 보임)
      Object.keys(sent).forEach(function (id) {
        var S0 = sent[id]; if (!S0.to || S0.to === TN) return;
        up['letters/' + S0.to + '/' + id + '/from'] = TN; up['letters/' + S0.to + '/' + id + '/fn'] = TEACHER_NAME;
      });
      return FB.update(P, up).then(function () { return Object.keys(inbox).length; });
    })
    .then(function (n) {
      // 2) 옛 번호 자리 정리 (편지함·봉투·선물·비밀번호·명단)
      var del = {};
      ['letters/', 'sent/', 'mailbox/', 'deliv/', 'keys/', 'claim/', 'roster/'].forEach(function (k) { del[k + no] = null; });
      return FB.update(P, del).then(function () { toast('합쳤어요! 편지 ' + n + '통을 우편함으로 옮겼어요 💌', 5000); });
    })
    .catch(function (e) { console.warn(e); toast('옮기지 못했어요: ' + (e.code || e.message)); });
}

/** 답장 보내기: 학생 편지함에 r{id}로 → 봉투 표시 → 원래 편지에 re 기록 */
function sendReply(id, txt) {
  var L = T.mail[id], P = 'classes/' + T.c + '/', rid = 'r' + id;
  var up = {};
  up['letters/' + L.from + '/' + rid] = { from: TEACHER_NO, fn: TEACHER_NAME, txt: txt, at: FB.ts(), rid: id };   // rid: 이 편지에 단 답장(대화로 이어짐)
  up['letters/' + TEACHER_NO + '/' + id + '/re'] = txt;
  up['letters/' + TEACHER_NO + '/' + id + '/reAt'] = FB.ts();
  up['letters/' + TEACHER_NO + '/' + id + '/read'] = true;
  return FB.update(P, up).then(function () { return FB.set(P + 'mailbox/' + L.from + '/' + rid, { at: FB.ts() }).catch(function () {}); });
}
/** 교사 화면용 작은 창 */
function modalT(html, wire) {
  var m = document.createElement('div'); m.className = 'tmodal';
  m.innerHTML = '<div class="tbox">' + html + '</div>';
  m.addEventListener('click', function (e) { if (e.target === m || e.target.hasAttribute('data-x')) m.remove(); });
  document.body.appendChild(m); wire(m);
}

/* 설정·주소 */
function renderSet(p) {
  var m = T.meta || {}, L = m.lim || {};
  var stu = pageURL('index.html', { c: T.c }), tv = pageURL('tree.html', { c: T.c });
  var par = pageURL('tree.html', { c: T.c, view: 1 }), parNo = pageURL('tree.html', { c: T.c, view: 1, nm: 0 });
  p.innerHTML = '<div id="rcBox"></div><div class="grid2">' +
    '<section class="card"><h2>진행</h2>' +
    tog('open', '작품 제출 열기', '끄면 학생이 새로 올리거나 뺄 수 없어요.', m.open === true) +
    tog('letters', '편지 보내기 켜기', '끄면 새 편지를 못 보내요. 받은 편지는 계속 읽을 수 있어요.', m.letters === true) +
    tog('locked', '트리 잠그기 (감상 모드)', '켜면 모든 제출이 멈추고 트리가 그대로 고정돼요.', m.locked === true) +
    tog('pdf', '📕 선물 PDF 만들기 켜기', '학생이 광장 트리·오너먼트·카드·자기가 주고받은 편지를 PDF로 만들 수 있어요.', m.pdf !== false) +
    '<h3>한 사람이 낼 수 있는 개수</h3><div class="lims">' + ['orn', 'gift', 'card', 'stk'].map(function (t) {
      return '<label>' + KINDS[t].ico + ' ' + KINDS[t].name + '<input type="number" min="0" max="9" data-lim="' + t + '" value="' + (L[t] != null ? L[t] : KINDS[t].max) + '"></label>';
    }).join('') + '</div></section>' +
    '<section class="card"><h2>주소</h2>' +
    '<p><b>학생(아이패드)</b></p><div class="qrrow"><div id="qr"></div><div><code class="url">' + esc(stu) + '</code><button class="btn sm" id="cpS">주소 복사</button></div></div>' +
    '<p><b>교실 TV 트리</b></p><div class="row"><a class="btn red" href="' + esc(tv) + '" target="_blank">📺 TV 트리 열기</a><button class="btn sm" id="cpT">주소 복사</button></div>' +
    '<p><b>👪 학부모 감상 페이지</b> <span class="muted small">보기만 할 수 있어요. 편지는 내용·봉투 수·도착 소식까지 하나도 안 나와요.</span></p>' +
    '<div class="row"><a class="btn" href="' + esc(par) + '" target="_blank">👀 미리 보기</a><button class="btn sm" id="cpP">주소 복사</button><button class="btn sm ghost" id="cpPn">이름 숨긴 주소 복사</button></div>' +
    '<p class="muted small">이름 숨긴 주소는 작품·카드·집 이름이 \'3번\'처럼 번호로 나와요. 주소를 아는 사람은 누구나 볼 수 있으니 알림장·학급 밴드 등 학부모님께만 보내 주세요.</p>' +
    '<p><b>📦 수업사례 자료 내보내기</b> <span class="muted small">3D 광장 사진(4방향·마을 지도)·작품 그림·갤러리·카드 목록을 ZIP 하나로. 이름은 번호로 바뀌고 편지는 들어가지 않아요.</span></p>' +
    '<div class="row"><button class="btn gold" id="caseZip">📦 자료 묶음 받기</button></div>' +
    '<p><b>🤝 다른 선생님께 공유</b> <span class="muted small">앱 소개·사용법과 각자 Firebase 연결 방법이 들어 있어요. (우리 반 데이터는 공유되지 않아요)</span></p>' +
    '<div class="row"><a class="btn" href="' + esc(baseURL() + 'setup.html#guide') + '" target="_blank">📖 안내 페이지 보기</a><button class="btn sm" id="cpG">안내 주소 복사</button></div>' +
    '<h3 class="danger">학급 지우기</h3><p class="muted small">명단·작품·편지가 모두 지워져요. 되돌릴 수 없어요.</p><button class="btn ghost sm" id="del">이 학급 지우기</button></section></div>';
  try { new QRCode($('qr'), { text: stu, width: 150, height: 150, correctLevel: QRCode.CorrectLevel.M }); } catch (e) {}
  p.querySelectorAll('[data-tog]').forEach(function (i) { i.onchange = function () { FB.set('classes/' + T.c + '/meta/' + i.dataset.tog, i.checked); }; });
  p.querySelectorAll('[data-lim]').forEach(function (i) { i.onchange = function () { var v = Math.max(0, Math.min(9, Number(i.value) || 0)); FB.set('classes/' + T.c + '/meta/lim/' + i.dataset.lim, v); }; });
  $('cpS').onclick = function () { navigator.clipboard.writeText(stu).then(function () { toast('학생 주소를 복사했어요.'); }); };
  $('cpT').onclick = function () { navigator.clipboard.writeText(tv).then(function () { toast('TV 주소를 복사했어요.'); }); };
  $('caseZip').onclick = function () {
    var b = $('caseZip'); b.disabled = true;
    buildCaseZip(T.items, T.roster, T.deliv, function (t) { b.textContent = t; }).then(function (blob) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (T.meta ? T.meta.name : '') + ' 수업사례 자료.zip';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      b.disabled = false; b.textContent = '📦 자료 묶음 받기'; toast('자료 묶음을 내려받았어요.');
    }, function (e) { console.warn(e); b.disabled = false; b.textContent = '📦 자료 묶음 받기'; toast('만들지 못했어요. 다시 눌러 주세요.'); });
  };
  $('cpG').onclick = function () { navigator.clipboard.writeText(baseURL() + 'setup.html#guide').then(function () { toast('다른 선생님용 안내 주소를 복사했어요.'); }); };
  $('cpP').onclick = function () { navigator.clipboard.writeText(par).then(function () { toast('학부모 감상 주소를 복사했어요.'); }); };
  $('cpPn').onclick = function () { navigator.clipboard.writeText(parNo).then(function () { toast('이름 숨긴 감상 주소를 복사했어요.'); }); };
  $('del').onclick = async function () {
    var v = await AK.prompt('정말 지우려면 학급 코드 ' + T.c + ' 를 입력해 주세요.');
    if (v !== T.c) return;
    var up = {}; up['classes/' + T.c] = null; up['classList/' + T.c] = null;
    var c = T.c; stop();
    FB.update('', up).then(function () { delete T.classes[c]; toast('지웠어요.'); home(); });
  };
  rulesCard(p.querySelector('#rcBox'));
}
function tog(k, label, hint, on) {
  return '<label class="tg"><input type="checkbox" data-tog="' + k + '"' + (on ? ' checked' : '') + '><span class="sw"></span><span><b>' + label + '</b><small>' + hint + '</small></span></label>';
}
