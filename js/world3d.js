/**
 * 🏡 학생 3D 화면 — 내 집 안 + 1인칭으로 걷는 크리스마스 마을 (three.js)
 *
 *  - 처음엔 '내 집 안'에서 시작: 거실에 크리스마스트리, 받은 편지는 트리에 봉투로 걸리고(눌러서 읽기 = 주인만),
 *    친구가 보낸 선물은 트리 아래에. 벽난로·창밖 눈·러그로 아늑하게.
 *  - [🚪 밖으로] → 내 집 문 앞에서 1인칭으로 마을을 걷는다 (왼쪽 아래 조이스틱 / 키보드 WASD·방향키, 화면을 끌면 둘러보기)
 *    광장 큰 트리 앞에 가면 [🎨 작품 올리기], 친구 집 문 앞에 가면 [🏡 ○○네 집 들어가기]
 *  - 친구 집 안: 봉투는 봉인(주인만 열 수 있음), 선물은 구경 가능, [✉️ 편지 쓰기]·[🎁 선물 보내기]
 *  - 작품을 올리면 showOnTree()로 광장 트리 앞에 서서, 내 작품이 하늘에서 떨어져 걸리는 걸 본다
 *
 *  바깥 세상은 plaza3d.js의 buildOutdoor()를 그대로 써서 교실 TV와 똑같다.
 *  화면 버튼·창(편지 읽기, 올리기 등)은 student.js가 맡고, 이 파일은 cb(콜백)로 알려 주기만 한다.
 */
import * as THREE from 'three';
import { buildOutdoor, makeRenderer, makeStar, makeBulbs, makeCanvasTex, roundRect, makeSnow, ROOF, FONT, HOUSE_S, TREE_R } from './plaza3d.js?v=20261212d';

const EYE = 1.6, SPEED = 7, WORLD_R = 46;

