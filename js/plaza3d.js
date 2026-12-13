/**
 * 🎄 3D 크리스마스 마을 — 공통 부품 (three.js 0.160)
 *
 *  이 파일은 '바깥 세상'을 만드는 부품과, 교실 TV용 보기(createPlaza)를 함께 담는다.
 *  학생 1인칭 화면(js/world3d.js)도 같은 부품(buildOutdoor)을 써서 TV와 똑같은 마을을 걷는다.
 *
 *  바깥 세상: 별 하늘 · 눈 내림 · 눈밭 · 둥근 돌 광장 · 가운데 로우폴리 큰 트리(돌아가는 별·반짝이 전구)
 *             · 둘레에 학생 집(앞쪽 ±45°는 광장 입구로 비움) · 학생 작품(Sprite)
 *  작품 좌표는 2D 판(x,y 0~1)에 저장돼 있다 → placeFor()가 3D 자리로 바꾼다 (자리 고르기는 언제나 2D에서)
 *    - 오너먼트: 2D 트리 그림 안의 (가로, 높이) → 원뿔 겉면의 (각도, 높이)  · 선물: 트리 앞 눈밭 부채꼴
 *    - 카드: 트리 양옆 공중  · 스티커: 하늘에 둥실
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const TREE_H = 11.5, TREE_BASE = 1.3, TREE_R = 4.8;   // 큰 트리 높이·밑동 높이·아래 반지름
export const VILLAGE_R = 24, HOUSE_S = 1.7;                   // 집이 놓이는 원 반지름 · 집 크기 배율(사람 눈높이 1.6에 맞춤)
export const ROOF = [0xc8102e, 0x1f6b4a, 0x2e6fb7, 0x8c1c2b, 0xe3a72f, 0x7b4fa3, 0xd9622b, 0x2a8c8c];
export const FONT = '"Apple SD Gothic Neo","Pretendard","Malgun Gothic",sans-serif';

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
}
export function coneR(h) { const t = (TREE_H - h) / (TREE_H - TREE_BASE); return Math.max(0, Math.min(1, t)) * TREE_R; }

/* ═══════════════════ 바깥 세상 만들기 ═══════════════════ */
export function buildOutdoor(scene, opt = {}) {
  scene.fog = new THREE.FogExp2(0x0d2140, opt.fog || 0.012);

  /* 하늘 + 별 */
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x07122a) }, bot: { value: new THREE.Color(0x35648c) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying float h; void main(){ gl_FragColor = vec4(mix(bot, top, clamp(h*1.6+0.15,0.0,1.0)),1.0); }'
  })));
  {
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const t = Math.random() * Math.PI * 2, p = Math.random() * 0.45 + 0.08; pos.set([Math.cos(t) * Math.cos(p) * 180, Math.sin(p) * 180, Math.sin(t) * Math.cos(p) * 180], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, fog: false, transparent: true, opacity: 0.85 })));
  }

  /* 빛 */
  scene.add(new THREE.HemisphereLight(0xb8d4ff, 0x2a3a4a, 0.9));
  const moon = new THREE.DirectionalLight(0xdfe9ff, 1.4);
  moon.position.set(-18, 30, 14); moon.castShadow = opt.shadows !== false;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 100 });
  moon.shadow.bias = -0.0005;
  scene.add(moon);
  const warm = new THREE.PointLight(0xffc870, 30, 26, 1.6); warm.position.set(0, 4, 6); scene.add(warm);

  /* 땅: 눈밭 + 둥근 돌 광장 */
  const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 64), new THREE.MeshStandardMaterial({ color: 0xeef4fa, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9.5, 48), new THREE.MeshStandardMaterial({ color: 0xc9cfd8, roughness: 0.95 }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.02; plaza.receiveShadow = true; scene.add(plaza);
  const ring = new THREE.Mesh(new THREE.RingGeometry(9.3, 10.1, 48), new THREE.MeshStandardMaterial({ color: 0x9aa3ae, roughness: 0.9 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; scene.add(ring);
  {
    const m = new THREE.MeshStandardMaterial({ color: 0xf6f9fc, roughness: 1 });
    for (let i = 0; i < 26; i++) {
      const s = 1 + Math.random() * 2.5, a = Math.random() * Math.PI * 2, r = 32 + Math.random() * 30;   // 마을 바깥쪽에만 (걷는 길을 막지 않게)
      const hill = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), m);
      hill.scale.y = 0.35; hill.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); hill.receiveShadow = true; scene.add(hill);
    }
  }

  /* 큰 트리 */
  const tree = new THREE.Group(); scene.add(tree);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, TREE_BASE + 0.4, 10), new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }));
  trunk.position.y = (TREE_BASE + 0.4) / 2; trunk.castShadow = true; tree.add(trunk);
  [[0.00, 0.40, 1.00], [0.22, 0.62, 0.80], [0.42, 0.82, 0.60], [0.62, 1.00, 0.38]].forEach(([lo, hi, rr], i) => {
    const h = (hi - lo + 0.12) * (TREE_H - TREE_BASE);
    const c = new THREE.Mesh(new THREE.ConeGeometry(TREE_R * rr, h, 11, 1), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x2f8f5b : 0x237a4c, roughness: 0.75, flatShading: true }));
    c.position.y = TREE_BASE + lo * (TREE_H - TREE_BASE) + h / 2; c.rotation.y = i * 0.4; c.castShadow = true; c.receiveShadow = true;
    tree.add(c);
  });
  // ⭐ 꼭대기 별: 맨 위 원뿔의 끝(TREE_H 보다 높다 — 원뿔을 위아래로 12%씩 겹쳐 쌓아서)에 얹는다.
  //    예전엔 TREE_H 기준이라 원뿔 끝이 별을 뚫고 나와 별이 파묻혀 보였다(2026-12-13). 끝이 별 아래 홈(중심에서 0.42)에 살짝 꽂히게.
  const TIP = TREE_BASE + 1.12 * (TREE_H - TREE_BASE);
  const star = makeStar(1.0); star.position.y = TIP + 0.5; tree.add(star);
  const starLight = new THREE.PointLight(0xffd27a, 18, 14, 1.8); starLight.position.y = TIP + 0.5; tree.add(starLight);
  const bulbs = makeBulbs(tree, (t) => { const h = TREE_BASE + 0.4 + t * (TREE_H - TREE_BASE - 1.2); return [h, coneR(h) + 0.12]; }, 150, 4.5, 0.11);

  /* 눈 */
  const snow = makeSnow(scene, 1600, 90, 40);

  /* 마을 집 */
  const village = new THREE.Group(); scene.add(village);
  const houses = {};        // no → { group, door, out, ang, bounce, name }
  function setVillages(roster, mailbox, deliv) {
    const nos = Object.keys(roster || {}).sort();
    const sig = nos.map((no) => no + roster[no].n + cnt(mailbox && mailbox[no]) + ':' + cnt(deliv && deliv[no])).join('|');
    if (sig === setVillages._sig) return; setVillages._sig = sig;
    Object.keys(houses).forEach((no) => { village.remove(houses[no].group); delete houses[no]; });
    nos.forEach((no, i) => { houses[no] = makeHouse(no, roster[no].n, (mailbox === null ? '' : '💌 ' + cnt(mailbox[no]) + '  ') + '🎁 ' + cnt(deliv && deliv[no]), i, nos.length, opt.me === no); village.add(houses[no].group); });
  }

  /* 학생 작품 */
  const items = makeItemLayer(scene, opt);

  const bursts = [];
  return {
    tree, houses, items, setVillages,
    bounceHouse(no) { if (houses[no]) houses[no].bounce = performance.now(); },
    tick(now, dt) {
      snow.tick(now, dt);
      bulbs.forEach((g, i) => { g.material.emissiveIntensity = 1.2 + 1.4 * (0.5 + 0.5 * Math.sin(now / 420 + i * 1.6)); });
      star.rotation.y += dt * 0.6;
      items.tick(now, dt, (p) => bursts.push(makeBurst(scene, p)));
      for (let i = bursts.length - 1; i >= 0; i--) if (!bursts[i].tick(dt)) bursts.splice(i, 1);
      Object.keys(houses).forEach((no) => {
        const h = houses[no]; if (!h.bounce) return;
        const t = (now - h.bounce) / 1400; if (t > 1) { h.group.position.y = 0; h.bounce = 0; return; }
        h.group.position.y = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 1.6;
      });
    }
  };
}

