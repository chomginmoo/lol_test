/* shen_lol_vfx.js — 111차: 쉔 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다
 * 데이터: assets/lolvfx/data/shen_skin0.json (tools/shen_vfx_authored.py)
 *   - 원작 정의 10개(CommunityDragon skins/skin0.bin): 영혼의 검 Shen_Base_P_sword(_enemy)·_hilt(_enemy)·_Sword_flash,
 *     Q 강화 검 Shen_Base_Q_ready_Strong/_Weak(+_outro), Shen_Base_Idle_sword
 *   - 직접 쓴 정의("authored": 1): 원작 정의가 공개되지 않은 나머지(검 바닥 고리, Q 꼬리·적중, W 돔, E 돌진, R, 패시브 보호막).
 *     원작 이름과 원작 텍스처(skins/base/particles)를 쓰고, 모양·크기·시간은 공식 스킬 영상을 보고 정했다.
 * 검 메시(.scb)는 공개되지 않아 원작 텍스처 Shen_base_P_swords의 조각 자리에 맞춘 근사 모양이다(lol_vfx_meshes.js).
 * 온라인: 영혼의 검은 netMirror via(참가자 쪽에서 같은 메서드로 만든다), 스킬 이펙트는 shenLolFxNet.play/stop을 연출 함수 복제로 보낸다.
 * 원작 데이터를 못 읽으면(파일로 열기·네트워크 오류) 예전 단순 도형 검이 그대로 나온다.
 */
const SHEN_LOL_VFX_URL = 'assets/lolvfx/data/shen_skin0.json';
const shenLolVfx = { state: 'idle', promise: null, disabled: false };
function shenLolVfxActive() { return shenLolVfx.state === 'ready' && !shenLolVfx.disabled && typeof lolVfx !== 'undefined' && !!lolVfx; }
function shenLolVfxLoad() {
  if (shenLolVfx.promise) return shenLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  shenLolVfx.state = 'loading';
  shenLolVfx.promise = fetch(SHEN_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    shenLolVfx.state = 'ready';
    console.log('[Shen VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { shenLolVfx.state = 'failed'; console.warn('[Shen VFX] 이펙트 정의를 못 읽어 예전 검을 쓴다:', err && err.message); return false; });
  return shenLolVfx.promise;
}
if (typeof window !== 'undefined') window.shenLolVfxActive = shenLolVfxActive; // 점검 도구용
// 지금 화면을 보는 사람(이 컴퓨터의 플레이어)의 팀
function shenLolViewerTeam() { return (typeof controller !== 'undefined' && controller && controller.team) || (typeof PLAYER_TEAM !== 'undefined' ? PLAYER_TEAM : 'BLUE'); }
function shenLolIsEnemyView(c) { return !!(c && c.team && c.team !== shenLolViewerTeam()); }
function shenLolBone(c, names) {
  if (!c || !c.model) return null;
  const cache = c._shenLolBones || (c._shenLolBones = new Map()), key = names.join('|');
  if (cache.has(key)) return cache.get(key);
  let hit = null;
  for (const n of names) { const k = n.toLowerCase(); c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; }); if (hit) break; }
  cache.set(key, hit);
  return hit;
}
const _shenLolUp = new THREE.Vector3(0, 0, 1);
// 이펙트 하나. at: 'unit'(opts.unit 또는 쉔을 따라감) | 'fixed'(opts.position 자리) | 'blade'(영혼의 검) | 'weapon'(쉔 손의 칼 뼈)
function shenLolFx(c, name, at = 'unit', opts = {}) {
  if (!shenLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, sys = null;
    const u = opts.unit || c;
    if (at === 'unit') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
    } else if (at === 'blade') {
      const h = opts.holder || (c._shenFx && c._shenFx.blade); if (!h) return null;
      attach = h; visible = () => { if (!h.parent) { if (sys) sys.stop(true); return false; } return h.visible; }; // 검 자리가 장면에서 빠지면(정리·온라인 복제 삭제) 끝낸다
    } else if (at === 'back') {
      // 112차: Q 강화 검 - 공식 영상에서 큰 빛 검이 쉔 등 뒤에서 비스듬히(위·뒤·옆으로) 솟는다. 원작 정의의 검·빛은 로컬 +X를 따라 놓이므로
      //   로컬 +X(장면에서는 X가 뒤집혀 -X)가 그 방향을 보게 돌린다. 손 뼈에 붙이면 동작마다 방향이 바뀌어 엉뚱한 데로 향했다.
      // 방향은 화면 기준(공식 영상: 쉔 머리 위로, 화면 위쪽(카메라에서 먼 쪽)·조금 오른쪽으로 기운다) - 쉔이 어디를 보든 같은 모양
      const tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), dir = new THREE.Vector3(), X = new THREE.Vector3(-1, 0, 0); // 원작 좌표 +X(칼끝) = 장면 -X(엔진이 X를 뒤집는다)
      attach = () => {
        const yaw = typeof cameraRig !== 'undefined' && cameraRig ? cameraRig.yaw : 0;
        const away = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        dir.set(0, 0.82, 0).addScaledVector(away, 0.5).addScaledVector(right, 0.28).normalize();
        tmpQ.setFromUnitVectors(X, dir);
        tmpP.copy(dir).multiplyScalar(lolRangeToWorld(25)).add(c.root.position); tmpP.y += lolRangeToWorld(60);
        return { position: tmpP, quaternion: tmpQ };
      };
      visible = () => c.root.visible !== false;
    } else if (at === 'weapon') {
      const b = shenLolBone(c, ['R_sword', 'BUFFBONE_GLB_WEAPON_1', 'R_Hand']);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else {
      position = (opts.position || c.root.position).clone();
      const d = opts.dir ? opts.dir.clone().setY(0) : null;
      quaternion = d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_shenLolUp, d.normalize()) : c.root.quaternion.clone();
    }
    const tgt = opts.target;
    const target = tgt ? () => { const p = tgt.isVector3 ? tgt : getWorldPosition(tgt); return p ? p.clone() : null; } : undefined;
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, target, visible, groundY: c.root.position.y });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    return s;
  } catch (err) { console.error('[Shen VFX] 이펙트 오류(무시):', name, err); return null; }
}

