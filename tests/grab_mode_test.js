// 171차: 노틸러스 그랩 대결(src/modes/grab_mode.js) 규칙 테스트 - nautilus_test.js와 같은 방식으로 실제 소스를 로드한다.
// 경기장 모양·줄어듦·판 결과, 위치 규칙(걸어 나가면 되돌림 / 줄어든 가장자리 낙사 / 끌려가 구덩이 낙사), 그랩 모드의 노틸러스 Q(시전자 제자리, 대상만 끌려옴).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else console.log('ok:', msg);
}

let now = 1000000;
class Vector3 {
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  clone(){return new Vector3(this.x,this.y,this.z);}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;}
  sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this;}
  subVectors(a,b){this.x=a.x-b.x;this.y=a.y-b.y;this.z=a.z-b.z;return this;}
  addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;}
  multiplyScalar(s){this.x*=s;this.y*=s;this.z*=s;return this;}
  divideScalar(s){return this.multiplyScalar(1/s);}
  setY(y){this.y=y;return this;}
  length(){return Math.hypot(this.x,this.y,this.z);}
  lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z;}
  normalize(){const l=this.length()||1;this.x/=l;this.y/=l;this.z/=l;return this;}
  dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;}
  applyQuaternion(){return this;}
  lerpVectors(a,b,t){this.x=a.x+(b.x-a.x)*t;this.y=a.y+(b.y-a.y)*t;this.z=a.z+(b.z-a.z)*t;return this;}
}
const ARENA = 50;
const stubs = {
  performance: { now: () => now },
  console,
  setTimeout: () => 0, clearTimeout: () => {},
  withCombatActor: (a, fn) => fn(),
  controller: null,
  PLAYER_TEAM: 'BLUE', ENEMY_TEAM: 'RED',
  getArmorShredPercent: () => 0, getMagicDamageReductionPercent: () => 0, getMrShredFlat: () => 0,
  itemSystemTick: () => {}, updateBars: () => {}, updateSkillUI: () => {}, refreshUnitCcTags: () => {},
  showSkillToast: () => {},
  damageEnemy: (enemy, dmg) => { enemy.hp = Math.max(0, enemy.hp - dmg); },
  placedDummies: [],
  vfx: { spawn: () => {} },
  document: { getElementById: () => null },
  window: { HOWLING_ABYSS_MAP: {
    isInsidePlayableArea: (p) => Math.abs(p.x) <= ARENA && Math.abs(p.z) <= ARENA,
    clampPosition: (p) => { p.x = Math.max(-ARENA, Math.min(ARENA, p.x)); p.z = Math.max(-ARENA, Math.min(ARENA, p.z)); return p; },
  } },
  THREE: { Vector3, LoopOnce: 2200, MathUtils: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) } },
};
const context = vm.createContext(stubs);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
vm.runInContext([
  read('src/core/00_global_constants.js'),
  read('src/core/01_status_effect_system.js'), read('src/core/shield_system.js'),
  read('src/core/01_hit_detection.js'),
  read('src/champions/champion_data.js'),
  read('src/champions/champion_ability_database.js'),
  read('src/core/character_controller.js'),
  read('src/core/controller_movement.js'),
  read('src/core/controller_combat.js'),
  read('src/core/controller_casting.js'),
  read('src/core/controller_lifecycle.js'),
  read('src/champions/nautilus.js'),
  read('src/modes/grab_mode.js'),
].join('\n') + `
this.CharacterController = CharacterController;
this.CHAMPION_DATA = CHAMPION_DATA;
this.STATE = STATE;
this.lolRangeToWorld = lolRangeToWorld;
this.getSlowPercent = getSlowPercent;
this.hasStatus = hasStatus;
this.getStatus = getStatus;
this.getCollisionRadius = getCollisionRadius;
this.tickStatusEffects = typeof tickStatusEffects === 'function' ? tickStatusEffects : null;
this.setController = (c) => { controller = c; };
this.G = { grabSideRect, grabRectContains, grabClampToRect, grabInPit, grabShrinkAt, grabRoundWinner, grabApplyPositionRule, grabSpawnPoint, GRAB_CFG, grabActive, setGrab: (v) => { GRAB_MODE = v; } };
`, context);
const { CharacterController, CHAMPION_DATA, lolRangeToWorld, getSlowPercent, hasStatus, getStatus, setController, getCollisionRadius, G } = context;
const D = CHAMPION_DATA.nautilus;

