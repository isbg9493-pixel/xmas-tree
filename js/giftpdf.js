/**
 * 🎁 크리스마스 선물 PDF (giftpdf.js) — 학생(index.html)·교사(teacher.html)가 함께 쓴다
 *
 *  만드는 곳: 언제나 '그 사람의 기기 안'에서 만든다.
 *    편지는 받는 사람만 읽을 수 있으니(선생님도 못 읽음) 서버나 선생님이 대신 만들 수 없다.
 *    → 학생이 자기 화면에서 [🎁 선물 PDF]를 누르면, 자기가 받은/보낸 편지만 들어간 PDF가 만들어진다.
 *
 *  쪽 구성 (A4 세로)
 *    1. 표지: "○○의 크리스마스 선물" + 우리 반 광장 트리 그림(모두 공통)
 *    2. 우리 반 오너먼트 모음 (모두 공통, 한 쪽에 20개씩)
 *    3. 우리 반 카드 모음 (모두 공통)
 *    4. 주고받은 편지 — 대화(편지 → 답장 → 편지 → 답장)마다 묶어, 상대는 왼쪽 · 나는 오른쪽 말풍선 편지지. 🎓 선생님은 금색
 *
 *  만드는 법: 쪽마다 HTML을 화면 밖에 그려 html2canvas로 사진을 찍고 jsPDF로 묶는다.
 *    (jsPDF에 한글 글꼴을 넣으면 파일이 커지고 iPad에서 느려서, 쪽을 그림으로 찍는 방식이 가장 안정적)
 *    표지는 3D 광장을 화면 밖에서 그려 찍은 사진(안 되면 캔버스 2D 그림).
 */
'use strict';

