// 105차: 여러 챔피언(온라인 1:1 방장 모드 · 전용 서버) - "상대가 죽으면" 아이템 효과가
// 전역 controller(방장 / 파랑 1번) 한 명에게만 걸리던 문제의 회귀 테스트.
// 하네스는 crit_items_test.js와 같다.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const vm = require('vm');

let now = 1000000;
function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else console.log('ok:', msg);
}

const appliedStatuses = [];
const dealtDamages = [];
const stubs = {
  performance: { now: () => now },
  console,
  isPositionInBaseZone: () => true,
  updateGoldDisplay: () => {},
  updateItemUI: () => {},
  updateBars: () => {},
  getTurretGameTimeSec: () => 0,
  PLAYER_TEAM: 'BLUE',
  DAMAGE_TYPE: { PHYSICAL: 'PHYSICAL', MAGICAL: 'MAGICAL', TRUE: 'TRUE' },
  STATE: { DEAD: 'DEAD', IDLE: 'IDLE', MOVE: 'MOVE', ATTACK: 'ATTACK' },
  controller: null,
  applyStatus: (target, effect) => {
    appliedStatuses.push({ target, effect });
    target.statusEffects = target.statusEffects || [];
    const idx = target.statusEffects.findIndex((e) => e.id === effect.id);
    const rec = { ...effect, expiresAt: now + effect.duration * 1000 };
    if (idx >= 0) target.statusEffects[idx] = rec; else target.statusEffects.push(rec);
    return rec;
  },
  findEnemiesInRadius: () => [],
  applyDamage: (target, result) => {
    dealtDamages.push({ target, result });
    const dmg = result.rawDamage * (result.isCritical ? result.critMultiplier : 1);
    target.hp = Math.max(0, (target.hp || 0) - dmg);
    return dmg;
  },
  calculateDamage: ({ rawDamage, isCritical, critMultiplier }) => Math.max(0, rawDamage) * (isCritical ? Math.max(1, critMultiplier) : 1),
  computeChampionStats: () => ({ maxMp: 500, attackDamage: 60 }),
  // 거리 계산 - 테스트에서는 position.x를 그대로 "LoL 단위"로 다루도록
  // worldDistanceToLol을 1:1(항등) 스텁으로 둔다(실수 변환 계수 테스트는
  // 이미 다른 라운드에서 검증됨 - 이번엔 "거리 비례 계산식"만 검증).
  getWorldPosition: (e) => (e && e.root && e.root.position) || (e && e.mesh && e.mesh.position) || (e && e.position) || e,
  getHorizontalDistance: (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0)),
  worldDistanceToLol: (d) => d,
  THREE: { Vector3: class { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} } },
  scene: { add(){}, remove(){} },
  visionSystem: { grantVision(){} },
};