function makeNaut(overrides = {}) {
  const c = Object.create(CharacterController.prototype);
  Object.assign(c, {
    championId: 'nautilus', team: 'BLUE', isChampion: true,
    root: { position: new Vector3(0, 0, 0), quaternion: {}, rotation: { y: 0 } },
    hp: 2000, maxHp: 2000, mp: 1000, maxMp: 1000, shield: 0, statusEffects: [],
    champLevel: 1, skillLevels: { Q: 1, W: 1, E: 1, R: 1 },
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
    stats: { attackDamage: 100, abilityPower: 100, armor: 30, magicResist: 30, attackRange: 175 },
    collisionRadius: 0.5, attackOverrides: [], subStates: {},
    abilityResolver: { championId: 'nautilus' },
    passiveState: { lastDamageTakenAt: 0, lastEnemySkillHitAt: 0 },
    state: 'IDLE', currentActionKey: null, currentPhase: null, currentTarget: null,
    _actionTimers: [],
    clips: ['Spell1', 'Spell1_Idle', 'Spell1_Dash', 'Spell3', 'Spell4', 'Attack1', 'Attack2', 'Attack3', 'Attack4'].map((name) => ({ name, duration: 1 })), played: [],
    playFirstAvailable(names) { this.played.push(names[0]); }, faceDirectionInstant() {}, setState(s) { this.state = s; },
    _clearActionTimers() {}, _resumeAfterAction() { this.resumed = (this.resumed || 0) + 1; },
  }, overrides);
  c._nautilusReset();
  setController(c);
  return c;
}
function makeEnemy(x, z, overrides = {}) {
  const pos = new Vector3(x, 0, z);
  return Object.assign({ isChampion: true, team: 'RED', hp: 5000, maxHp: 5000, armor: 0, magicResist: 0, statusEffects: [], collisionRadius: 0.5, mesh: { position: pos }, root: { position: pos } }, overrides);
}
function step(c, totalSec, dt = 1 / 60) {
  for (let t = 0; t < totalSec; t += dt) {
    now += dt * 1000;
    c._nautilusUpdate(dt);
    if (c._dashState) { const p = c._dashState; p.elapsed += dt; const k = Math.min(1, p.elapsed / p.duration); c.root.position.lerpVectors(p.from, p.to, k); if (k >= 1) c._dashState = null; }
    for (const u of stubs.placedDummies) { const p = u._pullState; if (!p) continue; p.elapsed += dt; const k = Math.min(1, p.elapsed / p.duration); u.mesh.position.lerpVectors(p.from, p.to, k); if (k >= 1) u._pullState = null; }
  }
}

