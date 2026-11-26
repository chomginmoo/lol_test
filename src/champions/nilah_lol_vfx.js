/* nilah_lol_vfx.js — 107차: 닐라 스킬 이펙트를 원작 정의로 재생한다
 * 데이터: assets/lolvfx/data/nilah_skin0.json (tools/extract_lol_vfx.py로 CommunityDragon skin0.bin·animations bin에서 뽑음)
 *   - vfx: 원작 VfxSystemDefinitionData 43개 + ResourceResolver(짧은 이름 → 정의)
 *   - animEvents: 클립마다 [이펙트 이름, 시작 프레임(30fps), 뼈] - 원작 애니메이션이 이펙트를 내는 시점
 * 텍스처: assets/lolvfx/<원작 경로>.png (같은 곳에서 받음). 메시 모양만 근사(lol_vfx_meshes.js).
 * 스킬 이펙트(원작은 스크립트가 낸다 - 공개 자료에 없어 이름과 공식 영상 순서로 맞춤):
 *   Q 시전: Q_Impact(앞으로 뻗는 물줄기·빛줄기) · Q 적중: Q_hit_tar
 *   W: W_Spirit(지속시간 동안 닐라에 붙음) → 끝에 W_Spirit_End · 걷는 동안 발 물보라는 애니메이션 이벤트(W_Spirit_child)
 *   E: E_Cas2(돌진 방향) + E_Dash_Water(돌진 동안 붙음) · 도착 대상: E_Tar
 *   R: R_CasCircle + R_buf(채널 동안 닐라에 붙음) · 틱 적중: R_hits · 마무리: R_full_explo + 대상마다 R_explo_tar
 *   평타: 스윙 R_BA_trail_1/2 번갈아, 적중 BA_hit_tar_01/02
 * 원작 데이터를 못 읽으면(파일로 열기·네트워크 오류) 예전 이펙트(nilah_vfx_v2 등)가 그대로 나온다.
 */
