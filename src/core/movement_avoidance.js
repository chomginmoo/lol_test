/* ============================================================
   152차: 이동 장애물 - 구조물 돌아가기 + 챔피언끼리 몸 충돌
   ------------------------------------------------------------
   원작은 길찾기로 장애물을 돌아가고, 챔피언끼리는 서로 길을 막는다. 예전엔 목적지로 직선으로 걷다가 겹치면 밀어내기만 해서
   포탑 뒤를 클릭하면 포탑 앞에서 멈췄고(옆에서 다가가면 6초 넘게 그대로), 챔피언·허수아비는 서로 통과했다.
   칼바람 나락의 장애물은 둥근 구조물 몇 개와 챔피언뿐이라, 큰 길찾기 대신 "가는 길을 막는 원이 있으면 그 원에 접하는
   방향으로 걷는다"(접선 돌아가기)로 처리한다. 원을 따라 돌다가 길이 트이면 곧장 목적지로 간다.
   - 장애물 원 반지름 = 장애물 반지름 + 내 길찾기 반경(+ 여유 AVOID_MARGIN_LOL)
   - 도는 방향: 목적지 쪽에 가까운 접선. 그쪽 접점이 벽 밖이거나 다른 장애물 안이면 반대쪽. 같은 장애물을 도는 동안은 방향을 유지한다.
   - 목적지가 장애물 원 안이면 그 장애물은 피하지 않는다(쫓아가는 공격 대상·바로 옆에 선 유닛). 몸으로 막는 유닛이면 원 가장자리에서 도착 처리.
   몸 충돌(resolveChampionBodyCollisions): 걷는 쪽이 비켜 간다 - 걷는 중이면 내가 겹친 만큼 전부 물러나고, 서 있으면 상대가 걷는
   중일 때 그대로(상대가 물러난다), 둘 다 서 있으면 반씩, 상대가 허수아비면 전부.
   제외: 돌진·끌려가기·공중에 뜸(원작도 강제 이동은 유닛 충돌을 무시), 유체화(GHOST), 죽음·부활 대기, 다른 세계(죽음의 세계), 비대상.
   ============================================================ */
const AVOID_MARGIN_LOL = 12;

function _moveBodyRadius(u) {
  if (!u) return 0;
  if (u.pathingRadius != null) return u.pathingRadius;
  return typeof getCollisionRadius === 'function' ? getCollisionRadius(u) : (u.collisionRadius || 0);
}
function _isControllerUnit(u) { return !!(u && u.root && typeof u.updateMovement === 'function'); }
function _isWalking(u) { return _isControllerUnit(u) && u.state === STATE.MOVE && !!u.targetPos; }
function _isDisplaced(u) {
  if (!u) return false;
  if (u._dashState || u._pullState) return true;
  return typeof hasStatus === 'function' && hasStatus(u, 'KNOCKUP');
}

// 몸으로 길을 막는 유닛: 챔피언(플레이어·적/아군 봇)과 허수아비(가운데·설치한 적 허수아비, 아군 허수아비).
// 153차: 매 프레임 유닛마다 불린다 - 돌려받은 배열은 다음 호출에서 다시 쓰므로 바로 훑고 버린다(붙잡아 두지 말 것).
const _bodyBlockersBuf = [];
function listBodyBlockers() {
  const out = _bodyBlockersBuf; out.length = 0;
  if (typeof controller !== 'undefined' && controller) out.push(controller);
  if (typeof enemyBots !== 'undefined' && enemyBots) for (let i = 0; i < enemyBots.length; i++) if (enemyBots[i]) out.push(enemyBots[i]);
  if (typeof dummy !== 'undefined' && dummy) out.push(dummy);
  if (typeof placedDummies !== 'undefined' && placedDummies) for (let i = 0; i < placedDummies.length; i++) if (placedDummies[i]) out.push(placedDummies[i]);
  if (typeof placedAllies !== 'undefined' && placedAllies) for (let i = 0; i < placedAllies.length; i++) if (placedAllies[i]) out.push(placedAllies[i]);
  return out;
}
function _blocksBody(self, u) {
  if (!u || u === self || u._removed) return false;
  if (!(u.hp > 0) || u.isDead || u.state === 'DEAD' || u.state === 'RESPAWN') return false;
  if (u.isUntargetable) return false; // 마스터 이 Q처럼 자리를 비운 상태
  if (typeof isGhosted === 'function' && isGhosted(u)) return false;
  if (_isDisplaced(u)) return false;
  if (typeof canRealmInteract === 'function' && !canRealmInteract(self, u)) return false;
  return !!(typeof getWorldPosition === 'function' && getWorldPosition(u));
}
function _bodyCollisionOff(ctrl) {
  return !ctrl || !ctrl.root || ctrl.state === 'DEAD' || ctrl.state === 'RESPAWN' || !(ctrl.hp > 0) || ctrl.isUntargetable
    || _isDisplaced(ctrl) || (typeof isGhosted === 'function' && isGhosted(ctrl));
}