const W = lolRangeToWorld;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// ------------------------------------------------------------------
// 경기장 모양
// ------------------------------------------------------------------
{
  const C = G.GRAB_CFG;
  const b0 = G.grabSideRect('BLUE', 0), r0 = G.grabSideRect('RED', 0), b1 = G.grabSideRect('BLUE', 1), bh = G.grabSideRect('BLUE', 0.5);
  assert(b0.minZ > 0 && r0.maxZ < 0, '파랑 갑판은 +z, 빨강 갑판은 -z');
  assert(near(b0.minZ, W(C.pitHalf)) && near(r0.maxZ, -W(C.pitHalf)), '두 갑판 사이 구덩이 폭 = pitHalf × 2');
  assert(near(b0.maxZ - b0.minZ, W(C.depth0)) && near(b1.maxZ - b1.minZ, W(C.depth1)), '갑판 깊이: 처음 → 가장 작을 때');
  assert(near(b0.maxX, W(C.halfW0)) && near(b1.maxX, W(C.halfW1)), '갑판 폭: 처음 → 가장 작을 때');
  assert(near(b1.minZ, b0.minZ) && near(bh.minZ, b0.minZ), '구덩이 쪽 가장자리는 줄어도 그대로');
  assert(bh.maxZ < b0.maxZ && bh.maxZ > b1.maxZ, '반쯤 줄면 바깥 끝도 그 사이');
  assert(W(C.pitHalf) * 2 > W(175) * 2, '구덩이 폭은 평타 사거리(175)보다 넓다 - 건너편을 평타로 칠 수 없다');
  assert(W(C.pitHalf) * 2 < W(CHAMPION_DATA.nautilus.Q.range), '구덩이 폭은 Q 사거리보다 좁다(건너편을 맞힐 수 있다)');
  assert(G.grabInPit(new Vector3(0, 0, 0)) && !G.grabInPit(new Vector3(0, 0, b0.minZ + 0.01)), '구덩이 판정');
  const sp = G.grabSpawnPoint('RED');
  assert(G.grabRectContains(r0, sp) && sp.z < 0, '빨강 시작 지점은 빨강 갑판 가운데');
}
{
  const C = G.GRAB_CFG;
  assert(G.grabShrinkAt(0) === 0 && G.grabShrinkAt(C.shrinkDelaySec) === 0, '줄어들기 전 대기 시간');
  assert(near(G.grabShrinkAt(C.shrinkDelaySec + C.shrinkSec / 2), 0.5), '대기 뒤 일정한 속도로 줄어든다');
  assert(G.grabShrinkAt(C.shrinkDelaySec + C.shrinkSec + 30) === 1, '가장 작은 크기에서 멈춘다');
  assert(G.grabRoundWinner(['RED']) === 'BLUE' && G.grabRoundWinner(['BLUE']) === 'RED', '떨어진 쪽이 진다');
  assert(G.grabRoundWinner(['RED', 'BLUE']) === null && G.grabRoundWinner([]) === null, '둘 다 떨어지면 비김');
  assert(C.roundsToWin === 2, '3판 2선승');
}

// ------------------------------------------------------------------
// 위치 규칙
// ------------------------------------------------------------------
function unitAt(x, z, team = 'BLUE') {
  const pos = new Vector3(x, 0, z);
  return { team, isChampion: true, hp: 1000, maxHp: 1000, statusEffects: [], root: { position: pos, rotation: { z: 0 } }, mesh: { position: pos }, _clearPending() {}, _clearActionTimers() {} };
}
{
  const r = G.grabSideRect('BLUE', 0);
  const u = unitAt(0, (r.minZ + r.maxZ) / 2);
  assert(G.grabApplyPositionRule(u, 'BLUE', 0) === null && !u._grabFall, '갑판 안: 아무 일 없음');
  u.root.position.z = r.minZ - W(30); // 스스로 걸어 구덩이 쪽으로 나감(지난 위치는 갑판 안)
  assert(G.grabApplyPositionRule(u, 'BLUE', 0) === null && !u._grabFall && u.root.position.z >= r.minZ, '스스로 걸어 나가면 갑판 안으로 되돌린다(떨어지지 않음)');
  u.root.position.x = r.maxX + W(50);
  G.grabApplyPositionRule(u, 'BLUE', 0);
  assert(!u._grabFall && u.root.position.x <= r.maxX, '옆 가장자리도 마찬가지');
}
{
  const r0 = G.grabSideRect('BLUE', 0), r5 = G.grabSideRect('BLUE', 0.5);
  const u = unitAt(0, r0.maxZ - W(10)); // 처음 갑판의 바깥 끝
  G.grabApplyPositionRule(u, 'BLUE', 0);
  assert(!u._grabFall, '줄기 전: 바깥 끝에 서 있어도 괜찮다');
  const cause = G.grabApplyPositionRule(u, 'BLUE', 0.5);
  assert(cause === 'edge' && u._grabFall && u._grabFall.cause === 'edge' && u.root.position.z > r5.maxZ, '갑판이 줄어 발밑이 사라지면 떨어진다');
  assert(hasStatus(u, 'STUN'), '떨어지는 동안은 아무것도 못 한다');
}
{
  const r = G.grabSideRect('RED', 0);
  const u = unitAt(0, r.maxZ - W(100), 'RED');
  G.grabApplyPositionRule(u, 'RED', 0);
  u._pullState = { grabPull: {} };
  u.root.position.z = -W(100); // 구덩이 위(끌려가는 중)
  assert(G.grabApplyPositionRule(u, 'RED', 0) === 'pit' && u._grabFall.cause === 'pit' && !u._pullState, '적 Q에 끌려가다 구덩이 위를 지나면 떨어진다');
  const v = unitAt(0, r.maxZ - W(20), 'RED');
  G.grabApplyPositionRule(v, 'RED', 0);
  v._pullState = { grabPull: {} };
  v.root.position.z = W(400); // 한 단계에 구덩이를 건너뛰었다(빠른 끌림)
  assert(G.grabApplyPositionRule(v, 'RED', 0) === 'pit', '한 단계에 구덩이를 건너뛰어도 떨어진다');
  const w = unitAt(0, r.minZ + W(300), 'RED');
  G.grabApplyPositionRule(w, 'RED', 0);
  w._pullState = { grabPull: null }; // 그랩이 아닌 끌림(다른 효과)
  w.root.position.z = -W(100);
  G.grabApplyPositionRule(w, 'RED', 0);
  assert(!w._grabFall, '그랩이 아닌 강제 이동으로 갑판 끝을 넘으면 되돌린다');
}

