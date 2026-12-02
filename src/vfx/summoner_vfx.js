/* summoner_vfx.js — 158차: 소환사 주문 이펙트(원작 텍스처).
 * 원작 주문 파티클 정의(옛 .troy)는 CommunityDragon에 없어서, 원작 전용 텍스처(game/data/particles/global_ss_*, 칼바람
 * 눈덩이 폭발 Shared/Particles/Summoner_Snowball_Explosion의 텍스처)를 tex_fx.js로 원작 영상처럼 짜 맞췄다.
 *  - 점멸: 출발점에 금빛 섬광(flare_core 2×5 애니메이션)·빛살(godray)·연기(cloudpuff)·반짝이, 도착점에 작은 섬광.
 *  - 회복: 초록 소용돌이 기둥(heal_vortex) + 섬광(flash_core 2×2) + 피어오르는 빛줄기(wisps) + 아군에게 빛줄기(heal_beam).
 *  - 유체화: 파란 소용돌이(ghost_swirl) 시전 + 지속 동안 발밑에 남는 푸른 잔상(ghost_linger).
 *  - 방어막: 몸을 감싸는 금빛 구체(barrier_sheildflat) + 위아래로 흐르는 광택(barrier_sheen). 보호막이 사라질 때까지.
 *  - 탈진: 대상 머리 위·몸에 검붉은 연기(ignite_smoke)와 소용돌이(ghost_swirl) 3초.
 *  - 점화: 대상에게 폭발(ignite_burst) + 5초 동안 불꽃(ignite_fire 2×2)·불씨(sparks)·재(ashes)·연기.
 *  - 정화: 하늘색 고리(cleanse_ring 3×3 애니메이션)·보호막(cleanse_shield)·별(star)·조각(flakes).
 *  - 총명: 푸른 구름(clarity_cloudpuff)·빛살(softrays 4×1)·솟는 마나 줄기(manastreak)·소용돌이(swoosh 2×2).
 *  - 표식(눈덩이): 눈덩이(ball32 + sparkle)·눈가루 궤적, 적중 시 눈 폭발(snow_chunks·snowdust·snowflakes), 표식 동안 머리 위 눈꽃.
 * 온라인: summonerFxNet.play(종류, …)를 net_session.js가 복제한다.
 */
const SSFX_T = (n) => 'assets/summoner/' + n + '.png';
TEX_FX_PRELOAD.__units = (TEX_FX_PRELOAD.__units || []).concat(["ball32_02", "base_dash_burst", "base_haste_proc_shockwave", "base_snowsparkle_2x2", "flash_halo", "flash_star", "global_ss_barrier_sheen", "global_ss_barrier_sheildflat", "global_ss_clarity_cloudpuff", "global_ss_clarity_manastreak", "global_ss_clarity_softrays_4x1", "global_ss_clarity_sparkle_2x2", "global_ss_clarity_swoosh_2x2", "global_ss_cleanse_bigglow", "global_ss_cleanse_flakes", "global_ss_cleanse_flash_core_2x2", "global_ss_cleanse_ring_3x3", "global_ss_cleanse_shield", "global_ss_cleanse_star_1", "global_ss_flash_cloudpuff", "global_ss_flash_flare_core_2x5", "global_ss_flash_godray", "global_ss_flash_sparkle_2x2", "global_ss_ghost_linger", "global_ss_ghost_swirl", "global_ss_heal_beam", "global_ss_heal_flash_core_2x2", "global_ss_heal_glow-soft", "global_ss_heal_sparkle_2x2", "global_ss_heal_vortex", "global_ss_heal_wisps_2x2", "global_ss_ignite_ashes", "global_ss_ignite_burst", "global_ss_ignite_fire", "global_ss_ignite_glow", "global_ss_ignite_smoke", "global_ss_ignite_sparks", "snow_chunks", "snowball_sparkle", "snowdust", "snowflakes03"].map(SSFX_T)); // 소환사 주문은 어느 챔피언이든 쓴다
const _ssfxV = new THREE.Vector3();
if (typeof window !== 'undefined') setTimeout(() => { try { ssfxLolLoad(); } catch (e) {} }, 3000); // 게임 시작 뒤 미리 읽어 둔다(첫 사용 때 늦지 않게)
function _ssfxPos(u) { if (!u) return null; if (u.isVector3) return u; try { return getWorldPosition(u); } catch (e) { return u.root ? u.root.position : u.mesh ? u.mesh.position : null; } }
function _ssfxGone(u) { return !u || (!u.isVector3 && (u._removed || u.isDead || u.destroyed || !(u.hp > 0))); }
const _ssfxH = () => BASE_UNIT * 0.95; // 몸 가운데 높이(챔피언 키의 절반쯤)
function _ssfxRand(a, b) { return a + Math.random() * (b - a); }
// 아틀라스 칸을 바꿔 끼우는 스프라이트 애니메이션.
function _ssfxSetFrame(spr, path, cols, rows, idx) { const t = texFxTextureFrame(path, cols, rows, Math.max(0, Math.min(cols * rows - 1, idx | 0))); if (spr.material.map !== t) { spr.material.map = t; spr.material.needsUpdate = true; } }
// 작은 입자들: 그룹 하나에 담아 각자 나이·속도·크기 변화를 준다. 그룹은 월드 좌표(원점)에 둔다.
function _ssfxParticles(group, list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]; p.age += dt;
    const k = p.age / p.life;
    if (k >= 1) { group.remove(p.s); p.s.material.dispose(); list.splice(i, 1); continue; }
    if (p.vel) { p.s.position.addScaledVector(p.vel, dt); if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt)); if (p.grav) p.vel.y -= p.grav * dt; }
    const sz = p.size0 + (p.size1 - p.size0) * k;
    p.s.scale.set(sz * (p.sx || 1), sz, 1);
    if (p.spin) p.s.material.rotation += p.spin * dt;
    p.s.material.opacity = p.op * texFxEnvelope(k, p.rise != null ? p.rise : 0.12, p.fall != null ? p.fall : 0.45);
    if (p.frames) _ssfxSetFrame(p.s, p.path, p.frames[0], p.frames[1], p.frames[2] != null ? p.frames[2] : k * p.frames[0] * p.frames[1]);
  }
}
function _ssfxPart(group, list, path, at, o) {
  const s = texFxSprite(path, o.size0, { additive: o.additive !== false, color: o.color != null ? o.color : 0xffffff, opacity: 0, frame: o.frames ? [o.frames[0], o.frames[1], o.frames[2] || 0] : null, overlay: !!o.overlay, renderOrder: o.renderOrder });
  s.position.copy(at); if (o.rot != null) s.material.rotation = o.rot;
  group.add(s);
  const p = Object.assign({ s, path, age: 0, life: 0.6, size1: o.size0, op: 1 }, o);
  list.push(p); return p;
}
function _ssfxGroup() { const g = new THREE.Group(); g.renderOrder = 8; return g; }

