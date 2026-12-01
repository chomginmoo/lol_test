// 112차 회귀 테스트: 26.23 수치(이즈리얼 W·R, 마스터 이 Q, 럭스 W)와 112차 위키 대조 수정(세트·노틸러스·벡스·바루스·람머스·아트록스 W 사다리꼴).
// 하네스는 combat_round3_test.js와 같다(실제 소스를 VM에 로드).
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
  'src/champions/ezreal.js', 'src/champions/lux.js', 'src/champions/sett.js', 'src/champions/vex.js', 'src/champions/aatrox.js',
  'src/core/summoner_spells.js',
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
this.aatroxWZoneContains = aatroxWZoneContains;
this.SUMMONER_SPELL_DATA = SUMMONER_SPELL_DATA;
this.summonerIgniteTotal = summonerIgniteTotal;
this._summonerLevelValue = _summonerLevelValue;

`, context);
const { CharacterController, CHAMPION_DATA, STATE, applyStatus, applyDamage, getStatus, getSlowPercent,
  getAttackSpeedBuffPercent, getTenacity, computeChampionStats, lolRangeToWorld, setController, worldDistanceToLol, calculateDamage, isStunned, isRooted, tickStatusEffects, getMoveSpeedBuffPercent, getFinalAttackSpeed, getWindupDuration, getDamageReductionPercent, applyMoveSpeedSoftCap, resistDamageMultiplier, prdConstant, isGhosted, aatroxWZoneContains, SUMMONER_SPELL_DATA, summonerIgniteTotal, _summonerLevelValue } = context;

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
const magicTaken = (t, fn) => { const b = t.hp; fn(); return b - t.hp; };
// --- 이즈리얼 W 폭발: 80~300 + 추가 AD 115% + AP 100% (V26.23) ---
{
  const c = makeChamp('ezreal'); c.itemBonusAD = 100; c.stats.abilityPower = 100; c.skillLevels.W = 3;
  const t = makeEnemy(0, 1);
  c._ezreal.markTarget = t; c._ezreal.markExpiresAt = now + 4000; c._ezreal.markWLevel = 3;
  const dmg = magicTaken(t, () => c._ezrealDetonateMark(t, 'attack', 0));
  assert(near(dmg, 190 + 1.15 * 100 + 1.0 * 100), `이즈리얼 W 폭발: 3랭크 190 + 추가 AD 115% + AP 100% = 405 (실제 ${dmg})`);
  assert(CHAMPION_DATA.ezreal.W.bonusAdRatio === 1.15 && CHAMPION_DATA.ezreal.W.apRatio === 1.0, '이즈리얼 W 데이터: 115% / 100%');
}
// --- 이즈리얼 R: 350/600/850 + 추가 AD 110% + AP 120%, 미니언 150/225/300 + 100% + 110% ---
{
  for (const lvl of [1, 2, 3]) {
    const c = makeChamp('ezreal'); c.itemBonusAD = 100; c.stats.abilityPower = 100; c.skillLevels.R = lvl;
    const champ = makeEnemy(2, 0), minion = makeEnemy(4, 0, { isChampion: false, isMinion: true });
    stubs.placedDummies.length = 0; stubs.placedDummies.push(champ, minion);
    c._ezreal.rTravel = { dir: new Vector3(1, 0, 0), pos: new Vector3(0, 0, 0), maxDist: 10, halfWidth: 1, speed: 100, traveled: 0, hitSet: new Set(), hitCount: 0, vfxAccum: 0 };
    const b1 = champ.hp, b2 = minion.hp; c._ezrealTickRTravel(1);
    const base = [350, 600, 850][lvl - 1], mbase = [150, 225, 300][lvl - 1];
    assert(near(b1 - champ.hp, base + 110 + 120), `이즈리얼 R ${lvl}랭크 챔피언: ${base} + 110 + 120 (실제 ${b1 - champ.hp})`);
    assert(near(b2 - minion.hp, mbase + 100 + 110), `이즈리얼 R ${lvl}랭크 미니언: ${mbase} + 100 + 110 (실제 ${b2 - minion.hp})`);
  }
  stubs.placedDummies.length = 0;
}
// --- 마스터 이 Q: 총 AD 60%, 한 대상 최대 105%, 치명타, 몬스터 추가 ---
{
  const c = makeChamp('masteryi'); c.stats.attackDamage = 200;
  const alpha = { q: CHAMPION_DATA.masteryi.Q, lvl: 3, alreadyHitCount: new Map(), maxHits: 4, currentTarget: makeEnemy(0, 1) };
  const first = c._masteryiCalcAlphaStrikeDamage(alpha, 0), rep = c._masteryiCalcAlphaStrikeDamage(alpha, 1);
  assert(near(first, 60 + 0.6 * 200), `마스터 이 Q: 3랭크 60 + 총 AD 60% = 180 (실제 ${first})`);
  assert(near(rep, first * 0.25), '마스터 이 Q: 같은 대상 반복 타격 25%');
  assert(near(first + 3 * rep, (60 + 0.6 * 200) * 1.75), '마스터 이 Q: 한 대상 최대 = 1타 ×1.75 (AD 계수 105%)');
  assert(near(CHAMPION_DATA.masteryi.Q.adRatio * (1 + 0.25 * 3), 1.05), '마스터 이 Q 데이터: 0.6 × 1.75 = 105%');
  assert(near(c._masteryiCalcAlphaStrikeCritDamage(alpha, 0), first * 1.75), '마스터 이 Q 치명타: 일반 치명타 배율(1.75)');
  alpha.currentTarget = makeEnemy(0, 1, { isMonster: true, isChampion: false });
  assert(near(c._masteryiCalcAlphaStrikeDamage(alpha, 0), first + 110), '마스터 이 Q: 몬스터 추가 110(3랭크)');
}
// --- 럭스 W: 보호막 40~100 + AP 40%, 갈 때·올 때 따로(최대 2배) ---
{
  const c = makeChamp('lux'); c.stats.abilityPower = 100;
  const ally = { isChampion: true, team: 'BLUE', hp: 500, maxHp: 1000, shield: 0, statusEffects: [], mesh: { position: new Vector3(1, 0, 0) }, root: { position: new Vector3(1, 0, 0) } };
  const wand = { id: 7, lvl: 5, leg: 0 };
  c._luxShieldUnit(ally, wand);
  const one = ally.shield;
  assert(near(one, 100 + 0.4 * 100), `럭스 W 1회: 5랭크 100 + AP 40% = 140 (실제 ${one})`);
  wand.leg = 1; c._luxShieldUnit(ally, wand);
  assert(near(ally.shield, 2 * one), `럭스 W 왕복: 갈 때·올 때 보호막이 따로 쌓여 2배 (실제 ${ally.shield})`);
  assert(CHAMPION_DATA.lux.W.shieldApRatio === 0.4 && CHAMPION_DATA.lux.W.shieldByLevel.join() === '40,55,70,85,100', '럭스 W 데이터: 40~100 + AP 40%');
}
// --- 112차 위키 공식 대조 ---
{
  const c = makeChamp('sett'); c.champLevel = 18; const t = makeEnemy(0, 1); const b = t.hp;
  c._settOnBasicAttackHit(t, 'RIGHT');
  assert(near(b - t.hp, 90), '세트 오른손: 18레벨 90(위키 5 + (90-5)/17×(레벨-1))');
  const reg = CHAMPION_DATA.sett.passive.regenByLevelBreakpoints;
  assert(reg.breakpoints.join() === '1,6,11,16' && reg.values.join() === '0.15,0.5,1,2', '세트 재생: 1/6/11/16레벨 0.15/0.5/1/2');
  assert(CHAMPION_DATA.nautilus.passive.bonusDamageAtLevel18 === 116, '노틸러스 패시브 18레벨 116');
  const vp = CHAMPION_DATA.vex.passive;
  assert(vp.fearDurationByLevel.breakpoints.join() === '1,6,9,13' && vp.gloomNonChampionPercentByLevel.breakpoints.join() === '1,6,9,13,16', '벡스 공포·비챔피언 구간(위키)');
  assert(vp.gloomDamageAtLevel18 === 150, '벡스 우울 18레벨 150');
  const vq = CHAMPION_DATA.varus;
  assert(vq.passive.killAdPerBonusAsPercent === 0.14 && vq.passive.takedownAdPerBonusAsPercent === 0.42 && vq.Q.damageMaxByLevel[4] === 425 && vq.W.detonatePercentMaxHpByLevel[0] === 2.5, '바루스 V26.21(핫픽스 포함)');
  const rw = CHAMPION_DATA.rammus;
  assert(rw.W.bonusArmorByLevel.join() === '25,30,35,40,45' && rw.W.bonusMrByLevel.join() === '20,25,30,35,40' && rw.W.armorPercentByLevel[4] === 50 && rw.W.recastLockSec === 1 && rw.R.powerballKnockupSec === 0.75 && rw.Q.msPercentCapAt18 === 235, '람머스 V26.21·V26.01·위키 Template:Data');
}
// --- 아트록스 W 사다리꼴 영역 ---
{
  const w = CHAMPION_DATA.aatrox.W, L = lolRangeToWorld;
  const zone = { x: 0, z: 0, ux: 1, uz: 0 }; // 아트록스 → 대상 축이 +x
  const at = (a, b) => aatroxWZoneContains(w, zone, { x: L(a), z: L(b) });
  assert(at(0, 0) && at(300, 280) && !at(-300, 200) && at(-300, 120) && !at(330, 0) && !at(-330, 0), '아트록스 W: 사다리꼴(아트록스 쪽 좁은 변 265, 먼 쪽 600, 길이 635)');
  assert(at(280, 250) && !at(-200, 170), '아트록스 W: 먼 쪽 넓은 모서리는 안, 아트록스 쪽 좁은 변 옆은 밖(원형과 다름)');
}

// --- 113차: 소환사 주문(위키 Module:SpellData/data) ---
{
  const S = SUMMONER_SPELL_DATA, at = (lv) => ({ champLevel: lv });
  assert(near(summonerIgniteTotal(at(1)), 70) && near(summonerIgniteTotal(at(5)), 150) && near(summonerIgniteTotal(at(6)), 175) && near(summonerIgniteTotal(at(18)), 475), '점화: 70 → 5레벨 150(+20씩) → 6레벨 175 → 18레벨 475(+25씩)');
  assert(near(_summonerLevelValue(at(1), S.barrier.shieldMin, S.barrier.shieldMax), 100) && near(_summonerLevelValue(at(18), S.barrier.shieldMin, S.barrier.shieldMax), 460) && S.barrier.durationSec === 2.5, '방어막: 100~460, 2.5초');
  assert(S.exhaust.durationSec === 3 && S.exhaust.slowPercent === 0.4 && S.exhaust.damageReduction === 0.35 && S.exhaust.range === 650, '탈진: 3초, 둔화 40%, 피해 35% 감소, 사거리 650');
  assert(near(_summonerLevelValue(at(18), S.ghost.msMin, S.ghost.msMax), 0.48) && S.ghost.durationSec === 10, '유체화: 24~48%, 10초');
  assert(S.mark.baseDamage + S.mark.damagePerLevel * 1 === 15 && S.mark.baseDamage + S.mark.damagePerLevel * 18 === 100 && S.mark.range === 1600, '표식: 15~100 고정 피해, 사거리 1600');
}
