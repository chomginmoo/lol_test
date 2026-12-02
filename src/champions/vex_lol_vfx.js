/* vex_lol_vfx.js — 154차: 벡스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(오른 이펙트 파일과 같은 구조)
 * 데이터: assets/lolvfx/data/vex_skin0.json (tools/vex_vfx_authored.py)
 *   - 원작 정의 51개(CommunityDragon skins/skin0.bin) - Q 파동·미사일·적중, W 충격파·보호막, E 탄·안개·폭발, R 표식 탄·돌진, 패시브 파멸·우울.
 *   - 메시(.scb)는 공개되지 않아 근사 모양(src/vfx/lol_vfx_meshes.js vex_*), E 그림자 탄만 원작 OBJ.
 * 온라인: vexLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보내 참가자 화면에서도 같은 이펙트를 낸다.
 * 원작 데이터를 못 읽으면(파일로 열기·네트워크 오류) 예전 단순 도형이 그대로 나온다.
 */
const VEX_LOL_VFX_URL = 'assets/lolvfx/data/vex_skin0.json';
const vexLolVfx = { state: 'idle', promise: null };
function vexLolVfxActive() { return vexLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function vexLolVfxLoad() {
  if (vexLolVfx.promise) return vexLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  vexLolVfx.state = 'loading';
  vexLolVfx.promise = fetch(VEX_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 늦게 보이지 않게
    vexLolVfx.state = 'ready';
    console.log('[Vex VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { vexLolVfx.state = 'failed'; console.warn('[Vex VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return vexLolVfx.promise;
}
const _vexLolUp = new THREE.Vector3(0, 0, 1);
function _vexLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_vexLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 벡스를 따라감) | 'model'(unit + 몸에 그리는 이펙트) | 'fixed'(opts.position·opts.dir)
//   | 'follow'(벡스를 따라가되 방향은 opts.dir로 고정) | 'path'(opts.position에서 opts.dir로 이동: 속도 opts.speed(월드/초),
//     가속 opts.accel(월드/초²), 최고 속도 opts.speedMax, 거리 opts.length, 바뀌는 거리 opts.switchDist·그 뒤 속도 opts.speed2 - Q 파동·E 탄·R 탄)
function vexLolFx(c, name, at = 'unit', opts = {}) {
  if (!vexLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null;
    const u = opts.unit || c;
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'follow') {
      const q = _vexLolDirQuat(opts.dir, c.root.quaternion);
      attach = () => ({ position: c.root.position, quaternion: q });
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _vexLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const v0 = opts.speed || lolRangeToWorld(1800), acc = opts.accel || 0, vmax = opts.speedMax || v0, len = opts.length || lolRangeToWorld(750), t0 = performance.now(), p = new THREE.Vector3();
      const tAcc = acc > 0 ? Math.max(0, (vmax - v0) / acc) : 0;
      // 154차: opts.switchDist·opts.speed2 - 그 거리까지 speed, 그 뒤 speed2(벡스 Q: 600으로 500 → 3200)
      const sw = opts.switchDist || 0, v2 = opts.speed2 || v0, tSw = sw > 0 ? sw / v0 : 0;
      const dist = sw > 0 ? ((t) => (t <= tSw ? v0 * t : sw + v2 * (t - tSw)))
        : ((t) => (t <= tAcc ? v0 * t + 0.5 * acc * t * t : v0 * tAcc + 0.5 * acc * tAcc * tAcc + vmax * (t - tAcc)));
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, dist((performance.now() - t0) / 1000))), quaternion: q });
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _vexLolDirQuat(opts.dir, c.root.quaternion);
    }
    const tgt = opts.target;
    const target = tgt ? () => { const p = tgt.isVector3 ? tgt : getWorldPosition(tgt); return p ? p.clone() : null; } : undefined;
    // 154차: 붙은 대상 크기(원작 FlexShapeDefinition) - 챔피언 130·미니언 90(LoL 단위, 공식 영상과 맞춘 [추정]). 투사체·고정 위치는 없음(1배).
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = lolVfx.spawn(name, { attach, position, quaternion, target, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._vexLolKeyed || (c._vexLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Vex VFX] 이펙트 오류(무시):', name, err); return null; }
}
const vexLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!vexLolVfxActive()) { vexLolVfxLoad().then((ok) => { if (ok) vexLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return vexLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._vexLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function vexLolPlay(c, name, at, opts) {
  vexLolVfxLoad();
  if (!vexLolVfxActive()) return false;
  vexLolFxNet.play(c, name, at, opts || {}); // 인자를 비워 두면 연출 복제가 보내지 않는다
  return true;
}
function vexLolStop(c, key, hard) { if (vexLolVfxActive() && c && c._vexLolKeyed && c._vexLolKeyed[key]) vexLolFxNet.stop(c, key, !!hard); }
if (typeof window !== 'undefined') { window.vexLolVfxActive = vexLolVfxActive; window.vexLolVfxLoad = vexLolVfxLoad; window.vexLolFx = vexLolFx; } // 점검 도구용
