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
  'yone_base_r_ground_soft.png', 'yone_base_ring_impact.png', 'yone_base_glow_vertical.png', 'yone_base_w_groundswipe_erode_01.png', 'aura_self.png', 'yone_base_cross_stars.png', 'yone_base_demon_trail_rotate.png', 'yone_base_demon_trail4.png', 'yone_base_impact_flare.png', 'yone_base_glow_solid.png', 'yone_base_trail_horizontal.png'].map(YFX);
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
/* ---------- 121차: 원작 파티클 정의(이펙트 파츠) 재생 ----------
 * CommunityDragon의 요네 skin0.bin(VfxSystemDefinitionData 41개 - Yone_Base_Q1_Slash, W_Slash, E_Timer, R_Cas_Warning_Enemy …)을
 * assets/lolvfx/data/yone_skin0.vfx.json에 그대로 두고, 89차 원작 파티클 엔진(src/vfx/lol_vfx_engine.js, 전역 lolVfx)으로 재생한다.
 * 엔진이 아직 못 그리는 것: 메시 입자(.scb - CommunityDragon에 파일이 없어 받지 못함). 그 부분만 아래 tex_fx 근사로 채운다. */
let _yoneVfxState = 0; // 0 아직, 1 불러오는 중, 2 준비됨, -1 실패
function yoneVfxEnsureLoaded() {
  if (_yoneVfxState !== 0 || typeof lolVfx === 'undefined' || typeof fetch !== 'function') return;
  _yoneVfxState = 1;
  fetch('assets/lolvfx/data/yone_skin0.vfx.json').then((r) => r.json()).then((j) => { lolVfx.register(j); _yoneVfxState = 2; })
    .catch((e) => { console.warn('[YONE VFX] 원작 정의를 불러오지 못함', e); _yoneVfxState = -1; });
}
function yoneVfxReady() { return _yoneVfxState === 2 && typeof lolVfx !== 'undefined' && !!lolVfx.find('Yone_Base_Q1_Slash'); }
const _yoneQuatFromDir = (d) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(d.x, d.z));
// 원작 시스템 하나 재생. where: Object3D(따라감) | Vector3. dir: 방향(없으면 그 Object3D 방향). 반환: 시스템(없으면 null).
CharacterController.prototype._yoneOrig = function(name, where, dir, extra = {}) {
  if (!yoneVfxReady()) return null;
  const opts = Object.assign({}, extra);
  if (where && where.isObject3D) { const o3 = where; opts.attach = () => { const q = o3.getWorldQuaternion(new THREE.Quaternion()); const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0); return { position: o3.getWorldPosition(new THREE.Vector3()), quaternion: _yoneQuatFromDir(f.lengthSq() > 1e-8 ? f.normalize() : new THREE.Vector3(0, 0, 1)) }; }; }
  else if (where) { opts.position = _yfxV(where).clone(); const f = dir ? _yfxV(dir) : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root ? this.root.quaternion : new THREE.Quaternion()); opts.quaternion = _yoneQuatFromDir(f); }
  if (dir && where && where.isObject3D) { const q = _yoneQuatFromDir(dir); const o3 = where; opts.attach = () => ({ position: o3.getWorldPosition(new THREE.Vector3()), quaternion: q }); }
  return lolVfx.spawn(name, opts);
};
// 원작 시스템 묶음을 tex_fx 자리표에 묶는다(수명·온라인 복제·정리용). stopWhen()이 참이 되면 부드럽게 멈춘다.
function yoneOrigGroup(fx, systems, life, stopWhen) {
  const g = new THREE.Group();
  const list = systems.filter(Boolean);
  fx.add({ obj: g, life, onEnd: () => { for (const s of list) s.stop(false); }, update: (e) => {
    if (stopWhen && stopWhen()) { for (const s of list) s.stop(false); e.dead = true; }
  } });
  return g;
}
CharacterController.prototype._yoneFx = function(kind, a, b) {
  const fx = typeof getTexFx === 'function' ? getTexFx() : null; if (!fx) return null;
  yoneVfxEnsureLoaded();
  const fo = this['_yorig_' + kind];
  if (typeof fo === 'function' && yoneVfxReady()) { const r = fo.call(this, fx, a, b); if (r) return r; }
  const f = this['_yfx_' + kind]; return typeof f === 'function' ? f.call(this, fx, a, b) : null; // 원작 정의를 아직 못 불러왔으면 예전 근사
};
CharacterController.prototype._yoneFxPlay = function(kind, a, b) {
  const obj = this._yoneFx(kind, a, b);
  if (obj && typeof netMirror === 'function') netMirror(obj, { via: [this, '_yoneFx', kind, a, b] });
  return obj;
};
const _yd = (a, b) => { const d = new THREE.Vector3(b.x - a.x, 0, b.z - a.z); return d.lengthSq() > 1e-8 ? d.normalize() : new THREE.Vector3(0, 0, 1); };
// Q
CharacterController.prototype._yorig_qStab = function(fx, origin, dir) { return yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_Q1_Slash', origin, _yfxV(dir))], 1.0); };
CharacterController.prototype._yorig_qHit = function(fx, pos) { return yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_Q1_Tar', pos)], 1.0); };
CharacterController.prototype._yorig_qReady = function(fx) {
  const self = this;
  const r = this._yfx_qReady(fx); // Q3_Ready_Buf는 전부 메시 입자 - 발밑 바람은 근사로 둔다
  return r;
};
CharacterController.prototype._yorig_q3 = function(fx, origin, dir) {
  const o = _yfxV(origin), d = _yfxV(dir).clone().setY(0).normalize();
  const q = (this._champData() && this._champData().Q) || {};
  const total = lolRangeToWorld(q.missileRange || 1050), speed = lolRangeToWorld(q.dashSpeed || 1500);
  const mover = new THREE.Object3D(); mover.position.copy(o); mover.quaternion.copy(_yoneQuatFromDir(d)); scene.add(mover);
  const sys = [this._yoneOrig('Yone_Base_Q3_Dash_Tell', o, d), this._yoneOrig('Yone_Base_Q3_Dash_Mis_Child', mover)];
  const g = yoneOrigGroup(fx, sys, total / speed + 0.8);
  const t0 = performance.now();
  fx.add({ obj: new THREE.Group(), life: total / speed + 0.8, onEnd: () => { if (mover.parent) mover.parent.remove(mover); }, update: () => {
    const dist = Math.min(total, (performance.now() - t0) / 1000 * speed); mover.position.set(o.x + d.x * dist, o.y, o.z + d.z * dist);
    if (dist >= total) for (const s of sys) if (s) s.stop(false);
  } });
  return g;
};
CharacterController.prototype._yorig_q3Hit = function(fx, pos) { return yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_Q3_Knockup', pos)], 1.2); };
// W
CharacterController.prototype._yorig_wSlash = function(fx, origin, dir) {
  const d = _yfxV(dir);
  const sys = [this._yoneOrig('Yone_Base_W_Cas', origin, d), this._yoneOrig('Yone_Base_W_Slash', origin, d), this._yoneOrig('Yone_Base_W_Sword_Trail', this.root, d)];
  // W_Slash는 메시 입자(쓸림 판)가 많아 근사 쓸림을 함께 그린다
  const approx = this._yfx_wSlash(fx, origin, dir);
  const g = yoneOrigGroup(fx, sys, 1.4); if (approx) g.add(approx); return g;
};
CharacterController.prototype._yorig_wHit = function(fx, pos) { return yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_W_Tar', pos)], 1.0); };
CharacterController.prototype._yorig_wShield = function(fx) {
  const self = this;
  const sys = [this._yoneOrig('Yone_Base_W_Shield', this.root)];
  const approx = this._yfx_wShield(fx); // 구체(W_Shield.scb)는 메시라 근사 구체를 함께
  const g = yoneOrigGroup(fx, sys, 1.6); if (approx) g.add(approx); return g;
};
// E
CharacterController.prototype._yorig_eOut = function(fx, castPos, bodyPos) {
  const self = this, c = _yfxV(castPos), b = _yfxV(bodyPos), d = _yd(b, c);
  const spirit = () => self.championId === 'yone' && self._yone && self._yone.eSpirit;
  const huskObj = (spirit() && spirit().husk && spirit().husk.outer) || null;
  const bodyAnchor = huskObj || (() => { const o = new THREE.Object3D(); o.position.copy(b); return o; })();
  const sys = [
    this._yoneOrig('Yone_Base_E_Dash', c, d), this._yoneOrig('Yone_Base_E_Dash_Head', this.root, d),
    this._yoneOrig('Yone_Base_E_Timer', bodyAnchor), this._yoneOrig('Yone_Base_E_Invulnerable_Buf', bodyAnchor),
    this._yoneOrig('Yone_Base_E_Beam', bodyAnchor, null, { target: () => (self.root ? self.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.9, 0)) : null) }),
    this._yoneOrig('Yone_Base_E_Demon_Trails', this.root), this._yoneOrig('Yone_Base_E_Demon_Head', this.root),
  ];
  const e = (this._champData() && this._champData().E) || {};
  return yoneOrigGroup(fx, sys, (e.spiritFormDuration || 5) + 0.6, () => !spirit());
};
CharacterController.prototype._yorig_eReturn = function(fx, pos) { return yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_E_Tar', pos)], 1.0); };
CharacterController.prototype._yorig_eDetonate = function(fx, pos) { return yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_E_Mark_Execute', pos), this._yoneOrig('Yone_Base_E_Mark_End', pos)], 1.4); };
// R
CharacterController.prototype._yorig_rWindup = function(fx, origin, dir) {
  const d = _yfxV(dir); const r = (this._champData() && this._champData().R) || {};
  const g = yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_R_Cas_Warning_Enemy', origin, d), this._yoneOrig('Yone_Base_R_Cas_Avatar', this.root, d)], (r.castTime || 0.75) + 0.2);
  const approx = this._yfx_rWindup(fx, origin, dir); if (approx) g.add(approx); // 경고 띠(R_Cas_Warning_Enemy)는 메시 입자라 근사 띠를 함께(공식 영상: 분홍 띠 + 자홍 가장자리)
  return g;
};
CharacterController.prototype._yorig_rSlash = function(fx, origin, blinkPos) {
  const o = _yfxV(origin), d = _yd(o, _yfxV(blinkPos));
  const sys = [this._yoneOrig('Yone_Base_R_Cas_Dust', o, d), this._yoneOrig('Yone_Base_R_Cas_Residual', o, d)];
  const approx = this._yfx_rSlash(fx, origin, blinkPos); // R_Cas_Dust 대부분이 메시라 근사를 함께
  const g = yoneOrigGroup(fx, sys, 2.0); if (approx) g.add(approx); return g;
};
CharacterController.prototype._yorig_rGust = function(fx, origin, blinkPos) { return this._yfx_rGust(fx, origin, blinkPos); };
CharacterController.prototype._yorig_rHit = function(fx, pos) { return yoneOrigGroup(fx, [this._yoneOrig('Yone_Base_R_Tar_Initial', pos), this._yoneOrig('Yone_Base_R_Tar_Residual', pos)], 2.0); };
// 평타 적중
CharacterController.prototype._yorig_baHit = function(fx, pos, crit) { return yoneOrigGroup(fx, [this._yoneOrig(crit ? 'Yone_Base_BA_Tar_Crit_0' + (1 + (Math.random() * 2 | 0)) : 'Yone_base_BA_Tar_0' + (1 + (Math.random() * 2 | 0)), pos)], 0.8); };
CharacterController.prototype._yfx_baHit = function() { return null; };
CharacterController.prototype._yfx_q3Hit = function() { return null; };
CharacterController.prototype._yfx_wHit = function() { return null; };
CharacterController.prototype._yfx_rHit = function() { return null; };
CharacterController.prototype._yorig_eMark = function(fx, target) {
  if (!target) return null;
  const self = this, anchor = new THREE.Object3D(); scene.add(anchor);
  const sys = [this._yoneOrig('Yone_Base_E_Mark_Tar', getWorldPosition(target).clone()), this._yoneOrig('Yone_Base_E_Mark', anchor)];
  const g = yoneOrigGroup(fx, sys, 6, () => !(self._yone && self._yone.eSpirit) || !(target.hp > 0));
  fx.add({ obj: new THREE.Group(), life: 6, onEnd: () => { if (anchor.parent) anchor.parent.remove(anchor); }, update: (e) => {
    const p = getWorldPosition(target); anchor.position.set(p.x, (target.labelHeight != null ? target.labelHeight : BASE_UNIT * 1.8) + 0.3, p.z);
    if (!(self._yone && self._yone.eSpirit) || !(target.hp > 0)) e.dead = true;
  } });
  return g;
};
CharacterController.prototype._yfx_eMark = function() { return null; };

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
// 121차: 공식 영상(ability_0777_W1) 대조 - 원뿔 범위로 진홍색 소용돌이 베기가 쓸고 지나가며 어두운 흙먼지가 남는다.
// 요네는 붉은 테두리의 분홍빛 반투명 구체 보호막을 두른다(1.5초).
CharacterController.prototype._yfx_wSlash = function(fx, origin, dir) {
  const o = _yfxV(origin), d = _yfxV(dir).clone().setY(0).normalize(), U = BASE_UNIT;
  const w = (this._champData() && this._champData().W) || {};
  const R = lolRangeToWorld(w.range || 600);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const dust = yfxFan(YFX('yone_base_w_groundswipe_01.png'), R * 1.1, d, { color: new THREE.Color(0.32, 0.22, 0.18), opacity: 0 });
  const red = yfxFan(YFX('yone_base_w_groundswipe_01.png'), R * 1.05, d, { additive: true, color: new THREE.Color(2.0, 0.05, 0.15), opacity: 0, y: 0.05 }); // (erode 그림은 사각 마스크라 쓰지 않는다)
  const half = THREE.MathUtils.degToRad((w.angleDeg || 80) / 2 + 6);
  const swirls = [];
  for (let k = 0; k < 4; k++) {
    const rr = R * (0.45 + 0.17 * k);
    const m = new THREE.Mesh(new THREE.RingGeometry(rr * 0.82, rr, 40, 1, Math.PI / 2 - half, half * 2), texFxMaterial(YFX('yone_base_wind_horizontal.png'), { additive: true, color: new THREE.Color(2.0, 0.25 + 0.1 * k, 0.4), opacity: 0 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-d.x, -d.z); m.position.y = (0.2 + 0.12 * k) * U; m.renderOrder = 5; m.userData.k = k; swirls.push(m); g.add(m);
  }
  g.add(dust, red);
  fx.add({ obj: g, life: 1.1, update: (e, dt, k) => {
    const t = e.t, grow = Math.min(1, t / 0.15);
    dust.scale.set(grow, grow, 1); red.scale.set(grow, grow, 1);
    red.material.opacity = t < 0.15 ? 0.9 : Math.max(0, 0.9 * (1 - (t - 0.15) / 0.35));
    dust.material.opacity = t < 0.15 ? t / 0.15 * 0.8 : Math.max(0, 0.8 * (1 - (t - 0.35) / 0.75));
    for (const m of swirls) { const a = Math.max(0, Math.min(1, (t - m.userData.k * 0.025) / 0.1)); m.material.opacity = a * Math.max(0, 1 - (t - 0.1) / 0.3); m.rotation.z += dt * (m.userData.k % 2 ? 1.5 : -1.5); }
  } });
  return g;
};
// 보호막 구체: 분홍빛 반투명 + 붉은 테두리(보호막이 있는 동안, 최대 1.5초).
CharacterController.prototype._yfx_wShield = function(fx) {
  const U = BASE_UNIT, self = this, g = new THREE.Group();
  const bubble = texFxSprite(YFX('yone_base_glow_solid.png'), U * 2.2, { additive: true, color: new THREE.Color(1.1, 0.25, 0.55), opacity: 0 });
  const shell = texFxSprite(YFX('yone_base_w_shield.png'), U * 2.3, { additive: true, color: new THREE.Color(1.9, 0.5, 0.9), opacity: 0 });
  const rim = texFxSprite(YFX('yone_base_glow_ring_edge.png'), U * 2.3, { additive: true, color: new THREE.Color(2.0, 0.2, 0.3), opacity: 0 });
  g.add(bubble, shell, rim);
  fx.add({ obj: g, life: 1.5, update: (e, dt, k) => {
    if (texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.set(self.root.position.x, U * 0.9, self.root.position.z);
    const a = (k < 0.08 ? k / 0.08 : k > 0.8 ? (1 - k) / 0.2 : 1);
    bubble.material.opacity = 0.45 * a; shell.material.opacity = 0.7 * a; rim.material.opacity = 0.9 * a * (0.85 + 0.15 * Math.sin(performance.now() / 90));
  } });
  return g;
};

/* ---------- E ---------- */
// 121차: 공식 영상(ability_0777_E1) 대조 - 남겨진 몸 발밑에 검은 먹 고리(붉은 빛이 섞임), 정신체 요네 발밑엔 붉은 빛,
// 몸과 정신체를 굵은 검붉은 연기 줄이 잇는다(줄은 yone.js _yoneUpdateSpiritBeam). 돌진 순간 붉은 잔상 섬광.
CharacterController.prototype._yfx_eOut = function(fx, castPos, bodyPos) {
  const c = _yfxV(castPos), b = _yfxV(bodyPos), U = BASE_UNIT, self = this;
  const d = new THREE.Vector3(c.x - b.x, 0, c.z - b.z); const len = d.length() || 1; d.divideScalar(len);
  const e = (this._champData() && this._champData().E) || {};
  const g = new THREE.Group(); g.position.set(c.x, 0, c.z);
  const streak = yfxStrip(YFX('yone_base_e_dash_back.png'), lolRangeToWorld(e.range || 300) * 1.1, U * 1.5, d, { additive: true, color: new THREE.Color(2.0, 0.2, 0.35), opacity: 0, y: 0.8 * U });
  g.add(streak);
  // 남겨진 몸: 검은 먹 고리(일반 섞기로 어둡게) + 고리 안쪽 붉은 초승달 빛
  const bodyG = new THREE.Group(); g.add(bodyG);
  const ink = texFxGroundQuad(YFX('yone_base_e_timer_sumi-e.png'), U * 1.9, { color: new THREE.Color(0.02, 0.0, 0.0), opacity: 0, y: 0.06 });
  const inkRed = texFxGroundQuad(YFX('yone_base_e_timer_sumi-e.png'), U * 1.75, { additive: true, color: new THREE.Color(1.8, 0.05, 0.15), opacity: 0, y: 0.065 });
  bodyG.add(ink, inkRed);
  // 정신체 발밑 붉은 빛
  const aura = texFxGroundQuad(YFX('aura_self.png'), U * 2.0, { additive: true, color: new THREE.Color(1.6, 0.05, 0.15), opacity: 0, y: 0.06 });
  g.add(aura);
  const spiritOn = () => self.championId === 'yone' && self._yone && self._yone.eSpirit;
  const dur = e.spiritFormDuration || 5;
  fx.add({ obj: g, life: dur + 0.6, update: (fxe, dt, k) => {
    const t = fxe.t;
    streak.material.opacity = t < 0.06 ? t / 0.06 : Math.max(0, 1 - (t - 0.06) / 0.3);
    const sp = spiritOn();
    if (!sp && t > 0.3) { for (const m of [ink, inkRed, aura]) m.material.opacity *= 0.82; if (ink.material.opacity < 0.02) fxe.dead = true; return; }
    const bp = sp ? sp.bodyPos : b; bodyG.position.set(bp.x - c.x, 0, bp.z - c.z);
    if (self.root) aura.position.set(self.root.position.x - c.x, 0.06, self.root.position.z - c.z);
    const left = Math.max(0, 1 - t / dur);
    ink.material.opacity = 0.9; inkRed.material.opacity = 0.75 * (0.8 + 0.2 * Math.sin(performance.now() / 160));
    inkRed.rotation.z -= dt * 0.8; ink.rotation.z = inkRed.rotation.z; inkRed.scale.setScalar(0.7 + 0.3 * left);
    aura.material.opacity = 0.7 * Math.min(1, t / 0.2);
  } });
  return g;
};
// 복귀: 몸 자리에 희푸른 베기 섬광(공식 영상 - 돌아오는 순간 하늘빛 검 궤적) + 붉은 십자 별빛.
CharacterController.prototype._yfx_eReturn = function(fx, pos) {
  const p = _yfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, U * 0.9, p.z);
  const slice = texFxSprite(YFX('yone_base_slash_horizontal.png'), U * 2.8, { additive: true, color: new THREE.Color(1.2, 1.6, 2.0), opacity: 1, overlay: true });
  const flare = texFxSprite(YFX('yone_base_star_flare.png'), U * 1.8, { additive: true, color: new THREE.Color(2.0, 0.3, 0.4), opacity: 1, overlay: true });
  slice.material.rotation = -0.4; g.add(slice, flare);
  fx.add({ obj: g, life: 0.4, update: (e, dt, k) => { slice.material.opacity = 1 - k; flare.material.opacity = Math.max(0, 1 - k * 1.5); flare.material.rotation = k; slice.scale.set(U * 2.8 * (0.8 + 0.5 * k), U * 1.0, 1); } });
  return g;
};
// 표식이 터질 때 대상 위에 붉은 X 섬광(공식 영상 4.25초쯤).
CharacterController.prototype._yfx_eDetonate = function(fx, pos) {
  const p = _yfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, U * 1.0, p.z);
  const x = texFxSprite(YFX('yone_base_cross_stars.png'), U * 1.6, { additive: true, color: new THREE.Color(2.0, 0.2, 0.35), opacity: 1, overlay: true });
  const glow = texFxSprite(YFX('yone_base_glow_solid.png'), U * 1.8, { additive: true, color: new THREE.Color(1.6, 0.15, 0.3), opacity: 0.8, overlay: true });
  x.material.rotation = Math.PI / 4; g.add(glow, x);
  fx.add({ obj: g, life: 0.45, update: (e, dt, k) => { x.material.opacity = 1 - k; glow.material.opacity = 0.8 * (1 - k); x.scale.setScalar(U * 1.6 * (0.8 + 0.6 * k)); } });
  return g;
};

/* ---------- R ---------- */
// 121차: 공식 영상(ability_0777_R1) 대조:
//  - 시전 중(0.75초): 범위 직선을 따라 분홍빛 반투명 띠 + 양쪽 가장자리의 밝은 자홍색 선.
//  - 시전 끝: 붉은 섬광 위로 검은 사선 줄무늬가 지나가고(베기), 블링크 지점에 붉은 고리 섬광.
//  - 0.3초 뒤 돌풍: 직선을 따라 갈색 흙먼지가 블링크 지점 쪽으로 몰려가고, 끌려온 적 둘레에 붉은·검은 불꽃.
CharacterController.prototype._yfx_rWindup = function(fx, origin, dir) {
  const o = _yfxV(origin), d = _yfxV(dir).clone().setY(0).normalize(), U = BASE_UNIT, self = this;
  const r = (this._champData() && this._champData().R) || {};
  const L = lolRangeToWorld(r.range || 1000), W = lolRangeToWorld(r.width || 225);
  const side = new THREE.Vector3(-d.z, 0, d.x);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const band = yfxStrip(YFX('yone_base_glow_vertical.png'), L, W, d, { additive: true, color: new THREE.Color(0.9, 0.12, 0.55), opacity: 0, y: 0.05 });
  const edges = [-1, 1].map((sg) => { const m = yfxStrip(YFX('yone_base_trail_horizontal.png'), L, U * 0.22, d, { additive: true, color: new THREE.Color(2.0, 0.3, 1.2), opacity: 0, y: 0.06 }); m.position.x = side.x * sg * W / 2; m.position.z = side.z * sg * W / 2; return m; });
  g.add(band, ...edges);
  const ct = r.castTime || 0.75;
  fx.add({ obj: g, life: ct + 0.08, update: (e, dt, k) => {
    if (texFxOwnerGone(self)) { e.dead = true; return; }
    const t = e.t, grow = Math.min(1, t / (ct * 0.8));
    band.scale.set(grow, 1, 1); for (const m of edges) m.scale.set(grow, 1, 1);
    band.material.opacity = 0.55 * Math.min(1, t / 0.15); for (const m of edges) m.material.opacity = Math.min(1, t / 0.1);
  } });
  return g;
};
CharacterController.prototype._yfx_rSlash = function(fx, origin, blinkPos) {
  const o = _yfxV(origin), bp = _yfxV(blinkPos), U = BASE_UNIT;
  const r = (this._champData() && this._champData().R) || {};
  const d = new THREE.Vector3(bp.x - o.x, 0, bp.z - o.z); const L = Math.max(U, d.length()); d.divideScalar(L);
  const W = lolRangeToWorld(r.width || 225), side = new THREE.Vector3(-d.z, 0, d.x);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const red = yfxStrip(YFX('yone_base_glow_vertical.png'), L, W * 1.6, d, { additive: true, color: new THREE.Color(1.7, 0.02, 0.08), opacity: 0, y: 0.6 * U });
  const bars = [];
  for (let k = 0; k < 5; k++) {
    const m = yfxStrip(YFX('yone_base_spark_horizontal.png'), L * (0.6 + 0.3 * Math.random()), U * 0.35, d, { color: new THREE.Color(0, 0, 0), opacity: 0, y: (0.7 + 0.05 * k) * U });
    m.position.x = side.x * (k - 2) * W * 0.28 + d.x * L * 0.1 * Math.random(); m.position.z = side.z * (k - 2) * W * 0.28 + d.z * L * 0.1 * Math.random(); m.userData.k = k; bars.push(m); g.add(m);
  }
  const ringFx = texFxSprite(YFX('yone_base_ring_impact.png'), U * 2.6, { additive: true, color: new THREE.Color(2.0, 0.3, 0.45), opacity: 0, overlay: true });
  ringFx.position.set(bp.x - o.x, U * 0.9, bp.z - o.z);
  g.add(red, ringFx);
  fx.add({ obj: g, life: 0.6, update: (e, dt, k) => {
    const t = e.t;
    red.material.opacity = t < 0.04 ? t / 0.04 : Math.max(0, 1 - (t - 0.04) / 0.3);
    for (const m of bars) { const a = Math.max(0, Math.min(1, (t - m.userData.k * 0.015) / 0.04)); m.material.opacity = 0.85 * a * Math.max(0, 1 - (t - 0.08) / 0.25); }
    ringFx.material.opacity = t < 0.05 ? t / 0.05 : Math.max(0, 1 - (t - 0.05) / 0.35); ringFx.scale.setScalar(U * 2.6 * (0.7 + 0.6 * Math.min(1, t / 0.3)));
  } });
  return g;
};
CharacterController.prototype._yfx_rGust = function(fx, origin, blinkPos) {
  const o = _yfxV(origin), bp = _yfxV(blinkPos), U = BASE_UNIT;
  const r = (this._champData() && this._champData().R) || {};
  const d = new THREE.Vector3(bp.x - o.x, 0, bp.z - o.z); const L = Math.max(U, d.length()); d.divideScalar(L);
  const side = new THREE.Vector3(-d.z, 0, d.x), W = lolRangeToWorld(r.width || 225);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
  const puffs = [];
  for (let i = 0; i < 14; i++) {
    const s = texFxSprite(YFX('yone_base_smoke_8x8.png'), U * (2.0 + Math.random() * 1.0), { color: new THREE.Color(0.62, 0.5, 0.36), opacity: 0, frame: [8, 8, (i * 5) % 64] });
    s.userData.at = (i / 13) * L; s.userData.lat = (Math.random() - 0.5) * W; s.userData.rot = (Math.random() - 0.5) * 2; puffs.push(s); g.add(s);
  }
  const flames = texFxSprite(YFX('yone_base_demon_trail_rotate.png'), U * 2.6, { additive: true, color: new THREE.Color(2.0, 0.15, 0.25), opacity: 0 });
  flames.position.set(bp.x - o.x, U * 0.6, bp.z - o.z); g.add(flames);
  fx.add({ obj: g, life: 1.1, update: (e, dt, k) => {
    const t = e.t;
    for (const s of puffs) {
      const a = Math.max(0, Math.min(1, (t - (s.userData.at / L) * 0.12) / 0.5));
      const along = s.userData.at + (L - s.userData.at) * a * 0.35;
      s.position.set(d.x * along + side.x * s.userData.lat * (1 - a * 0.5), U * (0.5 + 0.3 * a), d.z * along + side.z * s.userData.lat * (1 - a * 0.5));
      s.material.opacity = a <= 0 ? 0 : 0.9 * Math.sin(Math.min(1, a * 1.3) * Math.PI * 0.95 + 0.05); s.material.rotation += dt * s.userData.rot;
    }
    flames.material.opacity = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.3) / 0.7); flames.material.rotation += dt * 3;
  } });
  return g;
};
