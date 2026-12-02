/* unit_projectile_looks.js — 117차: 포탑·미니언 투사체를 원작 텍스처로(화살 모양 대신).
 *  - turret: 팀 색(블루 하늘색 / 레드 주황빛 붉은색) 에너지 구슬(turret_skin0_glow + turret_base_glow01) + 뒤로 흩어지는 불꽃 꼬리(turret_skin0_trail_main),
 *            포탑이 달아오를수록(가열) 크고 하얗게. 맞으면 섬광(sru_order/chaos_turret1_flare).
 *  - caster: 원거리 미니언 마법 탄(sru_order_cm_ba_mis_tex_blue/red) + 구슬 꼬리(mfx_orb_trail_blue/red).
 *  - siege: 대포 미니언 포탄(sru_bluebuff/redbuff_centerglow) + 굵은 꼬리.
 * 텍스처: assets/lolvfx/assets/characters/{turret,minion}/skins/base/particles (CommunityDragon 원작 파일).
 * ProjectileSystem.spawn({ look, team })가 만들고, 매 프레임 위치를 따라가며 꼬리 입자를 흘린다.
 */
const UPL_T = (n) => 'assets/characters/turret/skins/base/particles/' + n + '.png';
const UPL_M = (n) => 'assets/characters/minion/skins/base/particles/' + n + '.png';
TEX_FX_PRELOAD.__units = [UPL_T('turret_skin0_glow'), UPL_T('turret_base_glow01'), UPL_T('turret_skin0_trail_main'), UPL_T('sru_order_turret1_flare'), UPL_T('sru_chaos_turret1_flare'),
  UPL_M('sru_order_cm_ba_mis_tex_blue'), UPL_M('sru_order_cm_ba_mis_tex_red'), UPL_M('mfx_orb_trail_blue'), UPL_M('mfx_orb_trail_red'), UPL_M('sru_bluebuff_centerglow'), UPL_M('sru_redbuff_centerglow')];
function unitProjectileLook(look, team, scale = 1) {
  if (typeof THREE === 'undefined' || typeof texFxSprite !== 'function') return null;
  const blue = team !== 'RED', U = BASE_UNIT, g = new THREE.Group(), parts = [];
  let trailEvery = 0.03, trailMake = null, impactMake = null;
  if (look === 'turret') {
    const heat = Math.max(0, scale - 1.6) / 1.6; // 가열 단계(0~)
    const col = blue ? new THREE.Color(0.45, 0.85, 1.6) : new THREE.Color(1.7, 0.55, 0.25);
    const core = new THREE.Color(1, 1, 1).lerp(col, Math.max(0.2, 0.6 - heat * 0.3));
    const s = U * (0.55 + heat * 0.25);
    const halo = texFxSprite(UPL_T('turret_base_glow01'), s * 2.2, { additive: true, color: col, opacity: 0.9 });
    const orb = texFxSprite(UPL_T('turret_skin0_glow'), s * 1.3, { additive: true, color: core.multiplyScalar(1.6), opacity: 1 });
    g.add(halo, orb); parts.push(halo, orb);
    trailMake = () => texFxSprite(UPL_T('turret_skin0_trail_main'), s * (0.9 + Math.random() * 0.5), { additive: true, color: col, opacity: 0.8 });
    trailEvery = 0.022;
    impactMake = () => texFxSprite(UPL_T(blue ? 'sru_order_turret1_flare' : 'sru_chaos_turret1_flare'), s * 3.2, { additive: true, color: col, opacity: 1, overlay: true });
  } else if (look === 'caster') {
    const col = blue ? new THREE.Color(0.55, 0.85, 1.7) : new THREE.Color(1.8, 0.6, 0.45);
    const bolt = texFxSprite(UPL_M(blue ? 'sru_order_cm_ba_mis_tex_blue' : 'sru_order_cm_ba_mis_tex_red'), U * 0.55, { additive: true, color: new THREE.Color(1.4, 1.4, 1.4), opacity: 1 });
    g.add(bolt); parts.push(bolt);
    trailMake = () => texFxSprite(UPL_M(blue ? 'mfx_orb_trail_blue' : 'mfx_orb_trail_red'), U * 0.42, { additive: true, color: col, opacity: 0.75 });
    impactMake = () => texFxSprite(UPL_M(blue ? 'mfx_orb_trail_blue' : 'mfx_orb_trail_red'), U * 0.8, { additive: true, color: col, opacity: 1, overlay: true });
  } else if (look === 'siege') {
    const col = blue ? new THREE.Color(0.6, 0.9, 1.6) : new THREE.Color(1.7, 0.7, 0.35);
    const ball = texFxSprite(UPL_M(blue ? 'sru_bluebuff_centerglow' : 'sru_redbuff_centerglow'), U * 0.9, { additive: true, color: new THREE.Color(1.3, 1.3, 1.3), opacity: 1 });
    g.add(ball); parts.push(ball);
    trailMake = () => texFxSprite(UPL_M(blue ? 'mfx_orb_trail_blue' : 'mfx_orb_trail_red'), U * 0.6, { additive: true, color: col, opacity: 0.8 });
    impactMake = () => texFxSprite(UPL_M(blue ? 'sru_bluebuff_centerglow' : 'sru_redbuff_centerglow'), U * 1.5, { additive: true, color: col, opacity: 1, overlay: true });
  } else return null;
  let acc = 0;
  const fx = typeof getTexFx === 'function' ? getTexFx() : null;
  return {
    group: g,
    update(dt, pos) {
      g.position.copy(pos);
      for (const p of parts) p.material.rotation += dt * 4;
      acc += dt;
      while (fx && trailMake && acc >= trailEvery) {
        acc -= trailEvery;
        const t = trailMake(); t.position.copy(pos); t.material.rotation = Math.random() * 6.28; const s0 = t.scale.x;
        fx.add({ obj: t, life: 0.28, update: (e, ddt, k) => { t.material.opacity = 0.8 * (1 - k); t.scale.setScalar(s0 * (1 - 0.6 * k)); } });
      }
    },
    impact(pos) {
      if (!fx || !impactMake) return;
      const f = impactMake(); f.position.copy(pos); const s0 = f.scale.x;
      fx.add({ obj: f, life: 0.22, update: (e, ddt, k) => { f.material.opacity = 1 - k; f.scale.setScalar(s0 * (0.7 + 0.5 * k)); } });
    },
    dispose() { if (g.parent) g.parent.remove(g); g.traverse((n) => { if (n.material) n.material.dispose(); }); },
  };
}
