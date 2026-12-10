/**
 * 🎄 3D 광장 (three.js) — 교실 TV와 학생 '3D로 보기'가 함께 쓴다
 *
 *  장면: 눈 덮인 광장 + 가운데 로우폴리 큰 트리(별·반짝이 전구 가랜드) + 둘레에 학생 마을 집들 + 눈 + 별 하늘
 *  작품 좌표는 2D 판(x,y 0~1)에 저장돼 있다 → 여기서 3D 자리로 바꾼다
 *    - 오너먼트: 2D 트리 그림 안의 (가로 위치, 높이) → 원뿔 겉면의 (각도, 높이). 앞에서 보면 학생이 누른 자리와 같다
 *    - 선물: 트리 앞 눈밭(부채꼴), 카드: 트리 양옆 공중, 스티커: 하늘에 둥실
 *  학생 그림은 늘 카메라를 보는 판(Sprite)으로 붙인다 — 평면 그림이라 어느 쪽에서 봐도 잘 보인다
 *
 *  사용: const P = createPlaza(div, { names: true, autoSway: true, onCard: (item) => … })
 *        P.setItems(items, { animate: true }) · P.setVillages(roster, mailbox, deliv) · P.setView('plaza'|'map')
 *        P.setNames(bool) · P.bounceHouse(no) · P.dispose()
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const TREE_H = 11.5, TREE_BASE = 1.3, TREE_R = 4.8;     // 트리 높이·밑동 높이·아래 반지름
const VILLAGE_R = 19;                                   // 마을 집이 놓이는 원 반지름
const ROOF = [0xc8102e, 0x1f6b4a, 0x2e6fb7, 0x8c1c2b, 0xe3a72f, 0x7b4fa3, 0xd9622b, 0x2a8c8c];
const FONT = '"Apple SD Gothic Neo","Pretendard","Malgun Gothic",sans-serif';

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
}

export function createPlaza(host, opt = {}) {
  const W = () => host.clientWidth || 800, H = () => host.clientHeight || 450;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W(), H());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'plaza3d';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d2140, 0.012);
  const camera = new THREE.PerspectiveCamera(42, W() / H(), 0.1, 400);

  /* ── 하늘: 위는 짙은 남색, 지평선은 푸르스름 ── */
  const skyGeo = new THREE.SphereGeometry(200, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x07122a) }, bot: { value: new THREE.Color(0x35648c) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying float h; void main(){ gl_FragColor = vec4(mix(bot, top, clamp(h*1.6+0.15,0.0,1.0)),1.0); }'
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
  { // 별
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const t = Math.random() * Math.PI * 2, p = Math.random() * 0.45 + 0.08; pos.set([Math.cos(t) * Math.cos(p) * 180, Math.sin(p) * 180, Math.sin(t) * Math.cos(p) * 180], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85 })));
  }

  /* ── 빛 ── */
  scene.add(new THREE.HemisphereLight(0xb8d4ff, 0x2a3a4a, 0.9));
  const moon = new THREE.DirectionalLight(0xdfe9ff, 1.4);
  moon.position.set(-18, 30, 14); moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  moon.shadow.bias = -0.0005;
  scene.add(moon);
  const warm = new THREE.PointLight(0xffc870, 30, 26, 1.6); warm.position.set(0, 4, 6); scene.add(warm);

  /* ── 땅: 눈밭 + 둥근 돌 광장 ── */
  const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 64), new THREE.MeshStandardMaterial({ color: 0xeef4fa, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9.5, 48), new THREE.MeshStandardMaterial({ color: 0xc9cfd8, roughness: 0.95 }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.02; plaza.receiveShadow = true; scene.add(plaza);
  const ring = new THREE.Mesh(new THREE.RingGeometry(9.3, 10.1, 48), new THREE.MeshStandardMaterial({ color: 0x9aa3ae, roughness: 0.9 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; scene.add(ring);
  { // 눈 더미(작은 언덕)들
    const m = new THREE.MeshStandardMaterial({ color: 0xf6f9fc, roughness: 1 });
    for (let i = 0; i < 26; i++) {
      const s = 1 + Math.random() * 2.5, a = Math.random() * Math.PI * 2, r = 11 + Math.random() * 30;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), m);
      hill.scale.y = 0.35; hill.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); hill.receiveShadow = true; scene.add(hill);
    }
  }

  /* ── 큰 트리 ── */
  const tree = new THREE.Group(); scene.add(tree);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, TREE_BASE + 0.4, 10), new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }));
  trunk.position.y = (TREE_BASE + 0.4) / 2; trunk.castShadow = true; tree.add(trunk);
  const tiers = [[0.00, 0.40, 1.00], [0.22, 0.62, 0.80], [0.42, 0.82, 0.60], [0.62, 1.00, 0.38]];  // [아래 비율, 위 비율, 반지름 비율]
  tiers.forEach(([lo, hi, rr], i) => {
    const h = (hi - lo + 0.12) * (TREE_H - TREE_BASE);
    const g = new THREE.ConeGeometry(TREE_R * rr, h, 11, 1);
    const m = new THREE.MeshStandardMaterial({ color: i % 2 ? 0x2f8f5b : 0x237a4c, roughness: 0.75, flatShading: true });
    const c = new THREE.Mesh(g, m);
    c.position.y = TREE_BASE + lo * (TREE_H - TREE_BASE) + h / 2;
    c.rotation.y = i * 0.4; c.castShadow = true; c.receiveShadow = true; tree.add(c);
  });
  // 꼭대기 별
  const starShape = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.42 : 1.0; const x = Math.cos(a) * r, y = Math.sin(a) * r; k ? starShape.lineTo(x, y) : starShape.moveTo(x, y); }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.25, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }),
    new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb000, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4 }));
  star.geometry.center(); star.position.y = TREE_H + 0.55; tree.add(star);
  const starLight = new THREE.PointLight(0xffd27a, 18, 14, 1.8); starLight.position.y = TREE_H + 0.5; tree.add(starLight);
  // 나선 가랜드 전구 (4색이 번갈아 반짝)
  const bulbGroups = [0xff4d5e, 0xffd34d, 0x6fd3ff, 0x8dff8a].map((c) => {
    const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2 });
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), mat, 40);
    inst.count = 0; tree.add(inst); return inst;
  });
  {
    const m4 = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 150; i++) {
      const t = i / 150, h = TREE_BASE + 0.4 + t * (TREE_H - TREE_BASE - 1.2);
      const r = coneR(h) + 0.12, a = t * Math.PI * 2 * 4.5;
      m4.setPosition(Math.sin(a) * r, h, Math.cos(a) * r);
      const g = bulbGroups[n % 4]; g.setMatrixAt(g.count++, m4); n++;
    }
    bulbGroups.forEach((g) => { g.instanceMatrix.needsUpdate = true; });
  }
  function coneR(h) { const t = (TREE_H - h) / (TREE_H - TREE_BASE); return Math.max(0, Math.min(1, t)) * TREE_R; }

  /* ── 눈 내리기 ── */
  const SN = 1600, snowPos = new Float32Array(SN * 3), snowV = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { snowPos.set([(Math.random() - 0.5) * 80, Math.random() * 40, (Math.random() - 0.5) * 80], i * 3); snowV[i] = 0.02 + Math.random() * 0.04; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const flake = makeCanvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  scene.add(new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.35, map: flake, transparent: true, depthWrite: false, opacity: 0.9 })));

  /* ── 마을 집들 ── */
  const village = new THREE.Group(); scene.add(village);
  const houses = {};   // no → { group, label, bounce }
  function makeHouse(no, name, info, i, n) {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 2.2), new THREE.MeshStandardMaterial({ color: 0xfff3e0, roughness: 0.9 }));
    wall.position.y = 0.95; wall.castShadow = wall.receiveShadow = true; g.add(wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.4, 4, 1), new THREE.MeshStandardMaterial({ color: ROOF[Number(no) % ROOF.length], roughness: 0.8, flatShading: true }));
    roof.position.y = 2.6; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.6, 4, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }));
    roofSnow.position.y = 3.05; roofSnow.rotation.y = Math.PI / 4; g.add(roofSnow);
    const winMat = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc44d, emissiveIntensity: 1.5 });
    [-0.7, 0.7].forEach((x) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), winMat); w.position.set(x, 1.15, 1.111); g.add(w); });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.95), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); door.position.set(0, 0.48, 1.112); g.add(door);
    const mini = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0x2f8f5b, flatShading: true }));
    mini.position.set(1.9, 0.8, 0.6); mini.castShadow = true; g.add(mini);
    // 앞쪽(카메라 쪽) ±45°는 비워 둔다 = 광장 입구. 집이 트리를 가리지 않게
    const gap = 0.8, a = Math.PI / 2 + gap + (i + 0.5) * (2 * Math.PI - 2 * gap) / n;
    g.position.set(Math.cos(a) * VILLAGE_R, 0, Math.sin(a) * VILLAGE_R);
    g.lookAt(0, 0, 0);
    const label = makeLabel(name, info, ROOF[Number(no) % ROOF.length]);
    label.position.set(0, 4.3, 0); g.add(label);
    village.add(g);
    return { group: g, label, bounce: 0 };
  }

  /* ── 작품(학생 그림) ── */
  const items = new Map();       // id → { obj, it, born }
  const texLoader = new THREE.TextureLoader();
  let showNames = opt.names !== false;

  function placeFor(it) {
    // 2D 판 좌표 → 3D 자리 (common.js의 TREE와 같은 숫자: 판 1920×1080, 트리 그림 800×1000이 판 높이의 92%·위 4%)
    const BW = 1920, BH = 1080, th = BH * 0.92, tw = th * 0.8, tl = (BW - tw) / 2, tt = BH * 0.04;
    const ix = (it.x * BW - tl) / tw * 800, iy = (it.y * BH - tt) / th * 1000;
    if (it.t === 'orn') {
      const t = Math.max(0.05, Math.min(1, (iy - 180) / 720));
      const h = TREE_H - t * (TREE_H - TREE_BASE - 0.3);
      const f = Math.max(-1, Math.min(1, (ix - 400) / Math.max(30, t * 380)));
      const ang = f * 1.35;                                   // 앞쪽 반원 (약 ±77°)
      const r = coneR(h) + 0.55;
      return new THREE.Vector3(Math.sin(ang) * r, h - 0.5, Math.cos(ang) * r);
    }
    if (it.t === 'gift') {
      const ang = (it.x - 0.5) * 2.4, r = 5.2 + (it.y - 0.82) * 8;
      return new THREE.Vector3(Math.sin(ang) * r, 0, Math.cos(ang) * r);
    }
    if (it.t === 'card') {
      const side = it.x < 0.5 ? -1 : 1, ang = side * (0.75 + Math.abs(it.x - 0.5) * 1.2), r = 8.2;
      return new THREE.Vector3(Math.sin(ang) * r, 2.2 + (1 - it.y) * 7, Math.cos(ang) * r);
    }
    const ang = (it.x - 0.5) * 2.6, r = 9 + Math.random() * 2;
    return new THREE.Vector3(Math.sin(ang) * r, 5 + (1 - it.y) * 9, Math.cos(ang) * r);
  }

  function makeItem(id, it) {
    const grp = new THREE.Group(); grp.userData = { id, it };
    let sprite;
    if (it.t === 'orn' || it.t === 'gift') {
      const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.05 });
      sprite = new THREE.Sprite(mat);
      const size = it.t === 'orn' ? 1.35 : 1.7;
      sprite.scale.set(size, size, 1);
      texLoader.load(it.img, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace; mat.map = tex; mat.needsUpdate = true;
        const asp = tex.image.width / tex.image.height;
        if (asp > 1) sprite.scale.set(size, size / asp, 1); else sprite.scale.set(size * asp, size, 1);
        if (it.t === 'gift') sprite.center.set(0.5, 0);
      });
      if (it.t === 'orn') { // 트리에 매단 끈
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 4), new THREE.MeshBasicMaterial({ color: 0xf2c14e }));
        s.position.y = 0.95; grp.add(s);
      }
    } else if (it.t === 'card') {
      sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: cardTex(it), transparent: true, color: 0xe6e6e6 }));
      sprite.scale.set(3.3, 2.48, 1);
    } else {
      sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(it.e || '⭐'), transparent: true, depthWrite: false }));
      sprite.scale.set(1.4, 1.4, 1);
    }
    sprite.userData = { id, it };
    grp.add(sprite);
    if (it.t === 'orn' || it.t === 'gift') {
      const tag = makeTag(it.n); tag.position.y = it.t === 'orn' ? -0.95 : -0.35; tag.visible = showNames; grp.add(tag); grp.userData.tag = tag;
    }
    grp.position.copy(placeFor(it));
    grp.userData.home = grp.position.clone();
    grp.userData.sprite = sprite;
    scene.add(grp);
    return grp;
  }

  /* ── 반짝 가루 (새 작품이 도착할 때) ── */
  const bursts = [];
  function burst(pos) {
    const n = 60, p = new Float32Array(n * 3), v = [];
    for (let i = 0; i < n; i++) { p.set([pos.x, pos.y, pos.z], i * 3); v.push(new THREE.Vector3((Math.random() - 0.5) * 0.25, Math.random() * 0.22, (Math.random() - 0.5) * 0.25)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ size: 0.35, color: 0xffe58a, map: flake, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); scene.add(pts); bursts.push({ pts, v, life: 1 });
  }

  /* ── 공개 도구 ── */
  function setItems(all, o = {}) {
    const keep = new Set();
    Object.keys(all || {}).forEach((id) => {
      const it = all[id]; if (!it || it.hid || !it.t) return;
      keep.add(id);
      if (items.has(id)) return;
      const obj = makeItem(id, it);
      const rec = { obj, it, born: o.animate ? performance.now() : 0 };
      if (o.animate) { obj.position.y += 14; burst(obj.userData.home); }
      items.set(id, rec);
    });
    for (const [id, rec] of items) if (!keep.has(id)) { scene.remove(rec.obj); items.delete(id); }
  }
  function setVillages(roster, mailbox, deliv) {
    const nos = Object.keys(roster || {}).sort();
    const sig = nos.map((no) => no + roster[no].n + cnt(mailbox && mailbox[no]) + ':' + cnt(deliv && deliv[no])).join('|');
    if (sig === setVillages._sig) return; setVillages._sig = sig;
    Object.keys(houses).forEach((no) => { village.remove(houses[no].group); delete houses[no]; });
    nos.forEach((no, i) => { houses[no] = makeHouse(no, roster[no].n, '💌 ' + cnt(mailbox && mailbox[no]) + '  🎁 ' + cnt(deliv && deliv[no]), i, nos.length); });
  }
  function bounceHouse(no) { if (houses[no]) houses[no].bounce = performance.now(); }
  function setNames(b) { showNames = b; for (const [, rec] of items) if (rec.obj.userData.tag) rec.obj.userData.tag.visible = b; }

  /* 카메라: 광장(앞에서 살짝 흔들) ↔ 지도(하늘에서 내려다봄) */
  let view = 'plaza', camT = 1, camFrom = null;
  const camGoal = () => view === 'map'
    ? { p: new THREE.Vector3(0, 62, 19), l: new THREE.Vector3(0, 0, 2) }
    : { p: new THREE.Vector3(Math.sin(sway) * 25, 7.4, Math.cos(sway) * 25), l: new THREE.Vector3(0, 5.0, 0) };
  let sway = 0, userYaw = 0, drag = null;
  function setView(v) { if (v === view) return; camFrom = { p: camera.position.clone(), l: look.clone() }; view = v; camT = 0; }
  const look = new THREE.Vector3(0, 5.0, 0);
  { const g = camGoal(); camera.position.copy(g.p); look.copy(g.l); camera.lookAt(look); }

  /* 카드 누르기 */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  // 손가락·마우스로 끌면 광장을 빙 돌아볼 수 있다 (지도 보기에서는 고정)
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!drag || view !== 'plaza') return;
    userYaw = Math.max(-2.2, Math.min(2.2, drag.yaw - (e.clientX - drag.x) * 0.006));
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => renderer.domElement.addEventListener(t, () => { drag = null; }));
  renderer.domElement.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, yaw: userYaw };
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const sprites = []; for (const [, rec] of items) if (rec.it.t === 'card') sprites.push(rec.obj.userData.sprite);
    const hit = ray.intersectObjects(sprites)[0];
    if (hit && opt.onCard) opt.onCard(hit.object.userData.it);
  });

  /* 빛 번짐(블룸) — 전구·별·창문이 반짝 */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(W(), H()), 0.6, 0.5, 0.93);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() { renderer.setSize(W(), H()); composer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(host);

  /* ── 매 프레임 ── */
  let alive = true, last = performance.now();
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // 눈
    const P = snowGeo.attributes.position.array;
    for (let i = 0; i < SN; i++) { P[i * 3 + 1] -= snowV[i] * 60 * dt; P[i * 3] += Math.sin(now / 1500 + i) * 0.004; if (P[i * 3 + 1] < 0) P[i * 3 + 1] = 40; }
    snowGeo.attributes.position.needsUpdate = true;
    // 전구 반짝
    bulbGroups.forEach((g, i) => { g.material.emissiveIntensity = 1.2 + 1.4 * (0.5 + 0.5 * Math.sin(now / 420 + i * 1.6)); });
    star.rotation.y += dt * 0.6;
    // 작품: 도착 애니메이션(떨어지며 튕김) + 오너먼트 살랑
    for (const [, rec] of items) {
      const o = rec.obj, home = o.userData.home;
      if (rec.born) {
        const t = Math.min(1, (now - rec.born) / 1300);
        const e = t < 1 ? 1 - Math.pow(1 - t, 3) * Math.cos(t * 9) * (1 - t) : 1;
        o.position.y = home.y + (1 - e) * 14; o.scale.setScalar(0.4 + 0.6 * Math.min(1, t * 1.6));
        if (t >= 1) { rec.born = 0; o.position.copy(home); o.scale.setScalar(1); }
      } else if (rec.it.t === 'orn') {
        o.rotation.z = Math.sin(now / 900 + home.x) * 0.06;
      } else if (rec.it.t === 'stk') {
        o.position.y = home.y + Math.sin(now / 1100 + home.x) * 0.25;
      }
    }
    // 반짝 가루
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], a = b.pts.geometry.attributes.position.array;
      b.v.forEach((v, k) => { v.y -= 0.006; a[k * 3] += v.x; a[k * 3 + 1] += v.y; a[k * 3 + 2] += v.z; });
      b.pts.geometry.attributes.position.needsUpdate = true; b.life -= dt * 0.8; b.pts.material.opacity = Math.max(0, b.life);
      if (b.life <= 0) { scene.remove(b.pts); bursts.splice(i, 1); }
    }
    // 집 통통
    Object.keys(houses).forEach((no) => {
      const h = houses[no]; if (!h.bounce) return;
      const t = (now - h.bounce) / 1400; if (t > 1) { h.group.position.y = 0; h.bounce = 0; return; }
      h.group.position.y = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 1.6;
    });
    // 카메라
    if (opt.autoSway !== false) sway = Math.sin(now / 9000) * 0.42 + userYaw; else sway = userYaw;
    const goal = camGoal();
    if (camT < 1 && camFrom) {
      camT = Math.min(1, camT + dt / 1.6); const e = camT * camT * (3 - 2 * camT);
      camera.position.lerpVectors(camFrom.p, goal.p, e); look.lerpVectors(camFrom.l, goal.l, e);
    } else { camera.position.lerp(goal.p, 0.05); look.lerp(goal.l, 0.05); }
    camera.lookAt(look);
    composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function dispose() { alive = false; ro.disconnect(); renderer.dispose(); renderer.domElement.remove(); }
  return { setItems, setVillages, setView, setNames, bounceHouse, dispose };
}