export function createWorld(host, cb) {
  const me = cb.me;
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 400);
  const outdoor = new THREE.Scene();
  const R = makeRenderer(host, outdoor, camera, { bloom: cb.bloom !== false, maxDpr: 1.5 });
  const world = buildOutdoor(outdoor, { me, names: true, fog: 0.016 });

  /* ── 화면 위 버튼들 (HUD) ── */
  const hud = document.createElement('div'); hud.className = 'w3hud';
  hud.innerHTML =
    '<div class="w3top"><b id="w3where"></b><span class="w3mail hidden" id="w3mail"></span></div>' +
    '<div class="w3btns">' +
    '<button class="w3b gold" data-a="compose">🎨 작품 올리기</button>' +
    '<button class="w3b" data-a="write">✉️ 편지</button>' +
    '<button class="w3b" data-a="home">🏠 집으로</button>' +
    (cb.onPdf ? '<button class="w3b" data-a="pdf">📕 선물 PDF</button>' : '') +
    '<button class="w3b ghost" data-a="2d">📋 2D 화면</button></div>' +
    '<button class="w3prompt hidden" id="w3prompt"></button>' +
    '<button class="w3exit" id="w3exit">🚪 밖으로 나가기</button>' +
    '<div class="w3joy hidden" id="w3joy"><div class="w3knob" id="w3knob"></div></div>' +
    '<p class="w3hint" id="w3hint"></p>';
  host.appendChild(hud);
  const $h = (id) => hud.querySelector('#' + id);
  hud.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const a = b.dataset.a;
    if (a === 'compose') cb.onCompose();
    else if (a === 'write') cb.onWrite(mode === 'inside' && insideNo !== me ? insideNo : '');
    else if (a === 'home') enterHouse(me);
    else if (a === '2d') cb.on2D();
    else if (a === 'pdf' && cb.onPdf) cb.onPdf();
  }));
  $h('w3exit').addEventListener('click', (e) => { e.stopPropagation(); goOutside(insideNo); });
  $h('w3prompt').addEventListener('click', (e) => { e.stopPropagation(); if (prompt && prompt.act) prompt.act(); });

  /* ── 상태 ── */
  let mode = 'inside', insideNo = me, interior = null;
  let yaw = 0, pitch = 0;
  const pos = new THREE.Vector3();
  const keys = {}, joy = { x: 0, y: 0, id: null };
  let prompt = null;

  /* ── 집 안 ── */
  function enterHouse(no) {
    const st = cb.getState();
    if (!st.roster[no]) return;
    if (interior) interior.dispose();
    interior = buildInterior(no, no === me, st);
    mode = 'inside'; insideNo = no;
    yaw = 0; pitch = -0.05; pos.set(0, EYE, 3.4);
    $h('w3where').textContent = no === me ? '🏡 내 집' : '🏡 ' + st.roster[no].n + '네 집에 놀러 왔어요';
    $h('w3exit').classList.remove('hidden'); $h('w3joy').classList.add('hidden');
    setPrompt(no === me ? null : { text: '🎁 ' + st.roster[no].n + '에게 선물 보내기', act: () => cb.onSendGift(no) });
    hint(no === me ? '📮 우편함을 누르면 받은 편지가 펼쳐져요. 화면을 끌면 둘러볼 수 있어요.' : '🔒 우편함 편지는 ' + st.roster[no].n + '만 열 수 있어요. 선물은 눌러서 구경해요.');
  }
  function goOutside(fromNo) {
    const h = world.houses[fromNo] || world.houses[me];
    mode = 'outside';
    if (interior) { interior.dispose(); interior = null; }
    if (h) { pos.copy(h.out); pos.y = EYE; yaw = Math.atan2(h.out.x, h.out.z); } else { pos.set(0, EYE, 20); yaw = 0; }   // 광장(원점)을 바라보게
    pitch = 0.08;
    $h('w3where').textContent = '❄️ 크리스마스 마을';
    $h('w3exit').classList.add('hidden'); $h('w3joy').classList.remove('hidden');
    hint('왼쪽 아래 동그라미를 밀어서 걸어요(PC는 W·A·S·D, ←→로 돌기, Shift 달리기). 화면을 끌면 둘러볼 수 있어요. 가운데 큰 트리가 광장이에요!');
  }
  /** 광장 트리 앞에 서서 바라보기 (작품을 올린 직후) */
  function showOnTree(face) {
    if (interior) { interior.dispose(); interior = null; }
    // face: 오너먼트를 건 쪽(0 앞·1 오른쪽·2 뒤·3 왼쪽) — 그쪽에 서서 트리를 본다
    // face가 작품 id면 그 작품이 (자동으로) 걸린 쪽으로, 숫자면 그 방향으로
    let a = (Number(face) || 0) * Math.PI / 2;
    const rec = typeof face === 'string' && world.items.map.get(face);
    if (rec) { const h = rec.obj.userData.home; a = Math.atan2(h.x, h.z); }
    mode = 'outside'; pos.set(Math.sin(a) * 17, EYE, Math.cos(a) * 17); yaw = a; pitch = 0.3;   // 트리 쪽(원점)을 보고, 살짝 위로
    $h('w3where').textContent = '🎄 광장';
    $h('w3exit').classList.add('hidden'); $h('w3joy').classList.remove('hidden');
    hint('✨ 내 작품이 광장 트리에 걸렸어요!');
  }

  function setPrompt(p) {
    prompt = p;
    const el = $h('w3prompt');
    if (!p) { el.classList.add('hidden'); return; }
    el.textContent = p.text; el.classList.remove('hidden');
  }
  let hintT = 0;
  function hint(t) { const el = $h('w3hint'); el.textContent = t; el.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => el.classList.remove('show'), 6000); }

  /* ── 조작: 끌어서 둘러보기 / 누르기 / 조이스틱 / 키보드 ── */
  const el = R.renderer.domElement;
  let drag = null;
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch, moved: false, id: e.pointerId }; });
  el.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    yaw = drag.yaw - dx * 0.005;
    pitch = Math.max(-0.6, Math.min(0.75, drag.pitch - dy * 0.004));
    if (mode === 'inside') yaw = Math.max(-1.4, Math.min(1.4, yaw));
  });
  el.addEventListener('pointerup', (e) => { if (drag && !drag.moved) tap(e); drag = null; });
  el.addEventListener('pointercancel', () => { drag = null; });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function tap(e) {
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (mode === 'inside' && interior) {
      const hit = ray.intersectObjects(interior.pickables, false)[0];
      if (!hit) return;
      const u = hit.object.userData;
      // 📮 우편함을 누르면 편지 봉투가 촤라락 펼쳐진다 → 봉투를 누르면 편지 읽기(주인만). 손님은 봉인 안내
      if (u.mailbox) { const it = interior; it.openMail(host, (e) => { if (it.owner) cb.onReadLetter(e.id); else cb.onSealed(it.name); }); }
      if (u.gift) cb.onShowGift(insideNo, u.gift);
      return;
    }
    // 내 작품을 누르면 고치기/빼기, 친구 카드를 누르면 읽기
    const hit = ray.intersectObjects(world.items.sprites((it) => it.t === 'card' || it.no === me))[0];
    if (!hit) return;
    const u = hit.object.userData;
    if (u.it.no === me && cb.onEdit) cb.onEdit(u.id);
    else cb.onCard(u.it);
  }

  const joyEl = $h('w3joy'), knob = $h('w3knob');
  joyEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); moveJoy(e); });
  joyEl.addEventListener('pointermove', (e) => { if (joy.id === e.pointerId) moveJoy(e); });
  const endJoy = () => { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  joyEl.addEventListener('pointerup', endJoy); joyEl.addEventListener('pointercancel', endJoy);
  function moveJoy(e) {
    const r = joyEl.getBoundingClientRect(), R0 = r.width / 2;
    let x = (e.clientX - r.left - R0) / R0, y = (e.clientY - r.top - R0) / R0;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    joy.x = x; joy.y = y; knob.style.transform = 'translate(' + (x * R0 * 0.55) + 'px,' + (y * R0 * 0.55) + 'px)';
  }
  // ⌨️ PC 키보드: e.code(자판 위치)로 읽는다 — 한글 입력 상태면 e.key가 'ㅈ·ㅁ·ㄴ·ㅇ'이 되어 W·A·S·D가 안 먹던 문제
  //    W/↑ 앞, S/↓ 뒤, A·D 옆걸음, ←/→·Q/E 몸 돌리기. 편지·글 쓰는 칸에 입력 중이면 무시
  const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); };
  const KEYMAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', KeyQ: 'tl', ArrowRight: 'tr', KeyE: 'tr', ShiftLeft: 'run', ShiftRight: 'run' };
  const kd = (e) => { if (typing(e) || !KEYMAP[e.code]) return; keys[KEYMAP[e.code]] = true; if (e.code.indexOf('Arrow') === 0) e.preventDefault(); };
  const ku = (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; };
  const kclear = () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', kclear);

  /* ── 걷기 + 부딪힘 ── */
  function walk(dt) {
    let f = -joy.y, s = joy.x;
    if (keys.f) f += 1; if (keys.b) f -= 1;
    if (keys.l) s -= 1; if (keys.r) s += 1;
    if (keys.tl) yaw += dt * 1.9; if (keys.tr) yaw -= dt * 1.9;   // 몸 돌리기
    const l = Math.hypot(f, s); if (l < 0.05) return;
    if (l > 1) { f /= l; s /= l; }
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);         // 바라보는 방향
    const sp = SPEED * (keys.run ? 1.7 : 1);
    const nx = pos.x + (fx * f + -fz * s) * sp * dt, nz = pos.z + (fz * f + fx * s) * sp * dt;
    const p = new THREE.Vector2(nx, nz);
    // 큰 트리
    if (p.length() < TREE_R + 0.9) p.setLength(TREE_R + 0.9);
    // 집 (네모난 집을 동그라미로 어림)
    Object.keys(world.houses).forEach((no) => {
      const c = world.houses[no].group.position, d = new THREE.Vector2(p.x - c.x, p.y - c.z), rr = 2.7;
      if (d.length() < rr) { d.setLength(rr); p.set(c.x + d.x, c.z + d.y); }
    });
    if (p.length() > WORLD_R) p.setLength(WORLD_R);
    pos.x = p.x; pos.z = p.y;
  }
  /** 가까운 문·트리 → 알림 버튼 */
  function nearby() {
    let best = null, bd = 4.2;
    Object.keys(world.houses).forEach((no) => {
      const h = world.houses[no], d = Math.hypot(pos.x - h.door.x, pos.z - h.door.z);
      if (d < bd) { bd = d; best = no; }
    });
    if (best) {
      const nm = best === me ? '🏠 우리 집 들어가기' : '🏡 ' + world.houses[best].name + '네 집 들어가기';
      if (!prompt || prompt.key !== 'h' + best) setPrompt({ key: 'h' + best, text: nm, act: () => enterHouse(best) });
      return;
    }
    const dt = Math.hypot(pos.x, pos.z);
    if (dt < 16) { if (!prompt || prompt.key !== 'tree') setPrompt({ key: 'tree', text: '🎨 광장 트리에 작품 올리기', act: () => cb.onCompose() }); return; }
    if (prompt) setPrompt(null);
  }

  /* ── 매 프레임 ── */
  let alive = true, last = performance.now();
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'outside') { walk(dt); nearby(); world.tick(now, dt); }
    else if (interior) interior.tick(now, dt);
    camera.position.copy(pos);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    R.render(mode === 'inside' && interior ? interior.scene : null);
    requestAnimationFrame(frame);
  }

  /* ── 상태 반영 ── */
  function refresh() {
    const st = cb.getState();
    world.setVillages(st.roster, st.mailbox, st.deliv);
    world.items.set(st.items, { animate: refresh._done });
    refresh._done = true;
    const unread = Object.keys(st.inbox || {}).filter((id) => !st.inbox[id].read).length;
    const m = $h('w3mail'); m.textContent = unread ? '💌 새 편지 ' + unread + '통 — 우리 집 우편함을 확인해요!' : ''; m.classList.toggle('hidden', !unread);
    if (mode === 'inside' && interior) interior.update(st);
  }

  refresh();
  enterHouse(me);
  requestAnimationFrame(frame);

  return {
    refresh, showOnTree, enterHouse,
    debugPos() { return [Math.round(pos.x * 10) / 10, Math.round(pos.z * 10) / 10]; },
    /** 시험용: 첫 봉투가 화면 어디(0~1)에 있는지 */
    envPoint() { if (!interior) return null; const m = interior.pickables.find((o) => o.userData.mailbox && o.isMesh); if (!m) return null; const v = new THREE.Vector3(); m.getWorldPosition(v); v.project(camera); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }; },
    dispose() { alive = false; window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', kclear); if (interior) interior.dispose(); R.dispose(); hud.remove(); }
  };
}

