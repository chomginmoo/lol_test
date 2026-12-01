/* garen_vfx.js — 115차: 가렌 스킬 이펙트(원작 텍스처 + 위키 스킬 영상 대조). darius_vfx.js와 같은 방식(tex_fx.js).
 * 원작 리소스 이름(skin0.bin ResourceResolver)과 위키 Garen_Q/W/E/RVideo.ogv 프레임으로 구성·시각·색을 맞췄다.
 *  - Q 결정타(Garen_Q_Cas·Q_Cas_Sword·Q_Buf·Q_Tar·Q_Land): 시전 순간 몸을 감싸는 금빛 고리 + 십자 섬광, 강화된 동안 검이 금빛으로 빛남.
 *    적중: 대상에 금빛 베기 궤적 + 섬광 + 별 고리, 가렌 발밑에 착지 먼지.
 *  - W 용기(Garen_W_Cas·W_Buff): 금빛 빛기둥(날개·반짝임)이 솟고, 피해 감소 동안 발밑 금빛 빛.
 *  - E 심판(Garen_E_Spin·E_Tar·E_ArmorShred): 회전하는 동안 사거리 반경의 금빛·주황 회전 고리 + 안쪽 흐림, 맞은 적에 주황 베기 섬광, 방어력 감소 때 방패 깨짐 표식.
 *  - R 데마시아의 정의(Garen_R_Cas·R_Sword_Tar·R_Tar_Impact): 손에 금빛 섬광, 하늘에서 거대한 금빛 검이 빛기둥과 함께 꽂히고, 금빛 반구 폭발 + 바닥 금빛 균열.
 * 온라인: netMirror(obj, { via: [가렌, '_garenFx', 종류, 인자…] }).
 */
const GAREN_FX_DIR = 'assets/characters/garen/skins/base/particles/';
const GFX = (n) => GAREN_FX_DIR + 'garen_' + n;
TEX_FX_PRELOAD.garen = ['ball01.png','base_armorshred_cleaver.png','base_e_spin_topdown.png','base_e_sword_trail.png','base_q_cas_activate.png','base_q_cas_bubble.png','base_q_cas_bubble_2.png','base_q_cas_flare.png','base_q_hit_flash.png','base_q_land_nova_white.png','base_q_tar_ring.png','base_q_tar_slash.png','base_r_ground_decal_gold.png','base_r_impact_dome.png','base_r_lightbar.png','base_r_sword_plane.png','base_r_sword_plane_fire.png','base_r_tar_wings.png','base_w_glow_glint.png','base_w_glow_hoop.png','base_w_ground_glow_gold.png','base_w_wings.png','base_z_slash_flare.png','base_z_smoke_puffs.png','sparks-orange.png'].map(GFX); // 116차: 미리 받기
const _gfxV = (p) => (p && p.isVector3 ? p : new THREE.Vector3(p ? p.x : 0, p ? p.y : 0, p ? p.z : 0));

CharacterController.prototype._garenSwordPos = function() {
  const m = this.model; const b = m && (m.getObjectByName('Buffbone_Glb_Weapon_1') || m.getObjectByName('Weapon'));
  return b ? b.getWorldPosition(new THREE.Vector3()) : this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT, 0));
};
CharacterController.prototype._garenFx = function(kind, a, b) {
  const fx = typeof getTexFx === 'function' ? getTexFx() : null; if (!fx) return null;
  const f = this['_gfx_' + kind]; return typeof f === 'function' ? f.call(this, fx, a, b) : null;
};
CharacterController.prototype._garenFxPlay = function(kind, a, b) {
  const obj = this._garenFx(kind, a, b);
  if (obj && typeof netMirror === 'function') netMirror(obj, { via: [this, '_garenFx', kind, a, b] });
  return obj;
};
const _gfxHeight = (u) => (typeof _dfxUnitHeight === 'function' ? _dfxUnitHeight(u) : BASE_UNIT * 1.8);