(function () {
  var LIBS = [
    'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
  ];
  var PW = 794, PH = 1123;   // A4 @96dpi (px)
  var FONT = "'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[data-src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.setAttribute('data-src', src);
      s.onload = res; s.onerror = function () { rej(new Error('LIB')); };
      document.head.appendChild(s);
    });
  }
  function loadImg(src) {
    return new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; });
  }
  function e(s) { return esc(s == null ? '' : String(s)); }
  function br(s) { return e(s).replace(/\n/g, '<br>'); }
  function dateStr(t) { if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function byAt(obj) { return Object.keys(obj || {}).sort(function (a, b) { return (obj[a].at || 0) - (obj[b].at || 0); }); }
  function chunk(arr, n) { var out = []; for (var i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; }

  /* ── 📸 표지 사진: 3D 광장을 화면 밖에서 한 번 그려 찍는다 (TV와 같은 장면). 안 되면 2D 그림으로 ── */
  function shot3D(items, roster, deliv) {
    var vq = (document.querySelector('script[src*="giftpdf.js"]') || {}).src || '';
    vq = (vq.split('?')[1] || '');
    var url = new URL('js/plaza3d.js' + (vq ? '?' + vq : ''), location.href).href;
    return import(url).then(function (m) {
      if (!m.webglOK()) throw new Error('NO_WEBGL');
      var box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:-20000px;top:0;width:1600px;height:900px;pointer-events:none';
      document.body.appendChild(box);
      var vis = {}; Object.keys(items || {}).forEach(function (id) { if (!items[id].hid) vis[id] = items[id]; });
      var P = m.createPlaza(box, { names: false, autoSway: false, maxDpr: 1 });
      try { P.setVillages(roster || {}, null, deliv || {}); P.setItems(vis, { animate: false }); } catch (err) { console.warn(err); }
      // 학생 그림(텍스처)이 다 불러와질 때까지 조금 기다렸다가 찍는다
      return new Promise(function (res) { setTimeout(res, 1800); }).then(function () {
        var img = P.snapshot(0.9);
        P.dispose(); box.remove();
        if (!img || img.length < 5000) throw new Error('EMPTY');
        return img;
      }, function (err) { P.dispose(); box.remove(); throw err; });
    });
  }

  /* ── 📦 수업사례 자료 묶음 (교사 화면): 3D 광장 사진 여러 각도 + 마을 지도 + 작품 그림 + 갤러리 한 장.
   *    이름은 모두 번호(3번)로 바꾸고, 편지는 넣지 않는다(받는 사람만 읽는 것이므로). ── */
  window.buildCaseZip = function (items, roster, deliv, onStep) {
    var step = function (t) { if (onStep) onStep(t); };
    var nm = function (no) { return no === '00' ? '선생님' : Number(no) + '번'; };
    var vis = {}; Object.keys(items || {}).forEach(function (id) { var it = items[id]; if (!it.hid) { vis[id] = Object.assign({}, it, { n: nm(it.no) }); } });
    var anon = {}; Object.keys(roster || {}).forEach(function (no) { anon[no] = { n: nm(no) }; });
    var zip, shots;
    return Promise.all([loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js')]).then(function () {
      zip = new window.JSZip(); shots = zip.folder('3d');
      var vq = ((document.querySelector('script[src*="giftpdf.js"]') || {}).src || '').split('?')[1] || '';
      step('3D 광장 사진 찍는 중…');
      return import(new URL('js/plaza3d.js' + (vq ? '?' + vq : ''), location.href).href).then(function (m) {
        if (!m.webglOK()) return;
        var box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:-20000px;top:0;width:1920px;height:1080px;pointer-events:none';
        document.body.appendChild(box);
        var P = m.createPlaza(box, { names: false, autoSway: false, maxDpr: 1 });
        P.setVillages(anon, null, deliv || {}); P.setItems(vis, { animate: false });
        var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
        var shot = function (name, a, v) { P.jump(a, v); return wait(400).then(function () { shots.file(name, P.snapshot(0.92).split(',')[1], { base64: true }); }); };
        return wait(2500).then(function () { return shot('1_front.jpg', 0); })
          .then(function () { return shot('2_right.jpg', Math.PI / 2); })
          .then(function () { return shot('3_back.jpg', Math.PI); })
          .then(function () { return shot('4_left.jpg', -Math.PI / 2); })
          .then(function () { return shot('5_village_map.jpg', 0, 'map'); })
          .then(function () { P.dispose(); box.remove(); }, function (e) { P.dispose(); box.remove(); throw e; });
      }).catch(function (e) { console.warn('3D 사진 건너뜀', e); });
    }).then(function () {
      step('2D 트리 그림·작품 모으는 중…');
      return drawBoard(vis).then(function (b) { zip.file('board_2d.jpg', b.split(',')[1], { base64: true }); });
    }).then(function () {
      // 작품 원본 그림 (번호_종류_순서.png) + 카드·스티커 목록
      var ids = byAt(vis), cnt = {}, lines = ['종류,번호,내용'];
      ids.forEach(function (id) {
        var it = vis[id], k = it.no + '_' + it.t; cnt[k] = (cnt[k] || 0) + 1;
        if (it.img) zip.folder('works').file(it.t + '_' + it.no + '_' + cnt[k] + '.png', it.img.split(',')[1], { base64: true });
        if (it.t === 'card') lines.push('카드,' + it.n + ',"' + String(it.txt || '').replace(/"/g, '""') + '"');
        if (it.t === 'stk') lines.push('스티커,' + it.n + ',' + (it.e || ''));
      });
      zip.file('cards_stickers.csv', '﻿' + lines.join('\n'));
      // 오너먼트·선물 갤러리 한 장씩 (번호만 표시)
      return Promise.all(['orn', 'gift'].map(function (t) {
        var list = ids.filter(function (id) { return vis[id].t === t && vis[id].img; });
        if (!list.length) return null;
        var C = 6, S = 220, R = Math.ceil(list.length / C), cv = document.createElement('canvas');
        cv.width = C * S; cv.height = R * (S + 36) + 20; var x = cv.getContext('2d');
        x.fillStyle = '#FBF7EE'; x.fillRect(0, 0, cv.width, cv.height);
        return Promise.all(list.map(function (id) { return loadImg(vis[id].img); })).then(function (ims) {
          ims.forEach(function (im, i) {
            var cx = (i % C) * S, cy = Math.floor(i / C) * (S + 36) + 10;
            if (im) { var r = Math.min((S - 30) / im.width, (S - 30) / im.height); x.drawImage(im, cx + (S - im.width * r) / 2, cy + (S - im.height * r) / 2, im.width * r, im.height * r); }
            x.fillStyle = '#17402F'; x.font = '700 22px ' + FONT; x.textAlign = 'center'; x.fillText(vis[list[i]].n, cx + S / 2, cy + S + 22);
          });
          zip.file('gallery_' + (t === 'orn' ? 'ornaments' : 'gifts') + '.png', cv.toDataURL('image/png').split(',')[1], { base64: true });
        });
      }));
    }).then(function () {
      zip.file('README.txt', '수업사례용 자료 묶음\n- 이름은 모두 번호로 바꿨습니다(선생님은 선생님).\n- 편지는 받는 사람만 읽을 수 있어 넣지 않았습니다.\n- 3d/: 교실 TV와 같은 3D 광장 사진 4방향 + 마을 지도\n- works/: 아이들이 올린 그림 원본 (종류_번호_순서.png)\n- gallery_*.png: 작품을 한 장에 모은 그림\n- cards_stickers.csv: 카드 내용과 스티커\n');
      step('파일로 묶는 중…');
      return zip.generateAsync({ type: 'blob' });
    });
  };

  /* ── 📥 그림 한꺼번에 받기 (교사 화면 작품 관리, 2026-12-14): 아이들이 올린 그림 원본을 ZIP 하나로.
   *    우리 반 선생님이 쓰는 것이라 이름을 그대로 넣는다(수업사례 묶음은 번호로 가림). 숨긴 작품은 뺀다.
   *    kinds = ['orn'] 이면 오너먼트만(폴더 없이), 여럿이면 종류별 폴더. 파일 = 번호_이름_순서.png (순서 = 올린 차례) ── */
  window.buildWorksZip = function (items, roster, kinds) {
    var safe = function (t) { return String(t || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 20) || '이름없음'; };
    return loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js').then(function () {
      var zip = new window.JSZip(), n = 0, cnt = {}, one = kinds.length === 1;
      byAt(items).forEach(function (id) {
        var it = items[id]; if (!it || it.hid || !it.img || kinds.indexOf(it.t) < 0) return;
        var name = it.no === '00' ? '선생님' : ((roster || {})[it.no] || {}).n || it.n, k = it.t + it.no; cnt[k] = (cnt[k] || 0) + 1;
        var m = String(it.img).match(/^data:image\/(\w+);base64,(.*)$/); if (!m) return;
        var ext = m[1] === 'jpeg' ? 'jpg' : m[1];
        (one ? zip : zip.folder(KINDS[it.t].name)).file(it.no + '_' + safe(name) + '_' + cnt[k] + '.' + ext, m[2], { base64: true });
        n++;
      });
      if (!n) return null;
      return zip.generateAsync({ type: 'blob' }).then(function (blob) { return { blob: blob, n: n }; });
    });
  };

  /* ── 광장 트리 그림 (캔버스로 직접): 하늘·눈밭·트리 + 오너먼트·선물·스티커·카드(자동 자리) ── */
  function drawBoard(items) {
    var W = 1600, H = 900, sx = W / BOARD.W;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d1f3c'); g.addColorStop(0.55, '#1b3d63'); g.addColorStop(1, '#2b5a80');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // 별
    x.fillStyle = 'rgba(255,255,255,.75)';
    for (var i = 0; i < 140; i++) { var px = (i * 197) % W, py = (i * 113) % (H * 0.7); x.beginPath(); x.arc(px, py, (i % 3) * 0.6 + 0.8, 0, 7); x.fill(); }
    // 눈밭
    x.fillStyle = '#eef5fb'; x.beginPath(); x.ellipse(W / 2, H * 1.04, W * 0.62, H * 0.2, 0, 0, Math.PI * 2); x.fill();
    var vis = {}; Object.keys(items || {}).forEach(function (id) { if (!items[id].hid) vis[id] = items[id]; });
    var slots = { orn: ornSlots2D(vis), gift: giftSlots2D(vis), stk: stkSlots2D(vis), card: cardSlots(vis) };
    var order = Object.keys(vis).sort(function (a, b) { return (Z[vis[a].t] - Z[vis[b].t]) || ((vis[a].at || 0) - (vis[b].at || 0)); });
    return loadImg('img/tree.png').then(function (tree) {
      if (tree) x.drawImage(tree, TREE.left * sx, TREE.top * sx, TREE.w * sx, TREE.h * sx);
      return Promise.all(order.map(function (id) { var it = vis[id]; return it.img ? loadImg(it.img) : Promise.resolve(null); }));
    }).then(function (imgs) {
      order.forEach(function (id, k) {
        var it = vis[id], p = (slots[it.t] || {})[id] || { x: it.x, y: it.y };
        var w = W * (KINDS[it.t].w * (it.s || 1)) / 100, cx = p.x * W, cy = p.y * H;
        if ((it.t === 'orn' || it.t === 'gift') && imgs[k]) {
          var im = imgs[k], h = w * im.height / im.width;
          x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 6; x.shadowOffsetY = 3;
          x.drawImage(im, cx - w / 2, cy - h / 2, w, h); x.restore();
        } else if (it.t === 'stk') {
          x.font = Math.round(w * 0.8) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(it.e || '⭐', cx, cy);
        } else if (it.t === 'card') {
          var ch = w * 0.72;
          x.save(); x.translate(cx, cy); x.rotate(-0.03);
          x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 8; x.fillStyle = it.c || CARD_COLORS[0]; x.fillRect(-w / 2, -ch / 2, w, ch); x.shadowBlur = 0;
          x.fillStyle = '#333'; x.font = '700 ' + Math.round(w * 0.085) + 'px ' + FONT; x.textAlign = 'left'; x.textBaseline = 'top';
          wrapText(x, it.txt || '', -w / 2 + w * 0.07, -ch / 2 + w * 0.07, w * 0.86, w * 0.11, 4);
          x.fillStyle = '#b3261e'; x.textAlign = 'right'; x.font = '800 ' + Math.round(w * 0.075) + 'px ' + FONT; x.fillText(it.n || '', w / 2 - w * 0.06, ch / 2 - w * 0.13);
          x.restore();
        }
      });
      return c.toDataURL('image/jpeg', 0.9);
    });
  }
  function wrapText(x, txt, left, top, maxW, lh, maxLines) {
    var line = '', lines = [];
    Array.from(txt.replace(/\n/g, ' ')).forEach(function (ch) {
      if (x.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch;
    });
    if (line) lines.push(line);
    lines.slice(0, maxLines).forEach(function (l, i) { x.fillText(i === maxLines - 1 && lines.length > maxLines ? l.slice(0, -1) + '…' : l, left, top + i * lh); });
  }

  /* ── 쪽 틀 ── */
  function page(inner, bg) {
    return '<div class="gp" style="width:' + PW + 'px;height:' + PH + 'px;position:relative;overflow:hidden;box-sizing:border-box;padding:56px 60px;background:' + (bg || '#fffdf7') + ';font-family:' + FONT + ';color:#2b2b2b">' +
      '<div style="position:absolute;inset:18px;border:3px solid #c8102e;border-radius:18px;pointer-events:none"></div>' +
      '<div style="position:absolute;inset:26px;border:2px dashed #1f7a4d;border-radius:14px;pointer-events:none"></div>' +
      inner + '</div>';
  }
  function head(ico, title, sub) {
    return '<div style="text-align:center;margin:8px 0 22px"><div style="font-size:40px">' + ico + '</div>' +
      '<h2 style="margin:4px 0 0;font-size:30px;color:#1f5c3d;font-weight:900">' + e(title) + '</h2>' +
      (sub ? '<p style="margin:6px 0 0;font-size:15px;color:#7a6a55">' + e(sub) + '</p>' : '') + '</div>';
  }
  /** 편지지 한 장 */
  function letterBox(L, opt) {
    var gold = opt.gold, h = opt.h;
    var paper = gold ? '#fff3cf' : '#fffefa';
    var line = gold ? '#e9cf88' : '#d7e6f3';
    return '<div style="position:relative;height:' + h + 'px;box-sizing:border-box;margin-bottom:22px;border-radius:14px;padding:26px 34px 22px 64px;' +
      'background-color:' + paper + ';background-image:linear-gradient(' + paper + ' 33px, ' + line + ' 34px);background-size:100% 34px;background-position:0 12px;' +
      'box-shadow:0 3px 10px rgba(0,0,0,.12);border:2px solid ' + (gold ? '#d4a017' : '#e3c9c9') + '">' +
      '<div style="position:absolute;left:44px;top:0;bottom:0;border-left:2px solid ' + (gold ? '#e0a96d' : '#f1a7a7') + '"></div>' +
      '<div style="position:absolute;right:16px;top:10px;font-size:26px">' + (gold ? '🎓' : opt.ico || '🎄') + '</div>' +
      (opt.label ? '<div style="font-size:13px;font-weight:800;color:' + (gold ? '#9a6b00' : '#b3261e') + ';margin-bottom:2px">' + e(opt.label) + '</div>' : '') +
      '<div style="font-size:19px;font-weight:800;line-height:34px;color:#1f5c3d">To. ' + e(opt.to) + '</div>' +
      '<div style="font-size:' + (opt.fs || 18) + 'px;line-height:34px;white-space:normal;word-break:keep-all;overflow-wrap:anywhere;max-height:' + (h - 140) + 'px;overflow:hidden">' + br(L.txt) + '</div>' +
      '<div style="position:absolute;right:34px;bottom:18px;text-align:right"><div style="font-size:19px;font-weight:800;color:#b3261e">From. ' + e(opt.from) + '</div>' +
      '<div style="font-size:12px;color:#8a7a66">' + e(dateStr(L.at)) + '</div></div></div>';
  }

  /**
   * o = { cls:'5학년 1반', who:'김민지', items, inbox:{id:{from,fn,txt,at}}, sent:{id:{to,tn,txt,at}},
   *       teacher: true면 선생님용(받은 편지 = 학생들이 선생님께 쓴 편지, 보낸 편지 = 선생님 답장),
   *       onStep(n, total) }
   */
  window.buildGiftPDF = function (o) {
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-12000px;top:0;width:' + PW + 'px;z-index:-1';
    document.body.appendChild(host);
    var pages = [];
    var items = o.items || {};
    var orns = byAt(items).filter(function (id) { return items[id].t === 'orn' && !items[id].hid && items[id].img; });
    var cards = byAt(items).filter(function (id) { return items[id].t === 'card' && !items[id].hid; });
    var inbox = o.inbox || {}, sent = o.sent || {};
    var inIds = byAt(inbox), sentIds = byAt(sent);
    var year = new Date().getFullYear();

    return Promise.all(LIBS.map(loadScript)).then(function () { return document.fonts && document.fonts.ready; }).then(function () { return shot3D(items, o.roster, o.deliv).catch(function (err) { console.warn('3D 표지 대신 2D', err); return drawBoard(items); }); }).then(function (boardImg) {
      // 1. 표지
      pages.push(page(
        '<div style="text-align:center;margin-top:30px"><div style="font-size:58px">🎄🎁⛄</div>' +
        '<h1 style="margin:14px 0 6px;font-size:44px;font-weight:900;color:#c8102e;letter-spacing:-1px">' + e(o.who) + '의<br>크리스마스 선물</h1>' +
        '<p style="font-size:20px;color:#1f5c3d;font-weight:700;margin:0">' + e(o.cls) + ' · ' + year + '년 12월</p></div>' +
        '<div style="margin:34px auto 0;width:674px;border-radius:16px;overflow:hidden;box-shadow:0 6px 18px rgba(0,0,0,.25)"><img src="' + boardImg + '" style="display:block;width:674px;height:379px"></div>' +
        '<p style="text-align:center;font-size:17px;margin:18px 0 0;color:#5a4a3a">우리 반이 함께 꾸민 광장 트리예요.</p>' +
        '<div style="display:flex;justify-content:center;gap:14px;margin-top:30px;font-size:16px;color:#3a3a3a">' +
        '<div style="background:#fff;border-radius:12px;padding:12px 18px;box-shadow:0 2px 6px rgba(0,0,0,.1)">🎄 오너먼트 <b>' + orns.length + '</b></div>' +
        '<div style="background:#fff;border-radius:12px;padding:12px 18px;box-shadow:0 2px 6px rgba(0,0,0,.1)">💌 카드 <b>' + cards.length + '</b></div>' +
        '<div style="background:#fff;border-radius:12px;padding:12px 18px;box-shadow:0 2px 6px rgba(0,0,0,.1)">✉️ 주고받은 편지 <b>' + (inIds.length + sentIds.length) + '</b></div>' + '</div>',
        'linear-gradient(#fff8ec,#ffeef0)'));

      // 2. 오너먼트 모음 (20개씩)
      chunk(orns, 20).forEach(function (ids, pi) {
        pages.push(page(head('🎄', '우리 반 오너먼트' + (pi ? ' (' + (pi + 1) + ')' : ''), '모두가 키노트로 그린 오너먼트예요') +
          '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px 12px">' + ids.map(function (id) {
            var it = items[id];
            return '<div style="text-align:center"><div style="height:130px;display:flex;align-items:center;justify-content:center;background:#f3f8f4;border-radius:14px">' +
              '<img src="' + e(it.img) + '" style="max-width:118px;max-height:118px"></div>' +
              '<div style="font-size:15px;font-weight:800;margin-top:5px;color:#1f5c3d">' + e(it.n) + '</div></div>';
          }).join('') + '</div>'));
      });

      // 3. 카드 모음 (8장씩)
      chunk(cards, 8).forEach(function (ids, pi) {
        pages.push(page(head('💌', '우리 반 카드' + (pi ? ' (' + (pi + 1) + ')' : ''), '우리 반 모두에게 전한 마음') +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">' + ids.map(function (id, i) {
            var it = items[id];
            return '<div style="background:' + e(it.c || CARD_COLORS[0]) + ';border-radius:12px;padding:18px 20px;min-height:170px;box-sizing:border-box;box-shadow:0 3px 8px rgba(0,0,0,.15);transform:rotate(' + (i % 2 ? 1 : -1) + 'deg);position:relative">' +
              '<div style="font-size:18px;line-height:1.6;word-break:keep-all;overflow-wrap:anywhere">' + br(it.txt) + '</div>' +
              '<div style="position:absolute;right:18px;bottom:12px;font-weight:800;color:#b3261e;font-size:16px">From. ' + e(it.n) + '</div></div>';
          }).join('') + '</div>'));
      });

      // 4. 주고받은 편지 — 대화(편지 → 답장 → 편지 → 답장)마다 묶어서, 상대는 왼쪽 · 나는 오른쪽 말풍선 편지지
      var threads = buildThreads(inbox, sent);
      // ✂️ 쪽 나누기: 글 길이로 '짐작'하면 긴 편지가 쪽 아래로 넘쳐 잘린다 → 실제로 그려서 높이를 '재고' 나눈다.
      //    한 장에 다 안 들어가는 긴 편지는 문장 단위로 나눠 다음 쪽에 '(이어서)'로 잇는다.
      var meas = document.createElement('div');
      meas.style.cssText = 'position:absolute;left:0;top:0;display:flow-root;width:' + (PW - 120) + 'px;font-family:' + FONT;
      host.appendChild(meas);
      function hOf(html) { meas.innerHTML = html; return Math.ceil(meas.getBoundingClientRect().height); }
      var AREA = PH - 112 - 24;            // 쪽 안쪽 높이(위아래 여백·테두리 빼고, 조금 넉넉히)
      var cur = '', used = 0, pageNo = 0;
      function headHTML() { return head('💌', '주고받은 편지' + (pageNo > 1 ? ' (' + pageNo + ')' : ''), pageNo > 1 ? '' : (o.teacher ? '학생들과 선생님이 나눈 마음' : '친구들·선생님과 나눈 마음')); }
      function flush() { if (!cur) return; pages.push(page(cur)); cur = ''; used = 0; }
      function open() { pageNo++; cur = headHTML(); used = hOf(cur); }
      function add(html, keepWithNext) {
        var h = hOf(html) + (keepWithNext || 0);
        if (cur && used + h > AREA) flush();
        if (!cur) open();
        cur += html; used += h - (keepWithNext || 0);
      }
      function bubble(m, txt, cont) {
        var mine = m.mine, tch = (!mine && m.no === '00') || (o.teacher && mine);
        var paper = tch ? '#fff3cf' : mine ? '#eef7ff' : '#fffefa', line = tch ? '#e9cf88' : mine ? '#d5e6f5' : '#e6dcc4', bd = tch ? '#d4a017' : mine ? '#9cc3e6' : '#e3c9c9';
        var fromName = mine ? (o.teacher ? '선생님' : o.who) : m.name, toName = mine ? m.name : o.who;
        return '<div style="display:flex;justify-content:' + (mine ? 'flex-end' : 'flex-start') + ';padding-bottom:14px"><div style="width:76%;box-sizing:border-box;position:relative;border-radius:16px;' + (mine ? 'border-top-right-radius:4px;' : 'border-top-left-radius:4px;') +
          'padding:12px 20px 32px;background-color:' + paper + ';background-image:linear-gradient(' + paper + ' 29px, ' + line + ' 30px);background-size:100% 30px;background-position:0 40px;border:2px solid ' + bd + ';box-shadow:0 2px 6px rgba(0,0,0,.1)">' +
          '<div style="font-size:14px;font-weight:800;color:' + (tch ? '#9a6b00' : '#1f5c3d') + '">To. ' + e(toName) + (m.rid ? ' <span style="color:#8a7a66;font-weight:600">↩ 답장</span>' : '') + (cont ? ' <span style="color:#8a7a66;font-weight:600">(이어서)</span>' : '') + (tch ? ' <span style="float:right">🎓</span>' : '') + '</div>' +
          '<div style="font-size:17px;line-height:30px;word-break:keep-all;overflow-wrap:anywhere">' + br(txt) + '</div>' +
          '<div style="position:absolute;right:18px;bottom:8px;font-size:14px;font-weight:800;color:#b3261e">From. ' + e(fromName) + ' <span style="color:#8a7a66;font-weight:500;font-size:12px">' + e(dateStr(m.at)) + '</span></div></div></div>';
      }
      /** 너무 긴 편지는 한 쪽에 들어가는 만큼씩 잘라(문장·띄어쓰기 기준) 여러 조각으로 */
      function pieces(m) {
        var room = AREA - hOf(head('💌', '주고받은 편지 (2)', '')) - 8;
        if (hOf(bubble(m, m.txt)) <= room) return [m.txt];
        var out = [], rest = m.txt;
        while (rest.length) {
          var lo = 1, hi = rest.length, best = 1;
          while (lo <= hi) { var mid = (lo + hi) >> 1; if (hOf(bubble(m, rest.slice(0, mid), out.length > 0)) <= room) { best = mid; lo = mid + 1; } else hi = mid - 1; }
          var cut = best;
          if (cut < rest.length) { var sp = Math.max(rest.lastIndexOf('. ', cut), rest.lastIndexOf('\n', cut), rest.lastIndexOf(' ', cut)); if (sp > cut * 0.6) cut = sp + 1; }
          out.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim();
        }
        return out;
      }
      threads.forEach(function (t) {
        var who = t.other === '00' ? '🎓 선생님' : t.name;
        var title = '<div style="padding:6px 0 10px"><div style="padding:6px 14px;background:#f1f7f3;border-radius:10px;font-size:16px;font-weight:800;color:#1f5c3d">💬 ' + e(o.teacher ? t.name : who) + (o.teacher ? '의 편지와 선생님 답장' : '와(과) 주고받은 편지') + '</div></div>';
        // 대화 제목이 쪽 맨 아래에 혼자 남지 않게: 제목 + 첫 편지 높이를 같이 본다
        // 받은 편지 + 바로 이어진 답장은 한 덩어리(세트) → 같은 쪽에 함께. 세트가 한 쪽보다 길 때만 나눈다
        var units = [], i = 0;
        while (i < t.msgs.length) {
          var u = [t.msgs[i]];
          if (i + 1 < t.msgs.length && t.msgs[i + 1].mine !== t.msgs[i].mine) u.push(t.msgs[i + 1]);
          units.push(u); i += u.length;
        }
        units.forEach(function (u, ui) {
          var parts = [];
          u.forEach(function (m) { pieces(m).forEach(function (txt, k) { parts.push(bubble(m, txt, k > 0)); }); });
          var whole = parts.join('');
          var block = (ui === 0 ? title : '') + whole;   // 대화 제목은 첫 세트와 함께
          if (hOf(block) <= AREA - hOf(headHTML())) add(block);
          else { if (ui === 0) add(title, hOf(parts[0])); parts.forEach(function (h) { add(h); }); }
        });
        if (cur) { cur += '<div style="height:10px"></div>'; used += 10; }
      });
      flush();
      meas.remove();

      // 6. 마지막 쪽
      pages.push(page('<div style="text-align:center;margin-top:300px"><div style="font-size:70px">🎅🎄✨</div>' +
        '<h2 style="font-size:34px;color:#c8102e;font-weight:900;margin:18px 0 8px">메리 크리스마스!</h2>' +
        '<p style="font-size:19px;line-height:1.7;color:#3a3a3a">' + e(o.cls) + '에서 함께한 ' + year + '년,<br>고맙고 즐거웠어요. 새해에도 반짝반짝 빛나길! 🌟</p></div>',
        'linear-gradient(#fff8ec,#eaf5ee)'));

      host.innerHTML = pages.join('');
      return document.fonts && document.fonts.ready ? document.fonts.ready : null;
    }).then(function () {
      var els = host.querySelectorAll('.gp');
      var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
      var i = 0;
      function next() {
        if (i >= els.length) return pdf;
        if (o.onStep) o.onStep(i + 1, els.length);
        // iPad 메모리가 모자라 중간에 멈추지 않게: 배율 1.6, 한 쪽 찍고 캔버스를 바로 비운다
        return window.html2canvas(els[i], { scale: 1.6, backgroundColor: '#ffffff', logging: false, useCORS: true, windowWidth: PW }).then(function (cv) {
          if (i) pdf.addPage();
          pdf.addImage(cv.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
          cv.width = cv.height = 0;
          i++; return next();
        });
      }
      return next();
    }).then(function (pdf) {
      host.remove();
      return pdf;
    }, function (err) { host.remove(); throw err; });
  };

  /** PDF를 저장(내려받기). iPad Safari는 새 창에 열리고 [공유 → 파일에 저장]으로 보관 */
  window.saveGiftPDF = function (pdf, name) {
    try { pdf.save(name); } catch (err) { window.open(pdf.output('bloburl'), '_blank'); }
  };
})();