/* ═══════════════════ 집 안 (거실 + 트리) ═══════════════════ */
/** 집 안 장면. TV 둘러보기(tree.html)도 owner=false로 같은 거실을 쓴다 → 손님 화면엔 편지 내용이 없음 */
export function buildInterior(no, owner, st) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a1d14);
  const roof = ROOF[Number(no) % ROOF.length];
  const W = 10, D = 10, Hh = 4.2;

  scene.add(new THREE.HemisphereLight(0xffe7c4, 0x4a3020, 1.0));
  const ceil = new THREE.PointLight(0xffd9a0, 22, 16, 1.6); ceil.position.set(0, 3.8, 1); scene.add(ceil);
  const fire = new THREE.PointLight(0xff8a3c, 16, 9, 1.8); fire.position.set(4.1, 0.8, 0.5); scene.add(fire);

  // 바닥·벽·천장
  const wood = makeCanvasTex(512, 512, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#9c6b43' : '#a8754b'; x.fillRect(0, i * 64, 512, 64); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, i * 64, 512, 3); } });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(2, 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.8 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3e2c7, roughness: 0.95 });
  [[0, Hh / 2, -D / 2, 0], [-W / 2, Hh / 2, 0, Math.PI / 2], [W / 2, Hh / 2, 0, -Math.PI / 2], [0, Hh / 2, D / 2, Math.PI]].forEach(([x, y, z, r]) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), wallMat); w.position.set(x, y, z); w.rotation.y = r; scene.add(w);
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0xfff4e4 })); ceiling.rotation.x = Math.PI / 2; ceiling.position.y = Hh; scene.add(ceiling);
  // 벽 아래 띠(집 지붕 색)
  const band = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, 0.06), new THREE.MeshStandardMaterial({ color: roof })); band.position.set(0, 0.25, -D / 2 + 0.03); scene.add(band);

  // 창문 (밤하늘 + 눈)
  const winTex = makeCanvasTex(256, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#0b1b3a'); g.addColorStop(1, '#35648c'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, Math.random() * 2.5 + 0.5, 0, 7); x.fill(); } x.fillStyle = '#eef4fa'; x.fillRect(0, 210, 256, 46); });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.4), new THREE.MeshBasicMaterial({ map: winTex })); win.position.set(-2.8, 2.2, -D / 2 + 0.02); scene.add(win);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  [[0, 0.72, 1.95, 0.1], [0, -0.72, 1.95, 0.1], [0.95, 0, 0.1, 1.5], [-0.95, 0, 0.1, 1.5], [0, 0, 0.06, 1.4], [0, 0, 1.8, 0.06]].forEach(([x, y, w, h]) => { const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), frameMat); f.position.set(-2.8 + x, 2.2 + y, -D / 2 + 0.05); scene.add(f); });

  // 벽난로 (오른쪽 벽)
  const brick = new THREE.MeshStandardMaterial({ color: 0x9a4a3a, roughness: 1 });
  const fp = new THREE.Group(); fp.position.set(W / 2 - 0.45, 0, 0.5); fp.rotation.y = -Math.PI / 2; scene.add(fp);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 0.9), brick); body.position.y = 0.9; fp.add(body);
  const hole = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.2), new THREE.MeshBasicMaterial({ color: 0x120804 })); hole.position.set(0, 0.6, 0.4); fp.add(hole);
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.15, 1.05), new THREE.MeshStandardMaterial({ color: 0x6b4423 })); mantel.position.y = 1.85; fp.add(mantel);
  const flames = [];
  [[-0.25, 0.32, 0xff6a1a], [0.1, 0.4, 0xffa52a], [0.3, 0.28, 0xffd24a]].forEach(([x, h, c]) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, h, 6), new THREE.MeshBasicMaterial({ color: c })); f.position.set(x, 0.3 + h / 2, 0.45); fp.add(f); flames.push(f); });
  // 양말 3개
  [-0.8, 0, 0.8].forEach((x, i) => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.08), new THREE.MeshStandardMaterial({ color: [0xc8102e, 0x1f6b4a, 0xffffff][i] })); s.position.set(x, 1.6, 0.56); fp.add(s); });

  // 러그
  const rug = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), new THREE.MeshStandardMaterial({ color: 0xb8323f, roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.01, -0.6); scene.add(rug);
  const rug2 = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.1, 40), new THREE.MeshStandardMaterial({ color: 0xf2c14e })); rug2.rotation.x = -Math.PI / 2; rug2.position.set(0, 0.015, -0.6); scene.add(rug2);

  // 이름 액자
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.8), new THREE.MeshBasicMaterial({ map: makeCanvasTex(512, 170, (x) => {
    roundRect(x, 6, 6, 500, 158, 28); x.fillStyle = '#fffaf0'; x.fill(); x.lineWidth = 10; x.strokeStyle = '#' + roof.toString(16).padStart(6, '0'); x.stroke();
    x.fillStyle = '#17402f'; x.font = '900 64px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏡 ' + st.roster[no].n + '네 집', 256, 88);
  }), color: 0xd0d0d0 }));   // 흰 액자가 빛 번짐에 하얗게 날아가지 않게 살짝 어둡게
  sign.position.set(2.4, 3.1, -D / 2 + 0.03); scene.add(sign);

  // 거실 트리
  const T = new THREE.Group(); T.position.set(0, 0, -2.2); scene.add(T);
  const TH = 3.5, TB = 0.35, TR = 1.35;
  const tr = (h) => Math.max(0, Math.min(1, (TH - h) / (TH - TB))) * TR;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.5, 12), new THREE.MeshStandardMaterial({ color: roof })); pot.position.y = 0.25; T.add(pot);
  [[0, 0.45, 1], [0.3, 0.75, 0.72], [0.55, 1, 0.45]].forEach(([lo, hi, rr], i) => {
    const h = (hi - lo + 0.12) * (TH - TB);
    const c = new THREE.Mesh(new THREE.ConeGeometry(TR * rr, h, 10), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x2f8f5b : 0x237a4c, flatShading: true, roughness: 0.8 }));
    c.position.y = TB + lo * (TH - TB) + h / 2; c.rotation.y = i * 0.5; T.add(c);
  });
  const st2 = makeStar(0.28); st2.position.y = TH + 0.15; T.add(st2);
  const bulbs = makeBulbs(T, (t) => { const h = TB + 0.2 + t * (TH - TB - 0.5); return [h, tr(h) + 0.05]; }, 70, 4, 0.045);

  const pickables = [];

  /* 📮 우편함 (트리 왼쪽 앞): 편지는 트리에 걸지 않고 여기에 모인다 → 트리의 오너먼트가 가려지지 않음
   *    누르면 openMail()이 봉투를 화면에 촤라락 펼친다. 새 편지가 있으면 깃발이 올라가고 위에 '새 편지 N' */
  const MB = new THREE.Group(); MB.position.set(-1.6, 0, -0.3); MB.rotation.y = 0.45; MB.scale.setScalar(0.85); scene.add(MB);   // 들어오자마자 보이는 자리, 입구(카메라) 쪽을 봄
  const mbRed = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.55, metalness: 0.15 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.05, 10), new THREE.MeshStandardMaterial({ color: 0x5b3a22 })); post.position.y = 0.52; MB.add(post);
  const boxB = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.8), mbRed); boxB.position.y = 1.2; MB.add(boxB);
  const boxT = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.8, 18), mbRed); boxT.rotation.x = Math.PI / 2; boxT.position.y = 1.39; MB.add(boxT);   // 둥근 지붕(아래 반은 상자 속에 숨음)
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.06), new THREE.MeshBasicMaterial({ color: 0x2a0508 })); slot.position.set(0, 1.36, 0.401); MB.add(slot);
  const flagG = new THREE.Group(); flagG.position.set(0.33, 1.15, -0.15); MB.add(flagG);
  const flagStick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.03), new THREE.MeshStandardMaterial({ color: 0xf2c14e })); flagStick.position.y = 0.25; flagG.add(flagStick);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: 0xf2c14e, emissive: 0x6a4a00 })); flag.position.set(0, 0.42, -0.1); flagG.add(flag);
  const badgeMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, color: 0xe0e0e0 });
  const badge = new THREE.Sprite(badgeMat); badge.scale.set(1.1, 0.34, 1); badge.position.set(0, 2.05, 0); MB.add(badge);
  [post, boxB, boxT, slot, flag, flagStick, badge].forEach((m) => { m.userData.mailbox = true; });
  let mailList = [], mailNew = 0, mailUI = null;
  function drawBadge(text, hot) {
    if (badgeMat.map) badgeMat.map.dispose();
    badgeMat.map = makeCanvasTex(360, 110, (x) => {
      roundRect(x, 6, 6, 348, 98, 49); x.fillStyle = hot ? '#e53935' : 'rgba(255,255,255,.95)'; x.fill();
      x.fillStyle = hot ? '#fff' : '#17402f'; x.font = '900 46px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 180, 58);
    });
    badgeMat.needsUpdate = true;
  }
  // 내 오너먼트 자리: 봉투 줄 사이사이(앞쪽 겉면)
  const ORN = [];
  [[2.07, [-0.75, 0.75]], [1.62, [-1.0, -0.33, 0.33, 1.0]], [1.17, [-1.15, -0.4, 0.4, 1.15]], [2.07, [0]], [0.72, [-0.8, 0, 0.8]]].forEach(([h, angs]) => angs.forEach((a) => ORN.push([h, a])));
  // 앞쪽 14자리가 차면 옆·뒤쪽 겉면에 이어서 건다 → 광장 트리에 건 오너먼트가 하나도 빠지지 않고 집에도 걸림
  [[2.5, 5], [2.07, 6], [1.62, 7], [1.17, 8], [0.72, 9]].forEach(([h, n]) => { for (let k = 0; k < n; k++) ORN.push([h, Math.PI / 2 + 0.5 + k * (Math.PI - 1) / Math.max(1, n - 1) + (k % 2 ? Math.PI : 0)]); });
  let giftObjs = [], ornObjs = [], ornIds = [];
  const loader = new THREE.TextureLoader();

  function update(s) {
    giftObjs.forEach((g) => scene.remove(g)); ornObjs.forEach((o) => T.remove(o));
    pickables.length = 0; giftObjs = []; ornObjs = []; ornIds = [];
    [post, boxB, boxT, slot, flag, flagStick, badge].forEach((m) => pickables.push(m));
    // 🎄 이 집 주인이 그린 오너먼트: 광장 트리에도, 자기 집 거실 트리에도 걸린다
    const items = s.items || {};
    Object.keys(items).filter((id) => { const it = items[id]; return it && it.t === 'orn' && it.no === no && !it.hid && it.img; })
      .sort((a, b) => (items[a].at || 0) - (items[b].at || 0)).slice(0, ORN.length).forEach((id, i) => {
        ornIds.push(id);
        const [h, a] = ORN[i], r = tr(h) + 0.12;
        const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.05, color: 0xd0d0d0 });
        const OS = 0.5, sp = new THREE.Sprite(mat); sp.scale.set(OS, OS, 1);
        loader.load(items[id].img, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; mat.map = tex; mat.needsUpdate = true; const asp = tex.image.width / tex.image.height; if (asp > 1) sp.scale.set(OS, OS / asp, 1); else sp.scale.set(OS * asp, OS, 1); });
        sp.position.set(Math.sin(a) * r, h, Math.cos(a) * r);
        T.add(sp); ornObjs.push(sp);
      });
    // 📮 우편함 목록: 주인은 내 편지함(보낸 사람 이름 있음, 내용은 누를 때 편지 창에서), 손님은 봉투 표시만(이름·내용 없음)
    if (owner) mailList = Object.keys(s.inbox || {}).map((id) => ({ id, at: s.inbox[id].at || 0, name: s.inbox[id].fn || '', tch: s.inbox[id].from === '00', isNew: !s.inbox[id].read }));
    else { const mb = (s.mailbox || {})[no] || {}; mailList = Object.keys(mb).map((id) => ({ id, at: mb[id].at || 0 })); }
    mailList.sort((p, q) => q.at - p.at);   // 새 편지가 앞에
    mailNew = mailList.filter((m) => m.isNew).length;
    drawBadge(owner ? (mailNew ? '💌 새 편지 ' + mailNew : '📮 편지 ' + mailList.length) : '📮 편지 ' + mailList.length + ' 🔒', owner && mailNew > 0);
    flagG.rotation.z = (owner ? mailNew : mailList.length) ? 0 : -Math.PI / 2;   // 깃발: 새 편지가 있으면 올라감
    if (mailUI) mailUI.render(false);
    // 선물: 트리 아래 바닥
    const dv = (s.deliv || {})[no] || {};
    Object.keys(dv).sort((a, b) => (dv[a].at || 0) - (dv[b].at || 0)).slice(0, 12).forEach((id, i) => {
      const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.05, color: 0xd0d0d0 });
      const sp = new THREE.Sprite(mat); sp.center.set(0.5, 0); sp.scale.set(0.9, 0.9, 1);
      loader.load(dv[id].img, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; mat.map = tex; mat.needsUpdate = true; const asp = tex.image.width / tex.image.height; if (asp > 1) sp.scale.set(0.9, 0.9 / asp, 1); else sp.scale.set(0.9 * asp, 0.9, 1); });
      const a = -1.2 + (i % 6) * 0.48, r = 1.7 + Math.floor(i / 6) * 0.7;
      sp.position.set(Math.sin(a) * r, 0.02, -2.2 + Math.cos(a) * r);
      sp.userData = { gift: id };
      scene.add(sp); giftObjs.push(sp); pickables.push(sp);
    });
  }
  update(st);

  return {
    scene, pickables, owner, name: st.roster[no].n, update,
    /** 시험용: 거실 트리에 걸린 오너먼트 수·id (광장 트리와 같은지 확인) */
    ornCount: () => ornObjs.length, ornIds: () => ornIds.slice(),
    tick(now) {
      flames.forEach((f, i) => { f.scale.y = 0.8 + 0.35 * Math.sin(now / 90 + i * 2); });
      fire.intensity = 14 + 4 * Math.sin(now / 70) + 2 * Math.sin(now / 33);
      bulbs.forEach((g, i) => { g.material.emissiveIntensity = 1 + 1.3 * (0.5 + 0.5 * Math.sin(now / 380 + i * 1.6)); });
      st2.rotation.y += 0.01;
      badge.position.y = 2.05 + Math.sin(now / 600) * 0.04;
      if (owner && mailNew) { const k = 1 + 0.08 * (0.5 + 0.5 * Math.sin(now / 250)); badge.scale.set(1.1 * k, 0.34 * k, 1); flag.rotation.x = Math.sin(now / 160) * 0.25; }
    },
    /** 📮 우편함 열기: host 위에 봉투를 촤라락 펼친다. onPick(봉투) — 주인이면 편지 읽기, 손님이면 봉인 안내 */
    openMail(host, onPick) {
      if (mailUI) mailUI.close();
      mailUI = mailOverlay(host, () => ({ list: mailList, owner, name: st.roster[no].n }), onPick, () => { mailUI = null; });
    },
    mailOpen: () => !!mailUI,
    dispose() { if (mailUI) mailUI.close(); scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  };
}

