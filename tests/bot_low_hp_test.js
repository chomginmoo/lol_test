// 277차 회귀 테스트: 기지 회복이 없는 맵(칼바람)에서 체력이 낮은 봇이 포탑 뒤에서 멈춰 서 있지 않는다.
// 실제 src/core/bot_brain.js를 vm으로 불러와 think()를 돌린다(라인·교전·이동 명령은 기록만 한다).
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
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  setY(y) { this.y = y; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
}
let now = 1e6;
const ctx = { console, Math, Map, Set, JSON, Object, Array, Number, Infinity, THREE: { Vector3 }, performance: { now: () => now } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/core/bot_brain.js'), 'utf8') + `
var STATE = { MOVE: 'MOVE', IDLE: 'IDLE', DEAD: 'DEAD', RECALL: 'RECALL' }; var TURRET_ATTACK_RANGE_LOL = 750;
var howlingAbyssStructuresSpawned = true; var howlingAbyssMap = {}; var turrets = []; var aramRelics = []; var minions = [];
function lolRangeToWorld(l) { return l / 100; } function getWorldPosition(u) { return u.root ? u.root.position : u.mesh ? u.mesh.position : u.position; }
function getHorizontalDistance(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); } function getCollisionRadius() { return 0.6; }
function isChampionAlive(u) { return u.hp > 0; }
function getTeamSpawnPosition(t) { return t === 'RED' ? new THREE.Vector3(0, 0, 100) : new THREE.Vector3(0, 0, 0); }
var ENEMIES = []; var mapHasFountainHeal; var isPositionInBaseZone; botEnemyChampions = function () { return ENEMIES; };
this.api = { BotBrain, set: (k, v) => { eval(k + ' = v'); }, get turrets() { return turrets; }, get relics() { return aramRelics; },
  BOT_NO_HEAL_WAIT_MS, BOT_NO_HEAL_MAX_RETREAT_MS, setEnemies: (e) => { ENEMIES = e; } };`, ctx);
const A = ctx.api;
// 빨강 봇: 분수(z=100) → 파랑 분수(z=0). 빨강 외곽 포탑 z=70(진행도 30), 포탑 뒤 대기 지점은 진행도 25 → z=75.
function makeBot(z) {
  return { team: 'RED', championId: 'garen', hp: 200, maxHp: 1000, stats: { attackRange: 125 }, state: 'IDLE', root: { position: new Vector3(0, 0, z) },
    moveTo(p) { this.root.position.copy(p); this.state = 'IDLE'; return true; }, castAbility() {}, levelUpSkill() {} };
}
function makeBrain(bot) {
  const br = new A.BotBrain(bot, { difficulty: 'normal' });
  br.calls = [];
  br._dodgeStep = () => false; br._pickTarget = (es) => es[0] || null;
  br._lane = () => { br.calls.push('lane'); return null; }; br._fight = () => { br.calls.push('fight'); return null; };
  return br;
}
const turret = (team, z) => ({ team, isStructure: true, destroyed: false, root: { position: new Vector3(0, 0, z) } });
A.turrets.push(turret('RED', 70), turret('BLUE', 30));
const step = (br, ms) => { now += ms; br.think(ms / 1000); };

// 1) 체력 20%: 물러나서 포탑 뒤에 도착 → 잠깐 기다린 뒤 라인으로(예전엔 70%가 될 때까지 RETREAT에 머물렀다)
{
  const bot = makeBot(50), br = makeBrain(bot);
  for (let i = 0; i < 4; i++) step(br, 250); // 포탑을 비켜 돌아간다(_detour)
  assert(br.mode === 'RETREAT' && Math.abs(bot.root.position.z - 75) < 0.5, '체력 20%: 아군 포탑 뒤로 물러난다');
  for (let t = 0; t < A.BOT_NO_HEAL_WAIT_MS - 500; t += 250) step(br, 250);
  assert(br.mode === 'RETREAT', '도착 뒤 잠깐은 기다린다');
  for (let t = 0; t < 1000; t += 250) step(br, 250);
  assert(br.mode === 'LANE' && br.calls.includes('lane') && Math.abs(br.acceptedHp - 0.2) < 1e-9, '기지 회복이 없으면 기다린 뒤 그 체력으로 라인에 돌아간다');
  br.calls = [];
  for (let t = 0; t < 3000; t += 250) step(br, 250);
  assert(br.mode === 'LANE' && br.calls.length >= 10, '받아들인 체력에서는 바로 다시 물러나지 않는다');
  bot.hp = 90; step(br, 250);
  assert(br.mode === 'RETREAT', '그보다 10% 더 깎이면 다시 물러난다');
  br._spendSkillPoints = () => {}; br._shop = () => {};
  bot.hp = 0; br.tick(0.25); bot.hp = 1000;
  assert(br.acceptedHp == null, '죽으면 받아들인 체력을 지운다');
}
// 2) 우물에서 회복하는 맵(278차: 협곡): 안전하면 귀환하고, 기지에서 거의 다 찰 때까지 있다. 상대가 가까우면 기지로 걸어간다
{
  A.set('howlingAbyssStructuresSpawned', false); // 구조물 깃발과 상관없이 mapHasFountainHeal로 판정
  A.set('mapHasFountainHeal', () => true);
  A.set('isPositionInBaseZone', (p, team) => Math.hypot(p.x, p.z - (team === 'RED' ? 100 : 0)) < 5);
  const bot = makeBot(50), br = makeBrain(bot);
  let recalls = 0;
  bot.startRecall = function () { recalls++; this.state = 'RECALL'; };
  step(br, 250);
  assert(br.mode === 'RETREAT' && recalls === 1 && bot.state === 'RECALL', '협곡: 안전하면 귀환한다');
  step(br, 250);
  assert(recalls === 1 && bot.state === 'RECALL', '협곡: 귀환 중에는 다른 명령을 내지 않는다');
  bot.state = 'IDLE'; bot.root.position.set(0, 0, 100); bot.hp = 500; step(br, 250);
  assert(br.mode === 'RETREAT', '협곡: 기지에서 회복 중(50%)이면 더 있는다');
  bot.hp = 960; step(br, 250);
  assert(br.mode === 'LANE', '협곡: 거의 다 차면 라인으로');
  const bot2 = makeBot(50), br2 = makeBrain(bot2); let r2 = 0;
  bot2.startRecall = function () { r2++; this.state = 'RECALL'; };
  A.setEnemies([{ team: 'BLUE', hp: 800, maxHp: 1000, root: { position: new Vector3(0, 0, 45) } }]);
  step(br2, 250);
  assert(r2 === 0 && br2.lastOrder === 'home', '협곡: 상대가 가까우면 귀환하지 않고 기지로 걸어간다');
  A.setEnemies([]);
  A.set('mapHasFountainHeal', undefined); A.set('isPositionInBaseZone', undefined);
  A.set('howlingAbyssStructuresSpawned', true);
}
// 3) 도착하지 못해도(길이 막힘) 오래 물러나 있었으면 라인으로
{
  const bot = makeBot(50), br = makeBrain(bot);
  bot.moveTo = function () { this.state = 'MOVE'; return true; }; // 움직이지 못한다
  for (let t = 0; t < A.BOT_NO_HEAL_MAX_RETREAT_MS + 500; t += 250) step(br, 250);
  assert(br.mode === 'LANE', '길이 막혀도 일정 시간 뒤에는 라인으로');
}
// 4) 물러나 있는 동안 아군 포탑 아래로 들어와 붙은 상대와는 싸운다
{
  const bot = makeBot(50), br = makeBrain(bot);
  step(br, 250);
  const foe = { team: 'BLUE', hp: 800, maxHp: 1000, root: { position: new Vector3(0, 0, 74) } };
  A.setEnemies([foe]);
  step(br, 250);
  assert(br.calls.includes('fight'), '아군 포탑 아래로 들어온 상대에게 맞선다');
  foe.root.position.set(0, 0, 45); br.calls = []; step(br, 250);
  assert(!br.calls.includes('fight') && br.mode === 'RETREAT', '포탑 밖의 상대는 쫓지 않는다');
  A.setEnemies([]);
}
// 5) 우리 쪽 회복 유물이 떠 있으면 먼저 먹으러 간다(상대가 더 가까우면 안 간다)
{
  const relic = { team: 'RED', active: true, pos: new Vector3(3, 0, 60) };
  A.relics.push(relic);
  const bot = makeBot(50), br = makeBrain(bot);
  step(br, 250);
  assert(br.lastOrder === 'relic' && Math.abs(bot.root.position.z - 60) < 0.5, '우리 쪽 회복 유물로 간다');
  relic.active = false;
  const bot2 = makeBot(50), br2 = makeBrain(bot2); relic.active = true;
  A.setEnemies([{ team: 'BLUE', hp: 800, maxHp: 1000, root: { position: new Vector3(3, 0, 58) } }]);
  step(br2, 250);
  assert(br2.lastOrder === 'retreat', '상대가 유물에 더 가까우면 포탑 뒤로 간다');
  A.setEnemies([]); A.relics.length = 0;
}
// 6) 실제 경로 - 소스에 고친 점이 남아 있다
{
  const src = fs.readFileSync(path.join(ROOT, 'src/core/bot_brain.js'), 'utf8');
  assert(/function botBaseHeals\(\)/.test(src) && /this\.acceptedHp = hpPct/.test(src), '소스: 기지 회복 판정과 받아들인 체력');
}