/* ---------- 점멸 ---------- */
function _ssfxFlashBurst(at, big) {
  const S = big ? 1 : 0.75, g = _ssfxGroup(), ps = [];
  const c = at.clone(); c.y += _ssfxH() * 0.8;
  // 금빛 섬광 핵(2×5 애니메이션) + 후광
  _ssfxPart(g, ps, SSFX_T('global_ss_flash_flare_core_2x5'), c, { size0: 2.6 * S, size1: 3.2 * S, life: 0.6, frames: [2, 5], rise: 0.05, fall: 0.5, color: 0xfff1c0, overlay: true });
  _ssfxPart(g, ps, SSFX_T('flash_halo'), c, { size0: 1.2 * S, size1: 3.6 * S, life: 0.5, rise: 0.05, fall: 0.3, color: 0xffe6a0, op: 0.9, overlay: true });
  _ssfxPart(g, ps, SSFX_T('flash_star'), c, { size0: 2.6 * S, size1: 1.2 * S, life: 0.25, rise: 0.02, fall: 0.3, color: 0xffffff, overlay: true });
  // 빛살: 가늘고 긴 판이 여러 방향으로
  const n = big ? 7 : 5;
  for (let i = 0; i < n; i++) _ssfxPart(g, ps, SSFX_T('global_ss_flash_godray'), c, { size0: 0.35 * S, size1: 0.2 * S, sx: 9, life: _ssfxRand(0.25, 0.38), rot: (i / n) * Math.PI + _ssfxRand(-0.2, 0.2), color: 0xffd98a, op: 0.85, rise: 0.05, fall: 0.25, overlay: true });
  // 연기(밝은 노랑 → 흐려짐)
  for (let i = 0; i < (big ? 4 : 3); i++) {
    const a = Math.random() * Math.PI * 2, p = c.clone(); p.y -= _ssfxH() * 0.4;
    _ssfxPart(g, ps, SSFX_T('global_ss_flash_cloudpuff'), p, { size0: 1.0 * S, size1: 2.2 * S, life: _ssfxRand(0.55, 0.8), additive: false, color: 0xfff4d6, op: 0.45, rot: a, spin: _ssfxRand(-0.8, 0.8), vel: new THREE.Vector3(Math.cos(a) * 0.6, 0.35, Math.sin(a) * 0.6), drag: 2.5, rise: 0.08, fall: 0.3 });
  }
  // 반짝이: 사방으로 튀었다가 느려진다
  for (let i = 0; i < (big ? 12 : 8); i++) {
    const a = Math.random() * Math.PI * 2, up = _ssfxRand(-0.3, 1.2), sp = _ssfxRand(2.0, 4.0) * S;
    _ssfxPart(g, ps, SSFX_T('global_ss_flash_sparkle_2x2'), c, { size0: _ssfxRand(0.25, 0.45) * S, size1: 0.05, life: _ssfxRand(0.4, 0.7), frames: [2, 2, (Math.random() * 4) | 0], color: 0xffe9a8, vel: new THREE.Vector3(Math.cos(a) * sp, up * sp * 0.6, Math.sin(a) * sp), drag: 4, rise: 0.02, fall: 0.5 });
  }
  getTexFx().add({ obj: g, life: 0.85, update(fx, dt) { _ssfxParticles(g, ps, dt); } });
}