/* ═══════════════════ 📮 우편함 펼치기 (화면 위 HTML) ═══════════════════
 *  봉투마다 '보낸 사람 이름'만 보인다(누르기 전엔 내용 X). 눌러야 편지 창이 열린다.
 *  손님(친구 집·교실 TV)은 이름도 없이 🔒 봉투만 — mailbox에는 원래 보낸 사람·내용이 없다.
 *  학생 화면(student.css)과 TV(tree.css)가 함께 쓰도록 스타일은 여기서 한 번만 넣는다.
 */
function mailCSS() {
  if (document.getElementById('mbxcss')) return;
  const st = document.createElement('style'); st.id = 'mbxcss';
  st.textContent = `
.mbx{position:absolute;inset:0;z-index:60;background:rgba(8,18,36,.55);display:flex;align-items:center;justify-content:center;padding:16px;animation:mbxIn .25s ease both;font-family:inherit}
@keyframes mbxIn{from{opacity:0}to{opacity:1}}
.mbx-card{width:min(760px,100%);max-height:88%;display:flex;flex-direction:column;background:linear-gradient(180deg,#fff9ee,#fff3dc);border-radius:22px;box-shadow:0 20px 60px rgba(0,0,0,.45);overflow:hidden}
.mbx-h{display:flex;align-items:center;gap:10px;padding:14px 16px 10px;border-bottom:1px dashed #e6d3ad}
.mbx-h b{font-size:20px;color:#8c1c2b;flex:1}
.mbx-h small{color:#8a7a5a;font-weight:700}
.mbx-x{width:40px;height:40px;border-radius:50%;border:0;background:#f0e4cc;font-size:20px;cursor:pointer}
.mbx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:14px;padding:16px;overflow:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch}
.mbx-env{position:relative;border:0;background:transparent;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px;font-family:inherit;
  animation:mbxFly .55s cubic-bezier(.2,1.35,.4,1) both;animation-delay:calc(var(--i) * 55ms)}
.mbx.still .mbx-env{animation:none}
@keyframes mbxFly{0%{opacity:0;transform:translate(-40vw,30vh) rotate(-40deg) scale(.2)}70%{opacity:1}100%{opacity:1;transform:none}}
.mbx-env:active{transform:scale(.95)}
.mbx-ico{position:relative;width:96px;height:66px;background:#fffdf6;border:2px solid #d9cbb0;border-radius:8px;box-shadow:0 4px 10px rgba(0,0,0,.15);overflow:hidden}
.mbx-ico::before{content:"";position:absolute;left:-2px;right:-2px;top:-2px;height:44px;background:#f4ead6;clip-path:polygon(0 0,100% 0,50% 100%);border-bottom:2px solid #d9cbb0}
.mbx-ico::after{content:"♥";position:absolute;left:50%;top:28px;transform:translate(-50%,-50%);width:26px;height:26px;border-radius:50%;background:#c8102e;color:#fff;font-size:14px;line-height:26px;text-align:center}
.mbx-env.tch .mbx-ico{background:#fff6d6;border-color:#d4a017}.mbx-env.tch .mbx-ico::before{background:#ffe9a8}.mbx-env.tch .mbx-ico::after{background:#d4a017;content:"★"}
.mbx-env.lock .mbx-ico::after{content:"🔒";background:#9aa3ae;font-size:13px}
.mbx-env.read .mbx-ico{filter:saturate(.55) brightness(.97)}
.mbx-env b{font-size:15px;color:#3a2a1a;max-width:118px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mbx-env i{position:absolute;top:-4px;right:6px;background:#e53935;color:#fff;font-style:normal;font-weight:900;font-size:11px;padding:2px 7px;border-radius:99px;box-shadow:0 2px 6px rgba(0,0,0,.25);animation:mbxPulse 1.2s ease-in-out infinite}
@keyframes mbxPulse{50%{transform:scale(1.15)}}
.mbx-empty{grid-column:1/-1;text-align:center;color:#8a7a5a;font-size:17px;padding:30px 0}
.mbx-foot{margin:0;padding:8px 16px 14px;color:#8a7a5a;font-size:13px;text-align:center}
@media (max-width:600px){.mbx{padding:8px}.mbx-grid{grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px;padding:12px}.mbx-ico{width:78px;height:54px}.mbx-ico::before{height:36px}.mbx-ico::after{top:24px}.mbx-env b{font-size:13px;max-width:92px}.mbx-h b{font-size:17px}}
`;
  document.head.appendChild(st);
}
function mailOverlay(host, get, onPick, onClose) {
  mailCSS();
  const el = document.createElement('div'); el.className = 'mbx';
  const esc2 = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 우편함 창 안에서 생긴 누르기·끌기가 3D 화면(둘러보기)으로 새지 않게
  ['pointerdown', 'pointermove', 'pointerup', 'wheel'].forEach((t) => el.addEventListener(t, (e) => e.stopPropagation()));
  function render(anim) {
    const g = get(), L = g.list;
    el.classList.toggle('still', !anim);
    el.innerHTML = '<div class="mbx-card"><div class="mbx-h"><b>📮 ' + esc2(g.name) + '네 우편함</b><small>' + L.length + '통</small><button class="mbx-x" aria-label="닫기">✕</button></div>' +
      '<div class="mbx-grid">' + (L.length ? L.map((m, i) => g.owner
        ? '<button class="mbx-env' + (m.tch ? ' tch' : '') + (m.isNew ? '' : ' read') + '" data-id="' + esc2(m.id) + '" style="--i:' + i + '"><span class="mbx-ico"></span><b>From. ' + (m.tch ? '🎓 ' : '') + esc2(m.name) + '</b>' + (m.isNew ? '<i>NEW</i>' : '') + '</button>'
        : '<button class="mbx-env lock" data-id="' + esc2(m.id) + '" style="--i:' + i + '"><span class="mbx-ico"></span><b>🔒 비밀 편지</b></button>'
      ).join('') : '<p class="mbx-empty">📭 아직 받은 편지가 없어요</p>') + '</div>' +
      '<p class="mbx-foot">' + (g.owner ? '봉투를 누르면 편지를 읽을 수 있어요 · 선생님도 못 읽어요' : '🔒 편지는 ' + esc2(g.name) + '만 열 수 있어요. 누가 보냈는지도 비밀이에요.') + '</p></div>';
    el.querySelector('.mbx-x').onclick = (e) => { e.stopPropagation(); close(); };
    el.querySelectorAll('.mbx-env').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const m = get().list.find((x) => x.id === b.dataset.id); if (m) onPick(m); }; });
  }
  function close() { el.remove(); onClose(); }
  el.addEventListener('click', (e) => { if (e.target === el) close(); });   // 바깥(어두운 곳)을 누르면 닫기
  render(true);
  host.appendChild(el);
  return { render, close };
}
