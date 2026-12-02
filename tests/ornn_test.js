// 126차 오른(ornn.js) 테스트: 게임 데이터 수치, Q 균열·용암 기둥, W 불꽃·저지 불가·불안정, E 돌진·지형 충격파, R 정령·박치기, 패시브.
// 하네스는 round112_values_test.js와 같다(실제 소스를 VM에 로드).
// combat_core_bugfix_test.js / nautilus_test.js와 같은 방식으로 실제 소스를 VM에
// 로드하고, 무거운 생성자 대신 Object.create(CharacterController.prototype)로 뼈대만
// 만든다. setTimeout은 가짜 시계(now)에 맞춰 직접 돌리는 큐로 대체한다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else console.log('ok:', msg);
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

let now = 1000000;
let timers = [];
let timerSeq = 0;
function fakeSetTimeout(fn, ms) { const id = ++timerSeq; timers.push({ id, fn, at: now + Math.max(0, ms || 0) }); return id; }
function fakeClearTimeout(id) { timers = timers.filter((t) => t.id !== id); }
function advance(ms) {
  const end = now + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift();
    now = Math.max(now, t.at);
    t.fn();
  }
  now = end;
}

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
  distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);}
  distanceToSquared(v){const d=this.distanceTo(v);return d*d;}
  applyQuaternion(){return this;}
  lerpVectors(a,b,t){this.x=a.x+(b.x-a.x)*t;this.y=a.y+(b.y-a.y)*t;this.z=a.z+(b.z-a.z)*t;return this;}
}
const stubs = {
  performance: { now: () => now },
  console: { log() {}, warn() {}, error: console.error },
  setTimeout: fakeSetTimeout, clearTimeout: fakeClearTimeout, clearInterval: () => {},
  controller: null,
  PLAYER_TEAM: 'BLUE', ENEMY_TEAM: 'RED',
  getArmorShredPercent: () => 0, getMagicDamageReductionPercent: () => 0, getMrShredFlat: () => 0,
  itemSystemTick: () => {}, updateBars: () => {}, updateSkillUI: () => {}, refreshUnitCcTags: () => {},
  updateExpUI: () => {}, showSkillToast: () => {},
  damageEnemy: (enemy, dmg) => {
    const floor = enemy.isTrainingDummy ? Math.max(1, Math.round(enemy.maxHp * 0.02)) : 0;
    enemy.hp = Math.max(floor, enemy.hp - dmg);
  },
  placedDummies: [],
  vfx: { spawn: () => {} },
  document: { getElementById: () => null },
  window: {},
  THREE: { Vector3, LoopOnce: 2200, LoopRepeat: 2201, MathUtils: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) } },
};
// 미니언 피해 진입점(exp_level_system.js)은 무거워 로드하지 않는다 - 마법 저항 0인 미니언에게 넘어온 원래 피해를 그대로 깎는다.
stubs.applyDamageToMinion = (m, r) => { const d = r.rawDamage || 0; m.hp -= d; return d; };
const context = vm.createContext(stubs);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
vm.runInContext([
  'src/core/00_global_constants.js', 'src/core/01_status_effect_system.js', 'src/core/shield_system.js', 'src/core/01_hit_detection.js',
  'src/core/skill_timing_database.js',
  'src/champions/champion_data.js', 'src/champions/champion_ability_database.js',
  'src/core/character_controller.js', 'src/core/controller_movement.js', 'src/core/controller_combat.js',
  'src/core/controller_casting.js', 'src/core/controller_lifecycle.js',
  'src/champions/garen.js', 'src/champions/darius.js', 'src/champions/masteryi.js',
  'src/champions/leesin.js', 'src/champions/nautilus.js', 'src/champions/yasuo.js', 'src/champions/yone.js',
  'src/champions/ornn.js',
].map(read).join('\n') + `
this.CharacterController = CharacterController;
this.CHAMPION_DATA = CHAMPION_DATA;
this.STATE = STATE;
this.applyStatus = applyStatus;
this.applyDamage = applyDamage;
this.getStatus = getStatus;
this.getSlowPercent = getSlowPercent;
this.getAttackSpeedBuffPercent = getAttackSpeedBuffPercent;
this.getTenacity = getTenacity;
this.computeChampionStats = computeChampionStats;
this.lolRangeToWorld = lolRangeToWorld;
this.worldDistanceToLol = worldDistanceToLol;
this.getFinalAttackSpeed = getFinalAttackSpeed;
this.calculateDamage = calculateDamage;
this.isStunned = isStunned;
this.isRooted = isRooted;
this.tickStatusEffects = tickStatusEffects;
this.getMoveSpeedBuffPercent = getMoveSpeedBuffPercent;
this.getWindupDuration = getWindupDuration;
this.getDamageReductionPercent = getDamageReductionPercent;
this.SKILL_TIMING_DATABASE = SKILL_TIMING_DATABASE;
this.applyMoveSpeedSoftCap = applyMoveSpeedSoftCap;
this.resistDamageMultiplier = resistDamageMultiplier;
this.prdConstant = prdConstant;
this.isGhosted = isGhosted;
this.setController = (c) => { controller = c; };
this.leesinOmnivampOnDamage = leesinOmnivampOnDamage;
this.ornnPillars = ornnPillars; this.ornnPillarAt = ornnPillarAt; this.ornnSpawnPillar = ornnSpawnPillar; this.ornnTerrainAt = ornnTerrainAt;
this.ornnCanForgeHere = ornnCanForgeHere; this.ornnPassiveResistBonus = ornnPassiveResistBonus; this.ornnIsUnstoppable = ornnIsUnstoppable; this.ornnRRecastable = ornnRRecastable;

`, context);
const { CharacterController, CHAMPION_DATA, STATE, applyStatus, applyDamage, getStatus, getSlowPercent,
  getAttackSpeedBuffPercent, getTenacity, computeChampionStats, lolRangeToWorld, setController, worldDistanceToLol, calculateDamage, isStunned, isRooted, tickStatusEffects, getMoveSpeedBuffPercent, getFinalAttackSpeed, getWindupDuration, getDamageReductionPercent, applyMoveSpeedSoftCap, resistDamageMultiplier, prdConstant, isGhosted, ornnPillars, ornnPillarAt, ornnSpawnPillar, ornnTerrainAt, ornnCanForgeHere, ornnPassiveResistBonus, ornnIsUnstoppable, ornnRRecastable } = context;