/* ---------- 회복 ---------- */
function _ssfxHealColumn(u, S) {
  const g = _ssfxGroup(), ps = [];
  const tex = texFxTexture(SSFX_T('global_ss_heal_vortex')).clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 1); tex.needsUpdate = true;
  const mat = texFxMaterial(SSFX_T('global_ss_heal_vortex'), { additive: true, color: 0x9dff9a, opacity: 0 }); mat.map = tex;
  const H = _ssfxH() * 2.1 * S, R = BASE_UNIT * 0.55 * S;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.8, R, H, 28, 1, true), mat); col.position.y = H / 2; col.renderOrder = 7;
  const glow = texFxGroundQuad(SSFX_T('global_ss_heal_glow-soft'), BASE_UNIT * 2.4 * S, { additive: true, color: 0x6dff7a, opacity: 0 });
  const root = new THREE.Group(); root.add(col); root.add(glow); g.add(root);
  const core = _ssfxPart(g, ps, SSFX_T('global_ss_heal_flash_core_2x2'), new THREE.Vector3(), { size0: 1.6 * S, size1: 2.4 * S, life: 0.5, frames: [2, 2], color: 0xcfffc0, overlay: true, rise: 0.05, fall: 0.4 });
  let spawnT = 0; const followers = [core];
  getTexFx().add({ obj: g, life: 1.1, onEnd() { tex.dispose(); }, update(fx, dt, k) {
    const p = _ssfxPos(u); if (p) { root.position.set(p.x, p.y, p.z); for (const f of followers) f.s.position.set(p.x, p.y + _ssfxH() * 0.9, p.z); }
    tex.offset.x -= dt * 0.9; tex.offset.y -= dt * 1.6;
    const e = texFxEnvelope(k, 0.12, 0.55);
    mat.opacity = 0.95 * e; glow.material.opacity = 0.8 * e; col.scale.set(1 + k * 0.25, 0.6 + Math.min(1, k * 4) * 0.4, 1 + k * 0.25);
    spawnT = Math.max(-0.25, spawnT - dt);
    while (k < 0.6 && spawnT <= 0 && p) {
      spawnT += 0.03;
      const a = Math.random() * Math.PI * 2, r = R * _ssfxRand(0.3, 1.1), at = new THREE.Vector3(p.x + Math.cos(a) * r, p.y + _ssfxRand(0.1, 0.6), p.z + Math.sin(a) * r);
      if (Math.random() < 0.55) _ssfxPart(g, ps, SSFX_T('global_ss_heal_wisps_2x2'), at, { size0: _ssfxRand(0.5, 0.8) * S, size1: 0.3, life: _ssfxRand(0.5, 0.8), frames: [2, 2, (Math.random() * 4) | 0], color: 0x8dff8a, vel: new THREE.Vector3(0, _ssfxRand(1.6, 2.6), 0), rise: 0.15, fall: 0.5 });
      else _ssfxPart(g, ps, SSFX_T('global_ss_heal_sparkle_2x2'), at, { size0: _ssfxRand(0.2, 0.35) * S, size1: 0.05, life: _ssfxRand(0.5, 0.9), frames: [2, 2, (Math.random() * 4) | 0], color: 0xd6ffc6, vel: new THREE.Vector3(0, _ssfxRand(1.0, 2.2), 0), rise: 0.1, fall: 0.5 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}
function _ssfxHealBeam(fromU, toU) {
  const m = texFxMaterial(SSFX_T('global_ss_heal_beam'), { additive: true, color: 0x9dff9a, opacity: 0 });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); beam.renderOrder = 7;
  getTexFx().add({ obj: beam, life: 0.5, update(fx, dt, k) {
    const a = _ssfxPos(fromU), b = _ssfxPos(toU); if (!a || !b) { fx.dead = true; return; }
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 0.01;
    beam.position.set((a.x + b.x) / 2, a.y + _ssfxH() * 0.9, (a.z + b.z) / 2);
    beam.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx)); // 눕힌 판(위에서 내려다보는 카메라)
    beam.scale.set(len, BASE_UNIT * 0.6, 1);
    m.opacity = texFxEnvelope(k, 0.1, 0.4);
  } });
}

/* ---------- 유체화 ---------- */
function _ssfxGhost(u, durSec) {
  const g = _ssfxGroup(), ps = [];
  const p0 = _ssfxPos(u).clone();
  for (let i = 0; i < 3; i++) _ssfxPart(g, ps, SSFX_T('global_ss_ghost_swirl'), p0.clone().setY(p0.y + _ssfxH() * (0.5 + i * 0.35)), { size0: 1.4, size1: 2.2, life: 0.6 + i * 0.1, rot: i * 2.1, spin: 5 - i, color: 0x6fc8ff, op: 0.9, rise: 0.1, fall: 0.4 });
  _ssfxPart(g, ps, SSFX_T('base_haste_proc_shockwave'), p0.clone().setY(p0.y + _ssfxH() * 0.4), { size0: 1.2, size1: 3.0, sx: 1.6, life: 0.4, color: 0x8fd8ff, op: 0.8, rise: 0.05, fall: 0.3 });
  const last = p0.clone(); let acc = 0;
  getTexFx().add({ obj: g, life: durSec + 0.8,
    until: null,
    update(fx, dt) {
      const live = fx.t < durSec && !_ssfxGone(u) && (typeof hasStatus !== 'function' || hasStatus(u, 'GHOST') || fx.t < 0.2);
      const p = _ssfxPos(u);
      if (live && p) {
        acc += Math.hypot(p.x - last.x, p.z - last.z); last.copy(p);
        // 움직인 만큼 발밑에 잔상(멈춰 있으면 가끔만)
        if (acc > BASE_UNIT * 0.28 || Math.random() < dt * 2) {
          acc = 0;
          _ssfxPart(g, ps, SSFX_T('global_ss_ghost_linger'), new THREE.Vector3(p.x + _ssfxRand(-0.12, 0.12), p.y + _ssfxRand(0.15, 0.5), p.z + _ssfxRand(-0.12, 0.12)), { size0: _ssfxRand(0.7, 1.0), size1: 1.5, life: _ssfxRand(0.45, 0.7), rot: Math.random() * 6.28, spin: _ssfxRand(-1, 1), color: 0x5fb4ff, op: 0.55, vel: new THREE.Vector3(0, 0.35, 0), rise: 0.15, fall: 0.35 });
        }
      } else if (fx.t < durSec) fx.t = durSec; // 효과가 끝나면 남은 잔상만 사라지게
      _ssfxParticles(g, ps, dt);
    } });
}

/* ---------- 방어막 ---------- */
function _ssfxBarrier(u) {
  const g = _ssfxGroup();
  const bubble = texFxSprite(SSFX_T('global_ss_barrier_sheildflat'), 1, { additive: true, color: 0xffcf6a, opacity: 0 });
  const inner = texFxSprite(SSFX_T('flash_halo'), 1, { additive: true, color: 0xffb640, opacity: 0 });
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), texFxMaterial(SSFX_T('global_ss_barrier_sheen'), { additive: true, color: 0xfff0b0, opacity: 0 }));
  g.add(inner); g.add(bubble); g.add(sheen);
  const shieldUp = () => { const l = typeof _shieldHost === 'function' ? _shieldHost(u) : null; const now = performance.now(); return !!(l && l.some((s) => s.id === 'summonerBarrier' && s.amount > 0 && s.expiresAt > now)); };
  let endAt = -1;
  getTexFx().add({ obj: g, life: 30, update(fx, dt) {
    const p = _ssfxPos(u);
    if (endAt < 0 && (fx.t > 0.1 && (!shieldUp() || _ssfxGone(u)))) endAt = fx.t;
    if (p) g.position.set(p.x, p.y + _ssfxH() * 0.95, p.z);
    const pop = Math.min(1, fx.t / 0.14), out = endAt >= 0 ? Math.min(1, (fx.t - endAt) / 0.25) : 0;
    const R = BASE_UNIT * 2.3 * (0.55 + 0.45 * pop) * (1 + out * 0.25) * (1 + Math.sin(fx.t * 9) * 0.015);
    bubble.scale.set(R, R, 1); inner.scale.set(R * 0.9, R * 0.9, 1);
    const op = pop * (1 - out);
    bubble.material.opacity = 0.95 * op; inner.material.opacity = 0.35 * op;
    // 광택 띠가 아래→위로 흐른다(카메라를 보는 판)
    texFxFaceCamera(sheen); const sk = (fx.t * 0.9) % 1;
    sheen.position.set(0, (sk - 0.5) * R * 0.8, 0.02); sheen.scale.set(R * 0.85 * Math.sqrt(Math.max(0.05, 1 - Math.pow(sk * 2 - 1, 2))), R * 0.18, 1);
    sheen.material.opacity = 0.7 * op * texFxEnvelope(sk, 0.2, 0.7);
    if (out >= 1) fx.dead = true;
  } });
}

