// 153차: 게임 타이머를 시뮬레이션 단계 안에서 실행하는지(src/core/00_game_clock.js).
// 가짜 실제 시계·가짜 브라우저 타이머 위에 실제 게임 시계 파일을 올려, 메인 루프처럼 프레임마다 gameClockFrame → 단계 n번
// (gameClockStepBegin/End)을 돌린다.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };

let realNow = 1e6, timers = [], seq = 0;
const ctx = {
  console: { log() {}, warn() {}, error() {} }, Math, Map, Set, JSON,
  performance: { now: () => realNow },
  setTimeout: (fn, ms) => { const id = ++seq; timers.push({ id, fn, at: realNow + Math.max(0, ms || 0) }); return id; },
  clearTimeout: (id) => { timers = timers.filter((t) => t.id !== id); },
  setInterval: () => 0, clearInterval: () => {},
};
// 실제 시간을 ms만큼 흘리며 그 사이 브라우저 타이머를 실행한다(프레임 사이에 해당).
const advance = (ms) => {
  const end = realNow + ms;
  for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > end) break; timers.shift(); realNow = Math.max(realNow, t.at); t.fn(); }
  realNow = end;
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/core/00_game_clock.js'), 'utf8') + `
  this.api = { now: () => performance.now(), setTimeout, clearTimeout, gameClockFrame, gameClockStepBegin, gameClockStepEnd, gameClockSetPaused, withCombatActor };`, ctx);
const A = ctx.api;
// 메인 루프 한 프레임: 실제 시간 frameMs 흐름 → 게임 시계 보정 → 단계 steps번(각 단계 안에서 onStep(i, now) 호출).
const frame = (frameMs, steps = 1, onStep) => {
  advance(frameMs);
  A.gameClockFrame(150);
  const dt = Math.min(frameMs, 150) / 1000;
  for (let i = 0; i < steps; i++) { A.gameClockStepBegin(dt / steps); if (onStep) onStep(i, A.now()); A.gameClockStepEnd(); }
};

// 1) 시뮬레이션이 돌고 있으면 시각이 된 타이머는 브라우저 타이머가 아니라 다음 단계 시작에서 실행된다.
for (let i = 0; i < 5; i++) frame(16, 1);
{
  const log = [];
  const t0 = A.now();
  A.setTimeout(() => log.push(['timer', A.now()]), 20);
  advance(25); // 프레임 사이에 시각이 지나도
  ok(log.length === 0, '단계 밖(프레임 사이)에서는 실행하지 않는다');
  A.gameClockFrame(150); A.gameClockStepBegin(0.025); log.push(['stepStart', A.now()]); A.gameClockStepEnd();
  ok(log.length === 2 && log[0][0] === 'timer', '다음 단계 시작에서 단계 처리보다 먼저 실행: ' + JSON.stringify(log));
  ok(log[0][1] >= t0 + 20, '타이머 안의 시각은 예약 시각 이후');
}

// 2) 느린 프레임(150ms를 50ms 단계 3번으로): 20ms·70ms 타이머는 첫째·둘째 단계에서, 단계 시각은 50ms씩 늘어난다.
frame(16, 1);
{
  const base = A.now(), fired = [], stepTimes = [];
  A.setTimeout(() => fired.push(['a', A.now()]), 20);
  A.setTimeout(() => fired.push(['b', A.now()]), 70);
  A.setTimeout(() => fired.push(['c', A.now()]), 400);
  frame(150, 3, (i, t) => stepTimes.push(t));
  ok(stepTimes.length === 3 && Math.abs(stepTimes[1] - stepTimes[0] - 50) < 1e-6 && Math.abs(stepTimes[2] - stepTimes[1] - 50) < 1e-6, '단계 시각이 50ms씩: ' + stepTimes.map((t) => t - base));
  ok(fired.length === 2 && fired[0][0] === 'a' && fired[1][0] === 'b', '20ms·70ms 타이머만 실행: ' + JSON.stringify(fired.map((f) => f[0])));
  ok(fired[0][1] === stepTimes[0] && fired[1][1] === stepTimes[1], '20ms는 첫째 단계, 70ms는 둘째 단계 시각에 실행');
  ok(A.now() >= stepTimes[2], '단계 밖 시각은 마지막 단계 시각보다 뒤로 가지 않는다');
}

// 3) 같은 시각이면 예약한 순서대로. 실행 대기 중에 지우면 실행하지 않는다.
frame(500, 1); // 위 400ms 타이머 정리
{
  const order = [];
  A.setTimeout(() => order.push(1), 30); const id2 = A.setTimeout(() => order.push(2), 30); A.setTimeout(() => order.push(3), 30);
  advance(40);
  A.clearTimeout(id2);
  A.gameClockFrame(150); A.gameClockStepBegin(0.04); A.gameClockStepEnd();
  ok(JSON.stringify(order) === '[1,3]', '예약 순서대로, 지운 타이머는 빠짐: ' + JSON.stringify(order));
}

// 4) 예약한 행위자(봇)를 되살려 실행한다.
{
  const bot = { name: 'bot' }; let seen = 'none';
  vm.runInContext('this.__probeActorFn = () => __combatActor;', ctx);
  A.withCombatActor(bot, () => A.setTimeout(() => { seen = ctx.__probeActorFn(); }, 10));
  frame(16, 1);
  ok(seen === bot, '타이머 실행 때 예약한 행위자');
}

// 5) 일시정지 중에는 대기 타이머가 실행되지 않고, 풀린 뒤 단계에서 실행된다.
{
  let n = 0;
  A.setTimeout(() => { n++; }, 10);
  advance(15); // 시각이 되어 실행 대기
  A.gameClockSetPaused(true);
  for (let i = 0; i < 20; i++) { advance(100); A.gameClockFrame(150); } // 일시정지 중에도 메인 루프는 프레임마다 시계를 본다(감시 타이머가 돌아도 실행 안 함)
  ok(n === 0, '일시정지 중 실행 안 함');
  A.gameClockSetPaused(false);
  frame(16, 1);
  ok(n === 1, '풀린 뒤 단계에서 실행');
}

// 6) 시뮬레이션이 멈추면(로비·참가자 화면) 예전처럼 브라우저 타이머에서 바로 실행한다.
{
  let n = 0;
  advance(1000); // 단계가 오래 안 돌았다
  A.setTimeout(() => { n++; }, 10);
  advance(20);
  ok(n === 1, '단계가 돌지 않으면 바로 실행');
  // 시각이 된 뒤 단계가 끊긴 경우: 감시 타이머가 대신 실행한다.
  frame(16, 1);
  let m = 0;
  A.setTimeout(() => { m++; }, 5);
  advance(10); // 대기열에 들어감
  ok(m === 0, '단계가 돌고 있으면 대기');
  advance(1000);
  ok(m === 1, '이후 단계가 끊기면 감시 타이머가 실행');
}

// 7) 탭을 오래 가렸다 돌아와도 게임이 멈추지 않는다(가려진 동안 본 시각에 묶이지 않음).
{
  frame(16, 1);
  advance(10000); A.now(); // 가려진 동안 무언가가 시각을 읽음
  const times = [];
  frame(16, 1, (i, t) => times.push(t)); frame(16, 1, (i, t) => times.push(t)); frame(16, 1, (i, t) => times.push(t));
  ok(times[2] - times[1] > 10 && times[1] - times[0] > 10, '돌아온 뒤 단계 시각이 계속 흐른다: ' + times.map((t) => Math.round(t - times[0])));
}

console.log(`game_clock_step_timers_test: ${pass} 통과, ${fail} 실패`);
if (fail) process.exit(1);
