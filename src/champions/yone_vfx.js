/* yone_vfx.js — 120차: 요네 스킬 이펙트(원작 텍스처 + 공식 스킬 영상 대조). garen_vfx.js와 같은 방식(tex_fx.js).
 * 텍스처: assets/lolvfx/assets/characters/yone/skins/base/particles (CommunityDragon 원작 파일 75개).
 * 공식 Q 영상(Riot 챔피언 페이지 ability_0777_Q1)으로 본 모습:
 *  - Q 찌르기: 요네 앞으로 청록색 칼날 빛줄기가 사거리 끝까지 뻗었다(밑동 굵고 끝 가늘게) 0.25초쯤 사라지고, 맞은 적에게 청록 별빛 섬광 + 옆으로 긴 불꽃.
 *  - 2중첩(폭풍 구름): 요네 발밑에 희푸른 바람이 소용돌이친다(3타를 쓸 때까지).
 *  - Q3: 돌진 앞쪽에 커다란 희푸른 바람 초승달 + 흙먼지, 그 방향으로 회오리가 날아간다.
 * W·E·R은 공식 영상을 받지 못해(네트워크 허용 뒤 다운로드가 권한 검사에 막힘) 원작 텍스처 이름·모양과 스킬 설명으로 구성했다:
 *  - W: 원뿔 범위로 흙·바람이 쓸려 나가는 지면 자국(w_groundswipe) + 흰 베기 호, 보호막 구체(w_shield).
 *  - E: 돌진 잔상(e_dash_back) 붉은·보랏빛, 남겨진 몸 둘레 먹(수묵) 타이머 고리(e_timer_sumi-e - 5초 동안 줄어듦), 복귀 때 붉은 베기(e_slice) 섬광.
 *  - R: 범위 직선을 따라 희푸른 지면 베기 자국(r_ground) + 블링크 지점 고리 섬광, 0.3초 뒤 돌풍(바람 줄기가 블링크 지점 쪽으로 몰려감).
 * 온라인: netMirror(obj, { via: [요네, '_yoneFx', 종류, 인자…] }).
 */
const YONE_FX_DIR = 'assets/characters/yone/skins/base/particles/';
const YFX = (n) => YONE_FX_DIR + n;
TEX_FX_PRELOAD.yone = ['yone_q_sword.png', 'yone_base_q_wind_hit_flash.png', 'yone_base_star_flare.png', 'yone_base_spark_horizontal.png', 'yone_base_air_swoosh.png', 'yone_base_wind_blend.png',
  'yone_base_glow_ring_edge.png', 'yone_base_smoke_8x8.png', 'yone_base_wind_horizontal.png', 'yone_base_mis_air_streaks.png', 'yone_base_w_groundswipe_01.png', 'yone_base_slash_horizontal.png',
  'yone_base_w_shield.png', 'yone_base_e_dash_back.png', 'yone_base_e_timer_sumi-e.png', 'yone_base_e_timer_glow.png', 'yone_base_e_slice.png', 'yone_base_e_mark.png', 'yone_base_r_ground.png',
  'yone_base_r_ground_soft.png', 'yone_base_ring_impact.png', 'yone_base_impact_flare.png', 'yone_base_glow_solid.png', 'yone_base_trail_horizontal.png'].map(YFX);
const _yfxV = (p) => (p && p.isVector3 ? p : new THREE.Vector3(p ? p.x : 0, p ? p.y : 0, p ? p.z : 0));
// 바닥에 눕힌 띠: 그림의 가로(+X)가 dir을 향하고, 시작점이 origin(len 길이만큼 앞으로).
function yfxStrip(path, len, width, dir, opts = {}) {
  const geo = new THREE.PlaneGeometry(len, width); geo.translate(len / 2, 0, 0);
  const m = new THREE.Mesh(geo, texFxMaterial(path, opts));
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-dir.z, dir.x);
  m.position.y = opts.y != null ? opts.y : 0.05; m.renderOrder = opts.renderOrder != null ? opts.renderOrder : 4;
  return m;
}
// 바닥에 눕힌 부채꼴 그림: 그림 아래 가운데(꼭짓점)가 origin, 위(+Y)가 dir.
function yfxFan(path, size, dir, opts = {}) {
  const geo = new THREE.PlaneGeometry(size, size); geo.translate(0, size / 2, 0);
  const m = new THREE.Mesh(geo, texFxMaterial(path, opts));
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-dir.x, -dir.z);
  m.position.y = opts.y != null ? opts.y : 0.04; m.renderOrder = 3;
  return m;
}
CharacterController.prototype._yoneFx = function(kind, a, b) {
  const fx = typeof getTexFx === 'function' ? getTexFx() : null; if (!fx) return null;
  const f = this['_yfx_' + kind]; return typeof f === 'function' ? f.call(this, fx, a, b) : null;
};
CharacterController.prototype._yoneFxPlay = function(kind, a, b) {
  const obj = this._yoneFx(kind, a, b);
  if (obj && typeof netMirror === 'function') netMirror(obj, { via: [this, '_yoneFx', kind, a, b] });
  return obj;
};
const Y_CYAN = () => new THREE.Color(0.45, 1.6, 1.9), Y_WIND = () => new THREE.Color(1.2, 1.5, 1.7), Y_RED = () => new THREE.Color(1.9, 0.35, 0.45), Y_VIOLET = () => new THREE.Color(1.1, 0.5, 1.8);