/* ---------- 탈진 ---------- */
function _ssfxExhaust(src, u, durSec) {
  // 159차: 최신 원작 탈진 텍스처(global_ss_exhaust_rings 2×1·_bars) - 붉은 고리가 머리 위에서 몸을 조이며 내려오고, 붉은 줄기가 아래로 끌려 내려간다.
  const g = _ssfxGroup(), ps = [], rings = [];
  const cast = _ssfxPos(src); if (cast) _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), cast.clone().setY(cast.y + _ssfxH()), { size0: 0.6, size1: 1.4, life: 0.35, color: 0xff4a5a, op: 0.8 });
  const p0 = _ssfxPos(u); if (p0) _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), p0.clone().setY(p0.y + _ssfxH()), { size0: 1.2, size1: 2.4, life: 0.35, color: 0xff3050, op: 0.8, overlay: true });
  let tr = 0, tb = 0;
  getTexFx().add({ obj: g, life: durSec + 0.6, update(fx, dt) {
    const p = _ssfxPos(u), live = fx.t < durSec && !_ssfxGone(u);
    tr = Math.max(-0.3, tr - dt); tb = Math.max(-0.3, tb - dt);
    while (live && p && tr <= 0) {
      tr += 0.32;
      const q = texFxGroundQuad(SSFX_T('global_ss_exhaust_rings'), 1, { additive: true, color: 0xff5068, opacity: 0, frame: [2, 1, rings.length % 2] });
      q.renderOrder = 9; g.add(q); rings.push({ q, age: 0, life: 0.7 });
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.age += dt; const k = r.age / r.life;
      if (k >= 1) { g.remove(r.q); r.q.geometry.dispose(); r.q.material.dispose(); rings.splice(i, 1); continue; }
      if (p) r.q.position.set(p.x, p.y + _ssfxH() * (2.0 - 1.7 * k), p.z);
      const sz = BASE_UNIT * (1.9 - 0.8 * k); r.q.scale.set(sz, sz, 1); r.q.rotation.z += dt * 2;
      r.q.material.opacity = 0.95 * texFxEnvelope(k, 0.15, 0.6);
    }
    while (live && p && tb <= 0) {
      tb += 0.05;
      const a = Math.random() * Math.PI * 2, rr = BASE_UNIT * _ssfxRand(0.15, 0.45);
      _ssfxPart(g, ps, SSFX_T('global_ss_exhaust_bars'), new THREE.Vector3(p.x + Math.cos(a) * rr, p.y + _ssfxH() * _ssfxRand(1.2, 2.0), p.z + Math.sin(a) * rr), { size0: _ssfxRand(0.22, 0.32), size1: 0.18, sx: 2.6, life: _ssfxRand(0.35, 0.5), rot: Math.PI / 2, color: 0xff6070, op: 0.85, vel: new THREE.Vector3(0, -_ssfxRand(2.2, 3.2), 0), rise: 0.15, fall: 0.5 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 점화 ---------- */
function _ssfxIgnite(src, u, durSec) {
  const g = _ssfxGroup(), ps = [];
  const p0 = _ssfxPos(u).clone(), c0 = p0.clone().setY(p0.y + _ssfxH());
  _ssfxPart(g, ps, SSFX_T('global_ss_ignite_burst'), c0, { size0: 1.0, size1: 2.4, life: 0.35, color: 0xffb060, overlay: true, rise: 0.04, fall: 0.3 });
  _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), c0, { size0: 1.8, size1: 2.6, life: 0.45, color: 0xff8030, overlay: true, rise: 0.05, fall: 0.35 });
  for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28; _ssfxPart(g, ps, SSFX_T('global_ss_ignite_sparks'), c0, { size0: 0.7, size1: 1.2, life: 0.4, frames: [2, 2, i], color: 0xffc070, vel: new THREE.Vector3(Math.cos(a) * 1.5, 0.8, Math.sin(a) * 1.5), drag: 4 }); }
  const body = _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), c0, { size0: 1.6, size1: 1.6, life: durSec, color: 0xff6a20, op: 0.55, rise: 0.04, fall: 0.92 });
  let t = 0;
  getTexFx().add({ obj: g, life: durSec + 0.8, update(fx, dt) {
    { const q = _ssfxPos(u); if (q) body.s.position.set(q.x, q.y + _ssfxH() * 0.9, q.z); body.op = 0.45 + Math.random() * 0.2; }
    const p = _ssfxPos(u), live = fx.t < durSec && !_ssfxGone(u) && (typeof hasStatus !== 'function' || fx.t < 0.3 || (u.statusEffects || []).some((e) => e.id === 'summonerIgnite' && e.expiresAt > performance.now()));
    t = Math.max(-0.25, t - dt);
    if (!live && fx.t < durSec) fx.t = durSec;
    while (live && p && t <= 0) {
      t += 0.022;
      const a = Math.random() * Math.PI * 2, r = BASE_UNIT * _ssfxRand(0.05, 0.38), h = _ssfxH() * _ssfxRand(0.3, 1.5);
      const at = new THREE.Vector3(p.x + Math.cos(a) * r, p.y + h, p.z + Math.sin(a) * r);
      const roll = Math.random();
      if (roll < 0.55) _ssfxPart(g, ps, SSFX_T('global_ss_ignite_fire'), at, { size0: _ssfxRand(0.7, 1.1), size1: 0.3, life: _ssfxRand(0.4, 0.6), frames: [2, 2, (Math.random() * 4) | 0], color: 0xffb050, op: 1, vel: new THREE.Vector3(0, _ssfxRand(0.9, 1.6), 0), rise: 0.15, fall: 0.4 });
      else if (roll < 0.75) _ssfxPart(g, ps, SSFX_T('global_ss_ignite_ashes'), at, { size0: _ssfxRand(0.12, 0.22), size1: 0.05, life: _ssfxRand(0.6, 1.0), frames: [2, 2, (Math.random() * 4) | 0], color: 0xffb060, vel: new THREE.Vector3(_ssfxRand(-0.4, 0.4), _ssfxRand(1.0, 1.8), _ssfxRand(-0.4, 0.4)) });
      else _ssfxPart(g, ps, SSFX_T('global_ss_ignite_smoke'), at.setY(p.y + _ssfxH() * _ssfxRand(1.2, 1.7)), { size0: 0.6, size1: 1.3, life: 0.8, additive: false, color: 0x2a1a14, op: 0.35, rot: Math.random() * 6, spin: 0.6, vel: new THREE.Vector3(0, 0.6, 0), rise: 0.2, fall: 0.4 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 정화 ---------- */
function _ssfxCleanse(u) {
  const g = _ssfxGroup(), ps = [];
  const fol = [];
  const add = (path, o, hMul) => { const p = _ssfxPart(g, ps, path, new THREE.Vector3(), o); p.hMul = hMul; fol.push(p); return p; };
  add(SSFX_T('global_ss_cleanse_flash_core_2x2'), { size0: 1.5, size1: 2.4, life: 0.4, frames: [2, 2], color: 0xe0fff6, overlay: true, rise: 0.05, fall: 0.4 }, 0.95);
  add(SSFX_T('global_ss_cleanse_ring_3x3'), { size0: 1.4, size1: 3.2, life: 0.55, frames: [3, 3], color: 0x9ff4ff, rise: 0.05, fall: 0.5 }, 0.95);
  add(SSFX_T('global_ss_cleanse_shield'), { size0: 2.6, size1: 2.2, life: 0.9, color: 0x8feaff, op: 0.85, rise: 0.08, fall: 0.4 }, 0.95);
  add(SSFX_T('global_ss_cleanse_bigglow'), { size0: 2.2, size1: 3.0, life: 0.5, color: 0x7fe0ff, op: 0.6, rise: 0.05, fall: 0.3 }, 0.95);
  const p0 = _ssfxPos(u);
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2, sp = _ssfxRand(1.2, 2.6);
    const at = p0.clone().setY(p0.y + _ssfxH() * _ssfxRand(0.5, 1.4));
    if (i < 5) _ssfxPart(g, ps, SSFX_T('global_ss_cleanse_star_1'), at, { size0: _ssfxRand(0.25, 0.45), size1: 0.05, life: _ssfxRand(0.5, 0.8), color: 0xd8ffff, rot: Math.random() * 6, vel: new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(0.3, 1.2), Math.sin(a) * sp), drag: 3 });
    else _ssfxPart(g, ps, SSFX_T('global_ss_cleanse_flakes'), at, { size0: _ssfxRand(0.18, 0.3), size1: 0.06, life: _ssfxRand(0.6, 0.9), color: 0xa8f2ff, rot: Math.random() * 6, spin: 4, vel: new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(0.5, 1.5), Math.sin(a) * sp), drag: 2.5, grav: 1.2 });
  }
  getTexFx().add({ obj: g, life: 1.2, update(fx, dt) { const p = _ssfxPos(u); if (p) for (const f of fol) f.s.position.set(p.x, p.y + _ssfxH() * f.hMul, p.z); _ssfxParticles(g, ps, dt); } });
}

/* ---------- 총명 ---------- */
function _ssfxClarity(u, S = 1) {
  const g = _ssfxGroup(), ps = [], fol = [];
  const add = (path, o, hMul) => { const p = _ssfxPart(g, ps, path, new THREE.Vector3(), o); p.hMul = hMul; fol.push(p); return p; };
  add(SSFX_T('global_ss_clarity_cloudpuff'), { size0: 1.4 * S, size1: 2.8 * S, life: 0.8, color: 0x5aa8ff, op: 0.8, spin: 0.6, rise: 0.08, fall: 0.35 }, 0.6);
  add(SSFX_T('global_ss_clarity_swoosh_2x2'), { size0: 2.2 * S, size1: 2.6 * S, life: 0.5, frames: [2, 2], color: 0x8cc4ff, rise: 0.05, fall: 0.5 }, 0.9);
  for (let i = 0; i < 4; i++) add(SSFX_T('global_ss_clarity_softrays_4x1'), { size0: 1.8 * S, size1: 2.4 * S, life: 0.7, frames: [4, 1, i], color: 0x6fb6ff, op: 0.7, rot: (i - 1.5) * 0.25, rise: 0.1, fall: 0.4 }, 1.3);
  let t = 0;
  getTexFx().add({ obj: g, life: 1.2, update(fx, dt, k) {
    const p = _ssfxPos(u); if (!p) { fx.dead = true; return; }
    for (const f of fol) f.s.position.set(p.x, p.y + _ssfxH() * f.hMul, p.z);
    t = Math.max(-0.25, t - dt);
    while (k < 0.55 && t <= 0) {
      t += 0.025;
      const a = Math.random() * Math.PI * 2, r = BASE_UNIT * _ssfxRand(0.15, 0.55) * S, at = new THREE.Vector3(p.x + Math.cos(a) * r, p.y + _ssfxRand(0.1, 0.5), p.z + Math.sin(a) * r);
      if (Math.random() < 0.6) _ssfxPart(g, ps, SSFX_T('global_ss_clarity_manastreak'), at, { size0: 0.3 * S, size1: 0.2 * S, sx: 0.45, life: _ssfxRand(0.4, 0.6), color: 0x7fc0ff, vel: new THREE.Vector3(0, _ssfxRand(2.5, 3.5), 0), rise: 0.1, fall: 0.4 }).s.scale.y *= 3;
      else _ssfxPart(g, ps, SSFX_T('global_ss_clarity_sparkle_2x2'), at, { size0: _ssfxRand(0.2, 0.35) * S, size1: 0.05, life: _ssfxRand(0.5, 0.8), frames: [2, 2, (Math.random() * 4) | 0], color: 0xbfe0ff, vel: new THREE.Vector3(0, _ssfxRand(1.0, 2.0), 0) });
    }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 표식(눈덩이) ---------- */
function _ssfxSnowball(proj, y) {
  const g = _ssfxGroup(), ps = [];
  const ball = texFxSprite(SSFX_T('ball32_02'), BASE_UNIT * 0.55, { additive: false, color: 0xf6fbff, opacity: 1 });
  const glow = texFxSprite(SSFX_T('snowball_sparkle'), BASE_UNIT * 0.9, { additive: true, color: 0xcfe8ff, opacity: 0.9 });
  g.add(ball); g.add(glow);
  let t = 0;
  getTexFx().add({ obj: g, life: 10, update(fx, dt) {
    const pm = proj && proj.mesh;
    if (!proj || proj.done || !pm) { if (!fx._fading) { fx._fading = true; g.remove(ball); g.remove(glow); ball.material.dispose(); glow.material.dispose(); fx.t = fx.life - 0.7; } _ssfxParticles(g, ps, dt); return; }
    ball.position.set(pm.position.x, y, pm.position.z); glow.position.copy(ball.position); glow.material.rotation += dt * 6;
    t = Math.max(-0.25, t - dt);
    while (t <= 0) { t += 0.02; _ssfxPart(g, ps, SSFX_T('snowdust'), ball.position.clone().add(new THREE.Vector3(_ssfxRand(-0.08, 0.08), _ssfxRand(-0.08, 0.08), _ssfxRand(-0.08, 0.08))), { size0: _ssfxRand(0.35, 0.5), size1: 0.9, life: _ssfxRand(0.3, 0.45), frames: [2, 2, (Math.random() * 4) | 0], additive: false, color: 0xeaf6ff, op: 0.7, rot: Math.random() * 6 }); }
    _ssfxParticles(g, ps, dt);
  } });
}
function _ssfxSnowExplosion(at, S = 1) {
  const g = _ssfxGroup(), ps = [], c = at.clone(); c.y += _ssfxH() * 0.9;
  _ssfxPart(g, ps, SSFX_T('ball32_02'), c, { size0: 1.0 * S, size1: 2.4 * S, life: 0.25, color: 0xdff2ff, overlay: true, rise: 0.05, fall: 0.3 });
  _ssfxPart(g, ps, SSFX_T('base_dash_burst'), c, { size0: 0.6 * S, size1: 1.5 * S, sx: 1.4, life: 0.25, color: 0xe8f6ff, op: 0.45 });
  for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; _ssfxPart(g, ps, SSFX_T('snowdust'), c, { size0: 0.7 * S, size1: 1.8 * S, life: _ssfxRand(0.5, 0.8), frames: [2, 2, i % 4], additive: false, color: 0xf2f9ff, op: 0.75, rot: a, vel: new THREE.Vector3(Math.cos(a) * 1.4, _ssfxRand(0, 0.8), Math.sin(a) * 1.4), drag: 3 }); }
  for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, sp = _ssfxRand(2, 3.5); _ssfxPart(g, ps, SSFX_T('snow_chunks'), c, { size0: _ssfxRand(0.18, 0.3) * S, size1: 0.12, life: _ssfxRand(0.45, 0.7), frames: [2, 2, (Math.random() * 4) | 0], additive: false, color: 0xffffff, rot: Math.random() * 6, spin: 6, vel: new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(1.5, 3), Math.sin(a) * sp), grav: 9, rise: 0.02, fall: 0.7 }); }
  for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28; _ssfxPart(g, ps, SSFX_T('base_snowsparkle_2x2'), c, { size0: 0.35, size1: 0.05, life: 0.6, frames: [2, 2, i % 4], color: 0xbfe2ff, vel: new THREE.Vector3(Math.cos(a) * 2, 1, Math.sin(a) * 2), drag: 3 }); }
  getTexFx().add({ obj: g, life: 0.9, update(fx, dt) { _ssfxParticles(g, ps, dt); } });
}
function _ssfxSnowTag(src, u, durSec) {
  const g = _ssfxGroup(), ps = [];
  const flake = _ssfxPart(g, ps, SSFX_T('snowflakes03'), new THREE.Vector3(), { size0: 0.55, size1: 0.55, life: durSec, frames: [2, 2, 0], color: 0xd8efff, op: 0.95, spin: 1.6, rise: 0.05, fall: 0.9 });
  const glow = _ssfxPart(g, ps, SSFX_T('snowball_sparkle'), new THREE.Vector3(), { size0: 0.9, size1: 0.9, life: durSec, color: 0x9fd0ff, op: 0.7, spin: -2, rise: 0.05, fall: 0.9 });
  getTexFx().add({ obj: g, life: durSec + 0.3, update(fx, dt) {
    const p = _ssfxPos(u), m = src && src._summonerMark;
    if (fx.t > 0.2 && ((src && src._summonerMark !== undefined && (!m || m.target !== u)) || _ssfxGone(u))) { for (const q of [flake, glow]) if (q.age < q.life - 0.2) q.age = q.life - 0.2; }
    if (p) { const y = p.y + _ssfxH() * 2.35 + Math.sin(fx.t * 4) * 0.05; flake.s.position.set(p.x, y, p.z); glow.s.position.set(p.x, y, p.z); }
    _ssfxParticles(g, ps, dt);
    if (!ps.length) fx.dead = true;
  } });
}
function _ssfxSnowDash(u, durSec) {
  const g = _ssfxGroup(), ps = [];
  let t = 0;
  getTexFx().add({ obj: g, life: durSec + 0.6, update(fx, dt) {
    const p = _ssfxPos(u), live = fx.t < durSec && u && ((u._dashState && u.currentActionKey === 'summonerMarkDash') || fx.t < 0.1);
    t = Math.max(-0.25, t - dt);
    if (!live && fx.t < durSec) fx.t = durSec;
    while (live && p && t <= 0) { t += 0.025; _ssfxPart(g, ps, SSFX_T('snowdust'), new THREE.Vector3(p.x + _ssfxRand(-0.15, 0.15), p.y + _ssfxRand(0.2, 0.9), p.z + _ssfxRand(-0.15, 0.15)), { size0: 0.6, size1: 1.2, life: 0.45, frames: [2, 2, (Math.random() * 4) | 0], additive: false, color: 0xeaf6ff, op: 0.6, rot: Math.random() * 6 }); }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 159차: 원작 정의 재생(공개된 것만) ----------
 * assets/lolvfx/data/summoner_global.json(tools/extract_summoner_vfx.py):
 *   회복 = 아레나 Cherry_GoH_Darius_Heal(원작 Global_SS_Heal을 그대로 복사한 시스템), 표식 적중 = 칼바람 기본 Summoner_Snowball_Explosion.
 * 못 읽으면(파일로 열기·네트워크 오류) 위의 텍스처 근사 이펙트로 낸다. */
const SSFX_LOL_URL = 'assets/lolvfx/data/summoner_global.json';
const SSFX_LOL = { heal: 'Maps/Shipping/Map30/Particles/Cherry_GoH_Darius_Heal', snowHit: 'Shared/Particles/Summoner_Snowball_Explosion' };
const _ssfxLol = { state: 'idle' };
function ssfxLolLoad() {
  if (_ssfxLol.state !== 'idle' || typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return;
  _ssfxLol.state = 'loading';
  fetch(SSFX_LOL_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx)); lolVfx.preloadTextures(Object.values(SSFX_LOL)); _ssfxLol.state = 'ready';
  }).catch((e) => { _ssfxLol.state = 'failed'; console.warn('[SSFX] 원작 정의를 못 읽어 근사 이펙트를 쓴다:', e && e.message); });
}
function _ssfxLolReady() { if (_ssfxLol.state === 'idle') ssfxLolLoad(); return _ssfxLol.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx && !!lolVfx.find(SSFX_LOL.heal); }
function _ssfxLolSpawn(name, u) {
  try {
    if (u && u.isVector3) return lolVfx.spawn(name, { position: u.clone(), quaternion: new THREE.Quaternion(), groundY: u.y });
    const ref = u.root || u.mesh;
    const attach = () => ({ position: _ssfxPos(u) || ref.position, quaternion: ref ? ref.quaternion : new THREE.Quaternion() });
    return lolVfx.spawn(name, { attach, visible: () => !(ref && ref.visible === false), groundY: (_ssfxPos(u) || { y: 0 }).y });
  } catch (e) { console.warn('[SSFX] 원작 정의 재생 오류:', name, e); return null; }
}
if (typeof window !== 'undefined') window.ssfxLolReady = _ssfxLolReady; // 점검 도구용

// 이펙트 하나 = play(종류, 주인, 대상/지점, 값). 온라인 복제는 이 함수 하나만 기록한다(net_session.js NET_FX_METHODS).
const summonerFxNet = {
  play(kind, a, b, v) {
    if (typeof THREE === 'undefined' || typeof getTexFx !== 'function' || !getTexFx()) return;
    try {
      switch (kind) {
        case 'flashFrom': if (a) _ssfxFlashBurst(a.isVector3 ? a : _ssfxPos(a).clone(), true); break;
        case 'flashTo': if (a) _ssfxFlashBurst(a.isVector3 ? a : _ssfxPos(a).clone(), false); break;
        case 'heal':
          if (_ssfxLolReady()) { if (a) _ssfxLolSpawn(SSFX_LOL.heal, a); if (b) _ssfxLolSpawn(SSFX_LOL.heal, b); } // 원작: 자신과 아군에게 같은 회복 이펙트
          else { if (a) _ssfxHealColumn(a, 1); if (b) { _ssfxHealBeam(a, b); _ssfxHealColumn(b, 0.85); } }
          break;
        case 'ghost': if (a) _ssfxGhost(a, v || 10); break;
        case 'barrier': if (a) _ssfxBarrier(a); break;
        case 'exhaust': if (b) _ssfxExhaust(a, b, v || 3); break;
        case 'ignite': if (b) _ssfxIgnite(a, b, v || 5); break;
        case 'cleanse': if (a) _ssfxCleanse(a); break;
        case 'clarity': if (a) _ssfxClarity(a, 1); if (Array.isArray(b)) for (const x of b) _ssfxClarity(x, 0.7); break;
        case 'snowball': if (a) _ssfxSnowball(a, v); break;
        case 'snowHit': if (a) { const at = a.isVector3 ? a : _ssfxPos(a).clone(); if (_ssfxLolReady()) _ssfxLolSpawn(SSFX_LOL.snowHit, at.clone().setY(at.y + _ssfxH() * 0.9)); else _ssfxSnowExplosion(at, 1); } break;
        case 'snowTag': if (b) _ssfxSnowTag(a, b, v || 3); break;
        case 'snowDash': if (a) _ssfxSnowDash(a, v || 4); break;
      }
    } catch (e) { console.warn('[SSFX]', kind, e); }
  },
};