const context = vm.createContext(stubs);
const itemDataSrc = fs.readFileSync(path.join(ROOT, 'src/champions/item_data.js'), 'utf8');
const itemSystemSrc = fs.readFileSync(path.join(ROOT, 'src/core/shield_system.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'src/core/item_system.js'), 'utf8'); // 보호막 인스턴스 모델 포함
vm.runInContext(itemDataSrc + '\n' + itemSystemSrc + `
this.ITEM_DATA = ITEM_DATA;
this.ITEM_ORDER = ITEM_ORDER;
this.ITEM_CATEGORIES = ITEM_CATEGORIES;
this.buyItem = buyItem;
this.buildOrBuyItem = buildOrBuyItem;
this.hasComponents = hasComponents;
this.combineCost = combineCost;
this.recomputeItemStats = recomputeItemStats;
this.itemSystemTick = itemSystemTick;
this.itemOnBasicAttackHit = itemOnBasicAttackHit;
this.itemOnDamageDealt = itemOnDamageDealt;
this.itemOnChampionTakedown = itemOnChampionTakedown;
this.itemOnChampionDeath = itemOnChampionDeath;
this._itemTargetKey = _itemTargetKey;
`, context);
const {
  ITEM_DATA, ITEM_ORDER, ITEM_CATEGORIES, buyItem, buildOrBuyItem, combineCost, recomputeItemStats,
  itemSystemTick, itemOnBasicAttackHit, itemOnDamageDealt, itemOnChampionTakedown, itemOnChampionDeath, _itemTargetKey,
} = context;

function makeFakeCtrl(overrides = {}) {
  return Object.assign({
    root: { position: { x: 0, y: 0, z: 0 } },
    items: [], gold: 1000000, boots: null, team: 'BLUE', state: 'IDLE',
    itemBonusAD: 0, itemBonusAP: 0, itemBonusMaxHp: 0, itemBonusMana: 0,
    itemBonusArmor: 0, itemBonusMr: 0, itemBonusAttackSpeedPercent: 0,
    itemAllDamageVampPercent: 0, itemMinionBonusDamage: 0, itemOnHitHeal: 0,
    itemBonusCritChance: 0, itemBonusAbilityHaste: 0, itemBonusHpRegenPercent: 0, itemBonusMpRegenPercent: 0,
    itemBonusMoveSpeedLol: 0, itemBonusMoveSpeedPercent: 0, itemBonusMagicPenFlat: 0, itemBonusArmorPenFlat: 0,
    itemSlowResistPercent: 0, itemTenacityPercent: 0,
    itemGrievousOnHitPercent: 0, itemGrievousOnHitDurationSec: 0, itemPhysicalVampPercent: 0,
    itemManaOnDamagePercent: 0, itemBonusArmorPenMultiplier: 1,
    itemSpellDamageAmpPercent: 0, itemDynamicBonusAD: 0, _itemShieldExpiresAt: 0, shield: 0,
    _itemGloryStacks: 0, _itemSlaughterStacks: 0, _itemCullGold: 0, _itemTearState: null, _itemActiveHeals: [],
    _itemBootsExtraMoveSpeedLol: 0, _itemActiveElixir: null, bonusAD: 0, bonusMaxHp: 0,
    _itemSheenArmed: false, _itemSheenReadyAt: 0, _itemActiveCooldownUntil: {},
    _itemTempAttackRangeBonusLol: 0, _itemTempAttackRangeExpiresAt: 0,
    trinket: { id: 'stealthWard', charges: 2 }, _placedWards: [], statusEffects: [],
    hp: 2000, maxHp: 2000, mp: 500, maxMp: 500, champLevel: 11,
    championId: 'testchamp',
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
    stats: { attackDamage: 100, abilityPower: 0, armor: 30, magicResist: 30, attackRange: 125, critChance: 0, moveSpeed: 340, baseMoveSpeed: 340, percentMoveSpeedBonus: 0, flatMoveSpeedBonus: 0 },
    _die() { this.state = 'DEAD'; this.hp = 0; },
    recomputeStats() {
      this.maxHp = 2000 + (this.bonusMaxHp || 0) + (this.itemBonusMaxHp || 0);
      this.maxMp = 500 + (this.itemBonusMana || 0);
      this.stats.attackDamage = 100 + (this.bonusAD || 0) + (this.itemBonusAD || 0) + (this.itemDynamicBonusAD || 0);
      this.stats.abilityPower = (this.itemBonusAP || 0);
      this.stats.armor = 30 + (this.itemBonusArmor || 0);
      this.stats.magicResist = 30 + (this.itemBonusMr || 0);
      this.stats.critChance = (this.itemBonusCritChance || 0);
    },
  }, overrides);
}
function makeTarget(overrides = {}) {
  return Object.assign({ isChampion: true, hp: 1000, maxHp: 1000, armor: 0, magicResist: 0, statusEffects: [], root: { position: { x: 0, y: 0, z: 0 } } }, overrides);
}


// 방장 A(전역 controller)와 상대 B. B가 오만·끝없는 갈망·마법광학 C44를 들고 A를 때린 뒤 A가 3초 안에 죽는다.
function setup() {
  const A = makeFakeCtrl({ championId: 'garen', team: 'BLUE' });
  const B = makeFakeCtrl({ championId: 'darius', team: 'RED' });
  Object.assign(A, { isChampion: true });
  Object.assign(B, { isChampion: true });
  context.controller = A;
  context.listChampionUnits = () => [A, B];
  return { A, B };
}

{
  const { A, B } = setup();
  buyItem(B, 'hubris'); buyItem(B, 'eternalThirst'); buyItem(B, 'magicOpticsC44');
  itemOnDamageDealt(B, A, 50, 'PHYSICAL');
  const adBefore = B.itemTempADBonus || 0;
  itemOnChampionDeath(A);
  assert((B._itemHubrisKillCount || 0) === 1, '상대(B)의 오만: 방장(A)을 잡으면 명성 1회');
  assert((B.itemTempADBonus || 0) > adBefore, '상대(B)의 오만: 공격력이 오른다');
  assert((B._itemFeastOmnivampUntil || 0) > now, '상대(B)의 끝없는 갈망: 포식(전능 흡혈) 발동');
  assert(B._itemTempAttackRangeBonusLol === 100, '상대(B)의 마법광학 C44: 비전 조준(사거리 +100) 발동');
}

{
  const { A, B } = setup();
  B._itemDeathsDanceDot = [{ sourceKey: _itemTargetKey(A), remaining: 100, perSec: 50 }];
  B._itemActiveHeals = [];
  B.itemBonusAD = 50;
  itemOnChampionDeath(A);
  assert(B._itemDeathsDanceDot.length === 0, '상대(B)의 죽음의 무도: 방장(A)이 죽으면 남은 지연 피해가 사라진다');
}

{
  // 방장(A) 쪽은 예전처럼 그대로 동작한다.
  const { A, B } = setup();
  buyItem(A, 'hubris');
  itemOnDamageDealt(A, B, 50, 'PHYSICAL');
  itemOnChampionDeath(B);
  assert((A._itemHubrisKillCount || 0) === 1, '방장(A)의 오만: 상대(B)를 잡으면 명성 1회(기존 동작 유지)');
  // 죽은 챔피언 자신은 반응하지 않는다.
  assert((B._itemHubrisKillCount || 0) === 0, '죽은 챔피언(B)에게는 처치 효과가 없다');
}

{
  // listChampionUnits가 없는 연습 모드(구 테스트 환경)도 예전처럼 전역 controller만 본다.
  const A = makeFakeCtrl({ isChampion: true });
  context.controller = A;
  context.listChampionUnits = undefined;
  buyItem(A, 'hubris');
  const v = makeTarget({ id: 'v' });
  itemOnDamageDealt(A, v, 50, 'PHYSICAL');
  itemOnChampionDeath(v);
  assert((A._itemHubrisKillCount || 0) === 1, 'listChampionUnits 없음: 전역 controller 기준으로 동작');
}