/* 집 하나 (사람 크기). 문은 광장 쪽을 본다 */
function makeHouse(no, name, info, i, n, isMe) {
  const g = new THREE.Group();
  const inner = new THREE.Group(); inner.scale.setScalar(HOUSE_S); g.add(inner);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 2.2), new THREE.MeshStandardMaterial({ color: 0xfff3e0, roughness: 0.9 }));
  wall.position.y = 0.95; wall.castShadow = wall.receiveShadow = true; inner.add(wall);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.4, 4, 1), new THREE.MeshStandardMaterial({ color: ROOF[Number(no) % ROOF.length], roughness: 0.8, flatShading: true }));
  roof.position.y = 2.6; roof.rotation.y = Math.PI / 4; roof.castShadow = true; inner.add(roof);
  const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.6, 4, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }));
  roofSnow.position.y = 3.05; roofSnow.rotation.y = Math.PI / 4; inner.add(roofSnow);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); chim.position.set(0.7, 2.8, -0.4); inner.add(chim);
  const winMat = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc44d, emissiveIntensity: 1.5 });
  [-0.7, 0.7].forEach((x) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), winMat); w.position.set(x, 1.15, 1.111); inner.add(w); });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.95), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); door.position.set(0, 0.48, 1.112); inner.add(door);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 6, 14), new THREE.MeshStandardMaterial({ color: 0x1f6b4a })); wreath.position.set(0, 0.75, 1.13); inner.add(wreath);
  const mini = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0x2f8f5b, flatShading: true }));
  mini.position.set(1.9, 0.8, 0.6); mini.castShadow = true; inner.add(mini);
  // 광장 앞쪽(카메라·입구 쪽) ±45°는 비워 둔다
  const gap = 0.8, ang = Math.PI / 2 + gap + (i + 0.5) * (2 * Math.PI - 2 * gap) / n;
  g.position.set(Math.cos(ang) * VILLAGE_R, 0, Math.sin(ang) * VILLAGE_R);
  g.lookAt(0, 0, 0);
  const label = makeLabel(name + (isMe ? ' (나)' : ''), info, ROOF[Number(no) % ROOF.length]);
  label.position.set(0, 3.9 * HOUSE_S, 0); g.add(label);
  const dir = new THREE.Vector3(-Math.cos(ang), 0, -Math.sin(ang));   // 집 → 광장 방향
  return { group: g, bounce: 0, ang, name, dir,
    door: g.position.clone().addScaledVector(dir, 1.15 * HOUSE_S),
    out: g.position.clone().addScaledVector(dir, 1.15 * HOUSE_S + 2.4) };
}

/* ═══════════════════ 학생 작품 층 ═══════════════════ */
export function placeFor(it) {
  // common.js의 TREE와 같은 숫자: 판 1920×1080, 트리 그림 800×1000이 판 높이의 92%·위 4%
  const BW = 1920, BH = 1080, th = BH * 0.92, tw = th * 0.8, tl = (BW - tw) / 2, tt = BH * 0.04;
  const ix = (it.x * BW - tl) / tw * 800, iy = (it.y * BH - tt) / th * 1000;
  if (it.t === 'orn') {
    const t = Math.max(0.05, Math.min(1, (iy - 180) / 720));
    const h = TREE_H - t * (TREE_H - TREE_BASE - 0.3);
    const f = Math.max(-1, Math.min(1, (ix - 400) / Math.max(30, t * 380)));
    // it.f = 트리 어느 쪽(0 앞·1 오른쪽·2 뒤·3 왼쪽). 예전 작품(f 없음)은 앞쪽을 넓게 쓴다
    const face = it.f == null ? 0 : (Number(it.f) || 0) % 4;
    const ang = face * Math.PI / 2 + f * (it.f == null ? 1.35 : 0.78), r = coneR(h) + 0.55;
    return new THREE.Vector3(Math.sin(ang) * r, h - 0.5, Math.cos(ang) * r);
  }
  if (it.t === 'gift') { const ang = (it.x - 0.5) * 2.4, r = 5.2 + (it.y - 0.82) * 8; return new THREE.Vector3(Math.sin(ang) * r, 0, Math.cos(ang) * r); }
  if (it.t === 'card') { const side = it.x < 0.5 ? -1 : 1, ang = side * (0.75 + Math.abs(it.x - 0.5) * 1.2), r = 8.2; return new THREE.Vector3(Math.sin(ang) * r, 2.2 + (1 - it.y) * 7, Math.cos(ang) * r); }
  const ang = (it.x - 0.5) * 2.6, r = 9 + (it.x * 7 % 2); return new THREE.Vector3(Math.sin(ang) * r, 5 + (1 - it.y) * 9, Math.cos(ang) * r);
}