/* ---------- Q ---------- */
CharacterController.prototype._gfx_qCast = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this, h = _gfxHeight(this);
  // 원작 영상: 시전 순간 몸을 감싸는 밝은 금빛 원(2~3프레임) - 텍스처가 이미 주황이라 색을 곱하지 않고 더 밝게 더한다.
  const bubble = texFxSprite(GFX('base_q_cas_bubble.png'), U * 2.0, { additive: true, color: new THREE.Color(1.6, 1.35, 0.7), opacity: 1, overlay: true });
  const fill = texFxSprite(GFX('base_q_cas_bubble_2.png'), U * 1.9, { additive: true, color: new THREE.Color(1.1, 0.9, 0.4), opacity: 0.45, overlay: true });
  const cross = texFxSprite(GFX('base_q_cas_activate.png'), U * 1.6, { additive: true, color: 0xffe08a, opacity: 1, overlay: true });
  bubble.position.y = fill.position.y = h * 0.5; g.add(fill, bubble, cross);
  fx.add({ obj: g, life: 0.3, update: (e, dt, k) => {
    if (texFxOwnerGone(self)) { e.dead = true; return; }
    // 몸 중심 뼈를 따라간다(Q 동작이 몸을 띄우므로 발 위치에 두면 몸과 어긋난다)
    const c = self.model && (self.model.getObjectByName('C_Buffbone_Glb_Center_Loc') || self.model.getObjectByName('Spine1'));
    if (c) { c.getWorldPosition(g.position); g.position.y -= h * 0.5; } else g.position.set(self.root.position.x, 0, self.root.position.z);
    const s = 0.9 + 0.2 * k; bubble.scale.set(U * 2.0 * s, U * 2.0 * s, 1); fill.scale.set(U * 1.9 * s, U * 1.9 * s, 1);
    bubble.material.opacity = 1 - k; fill.material.opacity = 0.5 * (1 - k);
    cross.position.copy(self._garenSwordPos()).sub(g.position); cross.material.opacity = Math.max(0, 1 - k * 1.6); cross.material.rotation = k * 0.6;
  } });
  return g;
};
// 강화된 동안 검이 금빛으로 빛난다(다음 평타를 쓰면 사라짐).
CharacterController.prototype._gfx_qSword = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this;
  const glow = texFxSprite(GFX('ball01.png'), U * 1.3, { additive: true, color: new THREE.Color(1.8, 1.3, 0.35), opacity: 0 });
  const flare = texFxSprite(GFX('base_q_cas_flare.png'), U * 1.2, { additive: true, color: new THREE.Color(1.8, 1.5, 0.7), opacity: 0 });
  g.add(glow, flare);
  const armed = () => self.championId === 'garen' && (self.attackOverrides || []).some((o) => o.id === 'Q' || o.slot === 'Q');
  fx.add({ obj: g, life: 0.5, until: armed, update: (e, dt, k) => {
    if (self.championId !== 'garen' || !self.model || texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.copy(self._garenSwordPos());
    const on = armed() ? Math.min(1, e.t / 0.12) : Math.max(0, 1 - (e.t - 0.25) / 0.25);
    const pulse = 0.85 + 0.15 * Math.sin(performance.now() / 80);
    glow.material.opacity = on * pulse; flare.material.opacity = on; flare.material.rotation += dt * 2;
  } });
  return g;
};
CharacterController.prototype._gfx_qHit = function(fx, pos) {
  const p = _gfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, 0, p.z);
  const slash = texFxSprite(GFX('base_q_tar_slash.png'), U * 3.6, { additive: true, color: new THREE.Color(1.7, 0.85, 0.12), opacity: 1, overlay: true });
  const flash = texFxSprite(GFX('base_q_hit_flash.png'), U * 1.8, { additive: true, color: 0xffd060, opacity: 1, overlay: true });
  const ring = texFxSprite(GFX('base_q_tar_ring.png'), U * 1.9, { additive: true, color: new THREE.Color(1.3, 0.6, 0.1), opacity: 0.35, overlay: true });
  slash.position.y = flash.position.y = ring.position.y = U * 1.1;
  slash.material.rotation = -0.5; g.add(ring, slash, flash);
  fx.add({ obj: g, life: 0.45, update: (e, dt, k) => {
    slash.material.opacity = Math.max(0, 1 - k * 1.4); slash.scale.set(U * 3.6 * (0.8 + 0.5 * k), U * 2.2 * (0.8 + 0.3 * k), 1); // 원작: 옆으로 길게 쓸고 가는 혜성 꼴
    flash.material.opacity = Math.max(0, 1 - k * 2.5);
    ring.material.opacity = 0.35 * Math.max(0, 1 - k * 1.8); ring.scale.set(U * 1.9 * (0.7 + 0.6 * k), U * 1.9 * (0.7 + 0.6 * k), 1);
  } });
  return g;
};
// 착지 먼지: 회색 연기 + 바닥 가루 고리(원작 Garen_Q_Land).
CharacterController.prototype._gfx_qLand = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), c = this.root.position; g.position.set(c.x, 0, c.z);
  const nova = texFxGroundQuad(GFX('base_q_land_nova_white.png'), lolRangeToWorld(260), { color: 0x9a9080, opacity: 0.7, y: 0.04 });
  g.add(nova);
  const puffs = [];
  for (let i = 0; i < 5; i++) {
    const s = texFxSprite(GFX('base_z_smoke_puffs.png'), U * 0.9, { color: 0x6e665c, opacity: 0, frame: [2, 2, i % 4] });
    const a = (i / 5) * Math.PI * 2; s.userData.dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); s.position.set(0, U * 0.25, 0); puffs.push(s); g.add(s);
  }
  fx.add({ obj: g, life: 0.7, update: (e, dt, k) => {
    nova.material.opacity = 0.7 * (1 - k); nova.scale.setScalar(0.6 + 0.6 * k);
    for (const s of puffs) { s.position.addScaledVector(s.userData.dir, dt * U * 1.2); s.material.opacity = 0.7 * texFxEnvelope(k, 0.1, 0.4); s.material.rotation += dt; }
  } });
  return g;
};