function makeChamp(championId, clipNames = [], overrides = {}) {
  const c = Object.create(CharacterController.prototype);
  Object.assign(c, {
    championId, team: 'BLUE', isChampion: true,
    root: { position: new Vector3(0, 0, 0), quaternion: {}, rotation: { y: 0 } },
    hp: 1000, maxHp: 2000, mp: 1000, maxMp: 1000, shield: 0, statusEffects: [],
    champLevel: 1, skillLevels: { Q: 1, W: 1, E: 1, R: 1 },
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
    stats: { attackDamage: 100, abilityPower: 0, armor: 30, magicResist: 30, attackRange: 1.5, critChance: 0, critMultiplier: 1.75, baseAttackSpeed: 0.625, bonusAttackSpeedPercent: 0 },
    itemBonusAD: 0, bonusAD: 0, bonusArmor: 0, bonusMr: 0,
    itemHealingReceivedBonusPercent: 0, itemShieldReceivedBonusPercent: 0,
    collisionRadius: 0.5, attackOverrides: [], subStates: {}, _transientMoveClipNames: new Set(),
    abilityResolver: { championId },
    passiveState: { lastDamageTakenAt: 0, lastEnemySkillHitAt: 0 },
    state: 'IDLE', currentActionKey: null, currentPhase: null, currentTarget: null, targetPos: null,
    pendingMove: null, pendingCast: null, moveDir: new Vector3(0, 0, 0),
    _actionTimers: [], _actionSerial: 0,
    clips: clipNames.map((name) => (typeof name === 'string' ? { name, duration: 1 } : name)),
    played: [],
    playFirstAvailable(names) { const n = names.find((x) => this.clips.some((c2) => c2.name === x)) || names[0]; this.played.push(n); this.currentClipKey = n; },
    crossFadeTo(names) { this.playFirstAvailable(names); },
    findAnimation(name) { return this.clips.find((c2) => c2.name === name) || null; },
    faceDirectionInstant() {}, setState(s) { this.state = s; }, recomputeStats() {},
    _resumeAfterAction() { this.resumed = (this.resumed || 0) + 1; this.currentActionKey = null; },
    _returnToLocomotion() { this.returned = (this.returned || 0) + 1; this.played.push('LOCOMOTION'); this.currentClipKey = 'LOCOMOTION'; },
    _getBonusAD() { return (this.itemBonusAD || 0) + (this.bonusAD || 0); },
  }, overrides);
  c._freshChampionStates();
  setController(c);
  return c;
}
function makeEnemy(x, z, overrides = {}) {
  const pos = new Vector3(x, 0, z);
  return Object.assign({ isChampion: true, team: 'RED', hp: 3000, maxHp: 3000, armor: 0, magicResist: 0, statusEffects: [], collisionRadius: 0.5, mesh: { position: pos }, root: { position: pos } }, overrides);
}