/** 오너먼트 후보점: 원뿔 겉면을 약 0.42 간격으로 고르게 (높이마다 둘레 길이에 맞춰 개수) — 한 번만 만든다 */
let _ornCand3D = null;
const ORN_START = new THREE.Vector3(0, 6, 4);
/** 선물 후보점: 트리 둘레 바닥(반지름 5.6~7.8, 세 줄) */
let _giftCand3D = null;
const GIFT_START = new THREE.Vector3(0, 0, 6);
function giftCandidates3D() {
  if (_giftCand3D) return _giftCand3D;
  _giftCand3D = [];
  [5.6, 6.7, 7.8].forEach((r, row) => {
    const n = Math.round(Math.PI * 2 * r / 0.9);
    for (let k = 0; k < n; k++) { const a = (k + row * 0.5) / n * Math.PI * 2; _giftCand3D.push(new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r)); }
  });
  return _giftCand3D;
}
/** 스티커 후보점: 트리 둘레 하늘에 떠 있는 껍질(반지름 7.5~9, 높이 3.8~12.5) — 카드 정원(바닥)보다 위 */
let _stkCand3D = null;
const STK_START = new THREE.Vector3(-3, 10, 7);
function stkCandidates3D() {
  if (_stkCand3D) return _stkCand3D;
  _stkCand3D = [];
  let row = 0;
  for (let h = 3.8; h <= 12.5; h += 1.1, row++) {
    const r = 7.5 + (row % 3) * 0.75, n = Math.round(Math.PI * 2 * r / 1.3);
    for (let k = 0; k < n; k++) { const a = (k + (row % 2) * 0.5) / n * Math.PI * 2; _stkCand3D.push(new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r)); }
  }
  return _stkCand3D;
}
function ornCandidates3D() {
  if (_ornCand3D) return _ornCand3D;
  _ornCand3D = [];
  let row = 0;
  for (let h = TREE_BASE + 0.9; h <= TREE_H - 1.4; h += 0.42, row++) {
    const r = coneR(h + 0.5) + 0.55, n = Math.max(6, Math.round(Math.PI * 2 * r / 0.42));
    for (let k = 0; k < n; k++) { const a = (k + (row % 2) * 0.5) / n * Math.PI * 2; _ornCand3D.push(new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r)); }
  }
  return _ornCand3D;
}

function makeItemLayer(scene, opt) {
  const map = new Map();
  const loader = new THREE.TextureLoader();
  let showNames = opt.names !== false, showCards = opt.cards !== false;
  function make(id, it) {
    const grp = new THREE.Group(); grp.userData = { id, it };
    let sprite;
    if (it.t === 'orn' || it.t === 'gift') {
      // 흰 바탕이 많은 그림은 확대해 가까이 가면 빛 번짐에 하얗게 날아간다 → 색을 살짝 낮춰 둔다
      const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.05, color: 0xdcdcdc });
      sprite = new THREE.Sprite(mat);
      const size = it.t === 'orn' ? 1.35 : 1.7;
      sprite.scale.set(size, size, 1);
      if (it.t === 'gift') sprite.center.set(0.5, 0);
      loader.load(it.img, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace; mat.map = tex; mat.needsUpdate = true;
        const asp = tex.image.width / tex.image.height;
        if (asp > 1) sprite.scale.set(size, size / asp, 1); else sprite.scale.set(size * asp, size, 1);
      });
      if (it.t === 'orn') { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 4), new THREE.MeshBasicMaterial({ color: 0xf2c14e })); s.position.y = 0.95; grp.add(s); }
    } else if (it.t === 'card') {
      sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: cardTex(it), transparent: true, color: 0xe6e6e6 }));
      sprite.scale.set(2.7, 2.03, 1); sprite.center.set(0.5, 0);
      if (!showCards) grp.visible = false;   // TV는 카드를 화면 옆 카드 벽(HTML)으로 따로 보여 준다 (둘러보기 때는 3D로 보임)
    } else {
      sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(it.e || '⭐'), transparent: true, depthWrite: false }));
      sprite.scale.set(1.4, 1.4, 1);
    }
    sprite.userData = { id, it };
    grp.add(sprite);
    if (it.t === 'orn' || it.t === 'gift') {
      const tag = makeTag(it.n, opt.me && it.no === opt.me);
      tag.position.y = it.t === 'orn' ? -0.95 : -0.35; tag.visible = showNames; grp.add(tag); grp.userData.tag = tag;
    }
    grp.position.copy(placeFor(it));
    grp.userData.home = grp.position.clone(); grp.userData.sprite = sprite;
    scene.add(grp);
    return grp;
  }
  return {
    map,
    set(all, o = {}) {
      const keep = new Set(), added = [];
      Object.keys(all || {}).forEach((id) => {
        const it = all[id]; if (!it || it.hid || !it.t) return;
        keep.add(id);
        const sig = [it.x, it.y, it.s || 1, it.txt || '', it.c || '', it.e || '', (it.img || '').length, (it.img || '').slice(-24)].join('|');
        if (map.has(id)) {
          const old = map.get(id);
          if (old.sig === sig) return;
          // 학생이 고친 작품 → 새 모양으로 바꿔 그 자리에서 반짝 (떨어지는 효과 없이)
          scene.remove(old.obj);
          const obj2 = make(id, it);
          map.set(id, { obj: obj2, it, sig, born: 0, burst: false });
          return;
        }
        const obj = make(id, it);
        const rec = { obj, it, sig, born: o.animate ? performance.now() : 0, burst: !!o.animate };
        if (o.animate) obj.position.y += 14;
        map.set(id, rec); added.push(id);
      });
      for (const [id, rec] of map) if (!keep.has(id)) { scene.remove(rec.obj); map.delete(id); }
      // 🎄 오너먼트(원뿔 겉면) · 🎁 선물(트리 둘레 바닥) · ⭐ 스티커(트리 둘레 하늘)를 자동 배치:
      //    올린 순서대로, 이미 놓인 것과 '가장 먼' 후보점을 고른다 → 겹치지 않고 고르게 퍼진다
      const AUTO = {
        orn: { cand: ornCandidates3D(), start: ORN_START, fitBase: 30 },
        gift: { cand: giftCandidates3D(), start: GIFT_START, fitBase: 30 },
        stk: { cand: stkCandidates3D(), start: STK_START, fitBase: 40 }
      };
      Object.keys(AUTO).forEach((kind) => {
        const A = AUTO[kind], cand = A.cand, best = cand.map(() => Infinity);
        const list = [...map.entries()].filter(([, r]) => r.it.t === kind).sort((a, b) => (a[1].it.at || 0) - (b[1].it.at || 0) || (a[0] < b[0] ? -1 : 1));
        const fit = Math.max(0.72, Math.min(1, Math.sqrt(A.fitBase / Math.max(1, list.length))));   // 많으면 조금씩 작게
        list.forEach(([, r], n) => {
          let bi = 0, bv = -Infinity;
          for (let i = 0; i < cand.length; i++) {
            // 첫 개는 정면 쪽, 그다음부터는 가장 먼 곳 (비슷하면 앞쪽을 조금 더 좋아함)
            const v = n === 0 ? -cand[i].distanceToSquared(A.start) : best[i] + cand[i].z * 0.02;
            if (v > bv) { bv = v; bi = i; }
          }
          const c = cand[bi];
          if (n < cand.length) for (let j = 0; j < cand.length; j++) { const d = cand[j].distanceToSquared(c); if (d < best[j]) best[j] = d; }
          r.obj.userData.home.copy(c); if (!r.born) r.obj.position.copy(c);
          r.obj.userData.fit = fit;
        });
      });
      // 💌 카드는 서로 겹치지 않게 트리 둘레 '카드 정원'에 올린 순서대로 고르게 세운다
      const cards = [...map.values()].filter((r) => r.it.t === 'card').sort((a, b) => (a.it.at || 0) - (b.it.at || 0));
      const per = Math.max(12, Math.min(24, cards.length));
      cards.forEach((r, i) => {
        const row = Math.floor(i / per), a = ((i % per) + 0.5 * row) / per * Math.PI * 2, rad = 10.5 + row * 2.6;
        const h = new THREE.Vector3(Math.sin(a) * rad, 0.15, Math.cos(a) * rad);
        r.obj.userData.home.copy(h); if (!r.born) r.obj.position.copy(h);
      });
      return added;
    },
    setCards(b) { showCards = b; for (const [, rec] of map) if (rec.it.t === 'card') rec.obj.visible = b; },
    setNames(b) { showNames = b; for (const [, rec] of map) if (rec.obj.userData.tag) rec.obj.userData.tag.visible = b; },
    sprites(filter) { const out = []; for (const [, rec] of map) if (!filter || filter(rec.it)) out.push(rec.obj.userData.sprite); return out; },
    tick(now, dt, onLand) {
      for (const [, rec] of map) {
        const o = rec.obj, home = o.userData.home;
        if (rec.born) {
          const t = Math.min(1, (now - rec.born) / 1300);
          const e = t < 1 ? 1 - Math.pow(1 - t, 3) * Math.cos(t * 9) * (1 - t) : 1;
          o.position.y = home.y + (1 - e) * 14; o.scale.setScalar(0.4 + 0.6 * Math.min(1, t * 1.6));
          if (rec.burst && t > 0.55) { rec.burst = false; onLand(home); }
          if (t >= 1) { rec.born = 0; o.position.copy(home); o.scale.setScalar(o.userData.fit || 1); }
        } else if (rec.it.t === 'orn') { o.rotation.z = Math.sin(now / 900 + home.x) * 0.06; const f = o.userData.fit || 1; if (o.scale.x !== f) o.scale.setScalar(f); }
        else if (rec.it.t === 'stk') { o.position.y = home.y + Math.sin(now / 1100 + home.x) * 0.25; const f = o.userData.fit || 1; if (o.scale.x !== f) o.scale.setScalar(f); }
        else if (rec.it.t === 'gift') { const f = o.userData.fit || 1; if (o.scale.x !== f) o.scale.setScalar(f); }
      }
    }
  };
}

