// 281차 회귀 테스트: 소환사의 협곡에는 칼바람 규칙(3레벨 시작·챔피언 보정·칼바람 오라·칼바람 부활 시간)이 걸리지 않는다. 귀환은 8초.
// 실제 src/core/00_global_constants.js 앞부분(맵 판정·부활 시간)을 맵마다 따로 불러 본다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); }
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const G = fs.readFileSync(path.join(ROOT, 'src/core/00_global_constants.js'), 'utf8');
const pick = (re) => { const m = G.match(re); if (!m) throw new Error('missing ' + re); return m[0]; };
const src = [
  pick(/const GAME_MAP_ID = [^\n]*\n/), pick(/function isHowlingAbyssMatch\(\) \{[\s\S]*?\n\}\n/),
  pick(/const RECALL_DURATION = [^\n]*\n/), pick(/const RESPAWN_WAIT = [^\n]*\n/), pick(/const ARAM_DEATH_TIMER_BY_LEVEL = [^\n]*\n/),
  pick(/const SR_DEATH_BRW_BY_LEVEL = [^\n]*\n/), pick(/function srDeathTimeIncreaseFactor\(gameSec\) \{[\s\S]*?\n\}\n/), pick(/function getDeathTimerSec\(level, gameSec\) \{[\s\S]*?\n\}\n/),
  fs.readFileSync(path.join(ROOT, 'src/champions/champion_data.js'), 'utf8').match(/function isAramRulesActive\(\) [^\n]*\n/)[0],
  fs.readFileSync(path.join(ROOT, 'src/world/turret_system.js'), 'utf8').match(/function mapHasFountainHeal\(\) \{[\s\S]*?\n\}\n/)[0],
  'this.api = { isHowlingAbyssMatch, isAramRulesActive, mapHasFountainHeal, getDeathTimerSec, srDeathTimeIncreaseFactor, RECALL_DURATION };',
].join('\n');
function load(map, structures) {
  const ctx = { Math, location: { search: map === 'sr' ? '?map=sr' : '' }, URLSearchParams, howlingAbyssStructuresSpawned: structures };
  vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.api;
}
const ha = load('ha', true), sr = load('sr', true), practice = load('ha', false);
assert(ha.isHowlingAbyssMatch() && ha.isAramRulesActive() && !ha.mapHasFountainHeal(), '칼바람: 칼바람 규칙, 우물 회복 없음');
assert(!sr.isHowlingAbyssMatch() && !sr.isAramRulesActive() && sr.mapHasFountainHeal(), '협곡: 칼바람 규칙 없음, 우물 회복');
assert(!practice.isHowlingAbyssMatch() && practice.mapHasFountainHeal(), '연습 공간: 칼바람 규칙 없음, 우물 회복');
// 부활 시간(PC 위키 Death)
assert(sr.getDeathTimerSec(1, 0) === 10 && sr.getDeathTimerSec(6, 600) === 16 && sr.getDeathTimerSec(18, 0) === 52.5, '협곡 부활: 기본 대기 레벨별(1레벨 10, 6레벨 16, 18레벨 52.5)');
assert(near(sr.srDeathTimeIncreaseFactor(15 * 60 + 1), 0.00425) && near(sr.srDeathTimeIncreaseFactor(30 * 60), 0.1275) && near(sr.srDeathTimeIncreaseFactor(45 * 60), 0.2175), '협곡 부활: 15분부터 30초마다 늘어남(30분 12.75%, 45분 21.75%)');
assert(near(sr.getDeathTimerSec(18, 60 * 60), 78.75), '협곡 부활: 최대 50%(18레벨 78.75초)');
assert(ha.getDeathTimerSec(3, 1800) === 11 && ha.getDeathTimerSec(18, 0) === 40, '칼바람 부활: 예전 표 그대로(시간 증가 없음)');
assert(sr.RECALL_DURATION === 8, '귀환 8초(PC 위키 Recall)');
// 3레벨 시작 세 곳이 모두 칼바람 판정을 쓴다
const lv = [['src/core/00_global_constants.js', /isHowlingAbyssMatch\(\) && ctrl\.champLevel < 3/], ['src/loader/champion_glb_loader.js', /isHowlingAbyssMatch\(\) && controller\.champLevel < 3/], ['src/world/enemy_bot.js', /opts\.level \|\| \(isHowlingAbyssMatch\(\) \? 3/]];
assert(lv.every(([f, re]) => re.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))), '3레벨 시작: 플레이어·첫 로드·봇 모두 칼바람만');