// 챔피언끼리(+허수아비) 겹침 풀기 - CharacterController.updateMovement가 매 프레임 부른다.
function resolveChampionBodyCollisions(ctrl) {
  if (_bodyCollisionOff(ctrl)) return;
  const pos = ctrl.root.position, r = _moveBodyRadius(ctrl), walking = _isWalking(ctrl);
  const blockers = listBodyBlockers();
  for (let bi = 0; bi < blockers.length; bi++) {
    const u = blockers[bi];
    if (!_blocksBody(ctrl, u)) continue;
    let share;
    if (walking) share = 1;
    else if (_isControllerUnit(u)) share = _isWalking(u) ? 0 : 0.5;
    else share = 1;
    if (share <= 0) continue;
    const up = getWorldPosition(u);
    let dx = pos.x - up.x, dz = pos.z - up.z, d = Math.hypot(dx, dz);
    const minD = r + _moveBodyRadius(u);
    if (d >= minD) continue;
    if (d < 1e-4) { // 정확히 겹침(같은 자리 출현 등) - 매 프레임 같은 방향으로 갈라지게 유닛 순서로 정한다
      const s = (typeof entityId === 'function' && String(entityId(ctrl)) < String(entityId(u))) ? 1 : -1;
      dx = s; dz = 0; d = 1;
    }
    const push = (minD - d) * share;
    pos.x += (dx / d) * push; pos.z += (dz / d) * push;
  }
}

// 이동 장애물 목록: 구조물(파괴된 잔해 포함 - 기존 충돌과 같다) + 몸으로 막는 유닛.
// 153차: 장애물 칸 객체는 모아 두고 다시 쓴다(매 프레임 새로 만들지 않음). 돌려받은 목록은 다음 호출 전까지만 유효.
const _obsPool = [], _obsList = [];
function _pushObstacle(unit, x, z, r, body) {
  let o = _obsPool[_obsList.length];
  if (!o) { o = { unit: null, x: 0, z: 0, r: 0, body: false }; _obsPool.push(o); }
  o.unit = unit; o.x = x; o.z = z; o.r = r; o.body = body;
  _obsList.push(o);
}
function _moveObstacles(ctrl) {
  _obsList.length = 0;
  const self = _moveBodyRadius(ctrl), margin = lolRangeToWorld(AVOID_MARGIN_LOL);
  if (typeof minionStructureList === 'function') {
    const structs = minionStructureList();
    for (let i = 0; i < structs.length; i++) {
      const s = structs[i], p = getWorldPosition(s);
      if (p) _pushObstacle(s, p.x, p.z, (s.collisionRadius || s.radius || 0) + self + margin, false);
    }
  }
  if (!_bodyCollisionOff(ctrl)) {
    const blockers = listBodyBlockers();
    for (let i = 0; i < blockers.length; i++) {
      const u = blockers[i];
      if (u === ctrl.currentTarget || !_blocksBody(ctrl, u)) continue;
      const p = getWorldPosition(u);
      _pushObstacle(u, p.x, p.z, _moveBodyRadius(u) + self + margin, true);
    }
  }
  return _obsList;
}
function _insideOtherObstacle(obs, skip, x, z) {
  for (const o of obs) if (o !== skip && Math.hypot(x - o.x, z - o.z) < o.r) return true;
  return false;
}
function _walkable(x, z) {
  const m = typeof howlingAbyssMap !== 'undefined' ? howlingAbyssMap : null;
  return !(m && typeof m.isInsidePlayableArea === 'function') || m.isInsidePlayableArea({ x, y: 0, z });
}