/* ---------- W ---------- */
CharacterController.prototype._gfx_wCast = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this, h = _gfxHeight(this);
  const wd = (this._champData() && this._champData().W) || {};
  const dur = wd.reductionDuration || 4;
  const wings = texFxSprite(GFX('base_w_wings.png'), U * 2.6, { additive: true, color: new THREE.Color(1.8, 1.5, 0.6), opacity: 0 });
  const pillar = texFxSprite(GFX('base_q_cas_activate.png'), U * 1.4, { additive: true, color: 0xffe08a, opacity: 0, overlay: true });
  const hoop = texFxSprite(GFX('base_w_glow_hoop.png'), U * 1.6, { additive: true, color: new THREE.Color(1.3, 0.85, 0.25), opacity: 0 });
  wings.position.y = h * 0.6; pillar.position.y = h * 0.55; hoop.position.y = h * 0.5;
  // 원작 영상: 시전 뒤 발밑에 몸통만 한 진한 금빛이 남는다(텍스처는 어두운 주황이라 밝기를 알파로 바꾼 금빛판을 쓴다).
  const ground = texFxGroundQuad(GFX('base_w_ground_glow_gold.png'), U * 3.0, { opacity: 0, additive: true, y: 0.045 });
  const glints = [];
  for (let i = 0; i < 4; i++) { const s = texFxSprite(GFX('base_w_glow_glint.png'), U * 1.4, { additive: true, color: 0xfff0c0, opacity: 0 }); s.position.set((Math.random() - 0.5) * U * 0.5, h * (0.3 + i * 0.18), 0); glints.push(s); g.add(s); }
  g.add(ground, wings, hoop, pillar);
  fx.add({ obj: g, life: dur, update: (e, dt, k) => {
    if (self.championId !== 'garen' || texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.set(self.root.position.x, 0, self.root.position.z);
    const t = e.t, burst = Math.max(0, 1 - t / 0.4);
    wings.material.opacity = 0.95 * burst; wings.scale.set(U * 2.2 * (1 + t * 0.5), U * 3.4 * (1 + t), 1); // 위로 길게 솟는 불꽃
    pillar.material.opacity = burst; hoop.material.opacity = 0.8 * burst; hoop.scale.set(U * 1.6 * (1 + t * 1.5), U * 1.6 * (1 + t * 1.5), 1);
    for (const s of glints) { s.material.opacity = 0.9 * burst; s.position.y += dt * U * 1.2; }
    ground.material.opacity = 1.0 * (t < 0.15 ? t / 0.15 : t > dur - 0.4 ? Math.max(0, (dur - t) / 0.4) : 1) * (0.9 + 0.1 * Math.sin(performance.now() / 120));
  } });
  return g;
};

