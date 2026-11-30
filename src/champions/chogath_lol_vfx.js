/* chogath_lol_vfx.js — 113차: 초가스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다
 * 데이터: assets/lolvfx/data/chogath_skin0.json (tools/chogath_vfx_authored.py)
 *   - 원작 정의 7개(CommunityDragon skins/skin0.bin): Q 파열 분출 Chogath_Base_Q_cas, E 가시 Chogath_Base_E_mis(_mis2~6: 크기 단계)
 *     가시 메시는 CommunityDragon OBJ(묶인 자세)를 그대로 쓴다(src/vfx/lol_vfx_mesh_data.js).
 *   - 직접 쓴 정의("authored": 1): 원작 정의가 공개되지 않은 Q 예고 원, W 음파·적중, E 활성화·적중, R 포식, 패시브 회복.
 *     원작 이름과 원작 텍스처(skins/base/particles)를 쓰고, 모양·크기·시간·색은 공식 스킬 영상을 보고 정했다.
 * 온라인: chogathLolFxNet.play를 연출 함수 복제(net_session.js NET_FX_METHODS)로 보내 참가자 화면에서도 같은 이펙트를 낸다.
 * 원작 데이터를 못 읽으면(파일로 열기·네트워크 오류) 예전 단순 이펙트(vfx.spawn)가 그대로 나온다.
 */
const CHOGATH_LOL_VFX_URL = 'assets/lolvfx/data/chogath_skin0.json';
const chogathLolVfx = { state: 'idle', promise: null, disabled: false };
function chogathLolVfxActive() { return chogathLolVfx.state === 'ready' && !chogathLolVfx.disabled && typeof lolVfx !== 'undefined' && !!lolVfx; }
function chogathLolVfxLoad() {
  if (chogathLolVfx.promise) return chogathLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  chogathLolVfx.state = 'loading';
  chogathLolVfx.promise = fetch(CHOGATH_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 이펙트가 늦게 보이지 않게
    chogathLolVfx.state = 'ready';
    console.log('[Chogath VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { chogathLolVfx.state = 'failed'; console.warn('[Chogath VFX] 이펙트 정의를 못 읽어 예전 이펙트를 쓴다:', err && err.message); return false; });
  return chogathLolVfx.promise;
}
if (typeof window !== 'undefined') { window.chogathLolVfxActive = chogathLolVfxActive; window.chogathLolVfxLoad = chogathLolVfxLoad; } // 점검 도구용
const _chogathLolUp = new THREE.Vector3(0, 0, 1);
function _chogathLolDirQuat(dir, fallback) {
  const d = dir ? dir.clone().setY(0) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_chogathLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 초가스를 따라감) | 'fixed'(opts.position 자리, opts.dir 방향) | 'path'(opts.position에서 opts.dir로 opts.speed 속도로 opts.length만큼 이동 - E 가시)
function chogathLolFx(c, name, at = 'unit', opts = {}) {
  if (!chogathLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null;
    const u = opts.unit || c;
    if (at === 'unit') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _chogathLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const speed = opts.speed || lolRangeToWorld(2000), len = opts.length || lolRangeToWorld(650), t0 = performance.now(), p = new THREE.Vector3();
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, speed * (performance.now() - t0) / 1000)), quaternion: q });
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _chogathLolDirQuat(opts.dir, c.root.quaternion);
    }
    const tgt = opts.target;
    const target = tgt ? () => { const p = tgt.isVector3 ? tgt : getWorldPosition(tgt); return p ? p.clone() : null; } : undefined;
    const s = lolVfx.spawn(name, { attach, position, quaternion, target, visible, groundY: c.root.position.y });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._chogathLolKeyed || (c._chogathLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; } // 123차: 이름 붙인 이펙트(stop으로 끈다)
    return s;
  } catch (err) { console.error('[Chogath VFX] 이펙트 오류(무시):', name, err); return null; }
}
// 연출 함수 복제로 참가자 화면에서도 같은 이펙트를 낸다. 인자는 유닛·Vector3·숫자·문자만.
const chogathLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!chogathLolVfxActive()) { chogathLolVfxLoad().then((ok) => { if (ok) chogathLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 데이터를 읽는다
    return chogathLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._chogathLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; }, // 123차: E 켠 동안의 보라 기운
};
// 원작 형식 이펙트를 냈으면 true(예전 vfx.spawn은 건너뛴다)
function chogathLolPlay(c, name, at, opts) {
  chogathLolVfxLoad();
  if (!chogathLolVfxActive()) return false;
  chogathLolFxNet.play(c, name, at, opts || {}); // 인자를 비워 두면 연출 복제가 보내지 않았다(E 활성화·패시브)
  return true;
}
function chogathLolStop(c, key, hard) { if (chogathLolVfxActive() && c && c._chogathLolKeyed && c._chogathLolKeyed[key]) chogathLolFxNet.stop(c, key, !!hard); }
// E 가시 크기 단계(원작 Chogath_E_mis, _mis2~_mis6): 포식으로 커진 정도(0~100%)를 6단계로
function chogathLolEMisName(c) {
  const size = typeof chogathFeastBonus === 'function' ? chogathFeastBonus(c).sizePercent / 100 : 0;
  const step = Math.max(0, Math.min(5, Math.round(size * 5)));
  return step === 0 ? 'Chogath_Base_E_mis' : 'Chogath_Base_E_mis' + (step + 1);
}
if (typeof window !== 'undefined') window.chogathLolFx = chogathLolFx; // 점검 도구용(이펙트 하나만 띄워 보기)