/* ═══════════════════ 작은 부품들 ═══════════════════ */
export function makeStar(s) {
  const shape = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = (k % 2 ? 0.42 : 1.0) * s; const x = Math.cos(a) * r, y = Math.sin(a) * r; k ? shape.lineTo(x, y) : shape.moveTo(x, y); }
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.25 * s, bevelEnabled: true, bevelSize: 0.06 * s, bevelThickness: 0.06 * s, bevelSegments: 1 }),
    new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb000, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4 }));
  m.geometry.center(); return m;
}
/** 나선 전구: at(t) → [높이, 반지름] */
export function makeBulbs(parent, at, n, turns, size) {
  const groups = [0xff4d5e, 0xffd34d, 0x6fd3ff, 0x8dff8a].map((c) => {
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2 }), Math.ceil(n / 4));
    inst.count = 0; parent.add(inst); return inst;
  });
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const t = i / n, [h, r] = at(t), a = t * Math.PI * 2 * turns; m4.setPosition(Math.sin(a) * r, h, Math.cos(a) * r); const g = groups[i % 4]; g.setMatrixAt(g.count++, m4); }
  groups.forEach((g) => { g.instanceMatrix.needsUpdate = true; });
  return groups;
}
let _flake = null;
export function flakeTex() {
  if (!_flake) _flake = makeCanvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  return _flake;
}
export function makeSnow(scene, n, spread, top, center) {
  const pos = new Float32Array(n * 3), v = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * spread, Math.random() * top, (Math.random() - 0.5) * spread], i * 3); v[i] = 0.02 + Math.random() * 0.04; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, map: flakeTex(), transparent: true, depthWrite: false, opacity: 0.9 }));
  scene.add(pts);
  return { points: pts, tick(now, dt) { const P = g.attributes.position.array; for (let i = 0; i < n; i++) { P[i * 3 + 1] -= v[i] * 60 * dt; P[i * 3] += Math.sin(now / 1500 + i) * 0.004; if (P[i * 3 + 1] < 0) P[i * 3 + 1] = top; } g.attributes.position.needsUpdate = true; } };
}
export function makeBurst(scene, pos) {
  const n = 60, p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) { p.set([pos.x, pos.y, pos.z], i * 3); v.push(new THREE.Vector3((Math.random() - 0.5) * 0.25, Math.random() * 0.22, (Math.random() - 0.5) * 0.25)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, color: 0xffe58a, map: flakeTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(pts); let life = 1;
  return { tick(dt) { const a = g.attributes.position.array; v.forEach((q, k) => { q.y -= 0.006; a[k * 3] += q.x; a[k * 3 + 1] += q.y; a[k * 3 + 2] += q.z; }); g.attributes.position.needsUpdate = true; life -= dt * 0.8; pts.material.opacity = Math.max(0, life); if (life <= 0) { scene.remove(pts); return false; } return true; } };
}
export function cnt(o) { return Object.keys(o || {}).length; }
export function makeCanvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, c);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
function wrapText(x, text, maxW) {
  const out = []; let line = '';
  for (const ch of String(text)) { if (ch === '\n') { out.push(line); line = ''; continue; } if (x.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch; }
  if (line) out.push(line); return out;
}
function cardTex(it) {
  return makeCanvasTex(512, 384, (x) => {
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
    roundRect(x, 18, 14, 476, 350, 26); x.fillStyle = it.c || '#fff6d8'; x.fill(); x.shadowColor = 'transparent';
    x.fillStyle = '#c8102e'; x.font = '900 30px ' + FONT; x.fillText('💌', 40, 62);
    x.fillStyle = '#2a2a2a'; x.font = '700 38px ' + FONT;
    wrapText(x, it.txt || '', 420).slice(0, 5).forEach((l, i) => x.fillText(l, 46, 118 + i * 48));
    x.fillStyle = '#8c1c2b'; x.font = '800 30px ' + FONT; x.textAlign = 'right'; x.fillText('From. ' + (it.n || ''), 470, 340);
  });
}
function emojiTex(e) { return makeCanvasTex(256, 256, (x) => { x.font = '200px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 128, 140); }); }
function makeTag(name, mine) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeCanvasTex(256, 72, (x) => {
    roundRect(x, 4, 6, 248, 60, 30); x.fillStyle = mine ? 'rgba(255,214,90,.95)' : 'rgba(255,255,255,.92)'; x.fill();
    x.fillStyle = '#17402f'; x.font = '800 34px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name || '', 128, 38);
  }), transparent: true, depthWrite: false, color: 0xe6e6e6 }));
  s.scale.set(1.0, 0.28, 1); return s;
}
export function makeLabel(name, info, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeCanvasTex(512, 200, (x) => {
    roundRect(x, 8, 8, 496, 184, 40); x.fillStyle = 'rgba(255,255,255,.95)'; x.fill();
    x.lineWidth = 10; x.strokeStyle = '#' + color.toString(16).padStart(6, '0'); x.stroke();
    x.fillStyle = '#17402f'; x.font = '900 60px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name + '네 집', 256, info ? 74 : 100);
    if (info) { x.fillStyle = '#444'; x.font = '700 48px ' + FONT; x.fillText(info, 256, 148); }
  }), transparent: true, depthWrite: false, color: 0xe6e6e6 }));
  s.scale.set(4.2, 1.64, 1); return s;
}

