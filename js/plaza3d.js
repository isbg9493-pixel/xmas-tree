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
  const star = makeStar(1.0); star.position.y = TREE_H + 0.55; tree.add(star);
  const starLight = new THREE.PointLight(0xffd27a, 18, 14, 1.8); starLight.position.y = TREE_H + 0.5; tree.add(starLight);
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
  let showNames = opt.names !== false;
  function make(id, it) {
    const grp = new THREE.Group(); grp.userData = { id, it };
    let sprite;
    if (it.t === 'orn' || it.t === 'gift') {
      const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.05 });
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
      if (opt.cards === false) grp.visible = false;   // TV는 카드를 화면 옆 카드 벽(HTML)으로 따로 보여 준다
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
 */
export function createPlaza(host, opt = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  const R = makeRenderer(host, scene, camera, { bloom: opt.bloom, maxDpr: opt.maxDpr });
  const world = buildOutdoor(scene, opt);

  let view = 'plaza', camT = 1, camFrom = null, sway = 0, userYaw = 0, drag = null;
  let orbit = 0, focusT = 0, focusA = 0;   // orbit: 트리 둘레 도는 각도(라디안), focus: 새 작품 쪽으로 돌아가기
  const ORBIT_R = 21, look = new THREE.Vector3(0, 5.0, 0);
  const camGoal = () => view === 'map'
    ? { p: new THREE.Vector3(0, 70, 24), l: new THREE.Vector3(0, 0, 2) }
    : { p: new THREE.Vector3(Math.sin(sway) * ORBIT_R, 6.8, Math.cos(sway) * ORBIT_R), l: new THREE.Vector3(0, 5.2, 0) };
  { const g = camGoal(); camera.position.copy(g.p); camera.lookAt(look); }

  const el = R.renderer.domElement, ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  el.addEventListener('pointermove', (e) => { if (drag && view === 'plaza') userYaw = drag.yaw - (e.clientX - drag.x) * 0.006; });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => el.addEventListener(t, () => { drag = null; }));
  el.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, yaw: userYaw };
    const r = el.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(world.items.sprites((it) => it.t === 'card'))[0];
    if (hit && opt.onCard) opt.onCard(hit.object.userData.it);
  });

  /* 📱 세로로 긴 화면(휴대폰)에서는 같은 시야각이면 옆이 잘린다 → 화면이 좁을수록 세로 시야각을 넓혀
   *    가로로 보이는 폭을 '광장: 정사각형 화면' · '마을 지도: 4:3 화면'만큼은 지켜 준다. 넓은 TV(16:9)는 그대로 42° */
  const BASE_FOV = 42;
  let fovSnap = true;
  function fitFov() {
    if (!opt.fitAspect) return;
    const minA = view === 'map' ? 1.15 : 0.95, a = camera.aspect || 16 / 9;
    let goal = BASE_FOV;
    if (a > 2.1 && view === 'plaza') goal = 47;   // 가로로 눕힌 휴대폰(아주 납작한 화면): 트리 꼭대기 별이 잘리지 않게 살짝 넓게
    else if (a < minA) goal = Math.min(95, 2 * Math.atan(Math.tan(BASE_FOV * Math.PI / 360) * minA / a) * 180 / Math.PI);
    const f = fovSnap ? goal : camera.fov + (goal - camera.fov) * 0.06;   // 광장↔지도 바꿀 때는 부드럽게
    fovSnap = false;
    if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  }

  let alive = true, last = performance.now();
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    world.tick(now, dt);
    // 80초에 한 바퀴. 새 작품이 걸리면 잠깐 그쪽으로 돌아가 보여 준다(focusT초)
    if (focusT > 0) {
      focusT -= dt;
      let d = focusA - orbit; d = Math.atan2(Math.sin(d), Math.cos(d));
      orbit += d * Math.min(1, dt * 2.2);
    } else if (opt.autoSway !== false) orbit += dt * Math.PI * 2 / 80;
    sway = orbit + userYaw;
    const goal = camGoal();
    if (camT < 1 && camFrom) { camT = Math.min(1, camT + dt / 1.6); const e = camT * camT * (3 - 2 * camT); camera.position.lerpVectors(camFrom.p, goal.p, e); look.lerpVectors(camFrom.l, goal.l, e); }
    else { camera.position.lerp(goal.p, 0.05); look.lerp(goal.l, 0.05); }
    camera.lookAt(look);
    fitFov();
    R.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setItems(all, o) {
      const added = world.items.set(all, o);
      // 새로 걸린 작품이 있으면 카메라가 그 작품 쪽으로 (뒤쪽에 걸어도 TV에서 보이게)
      const last = (added || []).map((id) => world.items.map.get(id)).filter((r) => r && r.it.t !== 'card').pop();
      if (o && o.animate && last) { const h = last.obj.userData.home; focusA = Math.atan2(h.x, h.z) - userYaw; focusT = 7; }
      return added;
    },
    setVillages: (r, m, d) => world.setVillages(r, m, d),
    setView(v) { if (v === view) return; camFrom = { p: camera.position.clone(), l: look.clone() }; view = v; camT = 0; },
    setNames: (b) => world.items.setNames(b),
    bounceHouse: (no) => world.bounceHouse(no),
    /** 📸 지금 화면을 사진으로 (선물 PDF 표지용) — 그리자마자 같은 순간에 읽어야 빈 그림이 안 나온다 */
    snapshot(q) { R.render(); return R.renderer.domElement.toDataURL('image/jpeg', q || 0.92); },
    /** 📸 카메라를 바로 옮긴다 (수업사례 사진용): a = 트리 둘레 각도(라디안), v = 'plaza' | 'map' */
    jump(a, v) {
      view = v || 'plaza'; orbit = a || 0; userYaw = 0; focusT = 0; camT = 1; camFrom = null; sway = orbit;
      const g = camGoal(); camera.position.copy(g.p); look.copy(g.l); camera.lookAt(look);
    },
    dispose() { alive = false; R.dispose(); }
  };
}