/* ---------- Q ---------- */
// 찌르기: 사거리(450) 끝까지 청록 칼날 빛줄기.
CharacterController.prototype._yfx_qStab = function(fx, origin, dir) {
  // 공식 영상 대조(121차): 가는 선이 아니라 요네 몸통 폭만 한 반투명 청록 바람 띠가 앞으로 뻗고, 그 안에 평행한 바람 줄 여러 개가 흐른다.
  const o = _yfxV(origin), d = _yfxV(dir).clone().setY(0).normalize(), U = BASE_UNIT;
  const q = (this._champData() && this._champData().Q) || {};
  const L = lolRangeToWorld(q.range || 450), W = U * 1.25;
  const side = new THREE.Vector3(-d.z, 0, d.x);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const band = yfxStrip(YFX('yone_base_wispy_horizontal_blend.png'), L, W, d, { additive: true, color: new THREE.Color(0.25, 0.9, 1.1), opacity: 0, y: 0.75 * U });
  const glow = yfxStrip(YFX('yone_q_sword.png'), L * 0.9, W * 0.9, d, { additive: true, color: new THREE.Color(0.5, 1.4, 1.6), opacity: 0, y: 0.78 * U });
  const lines = [];
  for (let k = 0; k < 4; k++) {
    const ln = yfxStrip(YFX('yone_base_air_trail.png'), L * (0.75 + 0.2 * Math.random()), U * 0.22, d, { additive: true, color: new THREE.Color(1.1, 1.7, 1.9), opacity: 0, y: (0.7 + 0.05 * k) * U });
    ln.position.x = side.x * (k - 1.5) * W * 0.22; ln.position.z = side.z * (k - 1.5) * W * 0.22; ln.userData.d = k * 0.02; lines.push(ln);
  }
  g.add(band, glow, ...lines);
  fx.add({ obj: g, life: 0.4, update: (e, dt, k) => {
    const t = e.t, a = t < 0.06 ? t / 0.06 : Math.max(0, 1 - (t - 0.06) / 0.3);
    band.material.opacity = 0.75 * a; glow.material.opacity = 0.45 * a;
    const grow = Math.min(1, t / 0.08); band.scale.set(grow, 1 + 0.25 * k, 1); glow.scale.set(grow, 1, 1);
    for (const ln of lines) { const b = Math.max(0, Math.min(1, (t - ln.userData.d) / 0.08)); ln.scale.set(b, 1, 1); ln.material.opacity = 0.8 * a * b; }
  } });
  return g;
};
// 적중 섬광(청록 별빛 + 옆으로 긴 불꽃).
CharacterController.prototype._yfx_qHit = function(fx, pos, dir) {
  const p = _yfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, U * 0.9, p.z);
  const flash = texFxSprite(YFX('yone_base_q_wind_hit_flash.png'), U * 2.0, { additive: true, color: Y_CYAN(), opacity: 1, overlay: true });
  const star = texFxSprite(YFX('yone_base_star_flare.png'), U * 1.6, { additive: true, color: new THREE.Color(1.5, 1.9, 2.0), opacity: 1, overlay: true });
  g.add(flash, star);
  fx.add({ obj: g, life: 0.28, update: (e, dt, k) => {
    flash.material.opacity = 1 - k; star.material.opacity = Math.max(0, 1 - k * 1.6);
    flash.scale.set(U * 2.6 * (0.8 + 0.5 * k), U * 1.2 * (0.8 + 0.3 * k), 1); star.material.rotation = k * 0.8;
  } });
  return g;
};
// 2중첩(폭풍 구름): 발밑에 희푸른 바람 소용돌이 - 3타를 쓰거나 중첩이 사라질 때까지.
CharacterController.prototype._yfx_qReady = function(fx) {
  const U = BASE_UNIT, self = this, g = new THREE.Group();
  const s1 = texFxGroundQuad(YFX('yone_base_wind_blend.png'), U * 2.2, { additive: true, color: Y_WIND(), opacity: 0, y: 0.06 });
  const s2 = texFxGroundQuad(YFX('yone_base_air_swoosh.png'), U * 1.9, { additive: true, color: Y_WIND(), opacity: 0, y: 0.07 });
  const ring = texFxGroundQuad(YFX('yone_base_glow_ring_edge.png'), U * 1.8, { additive: true, color: Y_CYAN(), opacity: 0, y: 0.065 });
  g.add(ring, s1, s2);
  const ready = () => self.championId === 'yone' && self._yone && self._yone.qStacks >= 2;
  fx.add({ obj: g, life: 0.6, until: ready, update: (e, dt, k) => {
    if (self.championId !== 'yone' || texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.set(self.root.position.x, 0, self.root.position.z);
    const on = ready() ? Math.min(1, e.t / 0.2) : Math.max(0, 1 - (e.t - 0.3) / 0.3);
    s1.rotation.z += dt * 4; s2.rotation.z -= dt * 6;
    s1.material.opacity = 0.55 * on; s2.material.opacity = 0.7 * on; ring.material.opacity = 0.35 * on * (0.8 + 0.2 * Math.sin(performance.now() / 120));
  } });
  return g;
};
// Q3: 돌진 앞 바람 초승달 + 흙먼지, 회오리가 돌풍 사거리(1050)까지.
CharacterController.prototype._yfx_q3 = function(fx, origin, dir) {
  const o = _yfxV(origin), d = _yfxV(dir).clone().setY(0).normalize(), U = BASE_UNIT, self = this;
  const q = (this._champData() && this._champData().Q) || {};
  const total = lolRangeToWorld(q.missileRange || 1050), dashL = lolRangeToWorld(q.dashRange || 450), speed = lolRangeToWorld(q.dashSpeed || 1500);
  const g = new THREE.Group();
  // 초승달: 고리 그림(glow_ring_edge)을 앞쪽 150°만 남긴 부채꼴에 입혀 둥근 바람 호로(공식 영상의 돌진 앞 희푸른 호).
  const crescent = new THREE.Mesh(new THREE.CircleGeometry(U * 1.7, 48, Math.PI / 2 - 1.31, 2.62), texFxMaterial(YFX('yone_base_glow_ring_edge.png'), { additive: true, color: new THREE.Color(1.5, 1.8, 2.0), opacity: 0 }));
  crescent.rotation.x = -Math.PI / 2; crescent.rotation.z = Math.atan2(-d.x, -d.z); crescent.renderOrder = 5;
  const crescent2 = new THREE.Mesh(new THREE.CircleGeometry(U * 1.45, 48, Math.PI / 2 - 1.1, 2.2), texFxMaterial(YFX('yone_base_glow_ring_edge.png'), { additive: true, color: Y_CYAN(), opacity: 0 }));
  crescent2.rotation.copy(crescent.rotation); crescent2.renderOrder = 5;
  const tornado = new THREE.Group();
  const tw = [];
  for (let i = 0; i < 3; i++) {
    const t = texFxPillar(YFX(i === 1 ? 'yone_base_spark_vertical.png' : 'yone_base_streaks_vertical.png'), { additive: true, color: new THREE.Color(1.3, 1.6, 1.9), opacity: 0 }); // 가장자리가 부드러운 세로 줄무늬
    t.userData.ph = i * 2.1; tw.push(t); tornado.add(t);
  }
  const streak = yfxStrip(YFX('yone_base_mis_air_streaks.png'), U * 2.2, U * 1.2, d.clone().negate(), { additive: true, color: Y_WIND(), opacity: 0, y: 0.6 * U });
  tornado.add(streak);
  g.add(crescent, crescent2, tornado);
  const dust = [];
  for (let i = 0; i < 6; i++) {
    const s = texFxSprite(YFX('yone_base_smoke_8x8.png'), U * 1.1, { color: new THREE.Color(0.2, 0.19, 0.18), opacity: 0, frame: [8, 8, (i * 7) % 64] });
    s.userData.at = (i / 6) * dashL; dust.push(s); g.add(s);
  }
  const dur = total / speed;
  fx.add({ obj: g, life: dur + 0.35, update: (e, dt, k) => {
    const t = e.t, dist = Math.min(total, t * speed);
    // 초승달: 요네 몸 앞(돌진하는 동안)
    const yp = self.root ? self.root.position : o;
    crescent.position.set(yp.x, 0.5 * U, yp.z); crescent2.position.set(yp.x, 0.45 * U, yp.z);
    const ca = t < dashL / speed ? Math.min(1, t / 0.05) : Math.max(0, 1 - (t - dashL / speed) / 0.15);
    crescent.material.opacity = 0.95 * ca; crescent2.material.opacity = 0.6 * ca;
    // 회오리
    tornado.position.set(o.x + d.x * dist, 0, o.z + d.z * dist);
    const ta = t < dur ? Math.min(1, t / 0.08) : Math.max(0, 1 - (t - dur) / 0.3);
    for (const p of tw) { p.scale.set(U * (0.9 + 0.25 * Math.sin(t * 20 + p.userData.ph)), U * 2.4, 1); p.material.opacity = 0.7 * ta; p.rotation.y += dt * 12; texFxFaceCamera(p); }
    streak.material.opacity = 0.6 * ta;
    for (const s of dust) { const a = (t * speed - s.userData.at) / (U * 3); s.position.set(o.x + d.x * s.userData.at, U * 0.25 + Math.max(0, a) * U * 0.2, o.z + d.z * s.userData.at); s.material.opacity = a > 0 ? Math.max(0, 0.35 * (1 - a)) : 0; }
  } });
  return g;
};

/* ---------- W ---------- */
CharacterController.prototype._yfx_wSlash = function(fx, origin, dir) {
  const o = _yfxV(origin), d = _yfxV(dir).clone().setY(0).normalize(), U = BASE_UNIT;
  const w = (this._champData() && this._champData().W) || {};
  const R = lolRangeToWorld(w.range || 600);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const swipe = yfxFan(YFX('yone_base_w_groundswipe_01.png'), R * 1.15, d, { color: new THREE.Color(1.0, 0.92, 0.82), opacity: 0 });
  const wind = yfxFan(YFX('yone_base_w_groundswipe_01.png'), R * 1.05, d, { additive: true, color: new THREE.Color(1.0, 1.3, 1.6), opacity: 0, y: 0.05 });
  // 베기 호: 원뿔 각도(80°)만큼의 둥근 호(고리 그림을 부채꼴에 입힘) - 예전 판(slash_horizontal)은 흰 덩어리로 보였다.
  const half = THREE.MathUtils.degToRad((w.angleDeg || 80) / 2 + 8);
  const arc = new THREE.Mesh(new THREE.CircleGeometry(U * 2.2, 40, Math.PI / 2 - half, half * 2), texFxMaterial(YFX('yone_base_glow_ring_edge.png'), { additive: true, color: new THREE.Color(1.6, 1.8, 2.0), opacity: 0 }));
  arc.rotation.x = -Math.PI / 2; arc.rotation.z = Math.atan2(-d.x, -d.z); arc.position.y = 0.7 * U; arc.renderOrder = 5;
  g.add(swipe, wind, arc);
  fx.add({ obj: g, life: 0.7, update: (e, dt, k) => {
    const grow = Math.min(1, k / 0.18);
    swipe.scale.set(grow, grow, 1); wind.scale.set(grow, grow, 1);
    swipe.material.opacity = 1.0 * (k < 0.18 ? 1 : Math.max(0, 1 - (k - 0.4) / 0.6));
    wind.material.opacity = 0.85 * (k < 0.18 ? 1 : Math.max(0, 1 - (k - 0.18) / 0.4));
    arc.material.opacity = k < 0.08 ? k / 0.08 : Math.max(0, 1 - (k - 0.08) / 0.25); arc.scale.setScalar(0.8 + 0.5 * Math.min(1, k / 0.2));
  } });
  return g;
};
// 보호막 구체(보호막이 있는 동안).
CharacterController.prototype._yfx_wShield = function(fx) {
  const U = BASE_UNIT, self = this, g = new THREE.Group();
  const bubble = texFxSprite(YFX('yone_base_w_shield.png'), U * 2.4, { additive: true, color: new THREE.Color(0.8, 1.3, 1.8), opacity: 0 });
  g.add(bubble);
  const has = () => self.championId === 'yone' && Array.isArray(self._shields) ? self._shields.some((s) => s && s.id === 'yoneW' && s.amount > 0) : false;
  fx.add({ obj: g, life: 1.5, update: (e, dt, k) => {
    if (texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.set(self.root.position.x, U * 0.9, self.root.position.z);
    bubble.material.opacity = (k < 0.1 ? k / 0.1 : k > 0.8 ? (1 - k) / 0.2 : 1) * 0.55 * (0.85 + 0.15 * Math.sin(performance.now() / 90));
    bubble.material.rotation += dt * 0.8;
  } });
  return g;
};

/* ---------- E ---------- */
// 돌진(시전 지점 → 300 앞) 붉은·보랏빛 잔상 + 남겨진 몸 둘레 수묵 타이머 고리.
CharacterController.prototype._yfx_eOut = function(fx, castPos, bodyPos) {
  const c = _yfxV(castPos), b = _yfxV(bodyPos), U = BASE_UNIT, self = this;
  const d = new THREE.Vector3(c.x - b.x, 0, c.z - b.z); const len = d.length() || 1; d.divideScalar(len);
  const e = (this._champData() && this._champData().E) || {};
  const g = new THREE.Group(); g.position.set(c.x, 0, c.z);
  const streak = yfxStrip(YFX('yone_base_e_dash_back.png'), lolRangeToWorld(e.range || 300) * 1.1, U * 1.3, d, { additive: true, color: Y_VIOLET(), opacity: 0, y: 0.7 * U });
  g.add(streak);
  const ringG = new THREE.Group(); g.add(ringG);
  const ring = texFxGroundQuad(YFX('yone_base_e_timer_sumi-e.png'), U * 2.0, { additive: true, color: Y_RED(), opacity: 0, y: 0.06 });
  const glow = texFxGroundQuad(YFX('yone_base_e_timer_glow.png'), U * 2.1, { additive: true, color: new THREE.Color(1.4, 0.35, 0.5), opacity: 0, y: 0.065 });
  ringG.add(glow, ring);
  const spiritOn = () => self.championId === 'yone' && self._yone && self._yone.eSpirit;
  const dur = e.spiritFormDuration || 5;
  fx.add({ obj: g, life: dur + 0.4, update: (fxe, dt, k) => {
    const t = fxe.t;
    streak.material.opacity = t < 0.08 ? t / 0.08 : Math.max(0, 1 - (t - 0.08) / 0.35);
    const sp = spiritOn();
    if (!sp && t > 0.3) { ring.material.opacity *= 0.8; glow.material.opacity *= 0.8; if (ring.material.opacity < 0.02) fxe.dead = true; return; }
    const bp = sp ? sp.bodyPos : b; ringG.position.set(bp.x - c.x, 0, bp.z - c.z);
    const left = Math.max(0, 1 - t / dur);
    ring.material.opacity = 0.85; glow.material.opacity = 0.45 * (0.8 + 0.2 * Math.sin(performance.now() / 150));
    ring.scale.setScalar(0.55 + 0.45 * left); ring.rotation.z -= dt * 0.6; // 남은 시간만큼 고리가 줄어든다
  } });
  return g;
};
// 복귀: 몸 자리에 붉은 베기 섬광.
CharacterController.prototype._yfx_eReturn = function(fx, pos) {
  const p = _yfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, U * 0.9, p.z);
  const slice = texFxSprite(YFX('yone_base_slash_horizontal.png'), U * 2.6, { additive: true, color: Y_RED(), opacity: 1, overlay: true }); // (e_slice는 자르기용 삼각 가림막 그림이라 쓰지 않는다)
  const flare = texFxSprite(YFX('yone_base_impact_flare.png'), U * 1.8, { additive: true, color: new THREE.Color(1.8, 0.6, 1.2), opacity: 1, overlay: true });
  slice.material.rotation = Math.PI / 4; g.add(slice, flare);
  fx.add({ obj: g, life: 0.35, update: (e, dt, k) => { slice.material.opacity = 1 - k; flare.material.opacity = Math.max(0, 1 - k * 1.5); flare.material.rotation = k; slice.scale.set(U * 2.6 * (0.8 + 0.5 * k), U * 0.9, 1); } });
  return g;
};

/* ---------- R ---------- */
// 시전 끝: 범위 직선(사거리·폭)을 따라 희푸른 지면 베기 자국 + 블링크 지점 고리 섬광.
CharacterController.prototype._yfx_rSlash = function(fx, origin, blinkPos) {
  const o = _yfxV(origin), bp = _yfxV(blinkPos), U = BASE_UNIT;
  const r = (this._champData() && this._champData().R) || {};
  const d = new THREE.Vector3(bp.x - o.x, 0, bp.z - o.z); const L = Math.max(U, d.length()); d.divideScalar(L);
  const W = lolRangeToWorld(r.width || 225);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const ground = yfxStrip(YFX('yone_base_r_ground.png'), L, W * 1.1, d, { additive: true, color: new THREE.Color(1.1, 1.5, 1.9), opacity: 0, y: 0.05 });
  ground.geometry.rotateZ(0); // 그림은 세로 띠라 아래에서 돌려 쓴다
  const g2 = yfxStrip(YFX('yone_base_slash_horizontal.png'), L, W * 0.55, d, { additive: true, color: new THREE.Color(1.6, 1.8, 2.0), opacity: 0, y: 0.8 * U });
  const ringFx = texFxSprite(YFX('yone_base_ring_impact.png'), U * 2.8, { additive: true, color: new THREE.Color(1.2, 1.5, 1.9), opacity: 0, overlay: true });
  ringFx.position.set(bp.x - o.x, U * 0.9, bp.z - o.z);
  g.add(ground, g2, ringFx);
  // r_ground 그림은 세로 방향 띠 - 띠의 긴 축이 진행 방향이 되도록 UV를 90° 돌린다.
  const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, 1 - v, u); } uv.needsUpdate = true;
  fx.add({ obj: g, life: 1.3, update: (e, dt, k) => {
    const t = e.t;
    g2.material.opacity = t < 0.05 ? t / 0.05 : Math.max(0, 1 - (t - 0.05) / 0.2);
    ground.material.opacity = t < 0.06 ? t / 0.06 * 0.9 : t < 0.7 ? 0.9 : Math.max(0, 0.9 * (1 - (t - 0.7) / 0.6));
    ringFx.material.opacity = t < 0.05 ? t / 0.05 : Math.max(0, 1 - (t - 0.05) / 0.3); ringFx.scale.setScalar(U * 2.8 * (0.7 + 0.6 * Math.min(1, t / 0.3)));
  } });
  return g;
};
// 0.3초 뒤 돌풍: 바람 줄기들이 블링크 지점 쪽으로 몰려간다(붉은·푸른).
CharacterController.prototype._yfx_rGust = function(fx, origin, blinkPos) {
  const o = _yfxV(origin), bp = _yfxV(blinkPos), U = BASE_UNIT;
  const r = (this._champData() && this._champData().R) || {};
  const d = new THREE.Vector3(bp.x - o.x, 0, bp.z - o.z); const L = Math.max(U, d.length()); d.divideScalar(L);
  const side = new THREE.Vector3(-d.z, 0, d.x), W = lolRangeToWorld(r.width || 225);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const gusts = [];
  for (let i = 0; i < 7; i++) {
    const col = i % 2 ? Y_RED() : Y_WIND();
    const s = yfxStrip(YFX('yone_base_wind_horizontal.png'), U * 2.6, U * 0.8, d, { additive: true, color: col, opacity: 0, y: (0.3 + 0.15 * (i % 3)) * U });
    s.userData.lat = ((i / 6) - 0.5) * W; s.userData.delay = Math.random() * 0.08; gusts.push(s); g.add(s);
  }
  fx.add({ obj: g, life: 0.6, update: (e, dt, k) => {
    for (const s of gusts) {
      const a = Math.max(0, Math.min(1, (e.t - s.userData.delay) / 0.4));
      const along = a * (L - U * 2.6);
      s.position.set(d.x * along + side.x * s.userData.lat * (1 - a * 0.7), s.position.y, d.z * along + side.z * s.userData.lat * (1 - a * 0.7));
      s.material.opacity = a <= 0 ? 0 : Math.sin(a * Math.PI) * 0.85;
    }
  } });
  return g;
};
