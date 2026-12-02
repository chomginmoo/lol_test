/* ============================================================
   153차: 납작한 반투명 양면 표시를 한 번에 그리기
   ------------------------------------------------------------
   three.js는 반투명(transparent) + 양면(DoubleSide) 재질을 뒷면·앞면 두 번에 나눠 그리고, 그때마다 재질을 "바뀜"으로
   표시해(needsUpdate) 셰이더 설정을 다시 맞춘다 - 재질 하나당 매 프레임 두 번. 둥근 물체의 앞뒤 순서를 맞추려는 것인데,
   바닥에 까는 고리·원판(사거리 표시, 회복 유물 받침, 럭스 E 영역 등)처럼 납작한 모양은 앞뒤가 겹치지 않아 한 번에 그려도
   똑같이 보인다. 그런 재질에 forceSinglePass를 켠다(점검: 전투 중 프레임마다 생기던 셰이더 설정 계산이 사라졌다).
   - 납작한지: 경계 상자의 가장 얇은 변이 가장 긴 변의 2% 이하(평면·원판·고리, 높이 0.05짜리 원기둥 판 등).
   - 같은 재질이 납작하지 않은 물체에도 쓰이면 켜지 않는다(이미 켰으면 되돌린다).
   - 새로 생긴 이펙트도 잡도록 0.5초마다 장면을 훑는다(이미 본 기하는 결과를 기억).
   ============================================================ */
const FLAT_DECAL_SCAN_MS = 500;
let _flatDecalLastScan = -Infinity;
function _isFlatGeometry(geo) {
  if (!geo) return false;
  if (geo.userData && geo.userData.__flatDecal != null) return geo.userData.__flatDecal;
  let flat = false;
  try {
    if (!geo.boundingBox && typeof geo.computeBoundingBox === 'function') geo.computeBoundingBox();
    const b = geo.boundingBox;
    if (b && isFinite(b.min.x)) {
      const sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
      const big = Math.max(sx, sy, sz), small = Math.min(sx, sy, sz);
      flat = big > 0 && small <= big * 0.02;
    }
  } catch (e) { flat = false; }
  if (geo.userData) geo.userData.__flatDecal = flat;
  return flat;
}
function markFlatDecalsSinglePass(root, nowMs) {
  if (!root || typeof THREE === 'undefined') return;
  if (nowMs - _flatDecalLastScan < FLAT_DECAL_SCAN_MS) return;
  _flatDecalLastScan = nowMs;
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : null;
    const n = mats ? mats.length : 1;
    for (let i = 0; i < n; i++) {
      const m = mats ? mats[i] : o.material;
      if (!m || !m.transparent || m.side !== THREE.DoubleSide || m.__flatDecalMixed) continue;
      if (_isFlatGeometry(o.geometry)) { if (!m.forceSinglePass) { m.forceSinglePass = true; m.__flatDecalSet = true; } }
      else { m.__flatDecalMixed = true; if (m.__flatDecalSet) { m.forceSinglePass = false; m.__flatDecalSet = false; } }
    }
  });
}