/* ── 캔버스로 만드는 그림(글자·카드·이모지) ── */
function cnt(o) { return Object.keys(o || {}).length; }
function makeCanvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, c);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
function wrapText(x, text, maxW) {
  const out = []; let line = '';
  for (const ch of String(text)) { if (ch === '\n') { out.push(line); line = ''; continue; } if (x.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch; }
  if (line) out.push(line); return out;
}
function cardTex(it) {
  return makeCanvasTex(512, 384, (x) => {
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
    roundRect(x, 18, 14, 476, 350, 26); x.fillStyle = it.c || '#fff6d8'; x.fill();
    x.shadowColor = 'transparent';
    x.fillStyle = '#c8102e'; x.font = '900 30px ' + FONT; x.fillText('💌', 40, 62);
    x.fillStyle = '#2a2a2a'; x.font = '700 38px ' + FONT;
    wrapText(x, it.txt || '', 420).slice(0, 5).forEach((l, i) => x.fillText(l, 46, 118 + i * 48));
    x.fillStyle = '#8c1c2b'; x.font = '800 30px ' + FONT; x.textAlign = 'right'; x.fillText('From. ' + (it.n || ''), 470, 340);
  });
}
function emojiTex(e) { return makeCanvasTex(256, 256, (x) => { x.font = '200px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 128, 140); }); }
function makeTag(name) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeCanvasTex(256, 72, (x) => {
    roundRect(x, 4, 6, 248, 60, 30); x.fillStyle = 'rgba(255,255,255,.92)'; x.fill();
    x.fillStyle = '#17402f'; x.font = '800 34px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name || '', 128, 38);
  }), transparent: true, depthWrite: false, color: 0xe6e6e6 }));
  s.scale.set(1.0, 0.28, 1); return s;
}
function makeLabel(name, info, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeCanvasTex(512, 200, (x) => {
    roundRect(x, 8, 8, 496, 184, 40); x.fillStyle = 'rgba(255,255,255,.95)'; x.fill();
    x.lineWidth = 10; x.strokeStyle = '#' + color.toString(16).padStart(6, '0'); x.stroke();
    x.fillStyle = '#17402f'; x.font = '900 64px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name + '네 마을', 256, 74);
    x.fillStyle = '#444'; x.font = '700 48px ' + FONT; x.fillText(info, 256, 148);
  }), transparent: true, depthWrite: false, color: 0xe6e6e6 }));
  s.scale.set(4.2, 1.64, 1); return s;
}
