/* ornn_lol_vfx.js — 127차: 오른 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(쉔·초가스·아트록스와 같은 방식)
 * 데이터: assets/lolvfx/data/ornn_skin0.json (tools/ornn_vfx_authored.py)
 *   - 원작 정의 39개(CommunityDragon skins/skin0.bin) - Q 예고·균열·기둥·적중, W 불꽃·불안정, E 돌진·충격파, R 정령·폭발, 패시브.
 *   - 숫양 정령 메시는 원작 OBJ(src/vfx/lol_vfx_mesh_data.js), 기둥·불꽃 곡면·돔 같은 .scb는 근사 모양(src/vfx/lol_vfx_meshes.js ornn_*).
 * 온라인: ornnLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보내 참가자 화면에서도 같은 이펙트를 낸다.
 * 원작 데이터를 못 읽으면(파일로 열기·네트워크 오류) 126차의 단순 도형이 그대로 나온다.
 */
const ORNN_LOL_VFX_URL = 'assets/lolvfx/data/ornn_skin0.json';
const ornnLolVfx = { state: 'idle', promise: null };
function ornnLolVfxActive() { return ornnLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function ornnLolVfxLoad() {
  if (ornnLolVfx.promise) return ornnLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  ornnLolVfx.state = 'loading';
  ornnLolVfx.promise = fetch(ORNN_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 늦게 보이지 않게
    ornnLolVfx.state = 'ready';
    console.log('[Ornn VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { ornnLolVfx.state = 'failed'; console.warn('[Ornn VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return ornnLolVfx.promise;
}
const _ornnLolUp = new THREE.Vector3(0, 0, 1);
function _ornnLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_ornnLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 오른을 따라감) | 'model'(unit + 몸에 그리는 이펙트) | 'fixed'(opts.position·opts.dir)
//   | 'follow'(오른을 따라가되 방향은 opts.dir로 고정) | 'path'(opts.position에서 opts.dir로 이동: 속도 opts.speed(월드/초),
//     가속 opts.accel(월드/초²), 최고 속도 opts.speedMax, 거리 opts.length - Q 균열·R 정령)
function ornnLolFx(c, name, at = 'unit', opts = {}) {
  if (!ornnLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null;
    const u = opts.unit || c;
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'follow') {
      const q = _ornnLolDirQuat(opts.dir, c.root.quaternion);
      attach = () => ({ position: c.root.position, quaternion: q });
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _ornnLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const v0 = opts.speed || lolRangeToWorld(1800), acc = opts.accel || 0, vmax = opts.speedMax || v0, len = opts.length || lolRangeToWorld(750), t0 = performance.now(), p = new THREE.Vector3();
      const tAcc = acc > 0 ? Math.max(0, (vmax - v0) / acc) : 0;
      const dist = (t) => (t <= tAcc ? v0 * t + 0.5 * acc * t * t : v0 * tAcc + 0.5 * acc * tAcc * tAcc + vmax * (t - tAcc));
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, dist((performance.now() - t0) / 1000))), quaternion: q });
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _ornnLolDirQuat(opts.dir, c.root.quaternion);
    }
    const tgt = opts.target;
    const target = tgt ? () => { const p = tgt.isVector3 ? tgt : getWorldPosition(tgt); return p ? p.clone() : null; } : undefined;
    const s = lolVfx.spawn(name, { attach, position, quaternion, target, visible, attachModel, groundY: c.root.position.y });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._ornnLolKeyed || (c._ornnLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Ornn VFX] 이펙트 오류(무시):', name, err); return null; }
}
const ornnLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!ornnLolVfxActive()) { ornnLolVfxLoad().then((ok) => { if (ok) ornnLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return ornnLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._ornnLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function ornnLolPlay(c, name, at, opts) {
  ornnLolVfxLoad();
  if (!ornnLolVfxActive()) return false;
  ornnLolFxNet.play(c, name, at, opts || {}); // 인자를 비워 두면 연출 복제가 보내지 않는다
  return true;
}
function ornnLolStop(c, key, hard) { if (ornnLolVfxActive() && c && c._ornnLolKeyed && c._ornnLolKeyed[key]) ornnLolFxNet.stop(c, key, !!hard); }
if (typeof window !== 'undefined') { window.ornnLolVfxActive = ornnLolVfxActive; window.ornnLolVfxLoad = ornnLolVfxLoad; window.ornnLolFx = ornnLolFx; } // 점검 도구용
