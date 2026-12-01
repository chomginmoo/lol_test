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
TEX_FX_PRELOAD.garen = ['ball01.png','base_armorshred_cleaver.png','base_e_spin_topdown.png','base_e_sword_trail.png','base_q_cas_activate.png','base_q_cas_bubble.png','base_q_cas_bubble_2.png','base_q_cas_flare.png','base_q_hit_flash.png','base_q_land_nova_white.png','base_q_tar_ring.png','base_q_tar_slash.png','base_r_ground_decal_gold.png','base_r_impact_dome.png','base_r_lightbar.png','base_r_spikes.png','base_r_sword_plane.png','base_r_sword_plane_fire.png','base_r_tar_wings.png','base_w_glow_glint.png','base_w_glow_hoop.png','base_w_ground_glow_gold.png','base_w_wings.png','base_z_slash_flare.png','base_z_smoke_puffs.png','sparks-orange.png'].map(GFX); // 116차: 미리 받기
const _gfxV = (p) => (p && p.isVector3 ? p : new THREE.Vector3(p ? p.x : 0, p ? p.y : 0, p ? p.z : 0));

// 116차: 칼끝 위치. Buffbone_Glb_Weapon_1·Weapon 뼈는 손잡이에 있어(칼날이 손잡이에서 꺾여 뻗음) 그 각도로는 E 고리가 칼날과 90°쯤 어긋났다.
// Weapon 뼈에 붙은 정점 중 뼈에서 가장 먼 점(칼끝)을 뼈 좌표로 한 번 구해 두고, 매 프레임 뼈 행렬로 옮긴다.
CharacterController.prototype._garenSwordTipLocal = function(bone) {
  if (this.__gSwordTip && this.__gSwordTip.bone === bone) return this.__gSwordTip.p;
  let best = null, bestD = 0;
  try {
    this.model.traverse((o) => {
      if (!o.isSkinnedMesh || !o.skeleton) return;
      const bi = o.skeleton.bones.indexOf(bone); if (bi < 0) return;
      const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; if (!pos || !si || !sw) return;
      const toBone = new THREE.Matrix4().multiplyMatrices(o.skeleton.boneInverses[bi], o.bindMatrix), v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const ix = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], wx = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)]; // (이 three 판에는 getComponent가 없다)
        let w = 0; for (let j = 0; j < 4; j++) if (ix[j] === bi) w += wx[j];
        if (w < 0.5) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(toBone); const d = v.lengthSq();
        if (d > bestD) { bestD = d; best = v.clone(); }
      }
    });
  } catch (e) { best = null; }
  this.__gSwordTip = { bone, p: best };
  return best;
};
CharacterController.prototype._garenSwordPos = function() {
  const m = this.model; const b = m && (m.getObjectByName('Weapon') || m.getObjectByName('Buffbone_Glb_Weapon_1'));
  if (!b) return this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT, 0));
  const tip = this._garenSwordTipLocal(b);
  if (tip) { b.updateWorldMatrix(true, false); return tip.clone().applyMatrix4(b.matrixWorld); }
  return b.getWorldPosition(new THREE.Vector3());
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
  // 116차: 고리가 가렌이 실제로 도는 방향·속도를 따른다 - 고리의 밝은 머리를 검 뼈 각도에 붙인다(다리우스 Q와 같은 방식).
  // 115차는 고리를 일정 속도로 반대 방향(검은 시계 방향 약 3.8바퀴/초, 고리는 반시계 2.4바퀴/초)으로 돌리고 있었다(측정으로 확인).
  // e_sword_trail 그림: 밝은 머리(날카로운 끝)가 그림 각도 약 5°, 그 반대쪽으로 꼬리가 옅어진다.
  const HEAD = THREE.MathUtils.degToRad(5); let lastA = null, mirror = 0;
  fx.add({ obj: g, life: 0.4, until: spinning, update: (e, dt, k) => {
    if (self.championId !== 'garen' || texFxOwnerGone(self)) { e.dead = true; return; }
    const c = self.root.position; g.position.set(c.x, 0, c.z);
    const on = spinning() ? Math.min(1, e.t / 0.1) : Math.max(0, 1 - (e.t - 0.2) / 0.2);
    const sp = self._garenSwordPos(); const a = Math.atan2(sp.z - c.z, sp.x - c.x);
    if (lastA != null && !mirror) { let d = a - lastA; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) > 0.02) mirror = d < 0 ? -1 : 1; } // 그림 그대로면 꼬리가 월드 각도가 작아지는 쪽 - 검이 각도가 작아지는 쪽으로 돌면 뒤집어 꼬리가 칼 뒤를 따르게(칼끝 표시 촬영으로 확인)
    lastA = a;
    // 거울(scale z=-1)이면 그림 각도 α → 월드 α - ψ, 아니면 -α - ψ (ψ = spin.rotation.y). 머리 월드 각도 = 검 각도 a.
    spin.scale.set(1, 1, mirror === -1 ? -1 : 1);
    spin.rotation.y = mirror === -1 ? HEAD - a : -HEAD - a;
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
  // 원작 R 영상(10fps로 본 순서, 꽂히는 순간 = 0): 하늘에서 거대한 금빛 검이 굵은 불기둥과 함께 한 프레임에 내리꽂힘 →
  // 0.1~0.3초 속이 밝게 찬 금빛 반구 + 사방으로 뻗는 빛살 + 바닥 섬광 → 0.4초 기둥이 가늘어지며 금빛 균열 → 0.6~0.85초 기둥·검이 사라지고 균열만 남는다.
  // (영상에서 그 뒤에 나오는 청록 빛기둥은 대상이 죽을 때의 공통 효과라 - 다리우스 R 영상에도 똑같이 나온다 - 넣지 않는다.)
  // 116차(2): 사용자 지적 "원작에 비해 수수하고 검이 잘 안 보인다" → 검을 크게·밝게 떨어뜨려 꽂고, 기둥·반구·빛살을 키우고 바닥 섬광·불꽃 혀를 더했다.
  // 기둥·검은 아래 끝이 바닥에 붙은 세로 판(texFxPillar) - 카메라를 보는 판은 뒤로 기울어 대상 앞쪽에 떨어져 보인다.
  const p = _gfxV(pos), U = BASE_UNIT, g = new THREE.Group(); g.position.set(p.x, 0, p.z);
  const H = U * 1.8; // 대상 키 기준(가렌·다리우스 정도)
  const BH = H * 8;
  const fire = texFxPillar(GFX('base_r_sword_plane_fire.png'), { additive: true, color: new THREE.Color(2.8, 2.2, 0.9), opacity: 0 });
  const bar = texFxPillar(GFX('base_r_lightbar.png'), { additive: true, color: new THREE.Color(3.4, 2.8, 1.0), opacity: 0 });
  const bar2 = texFxPillar(GFX('base_r_lightbar.png'), { additive: true, color: new THREE.Color(2.4, 2.4, 1.6), opacity: 0 }); // 하얀 심
  const swordGlow = texFxPillar(GFX('base_r_sword_plane_fire.png'), { additive: true, color: new THREE.Color(2.4, 1.8, 0.6), opacity: 0 });
  const sword = texFxPillar(GFX('base_r_sword_plane.png'), { color: new THREE.Color(1.15, 1.05, 0.8), opacity: 0 }); // 일반 섞기 - 밝은 바탕에서도 검 모양이 또렷하게
  const swordAdd = texFxPillar(GFX('base_r_sword_plane.png'), { additive: true, color: new THREE.Color(1.3, 1.1, 0.5), opacity: 0 });
  const dome = texFxSprite(GFX('base_r_impact_dome.png'), U, { additive: true, color: new THREE.Color(3.4, 2.8, 1.1), opacity: 0, overlay: true });
  const domeFill = texFxSprite(GFX('base_q_cas_bubble_2.png'), U, { additive: true, color: new THREE.Color(2.0, 1.6, 0.6), opacity: 0, overlay: true });
  const rays = texFxSprite(GFX('base_r_tar_wings.png'), U, { additive: true, color: new THREE.Color(2.2, 1.7, 0.5), opacity: 0 });
  const flash = texFxGroundQuad(GFX('base_w_ground_glow_gold.png'), H * 4.2, { additive: true, opacity: 0, y: 0.05 });
  const decal = texFxGroundQuad(GFX('base_r_ground_decal_gold.png'), H * 1.9, { opacity: 0, additive: true, y: 0.045 });
  decal.rotation.z = Math.random() * 6.28;
  const tongues = [];
  for (let i = 0; i < 8; i++) {
    const t = texFxPillar(GFX('base_r_spikes.png'), { additive: true, color: new THREE.Color(2.2, 1.6, 0.5), opacity: 0, frame: [4, 1, i % 4] });
    const a = (i / 8) * Math.PI * 2 + Math.random() * 0.3; t.userData.a = a; t.userData.d = Math.random() * 0.06; tongues.push(t); g.add(t);
  }
  g.add(flash, decal, fire, bar, bar2, swordGlow, sword, swordAdd, rays, domeFill, dome);
  const T = 0.12; // 검이 떨어지는 시간(영상: 한두 프레임)
  fx.add({ obj: g, life: 1.7, update: (e, dt, k) => {
    const t = e.t, hit = t - T;
    // 검: 하늘(H*5)에서 떨어져 끝이 바닥에 박힘 → 0.55초 서 있다가 0.3초에 사라짐
    const f = Math.min(1, t / T), sy = H * 5 * (1 - f) - H * 0.25;
    const so = hit < 0.55 ? Math.min(1, t / 0.05) : Math.max(0, 1 - (hit - 0.55) / 0.3);
    for (const m of [sword, swordAdd]) { m.scale.set(H * 1.5, H * 3.0, 1); m.position.y = sy; }
    swordGlow.scale.set(H * 2.3, H * 3.6, 1); swordGlow.position.y = sy - H * 0.2;
    sword.material.opacity = so; swordAdd.material.opacity = 0.7 * so; swordGlow.material.opacity = 0.8 * so * (hit < 0.2 ? 1 : 0.6);
    // 불기둥·빛줄기: 떨어지는 동안 차오르고, 꽂힌 뒤 한 프레임 가장 굵게 → 가늘어지며 사라짐
    const w = hit < 0 ? 1.2 : hit < 0.1 ? 1.6 : hit < 0.4 ? 1.6 - (hit - 0.1) / 0.3 * 0.8 : Math.max(0.3, 0.8 - (hit - 0.4) * 1.4);
    fire.scale.set(H * 2.0 * w, BH, 1); fire.material.opacity = hit < 0.3 ? Math.min(1, t / T) : Math.max(0, 1 - (hit - 0.3) / 0.25);
    bar.scale.set(H * 3.0 * w, BH, 1); bar.material.opacity = hit < 0.6 ? Math.min(1, t / T) : Math.max(0, 1 - (hit - 0.6) / 0.3);
    bar2.scale.set(H * 1.1 * w, BH, 1); bar2.material.opacity = bar.material.opacity;
    // 반구 + 빛살 + 바닥 섬광
    const dk = hit <= 0 ? 0 : Math.min(1, hit / 0.25);
    dome.scale.set(H * (1.6 + 1.6 * dk), H * (1.6 + 1.6 * dk), 1); dome.position.y = H * 0.4;
    dome.material.opacity = hit <= 0 ? 0 : hit < 0.04 ? hit / 0.04 : Math.max(0, 1 - (hit - 0.25) / 0.3);
    domeFill.scale.copy(dome.scale).multiplyScalar(0.85); domeFill.position.y = H * 0.35; domeFill.material.opacity = 0.9 * dome.material.opacity;
    rays.scale.set(H * (2.2 + 1.8 * dk), H * (1.6 + 1.2 * dk), 1); rays.position.y = H * 0.5; rays.material.opacity = hit <= 0.02 ? 0 : Math.max(0, 1 - (hit - 0.1) / 0.45);
    flash.material.opacity = hit <= 0 ? 0 : Math.max(0, 1 - hit / 0.5); flash.scale.setScalar(0.7 + 0.5 * dk);
    for (const tg of tongues) {
      const a = hit - tg.userData.d, r = H * (0.5 + 0.9 * Math.min(1, Math.max(0, a) / 0.3));
      tg.position.set(Math.cos(tg.userData.a) * r, 0, Math.sin(tg.userData.a) * r); tg.scale.set(H * 0.6, H * 1.3 * (a < 0.15 ? 1 : Math.max(0.2, 1 - (a - 0.15) / 0.35)), 1);
      tg.material.opacity = a <= 0 ? 0 : Math.max(0, 1 - a / 0.5); texFxFaceCamera(tg);
    }
    decal.material.opacity = hit <= 0 ? 0 : hit < 0.15 ? hit / 0.15 * 0.85 : hit < 0.8 ? 0.85 : Math.max(0, 0.85 * (1 - (hit - 0.8) / 0.5));
    texFxFaceCamera(fire); texFxFaceCamera(bar); texFxFaceCamera(bar2); texFxFaceCamera(swordGlow); texFxFaceCamera(sword); texFxFaceCamera(swordAdd);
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