// ------------------------------------------------------------------
// 그랩 모드의 노틸러스 Q: 시전자는 제자리, 대상만 끌려온다(같은 시간)
// ------------------------------------------------------------------
function pullOnce(grab) {
  G.setGrab(grab);
  const c = makeNaut();
  const dist = lolRangeToWorld(800);
  const e = makeEnemy(0, dist);
  stubs.placedDummies = [e];
  c._nautilusCastQ(new Vector3(0, 0, dist), false);
  step(c, D.Q.castTimeSec + dist / lolRangeToWorld(D.Q.missileSpeed) + 0.05);
  const st = e._pullState ? { dur: e._pullState.duration, grabPull: e._pullState.grabPull, to: e._pullState.to.clone(), dash: !!c._dashState } : null;
  step(c, 1.2);
  return { c, e, st, dist };
}
{
  const n = pullOnce(false);
  const g = pullOnce(true);
  G.setGrab(false);
  assert(G.grabActive() === false, '그랩 모드가 아니면 grabActive는 꺼짐');
  assert(n.st && g.st && near(n.st.dur, g.st.dur), `끌려오는 시간은 원작과 같다(${g.st && g.st.dur.toFixed(3)}초)`);
  assert(n.st && !n.st.grabPull, '사이트 본편: 끌림 표시 없음(원작대로 가운데서 만난다)');
  assert(n.c.root.position.z > n.dist * 0.3, '사이트 본편: 노틸러스도 다가간다');
  assert(g.st && g.st.grabPull === g.c, '그랩 모드: 대상의 끌림에 시전자 표시');
  assert(g.st && !g.st.dash, '그랩 모드: 시전자에게 제자리 돌진을 걸지 않는다(동시에 맞으면 상대 닻에 끌려가야 한다)');
  assert(Math.abs(g.c.root.position.z) < 1e-6, `그랩 모드: 노틸러스는 제자리(z=${g.c.root.position.z.toFixed(3)})`);
  const contact = g.c.collisionRadius + getCollisionRadius(g.e);
  assert(Math.abs(g.e.mesh.position.z - contact) < 0.05, `그랩 모드: 대상은 노틸러스 바로 앞까지 끌려온다(z=${g.e.mesh.position.z.toFixed(2)})`);
}
