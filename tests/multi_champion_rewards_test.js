// 105차: 포탑 파괴 보상이 전역 controller(연습 플레이어 = 온라인 방장 / 전용 서버 파랑 1번)의 적 포탑일 때만 지급되던 문제의 회귀 테스트.
// 상대(빨강 팀)가 방장 쪽(파랑) 포탑을 부숴도 보상 함수가 불리고, 상대 챔피언의 대상도 풀려야 한다.
// 실제 src 파일(00_global_constants, turret_system)을 vm으로 불러온다(하네스는 structures94_test.js와 같다).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); }

class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
}
const rewarded = [];
const ctx = {
  console: { log() {}, warn: console.warn, error: console.error }, Math, performance: { now: () => 5e6 },
  THREE: { Vector3, Color: class {}, MathUtils: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) } },
  document: { getElementById: () => null, querySelectorAll: () => [] },
  controller: null, dummy: null, placedDummies: [], minions: [], BASE_UNIT: 1, gameEnded: false,
  rewardStructureDestroyed: (s) => { rewarded.push(s); return 0; },
};
vm.createContext(ctx);
const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
vm.runInContext([rd('src/core/00_global_constants.js'), rd('src/world/turret_system.js'),
  'function checkWinCondition() {} var targetRing = { clear() {} };',
  'this.api = { destroyTurret, setChamps: (c, bots) => { controller = c; enemyBots.length = 0; enemyBots.push(...bots); }, turretType: Object.keys(TURRET_DATA)[0] };'].join('\n'), ctx);
const A = ctx.api;

const host = { team: 'BLUE', championId: 'garen', currentTarget: null };
const guest = { team: 'RED', championId: 'darius', currentTarget: null };
A.setChamps(host, [guest]);

{
  // 상대(빨강)가 방장 쪽(파랑) 포탑을 부순다.
  const blueTurret = { team: 'BLUE', type: A.turretType };
  guest.currentTarget = blueTurret;
  rewarded.length = 0;
  A.destroyTurret(blueTurret);
  assert(rewarded.length === 1 && rewarded[0] === blueTurret, '방장 쪽 포탑이 부서져도 보상 함수가 불린다(상대 팀이 골드를 받는다)');
  assert(guest.currentTarget === null, '부서진 포탑을 노리던 상대 챔피언의 대상이 풀린다');
}
{
  // 방장이 상대 포탑을 부순다(기존 동작).
  const redTurret = { team: 'RED', type: A.turretType };
  host.currentTarget = redTurret;
  rewarded.length = 0;
  A.destroyTurret(redTurret);
  assert(rewarded.length === 1, '상대 포탑을 부수면 보상 함수가 불린다(기존 동작 유지)');
  assert(host.currentTarget === null, '방장 챔피언의 대상도 풀린다(기존 동작 유지)');
  A.destroyTurret(redTurret);
  assert(rewarded.length === 1, '이미 부서진 포탑은 보상이 두 번 나가지 않는다');
}