/* ---------- E ---------- */
CharacterController.prototype._gfx_eSpin = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this, h = _gfxHeight(this);
  const R = lolRangeToWorld((this._champData() && this._champData().E && this._champData().E.range) || 325);
  // 원작 E 영상: 보이는 고리 지름은 가렌 키의 두 배쯤(검이 닿는 거리) - 판정 사거리(325)보다 작다. 진한 주황·금빛.
  const RV = R * 0.62;
  const spin = new THREE.Group(); spin.position.y = h * 0.4; g.add(spin);
  const trail = texFxGroundQuad(GFX('base_e_sword_trail.png'), RV * 2 / 0.8, { color: new THREE.Color(2.0, 0.78, 0.08), opacity: 0, additive: true, y: 0 });
  const trail2 = texFxGroundQuad(GFX('base_e_sword_trail.png'), RV * 2 / 0.8 * 0.8, { color: new THREE.Color(1.9, 1.0, 0.2), opacity: 0, additive: true, y: 0.01 });
  const blur = texFxGroundQuad(GFX('base_e_spin_topdown.png'), RV * 2, { color: new THREE.Color(1.4, 0.9, 0.35), opacity: 0, additive: true, y: 0.02 });
  spin.add(trail, trail2, blur);
  const spinning = () => self.championId === 'garen' && self.currentActionKey === 'eChannel';
  fx.add({ obj: g, life: 0.4, until: spinning, update: (e, dt, k) => {
    if (self.championId !== 'garen' || texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.set(self.root.position.x, 0, self.root.position.z);
    const on = spinning() ? Math.min(1, e.t / 0.1) : Math.max(0, 1 - (e.t - 0.2) / 0.2);
    trail.rotation.z -= dt * 15; trail2.rotation.z -= dt * 13; blur.rotation.z -= dt * 18;
    trail.material.opacity = on; trail2.material.opacity = 0.7 * on; blur.material.opacity = 0.45 * on;
  } });
  return g;
};
CharacterController.prototype._gfx_eHit = function(fx, pos) {
  const p = _gfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, 0, p.z);
  const flare = texFxSprite(GFX('base_z_slash_flare.png'), U * 1.8, { additive: true, color: new THREE.Color(2.0, 1.6, 0.5), opacity: 1, overlay: true });
  flare.position.y = U * 0.9; flare.material.rotation = Math.random() * 6.28;
  const sparks = texFxSprite(GFX('sparks-orange.png'), U * 1.0, { additive: true, opacity: 1, overlay: true, frame: [2, 2, (Math.random() * 4) | 0] }); sparks.position.y = U * 0.9;
  g.add(flare, sparks);
  fx.add({ obj: g, life: 0.25, update: (e, dt, k) => { flare.material.opacity = 1 - k; sparks.material.opacity = 1 - k; sparks.position.y += dt * U; } });
  return g;
};
CharacterController.prototype._gfx_eShred = function(fx, target) {
  if (!target) return null;
  const U = BASE_UNIT, g = new THREE.Group();
  const icon = texFxSprite(GFX('base_armorshred_cleaver.png'), U * 0.9, { opacity: 0, overlay: true });
  g.add(icon);
  fx.add({ obj: g, life: 1.0, update: (e, dt, k) => {
    if (!target || !(target.hp > 0)) { e.dead = true; return; }
    const p = getWorldPosition(target); g.position.set(p.x, 0, p.z);
    icon.position.y = _gfxHeight(target) + U * 0.6 + k * U * 0.3; icon.material.opacity = texFxEnvelope(k, 0.1, 0.6);
  } });
  return g;
};