/** 렌더러 + (선택) 빛 번짐 */
export function makeRenderer(host, scene, camera, o = {}) {
  const W = () => host.clientWidth || 800, H = () => host.clientHeight || 450;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(o.maxDpr || 2, window.devicePixelRatio || 1));
  renderer.setSize(W(), H());
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = o.shadows !== false; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'plaza3d';
  host.appendChild(renderer.domElement);
  let composer = null, bloom = null;
  if (o.bloom !== false) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(W(), H()), 0.6, 0.5, 0.93);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  const resize = () => { renderer.setSize(W(), H()); if (composer) composer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(host);
  resize();
  return {
    renderer,
    /** sc를 주면 그 장면(예: 집 안)을 그린다. 빛 번짐은 composer가 들고 있는 장면을 바꿔 준다 */
    render(sc) {
      if (!composer) { renderer.render(sc || scene, camera); return; }
      // 집 안은 불빛이 가까워 번짐이 심하다 → 다른 장면일 때는 빛 번짐을 약하게
      bloom.strength = sc ? 0.28 : 0.6; bloom.threshold = sc ? 0.97 : 0.93;
      composer.passes[0].scene = sc || scene; composer.render();
    },
    dispose() { ro.disconnect(); renderer.dispose(); renderer.domElement.remove(); }
  };
}

/* ═══════════════════ 교실 TV 보기 ═══════════════════
 *  P = createPlaza(div, { names, onCard })  → P.setItems(items, {animate}) · P.setVillages(roster, mailbox, deliv)
 *  · P.setView('plaza'|'map') · P.setNames(b) · P.bounceHouse(no) · P.dispose()
 *
 *  🔍 확대: 마우스 휠 · 두 손가락 벌리기 · [+][−] 버튼 (광장은 트리 쪽으로 다가감, 지도는 하늘에서 내려옴)
 *     끌기: 좌우 = 트리 둘레 돌기, 위아래 = 카메라 높이
 *  🚶 둘러보기(opt.tour): P.setMode('walk') → 1인칭으로 마을을 날아다니며 감상 (마인크래프트 크리에이티브 모드처럼)
 *     · 조이스틱/WASD 이동, 끌어서 둘러보기, [▲][▼]/Space·Shift 위아래 날기, 휠·두 손가락 = 망원(시야 좁히기)
 *     · 친구 집 문 앞(땅 가까이)에서 [들어가기] → 집 안 거실 트리(그 친구 오너먼트·받은 선물)
 *     · 🔒 편지는 언제나 봉인: 집 안 봉투는 mailbox(봉투 표시)로만 그리고 내용은 읽지 않는다(TV는 읽을 권한도 없음)
 *     opt.buildInterior(no, false, state) · opt.getState() · opt.onSealed(name) · opt.onGift(img, name) · opt.onArt(it)
 */