stubs.scene = { add() {}, remove() {} };
stubs.abilityHasteCooldown = (c, cd) => cd; // item_system.js(무거움)는 로드하지 않는다
const taken = (t, fn) => { const b = t.hp; fn(); return b - t.hp; };
const L = lolRangeToWorld;
const ORNN_CLIPS = ['Spell1', 'Spell2', 'Spell3', 'Spell3_Dash', 'Spell3_Hit', 'Spell4', 'Spell4_Charge', 'Spell4_Hit'];
function setEnemies(...us) { stubs.placedDummies.length = 0; stubs.placedDummies.push(...us); }
// 데이터: CommunityDragon ornn.bin 값(1~5랭크 / 궁극기 1~3랭크)
{
  const d = CHAMPION_DATA.ornn;
  assert(d.stats.hp === 660 && d.stats.hpGrowth === 109 && d.stats.ad === 69 && d.stats.adGrowth === 3.5 && d.stats.armor === 33 && d.stats.armorGrowth === 5.2 && d.stats.range === 175 && d.stats.moveSpeed === 335, '오른 기본 능력치(게임 데이터)');
  assert(d.Q.damageByLevel.join() === '20,45,70,95,120' && d.Q.adRatio === 1.1 && d.Q.cooldown.join() === '9,8.5,8,7.5,7' && d.Q.range === 750, '오른 Q 수치');
  assert(d.W.maxHpPercentPerTickByLevel.map((x) => x * d.W.ticks).map((x) => Math.round(x)).join() === '12,13,14,15,16', '오른 W: 5번 합계 최대 체력 12~16%(설명과 같음)');
  assert(d.E.damageByLevel.join() === '80,125,170,215,260' && d.E.shockwaveRadius === 360 && d.E.knockupSec === 1.25, '오른 E 수치');
  assert(d.R.damageByLevel.join() === '125,175,225' && d.R.slowPercentByLevel.join() === '40,50,60' && d.R.cooldown.join() === '140,120,100', '오른 R 수치');
}
// 패시브: 추가 방어력·마법 저항력 10%, 상점(전투 중이 아니고 소모품이 아닐 때)
{
  const c = makeChamp('ornn', ORNN_CLIPS);
  const b = ornnPassiveResistBonus(c, 133, 33, 82, 32);
  assert(near(b.armor, 10) && near(b.mr, 5), '패시브: 추가 방어력 100 → +10, 추가 마저 50 → +5');
  assert(ornnPassiveResistBonus(makeChamp('garen'), 133, 33, 82, 32).armor === 0, '패시브: 다른 챔피언은 0');
  const o = makeChamp('ornn', ORNN_CLIPS);
  assert(ornnCanForgeHere(o, { id: 'x' }) === true, '상점: 전투 중이 아니면 기지 밖에서도 산다');
  assert(ornnCanForgeHere(o, { id: 'pot', consumable: {}, maxStack: 5 }) === false, '상점: 소모품은 기지에서만');
  o._itemLastTookChampionDamageAt = now - 1000;
  assert(ornnCanForgeHere(o, { id: 'x' }) === false, '상점: 챔피언 피해를 받은 지 5초가 안 되면 기지에서만');
  o._itemLastTookChampionDamageAt = 0; o._itemLastDealtChampionDamageAt = 0;
  assert(ornnCanForgeHere(o, { id: 'x' }) === true, '상점: 한 번도 싸우지 않았으면 게임 시작 직후에도 산다(130차)');
}
// 130차: 걸작 강화 - 13레벨부터 자기 전설급 아이템 2개, 강화 하나당 1000골드어치 능력치·패시브 증가량 +4%
{
  context.ITEM_DATA = {
    sunfire: { id: 'sunfire', stats: { maxHp: 350, armor: 50, abilityHaste: 10 } },
    heart: { id: 'heart', stats: { maxHp: 900, hpRegenPercent: 1 } },
    thorn: { id: 'thorn', stats: { maxHp: 150, armor: 75 } },
    belt: { id: 'belt', stats: { maxHp: 350 } },
  };
  context.LEGENDARY_ITEM_IDS = new Set(['sunfire', 'heart', 'thorn']);
  const P = CHAMPION_DATA.ornn.passive, eff = P.masterworkGoldPerStat;
  const add = vm.runInContext('ornnMasterworkStats(ITEM_DATA.sunfire)', context);
  const gold = Object.keys(add).reduce((a, k) => a + add[k] * eff[k], 0);
  assert(near(gold, 1000, 1e-6) && near(add.armor / add.maxHp, 50 / 350, 1e-9), '걸작: 아이템 능력치 비율대로 1000골드어치(게임 데이터 UpgradeTotalGoldValue)');
  assert(vm.runInContext('ornnMasterworkEligible(ITEM_DATA.belt)', context) === false, '걸작: 전설급이 아니면 강화하지 않음');
  const o = makeChamp('ornn', ORNN_CLIPS); let rc = 0; o.recomputeStats = () => { rc++; };
  o.items = [{ id: 'belt' }, { id: 'sunfire' }, { id: 'heart' }, { id: 'thorn' }];
  o.champLevel = 12; o._ornnTickMasterwork();
  assert(!o.items.some((s) => s.ornnMasterwork), '걸작: 12레벨에는 강화 없음');
  o.champLevel = 13; for (let i = 0; i < 5; i++) o._ornnTickMasterwork();
  assert(o.items.map((s) => !!s.ornnMasterwork).join() === 'false,true,true,false' && o._ornn.mwUpgrades === 2 && rc === 2, '걸작: 13레벨에 앞쪽 전설급 2개만 강화');
  assert(near(vm.runInContext('ornnPassiveAmp', context)(o), 0.18), '걸작: 패시브 증가량 10% + 4% × 2 = 18%');
  o.itemBonusMaxHp = 1000; o.itemBonusArmor = 0; vm.runInContext('ornnMasterworkAfterItemStats', context)(o);
  assert(near(o.itemBonusArmor, add.armor) && o.itemBonusMaxHp > 1000 + add.maxHp, '걸작: 강화 칸 능력치가 더해지고 추가 체력도 늘어남');
  delete context.ITEM_DATA; delete context.LEGENDARY_ITEM_IDS;
}
// Q: 0.3초 뒤 균열 - 지나간 적 물리 피해 + 둔화, 끝에 용암 기둥
{
  const c = makeChamp('ornn', ORNN_CLIPS); c.stats.attackDamage = 100;
  const t = makeEnemy(0, L(400)), far = makeEnemy(L(300), L(400));
  setEnemies(t, far);
  c._ornnCastQ(new Vector3(0, 0, L(750)), false);
  assert(c.currentActionKey === 'ornnQ', 'Q: 시전 중');
  advance(300);
  assert(c._ornnFx.qTravels.length === 1, 'Q: 0.3초 뒤 균열이 나간다');
  const dmg = taken(t, () => { for (let i = 0; i < 30; i++) c._ornnTickQ(0.02); });
  assert(near(dmg, 20 + 1.1 * 100), `Q: 1랭크 20 + 총 공격력 110% = 130 (실제 ${dmg})`);
  assert(getStatus(t, 'ornnQ_slow') && near(getStatus(t, 'ornnQ_slow').value, 0.4), 'Q: 40% 둔화');
  assert(far.hp === 3000, 'Q: 옆으로 300 떨어진 적은 맞지 않는다(폭 130)');
  assert(c._ornnFx.qTravels.length === 0 && ornnPillars.length === 0 && c._ornnFx.pendingPillars.length === 1, 'Q: 750을 다 가면 용암 표식(기둥은 아직)');
  advance(1200); c._ornnUpdate(0.016);
  assert(ornnPillars.length === 0, 'Q: 1.2초 뒤에도 기둥은 아직');
  advance(100); c._ornnUpdate(0.016);
  assert(ornnPillars.length === 1, 'Q: 1.25초 뒤 기둥(공식 영상에서 잰 지연)');
  const p = ornnPillars[0];
  assert(near(p.z, L(750), 1e-6) && ornnPillarAt(0, L(750)) === p, 'Q: 기둥은 균열 끝(750)');
  assert(ornnTerrainAt(new Vector3(0, 0, L(750)))?.kind === 'pillar', '기둥은 지형');
  advance(4100); c._ornnUpdate(0.016);
  assert(ornnPillars.length === 0, '기둥: 4초 뒤 사라진다');
}
// 기둥이 겹친 유닛을 밖으로 밀어낸다
{
  const c = makeChamp('ornn', ORNN_CLIPS);
  ornnSpawnPillar(c, new Vector3(0, 0, 0), 4, 100);
  c.root.position.set(L(20), 0, 0);
  c._ornnUpdate(0.016);
  assert(c.root.position.x >= L(100) - 1e-9, `기둥: 안에 있던 유닛을 기둥 밖으로(실제 ${worldDistanceToLol(c.root.position.x).toFixed(1)})`);
  c._ornnReset();
  assert(ornnPillars.length === 0, '정리: 오른의 기둥 제거');
}
// W: 0.75초 5번, 대상 최대 체력 2.4%(최소 16), 마지막에 불안정, 저지 불가
{
  const c = makeChamp('ornn', ORNN_CLIPS);
  c.stats.baseMoveSpeed = L(335); c.stats.flatMoveSpeedBonus = 0; c.stats.percentMoveSpeedBonus = 0; c.stats.slowPercent = 0; c.stats.moveSpeedMultiplier = 1; c.stats.minMoveSpeed = 0; c.stats.maxMoveSpeed = 1e9;
  const t = makeEnemy(0, L(300));
  setEnemies(t);
  c._ornnCastW(new Vector3(0, 0, 1), false);
  assert(c.currentActionKey === 'ornnW' && ornnIsUnstoppable(c), 'W: 시전 중 저지 불가');
  assert(applyStatus(c, { id: 'x', type: 'STUN', duration: 1, value: 1, source: t }) === null, 'W: 기절을 받지 않는다');
  let dmg = 0;
  for (let i = 0; i < 50 && c._ornn.w; i++) { dmg += taken(t, () => c._ornnUpdate(0.02)); advance(20); }
  assert(near(dmg, 5 * 3000 * 0.024, 1e-6), `W: 5번 × 최대 체력 2.4% = 360 (실제 ${dmg})`);
  assert(!!getStatus(t, 'ornnBrittle'), 'W: 마지막 불꽃 → 불안정');
  assert(c.root.position.z > 0, 'W: 앞으로 걷는다');
  assert(!c._ornn.w && c.currentActionKey === null, 'W: 끝나면 행동 해제');
  const small = makeEnemy(0, L(200), { maxHp: 300, hp: 300 }); setEnemies(small);
  c._ornnWTick(new Vector3(0, 0, 1), 1, false);
  assert(near(300 - small.hp, 16), 'W: 최소 피해 16(1랭크)');
}
// 불안정: 다음 이동 불가 효과 +30%, 오른 레벨 비례 최대 체력 9~17%, 한 번만
{
  const c = makeChamp('ornn', ORNN_CLIPS); c.champLevel = 1;
  const t = makeEnemy(0, L(200)); setEnemies(t);
  applyStatus(t, { id: 'ornnBrittle', type: 'BRITTLE', duration: 3, value: 1, source: c });
  const other = makeChamp('garen');
  setController(c);
  const dmg = taken(t, () => applyStatus(t, { id: 'gStun', type: 'STUN', duration: 1, value: 1, source: other }));
  assert(near(dmg, 3000 * 0.09), `불안정: 1레벨 최대 체력 9% = 270 (실제 ${dmg})`);
  assert(near(getStatus(t, 'gStun').duration, 1.3), '불안정: 기절 1초 → 1.3초');
  assert(!getStatus(t, 'ornnBrittle'), '불안정: 한 번 터지면 사라진다');
  const d2 = taken(t, () => applyStatus(t, { id: 'gSlow', type: 'SLOW', duration: 1, value: 0.3, source: other }));
  assert(d2 === 0, '불안정: 둔화는 이동 불가가 아니다');
  c.champLevel = 18; applyStatus(t, { id: 'ornnBrittle', type: 'BRITTLE', duration: 3, value: 1, source: c });
  const d3 = taken(t, () => applyStatus(t, { id: 'k', type: 'KNOCKUP', duration: 1, value: 1 }));
  assert(near(d3, (t.hp + d3) * 0 + 3000 * 0.17), `불안정: 18레벨 17%, 출처 없는 강제 이동(공중에 뜸)도 터진다 (실제 ${d3})`);
  // 평타: 불안정한 대상을 밀어낸다
  applyStatus(t, { id: 'ornnBrittle', type: 'BRITTLE', duration: 3, value: 1, source: c });
  c._ornnOnBasicAttackHit(t);
  assert(t._pullState && near(t._pullState.to.z - t._pullState.from.z, L(175)), '평타: 불안정한 대상을 175 밀어낸다(추정 거리)');
}
// E: 0.35초 뒤 돌진 - 피해 80 + 추가 방어력·마저 40%, 기둥에 부딪히면 충격파(공중에 뜸 1.25초) + 기둥 파괴
{
  const c = makeChamp('ornn', ORNN_CLIPS);
  const base = computeChampionStats('ornn', 1);
  c.stats.armor = base.armor + 50; c.stats.magicResist = base.magicResist + 20;
  assert(near(c._ornnEDamage(1), 80 + 20 + 8), 'E 피해: 80 + 추가 방어력 50×40% + 추가 마저 20×40% = 108');
  const pillar = ornnSpawnPillar(c, new Vector3(0, 0, L(450)), 4, 100);
  const onPath = makeEnemy(L(50), L(150)), nearWall = makeEnemy(L(250), L(300));
  setEnemies(onPath, nearWall);
  c._ornnCastE(new Vector3(0, 0, L(650)), false);
  advance(350);
  const ds = c._dashState;
  assert(!!ds, 'E: 0.35초 뒤 돌진');
  const travel = worldDistanceToLol(ds.to.z - ds.from.z);
  assert(travel < 450 - 100 && travel > 250, `E: 기둥 앞에서 멈춘다(돌진 ${travel.toFixed(0)})`);
  const d1 = taken(onPath, () => ds.onTick(ds.from.clone(), ds.to.clone()));
  assert(near(d1, c._ornnEDamage(1)), 'E: 지나간 적에게 피해');
  c.root.position.copy(ds.to); c._dashState = null;
  const d2 = taken(nearWall, () => ds.onArrive());
  assert(near(d2, c._ornnEDamage(1)), 'E 충격파: 돌진에 안 맞은 적에게 같은 피해');
  assert(getStatus(nearWall, 'ornnE_knockup') && near(getStatus(nearWall, 'ornnE_knockup').duration, 1.25), 'E 충격파: 1.25초 공중에 뜸');
  assert(onPath.hp === 3000 - d1, 'E 충격파: 돌진에 맞은 적은 다시 피해를 받지 않는다');
  assert(!ornnPillars.includes(pillar), 'E: 부딪힌 기둥은 부서진다');
  // 지형이 없으면 650 전부, 충격파 없음
  const c2 = makeChamp('ornn', ORNN_CLIPS); setEnemies();
  c2._ornnCastE(new Vector3(0, 0, L(650)), false); advance(350);
  assert(near(worldDistanceToLol(c2._dashState.to.z - c2._dashState.from.z), 650, 1e-6), 'E: 지형이 없으면 650');
}
// R: 정령이 다가오며 피해·둔화·불안정, 재시전 박치기 → 방향을 바꾸고 공중에 뜸(불안정 터짐)
{
  const c = makeChamp('ornn', ORNN_CLIPS); c.stats.abilityPower = 100; c.champLevel = 6;
  const t = makeEnemy(0, L(600)); setEnemies(t);
  c._ornnCastR(new Vector3(0, 0, L(1500)), false);
  assert(c.currentActionKey === 'ornnR' && c.cooldowns.R === 0, 'R: 0.5초 시전, 재사용 대기시간은 아직');
  advance(500);
  const w = c._ornnFx.wave;
  assert(w && near(worldDistanceToLol(w.pos.z), 2500, 1e-6) && w.dir.z < 0, 'R: 마우스가 1500이어도 겨눈 방향 최대 사거리 2500에 정령, 오른 쪽으로(129차)');
  assert(ornnRRecastable(c), 'R: 정령이 있는 동안 재시전 가능');
  let dmg = 0;
  for (let i = 0; i < 400 && !getStatus(t, 'ornnBrittle'); i++) dmg += taken(t, () => c._ornnTickR(0.01));
  assert(near(dmg, 125 + 20), `R: 1랭크 125 + 주문력 20% = 145 (실제 ${dmg})`);
  assert(near(getStatus(t, 'ornnR_slow').value, 0.4) && !!getStatus(t, 'ornnBrittle'), 'R: 40% 둔화 + 불안정');
  assert(w.speed > CHAMPION_DATA.ornn.R.speedStart, 'R: 점점 빨라진다');
  // 박치기: 오른이 정령 쪽(+z)으로 달려 닿는다
  c._ornnCastR(new Vector3(0, 0, L(400)), false);
  const ds = c._dashState;
  assert(!!ds && c.currentActionKey === 'ornnR2', 'R 재시전: 박치기 돌진');
  ds.onTick(c.root.position.clone(), new Vector3(w.pos.x, 0, w.pos.z));
  assert(w.phase === 2 && w.dir.z > 0 && c.cooldowns.R > 0, 'R 재시전: 정령이 오른의 방향으로, 재사용 대기시간 시작');
  t.root.position.set(0, 0, w.pos.z + L(300)); t.mesh = { position: t.root.position };
  let d2 = 0;
  for (let i = 0; i < 100 && !getStatus(t, 'ornnR_knockup'); i++) d2 += taken(t, () => c._ornnTickR(0.01));
  const ku = getStatus(t, 'ornnR_knockup');
  assert(ku && near(ku.duration, 1.3), `R 박치기: 처음 닿은 챔피언 1초 × 불안정 1.3 = 1.3초 (실제 ${ku && ku.duration})`);
  const lvl6Pct = 9 + (17 - 9) * 5 / 17;
  assert(near(d2, 145 + 3000 * lvl6Pct / 100, 1e-6), `R 박치기: 같은 피해 + 불안정 터짐(6레벨 ${lvl6Pct.toFixed(2)}%) (실제 ${d2.toFixed(1)})`);
  assert(!!getStatus(t, 'ornnBrittle'), 'R 박치기: 다시 불안정');
  for (let i = 0; i < 500 && c._ornnFx.wave; i++) c._ornnTickR(0.02);
  assert(!c._ornnFx.wave && !c._ornn.r, 'R: 정령이 길을 다 가면 정리');
}
// 127차: 원작 형식 이펙트 데이터 - ornn.js가 부르는 이름이 모두 데이터에 있고, 메시 모양이 모두 등록돼 있다
{
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/lolvfx/data/ornn_skin0.json'), 'utf8')).vfx;
  const systems = Object.values(data).filter((v) => v.__type === 'VfxSystemDefinitionData');
  assert(systems.length === 39, `오른 원작 정의 39개 (실제 ${systems.length})`);
  const names = new Set(systems.map((s) => s.particleName));
  const src = fs.readFileSync(path.join(ROOT, 'src/champions/ornn.js'), 'utf8');
  const used = [...new Set([...src.matchAll(/'(Ornn_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]))];
  const missing = used.filter((n) => !names.has(n));
  assert(used.length >= 25 && missing.length === 0, `ornn.js가 부르는 이펙트 ${used.length}개가 모두 데이터에 있다 (없음: ${missing.join(',')})`);
  const mctx = vm.createContext({});
  vm.runInContext(['src/vfx/lol_vfx_mesh_data.js', 'src/vfx/lol_vfx_meshes.js'].map(read).join('\n') + '\nthis.shape = lolVfxMeshShape;', mctx);
  const meshes = new Set();
  for (const s of systems) for (const e of (s.complexEmitterDefinitionData || [])) { const m = e.primitive && e.primitive.mMesh; const n = m && (m.mSimpleMeshName || m.mMeshName); if (n) meshes.add(n); }
  const noShape = [...meshes].filter((n) => !mctx.shape(n));
  assert(meshes.size >= 14 && noShape.length === 0, `메시 ${meshes.size}개 모두 모양이 있다 (없음: ${noShape.join(',')})`);
  assert(mctx.shape('ASSETS/x/Ornn_Base_R_ram1.skn').original === true, '숫양 정령은 원작 메시(OBJ)');
  const nm = fs.readFileSync(path.join(ROOT, 'src/net/net_session.js'), 'utf8');
  assert(nm.includes("['ornnLolFxNet', 'play']") && nm.includes("['ornnLolFxNet', 'stop']") && nm.includes('ornnLolFxNet: typeof ornnLolFxNet'), '온라인: 오른 이펙트 복제 등록');
  const quads = systems.flatMap((s) => (s.complexEmitterDefinitionData || []).filter((e) => (e.primitive || {}).__type === 'VfxPrimitiveArbitraryQuad'));
  assert(Math.abs(quads.find((e) => e.emitterName === 'ice_cracks').birthScale0.constantValue[1] - 164.5) < 1e-6, '바닥 판 보정: 기둥 용암 고리 235 → 117.5(반) → × 1.4(129차 영상 비교) = 164.5');
  // 129차: 숫양 정령은 뼈대 없이 묶인 자세로 그리므로 원작 등장 애니메이션용 회전(-90°)·아래 300을 빼고 땅 위에 세운다
  const ram = systems.flatMap((s) => s.complexEmitterDefinitionData || []).filter((e) => e.emitterName === 'Temp_Mesh' && /R_ram1/.test(((e.primitive || {}).mMesh || {}).mMeshName || ''));
  assert(ram.length === 2 && ram.every((e) => e.SpawnShape.emitOffset[1] === 0 && e.birthRotation0.constantValue[0] === 0), '숫양 정령: 땅 위에 똑바로(129차)');
}
// 128차: 콤보 - E 도중 R 재시전은 E를 끊지 않고 기억된다, 돌진 중에 솟은 기둥에도 부딪힌다
{
  const c = makeChamp('ornn', ORNN_CLIPS);
  c._ornn.r = { lvl: 1, cdSec: 140, recastable: true, windowUntil: now + 3000, windowTotal: 3 };
  c.currentActionKey = 'ornnE'; c.currentPhase = 'STARTUP';
  c.castAbility('R', new Vector3(0, 0, L(300)));
  assert(c.currentActionKey === 'ornnE' && c.pendingCast && c.pendingCast.slot === 'R' && c._ornn.r.recastable, '콤보: E 준비 중 R 재시전 → E는 그대로, R은 선입력');
  for (const p of [...ornnPillars]) ornnPillars.splice(ornnPillars.indexOf(p), 1);
  const c2 = makeChamp('ornn', ORNN_CLIPS); const t = makeEnemy(L(60), L(560)); setEnemies(t);
  c2._ornnCastE(new Vector3(0, 0, L(650)), false); advance(350);
  const ds = c2._dashState;
  assert(ds && near(worldDistanceToLol(ds.to.z), 650, 1e-6), '콤보: 기둥이 없을 때 E는 650 전부');
  ornnSpawnPillar(c2, new Vector3(0, 0, L(550)), 4, 100); // 돌진 중에 기둥이 솟는다(Q 직후 E)
  const mid = new Vector3(0, 0, L(420));
  ds.onTick(ds.from.clone(), mid);
  assert(ds.elapsed >= ds.duration && near(ds.to.z, mid.z), '콤보: 돌진 중 앞에 솟은 기둥에서 멈춘다');
  c2.root.position.copy(mid); c2._dashState = null; ds.onArrive();
  assert(!!getStatus(t, 'ornnE_knockup') && ornnPillars.length === 0, '콤보: 그 기둥에 충격파(공중에 뜸) + 기둥 파괴');
}
