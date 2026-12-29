// 283차 회귀 테스트: 안개 속 공격자 드러내기(PC 위키 Sight 300·2초), 귀환 시전 0.5초 + 8초(남작 버프면 4초), 협곡 안개 밝기 상수.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); }
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
// 1) 공격자 드러내기 - VisionSystem.revealAttacker만 떼어 시험한다
{
  let now = 1000;
  const V = rd('src/core/vision_system.js');
  const cls = V.match(/class VisionSystem \{[\s\S]*?\n\}\n/)[0];
  const ctx = { Math, Map, Set, performance: { now: () => now }, document: { createElement: () => ({ getContext: () => null }) },
    THREE: {}, PLAYER_TEAM: 'BLUE', ENEMY_TEAM: 'RED' };
  vm.createContext(ctx);
  vm.runInContext(V.match(/const VISION_CONFIG = \{[\s\S]*?\n\};\n/)[0].replace('enabled: true,\n    textureSize', 'enabled: false,\n    textureSize')
    + V.match(/const VISION_ATTACK_REVEAL = [^\n]*\n/)[0] + "const VISION_TEAM_BLUE = 'BLUE', VISION_TEAM_RED = 'RED';\n" + cls + '\nthis.api = { VisionSystem };', ctx);
  const vs = new ctx.api.VisionSystem({ add() {} });
  const pos = { x: 0, y: 0, z: 0 };
  const red = { team: 'RED', root: { isObject3D: true, position: pos } }, blue = { team: 'BLUE', root: { isObject3D: true, position: { x: 1, y: 0, z: 0 } } };
  assert(vs.revealAttacker(red, blue, { isBasicAttack: true }) === true && vs.temporarySources.length === 1, '안개 속 공격자: 상대 팀 임시 시야가 생긴다');
  const s = vs.temporarySources[0];
  assert(s.team === 'BLUE' && s.lolRadius === 300 && s.expiresAt === now + 2000 && s.position === pos, '공격자 둘레 300, 2초, 공격자를 따라다닌다');
  now += 1500; vs.revealAttacker(red, blue, { isBasicAttack: true });
  assert(vs.temporarySources.length === 1 && s.expiresAt === now + 2000, '다시 때리면 2초가 새로 시작된다(새 시야를 더 만들지 않는다)');
  assert(vs.revealAttacker(red, blue, { rawDamage: 10 }) === false, '기본 공격·대상 지정이 아닌 피해는 드러내지 않는다');
  assert(vs.revealAttacker({ team: 'RED', isStructure: true, mesh: { position: pos } }, blue, { isBasicAttack: true }) === false, '구조물은 드러내지 않는다(항상 보인다)');
  assert(vs.revealAttacker({ team: 'NEUTRAL', root: { isObject3D: true, position: pos } }, blue, { isBasicAttack: true }) === false, '중립 몬스터는 드러내지 않는다');
  const G = rd('src/core/00_global_constants.js'), E = rd('src/core/exp_level_system.js');
  assert(/function applyDamage\(target, result\) \{\n  if \(!target\) return 0;\n  if \(typeof visionSystem[^\n]*revealAttacker/.test(G) && /revealAttacker\(result\.source, minion, result\)/.test(E), '피해 진입점(챔피언·미니언)에서 부른다');
}
// 2) 귀환 시간
{
  const G = rd('src/core/00_global_constants.js');
  const src = G.match(/const RECALL_CAST_TIME = [^\n]*\n/)[0] + G.match(/const RECALL_EMPOWERED_DURATION = [^\n]*\n/)[0]
    + G.match(/function recallTotalSec\(c\) \{[\s\S]*?\n\}\n/)[0] + G.match(/const RECALL_DURATION = [^\n]*\n/)[0] + 'this.api = { recallTotalSec };';
  const ctx = { riftNow: () => 100 }; vm.createContext(ctx); vm.runInContext(src, ctx);
  assert(ctx.api.recallTotalSec({}) === 8.5, '귀환: 시전 0.5초 + 8초');
  assert(ctx.api.recallTotalSec({ _rift: { baron: { until: 200 } } }) === 4.5, '남작 버프: 시전 0.5초 + 강화된 귀환 4초');
  assert(ctx.api.recallTotalSec({ _rift: { baron: { until: 50 } } }) === 8.5, '끝난 남작 버프는 보통 귀환');
  assert(/recallTotalSec\(this\)/.test(rd('src/core/controller_lifecycle.js')), 'startRecall이 귀환 시간을 쓴다');
}
// 3) 협곡 안개 밝기: 원작 스크린숏에서 잰 22%, 안개 속 모델도 같은 식
{
  const S = rd('src/world/summoners_rift.js');
  assert(/const SR_FOW_SHADE = \{ visibleKeep: 0\.22, overlayMeanAlpha: 0\.344 \}/.test(S), '안개 속 밝기 22%(덮개 투명도 평균 0.344 기준)');
  assert(/function srFowPatchMaterial\(mat, fogU\)/.test(S) && /srFowTick\(dt\)/.test(S) && /userData\.srGeoTerrain = true/.test(S), '안개 속 구조물·소품 재질도 어둡게(지형은 건너뜀)');
}