const NILAH_LOL_VFX_URL = 'assets/lolvfx/data/nilah_skin0.json';
const nilahLolVfx = { state: 'idle', events: {}, disabled: false };
function nilahLolVfxActive() { return nilahLolVfx.state === 'ready' && !nilahLolVfx.disabled && typeof lolVfx !== 'undefined' && !!lolVfx; }
function nilahLolVfxLoad() {
  if (nilahLolVfx.state !== 'idle' || typeof fetch !== 'function' || typeof lolVfx === 'undefined') return;
  nilahLolVfx.state = 'loading';
  fetch(NILAH_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    nilahLolVfx.events = ev;
    nilahLolVfx.state = 'ready';
    console.log('[Nilah VFX] 원작 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
  }).catch((err) => { nilahLolVfx.state = 'failed'; console.warn('[Nilah VFX] 원작 이펙트를 못 읽어 예전 이펙트를 쓴다:', err && err.message); });
}
// 뼈 찾기(원작 이름과 모델 이름의 대소문자가 다르다 - 예: C_Buffbone_GLB_Layout_Loc / C_Buffbone_Glb_Layout_Loc)
function nilahLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._nilahLolBones || (c._nilahLolBones = new Map()), k = name.toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _nilahLolUp = new THREE.Vector3(0, 0, 1);
// 이펙트 하나 내기. at: 'root'(닐라를 따라감) | 'fixed'(지금 자리·dir 방향에 고정) | 'bone' | 'unit'(대상을 따라감)
function nilahLolFx(c, name, at = 'root', opts = {}) {
  if (!nilahLolVfxActive() || !c) return null;
  try {
    let attach = null, position, quaternion;
    if (at === 'root') attach = () => ({ position: c.root.position, quaternion: c.root.quaternion });
    else if (at === 'bone') { const b = nilahLolBone(c, opts.bone); attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion })); }
    else if (at === 'unit') { const u = opts.unit; attach = () => { const p = getWorldPosition(u); return { position: p || c.root.position, quaternion: c.root.quaternion }; }; }
    else {
      position = (opts.position || c.root.position).clone();
      const d = opts.dir ? opts.dir.clone().setY(0) : null;
      quaternion = d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_nilahLolUp, d.normalize()) : c.root.quaternion.clone();
    }
    const s = lolVfx.spawn(name, { attach, position, quaternion, target: opts.target, groundY: c.root.position.y, attachModel: at === 'root' ? c.model : null }); // 108차: 몸에 그리는 이펙트용 모델
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    return s;
  } catch (err) { console.error('[Nilah VFX] 이펙트 오류(무시):', name, err); return null; }
}
// 애니메이션 이벤트: 새 클립이 시작되면 그 클립의 원작 이펙트를 시작 프레임에 맞춰 낸다
function nilahLolVfxTick(c) {
  nilahLolVfxLoad();
  if (!nilahLolVfxActive()) return;
  const clip = c.currentClipKey || '';
  if (clip === c._nilahLolClip) return;
  c._nilahLolClip = clip;
  const list = nilahLolVfx.events[String(clip).toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._nilahLolClipToken = (c._nilahLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|joke|death/i.test(name)) continue; // 스킬·평타만(귀환·감정 표현은 메시가 대부분이라 뺀다)
    c._champTimeout(() => { if (c._nilahLolClipToken === token) nilahLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
// Q_Impact: 원점은 닐라, 방향은 Q 방향. 빛줄기·조준선은 원작 정의의 생성 위치 이동(앞 350~360)으로 닐라 앞에 놓인다.
function nilahLolVfxQCast(c, dir) {
  const d = dir.clone().setY(0); if (d.lengthSq() < 1e-8) return;
  nilahLolFx(c, 'Nilah_Q_Impact', 'fixed', { dir: d.normalize() });
}
function nilahLolVfxHit(c, name, u) { if (u) nilahLolFx(c, name, 'unit', { unit: u }); }
function nilahLolVfxW(c, dur) {
  const s = nilahLolFx(c, 'Nilah_W_Spirit', 'root', { stopAfter: dur });
  if (s) c._champTimeout(() => nilahLolFx(c, 'Nilah_W_Spirit_End', 'root'), dur * 1000);
}
function nilahLolVfxE(c, start, dir, duration) {
  nilahLolFx(c, 'Nilah_E_Cas2', 'fixed', { position: start, dir });
  nilahLolFx(c, 'Nilah_E_Dash_Water', 'root', { stopAfter: duration });
}
function nilahLolVfxR(c, channel) {
  nilahLolFx(c, 'Nilah_R_CasCircle', 'root');
  nilahLolFx(c, 'Nilah_R_buf', 'root', { stopAfter: channel });
}
function nilahLolVfxRFinal(c, hits) {
  nilahLolFx(c, 'Nilah_R_full_explo', 'root');
  for (const u of hits || []) nilahLolVfxHit(c, 'Nilah_R_explo_tar', u);
}
function nilahLolVfxBA(c, target, empowered) {
  const n = c._nilahLolBA = ((c._nilahLolBA || 0) + 1) % 2;
  nilahLolFx(c, n ? 'Nilah_BA_trail_1' : 'Nilah_BA_trail_2', 'root');
  // Q 강화 중(공격 범위가 원뿔로 넓어진 평타)은 원작의 강화 적중 이펙트
  nilahLolVfxHit(c, empowered ? (n ? 'Nilah_Q_Empowered_Tar_01' : 'Nilah_Q_Empowered_Tar_02') : (n ? 'Nilah_BA_hit_tar_01' : 'Nilah_BA_hit_tar_02'), target);
}

// 원작 이펙트가 켜지면 예전 닐라 이펙트(nilah_vfx_v2·VFXSystem의 nilah*·칼날 궤적)는 내지 않는다 - 겹쳐 보이지 않게
(function nilahLolVfxSuppressOld() {
  if (typeof NilahVFXManagerV2 !== 'undefined') {
    const add = NilahVFXManagerV2.prototype._add;
    NilahVFXManagerV2.prototype._add = function (root, duration, updateFn) {
      if (nilahLolVfxActive() && root) root.visible = false; // 인스턴스는 그대로 돌려준다(부르는 쪽이 root를 만진다)
      return add.call(this, root, duration, updateFn);
    };
  }
  if (typeof VFXSystem !== 'undefined') {
    const spawn = VFXSystem.prototype.spawn;
    VFXSystem.prototype.spawn = function (name, ...rest) {
      if (nilahLolVfxActive() && typeof name === 'string' && /^nilah/.test(name)) return null;
      return spawn.call(this, name, ...rest);
    };
    const rig = VFXSystem.prototype._sampleNilahWeaponRig;
    if (typeof nilahVfx2Ring === 'function') { const ring = nilahVfx2Ring; nilahVfx2Ring = function (...a) { if (nilahLolVfxActive()) return null; return ring(...a); }; }
    if (rig) VFXSystem.prototype._sampleNilahWeaponRig = function (dt) { if (nilahLolVfxActive()) return; return rig.call(this, dt); };
  }
})();