const WALK_EYE = 1.6, WALK_SPEED = 8, FLY_SPEED = 6, WALK_LIMIT = 70, FLY_TOP = 40;
export function createPlaza(host, opt = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  const R = makeRenderer(host, scene, camera, { bloom: opt.bloom, maxDpr: opt.maxDpr });
  const world = buildOutdoor(scene, opt);

  let view = 'plaza', camT = 1, camFrom = null, sway = 0, userYaw = 0;
  let orbit = 0, focusT = 0, focusA = 0;   // orbit: 트리 둘레 도는 각도(라디안), focus: 새 작품 쪽으로 돌아가기
  let zoomP = 1, zoomM = 1, tilt = 0;      // 🔍 광장 거리 배율 · 지도 높이 배율 · 광장 카메라 높이(끌어서 위아래)
  const ORBIT_R = 21, look = new THREE.Vector3(0, 5.0, 0);
  const camGoal = () => view === 'map'
    ? { p: new THREE.Vector3(0, 70 * zoomM, 24 * zoomM), l: new THREE.Vector3(0, 0, 2) }
    : { p: new THREE.Vector3(Math.sin(sway) * ORBIT_R * zoomP, Math.max(1.2, 6.8 * (0.55 + 0.45 * zoomP) + tilt), Math.cos(sway) * ORBIT_R * zoomP),
        l: new THREE.Vector3(0, Math.max(1.5, Math.min(TREE_H, 5.2 + tilt * 0.45)), 0) };
  { const g = camGoal(); camera.position.copy(g.p); camera.lookAt(look); }

  /* ── 🚶 둘러보기 상태 ── */
  let mode = 'orbit', interior = null, insideNo = null, fovK = 1, prompt = null;
  const wp = new THREE.Vector3(0, WALK_EYE, 20);
  let wyaw = 0, wpitch = 0;
  const keys = {}, joy = { x: 0, y: 0, id: null };
  let vert = 0;   // [▲][▼] 버튼을 누르고 있는 동안 +1 / -1

  /* ── 🔍 확대 (모드마다 다르게) ── */
  function zoomBy(f) {   // f > 1 = 확대(가까이)
    if (mode === 'walk') fovK = Math.max(1, Math.min(3, fovK * f));
    else if (view === 'map') zoomM = Math.max(0.3, Math.min(1.5, zoomM / f));
    else zoomP = Math.max(0.42, Math.min(1.7, zoomP / f));
  }

  /* ── 조작: 한 손가락 끌기 / 두 손가락 벌리기 / 휠 / 누르기 ── */
  const el = R.renderer.domElement, ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const pts = new Map();   // 지금 화면에 닿은 손가락들
  let drag = null, pinch = null;
  el.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { el.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, yaw: userYaw, tilt, wyaw, wpitch, moved: false, id: e.pointerId };
  });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      zoomBy(d / pinch.d); pinch.d = d; return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (mode === 'walk') {
      const k = 0.005 / fovK;   // 망원일수록 천천히 돌아야 덜 어지럽다
      wyaw = drag.wyaw - dx * k;
      wpitch = Math.max(-1.35, Math.min(1.2, drag.wpitch - dy * k * 0.85));
      if (interior) wpitch = Math.max(-0.6, Math.min(0.75, wpitch));
    } else if (view === 'plaza') {
      userYaw = drag.yaw - dx * 0.006;
      tilt = Math.max(-5, Math.min(14, drag.tilt + dy * 0.03));
    }
  });
  const up = (e) => {
    if (drag && drag.id === e.pointerId && !drag.moved && !pinch) tap(e);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!pts.size || (drag && drag.id === e.pointerId)) drag = null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); drag = null; if (pts.size < 2) pinch = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

  function tap(e) {
    const r = el.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    if (mode === 'walk' && interior) {
      const hit = ray.intersectObjects(interior.pickables, false)[0]; if (!hit) return;
      const u = hit.object.userData;
      // 📮 우편함: 봉투(🔒)만 펼쳐 보인다. TV는 손님 보기라 이름·내용 없음, 봉투를 눌러도 봉인 안내만
      if (u.mailbox) { const it = interior; it.openMail(host, () => { if (opt.onSealed) opt.onSealed(it.name); }); }
      if (u.gift && opt.onGift) { const st = opt.getState(), d = ((st.deliv || {})[insideNo] || {})[u.gift]; if (d) opt.onGift(d.img, d.fn); }
      return;
    }
    const vis = world.items.sprites((it) => mode === 'walk' || it.t !== 'card' || opt.cards !== false).filter((s) => s.parent && s.parent.visible);
    const hit = ray.intersectObjects(vis)[0]; if (!hit) return;
    const it = hit.object.userData.it;
    if (it.t === 'card') { if (opt.onCard) opt.onCard(it); }
    else if (opt.onArt) opt.onArt(it);
  }

  /* ── ⌨️ 키보드 (둘러보기일 때만): e.code로 읽음(한글 입력 상태 대비) ── */
  const KEYMAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', KeyQ: 'tl', ArrowRight: 'tr', KeyE: 'tr',
    Space: 'up', ShiftLeft: 'down', ShiftRight: 'down', ControlLeft: 'run', ControlRight: 'run', KeyR: 'run' };
  const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  const kd = (e) => {
    if (mode !== 'walk' || typing(e)) return;
    if (e.code === 'Escape' && interior) { if (interior.mailOpen()) return; goOutside(); return; }
    if (!KEYMAP[e.code]) return;
    keys[KEYMAP[e.code]] = true; e.preventDefault();   // Space가 버튼을 다시 누르거나 화면이 내려가지 않게
  };
  const ku = (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; };
  const kclear = () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', kclear);

  /* ── 화면 위 버튼 (HUD): 확대는 언제나, 조이스틱·위아래·들어가기는 둘러보기에서만 ── */
  const hud = document.createElement('div'); hud.className = 'thud';
  hud.innerHTML =
    '<div class="tzoom"><button data-z="in" aria-label="확대">＋</button><button data-z="out" aria-label="축소">－</button></div>' +
    (opt.tour ?
      '<div class="twalk hidden">' +
      '<div class="twtop"><b class="twwhere"></b><button class="twexit hidden">🚪 밖으로</button></div>' +
      '<div class="twjoy"><div class="twknob"></div></div>' +
      '<div class="twfly"><button data-v="1" aria-label="위로 날기">▲</button><button data-v="-1" aria-label="아래로">▼</button></div>' +
      '<button class="twprompt hidden"></button>' +
      '<p class="twhint"></p></div>' : '');
  host.appendChild(hud);
  const $q = (s) => hud.querySelector(s);
  // 확대 버튼: 누르고 있으면 계속 확대
  hud.querySelectorAll('[data-z]').forEach((b) => {
    let t = 0;
    const go = () => { zoomBy(b.dataset.z === 'in' ? 1.06 : 1 / 1.06); t = setTimeout(go, 50); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); zoomBy(b.dataset.z === 'in' ? 1.12 : 1 / 1.12); t = setTimeout(go, 350); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => clearTimeout(t)));
  });
  if (opt.tour) {
    hud.querySelectorAll('[data-v]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); vert = Number(b.dataset.v); try { b.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ } });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, () => { vert = 0; }));
    });
    const joyEl = $q('.twjoy'), knob = $q('.twknob');
    const moveJoy = (e) => {
      const r = joyEl.getBoundingClientRect(), R0 = r.width / 2;
      let x = (e.clientX - r.left - R0) / R0, y = (e.clientY - r.top - R0) / R0;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      joy.x = x; joy.y = y; knob.style.transform = 'translate(' + (x * R0 * 0.55) + 'px,' + (y * R0 * 0.55) + 'px)';
    };
    joyEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); moveJoy(e); });
    joyEl.addEventListener('pointermove', (e) => { if (joy.id === e.pointerId) moveJoy(e); });
    const endJoy = () => { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
    joyEl.addEventListener('pointerup', endJoy); joyEl.addEventListener('pointercancel', endJoy);
    $q('.twexit').addEventListener('click', (e) => { e.stopPropagation(); goOutside(); });
    $q('.twprompt').addEventListener('click', (e) => { e.stopPropagation(); if (prompt && prompt.act) prompt.act(); });
  }
  let hintT = 0;
  function hint(t) { const h = $q('.twhint'); if (!h) return; h.textContent = t; h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), 7000); }
  function setPrompt(p) {
    prompt = p; const b = $q('.twprompt'); if (!b) return;
    if (!p) { b.classList.add('hidden'); return; }
    b.textContent = p.text; b.classList.remove('hidden');
  }
  function where(t, inside) { const w = $q('.twwhere'); if (w) w.textContent = t; const x = $q('.twexit'); if (x) x.classList.toggle('hidden', !inside); $q('.twfly').classList.toggle('hidden', !!inside); }

  /* ── 🏡 집 안 / 밖 ── */
  function enterHouse(no) {
    if (!opt.buildInterior || !opt.getState) return;
    const st = opt.getState(); if (!st.roster || !st.roster[no]) return;
    if (interior) interior.dispose();
    interior = opt.buildInterior(no, false, st);   // owner=false → 봉투는 봉인, 편지 내용은 다루지 않음
    insideNo = no; wp.set(0, WALK_EYE, 3.4); wyaw = camera.aspect < 0.8 ? 0.2 : 0; wpitch = -0.05; fovK = 1;   // 세로 화면은 살짝 왼쪽(우편함 쪽)을 봄
    setPrompt(null);
    where('🏡 ' + st.roster[no].n + '네 집', true);
    hint('🎄 거실 트리에 ' + st.roster[no].n + '의 오너먼트가 걸려 있어요. 📮 우편함 편지는 🔒 ' + st.roster[no].n + '만 열 수 있어요.');
  }
  function goOutside() {
    const h = insideNo && world.houses[insideNo];
    if (interior) { interior.dispose(); interior = null; }
    insideNo = null;
    if (h) { wp.copy(h.out); wp.y = WALK_EYE; wyaw = Math.atan2(h.out.x, h.out.z); wpitch = 0.08; }
    where('❄️ 크리스마스 마을', false);
  }

  /* ── 걷기·날기 + 부딪힘 ── */
  function move(dt) {
    let f = -joy.y, s = joy.x, v = vert;
    if (keys.f) f += 1; if (keys.b) f -= 1;
    if (keys.l) s -= 1; if (keys.r) s += 1;
    if (keys.up) v += 1; if (keys.down) v -= 1;
    if (keys.tl) wyaw += dt * 1.9; if (keys.tr) wyaw -= dt * 1.9;
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    const fx = -Math.sin(wyaw), fz = -Math.cos(wyaw);
    const sp = (interior ? 3.2 : WALK_SPEED) * (keys.run ? 1.8 : 1);
    let nx = wp.x + (fx * f - fz * s) * sp * dt, nz = wp.z + (fz * f + fx * s) * sp * dt;
    if (interior) {
      // 거실: 벽 안쪽, 거실 트리(0,-2.2)는 동그라미로 피함, 날기 없음
      nx = Math.max(-4.3, Math.min(4.3, nx)); nz = Math.max(-4.3, Math.min(4.4, nz));
      if (nx > 3.4 && nz > -1 && nz < 2) nx = 3.4;   // 벽난로
      const d = new THREE.Vector2(nx, nz + 2.2); if (d.length() < 1.75) { d.setLength(1.75); nx = d.x; nz = d.y - 2.2; }
      wp.set(nx, WALK_EYE, nz); return;
    }
    let ny = Math.max(WALK_EYE, Math.min(FLY_TOP, wp.y + Math.max(-1, Math.min(1, v)) * FLY_SPEED * dt));
    const p = new THREE.Vector2(nx, nz);
    // 큰 트리: 그 높이의 원뿔 반지름보다 안으로 못 들어감 (위로 날아 넘어갈 수 있음)
    if (ny < TREE_H + 1.4) { const rr = Math.max(0.9, coneR(ny)) + 0.7; if (p.length() < rr) { if (p.length() < 0.01) p.set(0, 1); p.setLength(rr); } }
    // 집: 지붕 높이 아래면 부딪힘
    if (ny < 3.4 * HOUSE_S) Object.keys(world.houses).forEach((no) => {
      const c = world.houses[no].group.position, d = new THREE.Vector2(p.x - c.x, p.y - c.z), rr = 2.7;
      if (d.length() < rr) { d.setLength(rr); p.set(c.x + d.x, c.z + d.y); }
    });
    if (p.length() > WALK_LIMIT) p.setLength(WALK_LIMIT);
    wp.set(p.x, ny, p.y);
  }
  function nearby() {
    if (wp.y > 3.5) { if (prompt) setPrompt(null); return; }
    let best = null, bd = 4.2;
    Object.keys(world.houses).forEach((no) => { const h = world.houses[no], d = Math.hypot(wp.x - h.door.x, wp.z - h.door.z); if (d < bd) { bd = d; best = no; } });
    if (best) { if (!prompt || prompt.key !== best) setPrompt({ key: best, text: '🏡 ' + world.houses[best].name + '네 집 들어가기', act: () => enterHouse(best) }); }
    else if (prompt) setPrompt(null);
  }

  /** 모드 바꾸기: 'orbit'(자동으로 돌며 보기) ↔ 'walk'(1인칭 둘러보기) */
  function setMode(m) {
    if (m === mode || (m === 'walk' && !opt.tour)) return;
    if (m === 'walk') {
      view = 'plaza';
      // 지금 보던 쪽에서, 트리가 한눈에 들어오는 거리(17)의 땅 위에 서서 트리를 올려다보며 시작
      const a = Math.atan2(camera.position.x, camera.position.z);
      wp.set(Math.sin(a) * 17, WALK_EYE, Math.cos(a) * 17); wyaw = a; wpitch = 0.28;
      fovK = 1; mode = 'walk'; world.items.setCards(true);
      $q('.twalk').classList.remove('hidden');
      where('❄️ 크리스마스 마을', false);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // Space가 버튼을 다시 누르지 않게
      hint(matchMedia('(pointer:coarse)').matches
        ? '왼쪽 아래 동그라미로 이동, 화면을 끌어 둘러봐요. ▲▼로 하늘을 날아요! 작품을 누르면 크게 보여요.'
        : 'W·A·S·D 이동 · 끌어서 둘러보기 · Space 위로 / Shift 아래로 날기 · Ctrl 빠르게 · 휠 확대. 작품을 누르면 크게 보여요.');
    } else {
      if (interior) { interior.dispose(); interior = null; insideNo = null; }
      mode = 'orbit'; kclear(); setPrompt(null); vert = 0;
      world.items.setCards(opt.cards !== false);
      if ($q('.twalk')) $q('.twalk').classList.add('hidden');
      // 지금 자리에서 부드럽게 원래 궤도로
      camFrom = { p: camera.position.clone(), l: camera.position.clone().add(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(10)) };
      camT = 0;
      orbit = Math.atan2(camera.position.x, camera.position.z) - userYaw;
    }
  }

  /* 📱 세로로 긴 화면(휴대폰)에서는 같은 시야각이면 옆이 잘린다 → 화면이 좁을수록 세로 시야각을 넓혀
   *    가로로 보이는 폭을 '광장: 정사각형 화면' · '마을 지도: 4:3 화면'만큼은 지켜 준다. 넓은 TV(16:9)는 그대로 42°
   *    둘러보기는 사람 눈처럼 넓게(62°), 확대(fovK)하면 망원경처럼 좁아진다 */
  let fovSnap = true;
  function fitFov() {
    const walk = mode === 'walk', a = camera.aspect || 16 / 9;
    const base = walk ? 62 / fovK : 42;
    let goal = base;
    if (opt.fitAspect) {
      const minA = walk ? 0.75 : view === 'map' ? 1.15 : 0.95;
      if (!walk && a > 2.1 && view === 'plaza') goal = 47;   // 가로로 눕힌 휴대폰(아주 납작한 화면): 트리 꼭대기 별이 잘리지 않게 살짝 넓게
      else if (a < minA) goal = Math.min(95, 2 * Math.atan(Math.tan(base * Math.PI / 360) * minA / a) * 180 / Math.PI);
    }
    const f = fovSnap ? goal : camera.fov + (goal - camera.fov) * 0.12;   // 바꿀 때는 부드럽게
    fovSnap = false;
    if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  }

  let alive = true, last = performance.now();
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'walk') {
      if (interior) { move(dt); interior.tick(now, dt); }
      else { move(dt); nearby(); world.tick(now, dt); }
      camera.position.copy(wp);
      camera.rotation.set(wpitch, wyaw, 0, 'YXZ');
      fitFov();
      R.render(interior ? interior.scene : null);
      requestAnimationFrame(frame);
      return;
    }
    world.tick(now, dt);
    // 80초에 한 바퀴. 새 작품이 걸리면 잠깐 그쪽으로 돌아가 보여 준다(focusT초)
    if (focusT > 0) {
      focusT -= dt;
      let d = focusA - orbit; d = Math.atan2(Math.sin(d), Math.cos(d));
      orbit += d * Math.min(1, dt * 2.2);
    } else if (opt.autoSway !== false && !drag) orbit += dt * Math.PI * 2 / 80;
    sway = orbit + userYaw;
    const goal = camGoal();
    if (camT < 1 && camFrom) { camT = Math.min(1, camT + dt / 1.6); const e = camT * camT * (3 - 2 * camT); camera.position.lerpVectors(camFrom.p, goal.p, e); look.lerpVectors(camFrom.l, goal.l, e); }
    else { camera.position.lerp(goal.p, 0.08); look.lerp(goal.l, 0.08); }
    camera.lookAt(look);
    fitFov();
    R.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /** 집 안에 있을 때 작품·봉투·선물이 바뀌면 거실도 다시 그림 */
  const refreshInside = () => { if (interior && opt.getState) interior.update(opt.getState()); };

  return {
    setItems(all, o) {
      const added = world.items.set(all, o);
      // 새로 걸린 작품이 있으면 카메라가 그 작품 쪽으로 (뒤쪽에 걸어도 TV에서 보이게) — 둘러보기 중에는 그대로 둠
      const last = (added || []).map((id) => world.items.map.get(id)).filter((r) => r && r.it.t !== 'card').pop();
      if (o && o.animate && last && mode === 'orbit') { const h = last.obj.userData.home; focusA = Math.atan2(h.x, h.z) - userYaw; focusT = 7; }
      refreshInside();
      return added;
    },
    setVillages: (r, m, d) => { world.setVillages(r, m, d); refreshInside(); },
    setView(v) { if (mode === 'walk') setMode('orbit'); if (v === view) return; camFrom = { p: camera.position.clone(), l: look.clone() }; view = v; camT = 0; },
    setMode, getMode: () => mode, zoomBy, enterHouse,
    setNames: (b) => world.items.setNames(b),
    bounceHouse: (no) => world.bounceHouse(no),
    /** 📸 지금 화면을 사진으로 (선물 PDF 표지용) — 그리자마자 같은 순간에 읽어야 빈 그림이 안 나온다 */
    snapshot(q) { R.render(); return R.renderer.domElement.toDataURL('image/jpeg', q || 0.92); },
    /** 📸 카메라를 바로 옮긴다 (수업사례 사진용): a = 트리 둘레 각도(라디안), v = 'plaza' | 'map' */
    jump(a, v) {
      view = v || 'plaza'; orbit = a || 0; userYaw = 0; focusT = 0; camT = 1; camFrom = null; sway = orbit; zoomP = zoomM = 1; tilt = 0;
      const g = camGoal(); camera.position.copy(g.p); look.copy(g.l); camera.lookAt(look);
    },
    /** 시험용: 지금 집 안 거실 트리에 걸린 오너먼트 수 · 카메라 자리 */
    debug: () => ({ mode, inside: insideNo, orn: interior ? interior.ornCount() : null, pos: [wp.x, wp.y, wp.z].map((v) => Math.round(v * 10) / 10), fov: Math.round(camera.fov) }),
    dispose() { alive = false; window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', kclear); if (interior) interior.dispose(); hud.remove(); R.dispose(); }
  };
}