// 연출 함수 복제(net_session.js NET_FX_METHODS)로 참가자 화면에서도 같은 이펙트를 낸다. 인자는 유닛·Vector3·숫자·문자만.
const shenLolFxNet = {
  // key가 있으면 c._shenLolKeyed[key]에 손잡이를 두고(같은 key는 먼저 것을 멈춘다), stop(c, key)로 끝낸다
  play(c, name, at, opts = {}) {
    if (!c) return null;
    const s = shenLolFx(c, name, at, opts);
    if (opts.key) {
      const m = c._shenLolKeyed || (c._shenLolKeyed = {});
      if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false);
      m[opts.key] = s;
    }
    return s ? true : null;
  },
  stop(c, key, hard = false) {
    const m = c && c._shenLolKeyed; if (!m || !m[key]) return;
    m[key].stop(!!hard); m[key] = null;
  },
};
function shenLolPlay(c, name, at, opts) { if (shenLolVfxActive()) shenLolFxNet.play(c, name, at, opts); }
function shenLolStop(c, key, hard) { if (shenLolVfxActive()) shenLolFxNet.stop(c, key, hard); }

/* ---------------- 영혼의 검 ---------------- */
// 검 자리(빈 Group) + 원작 검 이펙트. 온라인 참가자 쪽에서도 같은 메서드로 만든다(netMirror via) - 위치·보임은 방장이 보낸다.
CharacterController.prototype._shenMakeBladeHolder = function() {
  const holder = new THREE.Group(); holder.name = 'shenSpiritBlade';
  if (!this._shenFx) this._shenFx = {};
  this._shenFx.blade = holder; // 온라인 참가자 쪽(via로 만든 복제본)도 이 검에 스킬 이펙트(Q 꼬리·W 영역)를 붙인다
  // 예전 단순 도형 검(원작 데이터를 못 읽었을 때만 보인다)
  const len = lolRangeToWorld(150), w = lolRangeToWorld(12);
  const g = new THREE.Group(); g.name = 'shenSpiritBladeSimple';
  const glow = new THREE.MeshBasicMaterial({ color: 0x8fd4ff, transparent: true, opacity: 0.85, depthWrite: false });
  const core = new THREE.MeshBasicMaterial({ color: 0xe8f7ff, transparent: true, opacity: 0.95, depthWrite: false });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(w, len, w * 0.35), glow); blade.position.y = len * 0.5; g.add(blade);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(w * 3.2, w * 0.6, w * 0.6), core); guard.position.y = len * 0.02; g.add(guard);
  const hilt = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, len * 0.22, w * 0.6), core); hilt.position.y = -len * 0.1; g.add(hilt);
  g.rotation.z = Math.PI; g.position.y = lolRangeToWorld(70); // 칼끝이 아래
  holder.add(g);
  if (typeof scene !== 'undefined') scene.add(holder);
  const upgrade = () => {
    if (!shenLolVfxActive() || !holder.parent || holder.userData.lolSystems) return;
    g.visible = false;
    const enemy = shenLolIsEnemyView(this); // 적 쉔의 검은 원작도 따로(붉은 바닥 고리·적 색)
    holder.userData.lolSystems = [
      shenLolFx(this, enemy ? 'Shen_Base_P_sword_enemy' : 'Shen_Base_P_sword', 'blade', { holder }),
      shenLolFx(this, enemy ? 'Shen_Base_P_sword_ground_enemy' : 'Shen_Base_P_sword_ground', 'blade', { holder }),
    ].filter(Boolean);
  };
  holder.userData.lolUpgrade = upgrade;
  if (shenLolVfxActive()) upgrade(); else shenLolVfxLoad().then(upgrade);
  return holder;
};
CharacterController.prototype._shenDisposeBladeHolder = function(holder) {
  if (!holder) return;
  for (const s of holder.userData.lolSystems || []) s.stop(true);
  holder.userData.lolSystems = null;
  if (holder.parent) holder.parent.remove(holder);
  holder.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
};
// 매 프레임(방장·혼자 하기): 검 자세 - 쉬는 동안은 똑바로(칼끝 아래), Q로 날아오는 동안은 칼끝이 쉔 쪽을 향해 눕는다
const _shenLolDown = new THREE.Vector3(0, -1, 0);
function shenLolBladePose(c, holder, dt) {
  const s = c._shen;
  if (!holder || !s) return;
  // 쉬는 동안: 검의 넓은 면(+Z)이 카메라를 본다(원작 카메라는 정남쪽에서 보고 검도 그쪽을 본다. 이 게임 카메라는 yaw만큼 돌아 있다)
  const yaw = typeof cameraRig !== 'undefined' && cameraRig ? cameraRig.yaw : 0;
  const want = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  if (s.recall && s.blade) {
    const d = new THREE.Vector3(c.root.position.x - s.blade.x, 0, c.root.position.z - s.blade.z);
    if (d.lengthSq() > 1e-8) { d.normalize(); d.y = -0.25; d.normalize(); want.setFromUnitVectors(_shenLolDown, d); }
  }
  holder.quaternion.slerp(want, Math.min(1, dt * 14));
}
if (typeof window !== 'undefined') window.shenLolFx = shenLolFx; // 점검 도구(tools/e2e_glb/fx_probe.js)용