// 지금 위치에서 목적지로 가는 방향(장애물을 돌아가게). 반환: { x, z }(단위 벡터) / { arrive: true } / null(곧장 가면 됨).
CharacterController.prototype._steerAroundObstacles = function(pos, target) {
  const dx = target.x - pos.x, dz = target.z - pos.z, len = Math.hypot(dx, dz);
  if (len < 1e-6) return null;
  const ux = dx / len, uz = dz / len;
  const obs = _moveObstacles(this);
  let hit = null, hitAlong = Infinity;
  for (const o of obs) {
    const fx = o.x - pos.x, fz = o.z - pos.z, fd = Math.hypot(fx, fz);
    if (Math.hypot(target.x - o.x, target.z - o.z) < o.r) {
      // 목적지가 이 장애물 원 안 - 피하지 않는다. 몸으로 막는 유닛 옆까지 왔으면 도착(원작: 막힌 자리 대신 가까운 곳에 선다).
      if (o.body && !this.currentTarget && fd <= o.r + lolRangeToWorld(8)) return { arrive: true }; // 대상을 쫓는 중이면 도착 처리하지 않는다
      continue;
    }
    const along = fx * ux + fz * uz;
    if (fd < o.r) { if (along > 0 && along < hitAlong) { hit = o; hitAlong = along; } continue; } // 원 가장자리에 붙어 있고 안쪽으로 가려 함
    if (along <= 0 || along >= len + o.r) continue;
    const perp = Math.abs(fx * uz - fz * ux);
    if (perp < o.r && along < hitAlong) { hit = o; hitAlong = along; }
  }
  if (!hit) { this._detour = null; return null; }
  const fx = hit.x - pos.x, fz = hit.z - pos.z, fd = Math.hypot(fx, fz);
  const cx = fx / fd, cz = fz / fd;
  // 접선 방향: 중심 방향을 ±a 돌린다(원 안이면 ±90° = 원을 따라).
  const a = fd > hit.r ? Math.asin(Math.min(1, hit.r / fd)) : Math.PI / 2;
  const rot = (s) => { const ca = Math.cos(a * s), sa = Math.sin(a * s); return { x: cx * ca - cz * sa, z: cx * sa + cz * ca }; };
  let side = this._detour && this._detour.unit === hit.unit ? this._detour.side : 0;
  if (!side) {
    const p = rot(1), m = rot(-1);
    const natural = (p.x * ux + p.z * uz) >= (m.x * ux + m.z * uz) ? 1 : -1;
    const reach = Math.sqrt(Math.max(0, fd * fd - hit.r * hit.r)) || hit.r * 0.5;
    const ok = (s) => { const d = rot(s), wx = pos.x + d.x * reach, wz = pos.z + d.z * reach; return _walkable(wx, wz) && !_insideOtherObstacle(obs, hit, wx, wz); };
    side = ok(natural) || !ok(-natural) ? natural : -natural;
    this._detour = { unit: hit.unit, side };
  }
  return rot(side);
};

// 목적지가 구조물 안이면 구조물 가장자리 밖으로 옮긴다 - 예전엔 구조물 안을 클릭하면 가장자리에 막힌 채 영영 도착하지 못하고 달렸다.
CharacterController.prototype._pushDestinationOutOfStructures = function(point) {
  if (typeof minionStructureList !== 'function') return point;
  const self = _moveBodyRadius(this), margin = lolRangeToWorld(AVOID_MARGIN_LOL);
  for (const s of minionStructureList()) {
    const p = getWorldPosition(s); if (!p) continue;
    const R = (s.collisionRadius || s.radius || 0) + self + margin;
    let dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz);
    if (d >= R) continue;
    if (d < 1e-4) { dx = this.root.position.x - p.x; dz = this.root.position.z - p.z; d = Math.hypot(dx, dz) || 1; if (d === 1 && !dx && !dz) dx = 1; }
    point.x = p.x + (dx / d) * R; point.z = p.z + (dz / d) * R;
  }
  return point;
};