/* ---------- R ---------- */
CharacterController.prototype._gfx_rImpact = function(fx, pos) {
  // 원작 R 영상(10fps로 본 순서, 꽂히는 순간 = 0): 하늘에서 굵은 금빛 불기둥(손잡이를 하늘에 둔 불타는 검 꼴)이 한 프레임에 내리꽂힘 →
  // 0.1~0.3초 대상 몸의 두세 배 되는 금빛 반구 + 사방으로 뻗는 빛살 → 0.4초 기둥이 가늘어지며 금빛 균열이 드러남 → 0.6초쯤 기둥이 사라지고
  // 균열만 1초 남짓 남는다. (영상에서 그 뒤에 나오는 청록 빛기둥은 대상이 죽을 때의 공통 효과라 - 다리우스 R 영상에도 똑같이 나온다 - 넣지 않는다.)
  const p = _gfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, 0, p.z);
  const H = U * 1.8; // 대상 키 기준(가렌·다리우스 정도)
  // 빛기둥 높이: 카메라보다 높이 올리면 카메라를 지나쳐 잘려 보인다 - 카메라 높이의 0.7배까지(원작 화면처럼 화면 위쪽 끝까지 닿아 보임).
  const BH = Math.max(H * 3, Math.min(H * 6, (typeof camera !== 'undefined' && camera ? camera.position.y : H * 6) * 0.7));
  const fire = texFxSprite(GFX('base_r_sword_plane_fire.png'), U, { additive: true, color: new THREE.Color(2.6, 2.1, 0.9), opacity: 0 });
  const bar = texFxSprite(GFX('base_r_lightbar.png'), U, { additive: true, color: new THREE.Color(3.0, 2.4, 0.8), opacity: 0 });
  const sword = texFxSprite(GFX('base_r_sword_plane.png'), U, { additive: true, color: new THREE.Color(1.3, 1.15, 0.7), opacity: 0 });
  const dome = texFxSprite(GFX('base_r_impact_dome.png'), U, { additive: true, color: new THREE.Color(3.2, 2.6, 1.0), opacity: 0, overlay: true });
  const rays = texFxSprite(GFX('base_r_tar_wings.png'), U, { additive: true, color: new THREE.Color(1.6, 1.2, 0.35), opacity: 0 });
  const decal = texFxGroundQuad(GFX('base_r_ground_decal_gold.png'), H * 1.7, { opacity: 0, additive: true, y: 0.045 });
  decal.rotation.z = Math.random() * 6.28;
  const domeFill = texFxSprite(GFX('base_q_cas_bubble_2.png'), U, { additive: true, color: new THREE.Color(1.6, 1.3, 0.5), opacity: 0, overlay: true }); // 반구 안을 채우는 금빛(원작: 속이 밝게 찬 반구)
  g.add(decal, fire, bar, sword, rays, domeFill, dome);
  fx.add({ obj: g, life: 1.6, update: (e, dt, k) => {
    const t = e.t;
    // 불기둥: 처음 한 프레임 굵게 → 0.4초에 절반 → 이후 가늘어지며 0.75초에 사라짐
    const w = t < 0.1 ? 1.4 : t < 0.4 ? 1.4 - (t - 0.1) / 0.3 * 0.7 : Math.max(0.25, 0.7 - (t - 0.4) * 1.2);
    fire.scale.set(H * 1.4 * w, BH * 1.1, 1); fire.position.y = BH / 2; fire.material.opacity = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.2);
    bar.scale.set(H * 2.2 * w, BH, 1); bar.position.y = BH / 2; bar.material.opacity = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.25); // 가는 금빛 기둥이 불기둥보다 조금 더 남는다
    sword.scale.set(H * 0.9, H * 1.8, 1); sword.position.y = H * 0.75; sword.material.opacity = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.3) / 0.35);
    // 반구 + 빛살
    const dk = Math.min(1, t / 0.25); dome.scale.set(H * (1.2 + 1.0 * dk), H * (1.2 + 1.0 * dk), 1); dome.position.y = H * 0.35;
    dome.material.opacity = t < 0.05 ? t / 0.05 : Math.max(0, 1 - (t - 0.25) / 0.3); domeFill.scale.copy(dome.scale).multiplyScalar(0.8); domeFill.position.y = H * 0.3; domeFill.material.opacity = 0.8 * dome.material.opacity;
    rays.scale.set(H * (1.6 + 1.2 * dk), H * (1.2 + 0.8 * dk), 1); rays.position.y = H * 0.45; rays.material.opacity = t < 0.05 ? 0 : Math.max(0, 0.9 * (1 - (t - 0.1) / 0.45));
    decal.material.opacity = t < 0.15 ? t / 0.15 * 0.75 : t < 0.7 ? 0.75 : Math.max(0, 0.75 * (1 - (t - 0.7) / 0.5));
  } });
  return g;
};
CharacterController.prototype._gfx_rCast = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this;
  const flash = texFxSprite(GFX('base_q_cas_activate.png'), U * 1.3, { additive: true, color: 0xffe080, opacity: 1, overlay: true });
  g.add(flash);
  fx.add({ obj: g, life: 0.35, update: (e, dt, k) => {
    if (!self.model || texFxOwnerGone(self)) { e.dead = true; return; }
    const hand = self.model.getObjectByName('R_Buffbone_Glb_Hand_Loc') || self.model.getObjectByName('R_Hand');
    const p = hand ? hand.getWorldPosition(new THREE.Vector3()) : self._garenSwordPos(); g.position.copy(p);
    flash.material.opacity = 1 - k; flash.material.rotation = k;
  } });
  return g;
};
