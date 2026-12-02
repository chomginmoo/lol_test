// QA(113차): 봇 AI - 목표 고르기와 원거리 거리 유지(카이팅).
//  1) 목표: 적 봇 앞에 가까운 건강한 플레이어 + 조금 먼 빈사 아군 봇(기절). 쉬움은 가까운 쪽, 어려움은 빈사 쪽을 노린다.
//  2) 카이팅: 원거리 봇(애쉬)을 근접 플레이어(가렌)가 계속 쫓는다. 어려움은 평타 사이에 물러나 거리를 벌리고(평균 거리↑), 그래도 평타를 맞힌다.
//     쉬움은 물러나지 않는다(비교).
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/qa_bot_ai113.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  await page.addInitScript(() => { try { localStorage.setItem('lolsim.options.v1', JSON.stringify({ autoAttack: false })); } catch (e) {} });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen', null, { timeout: 60000 }); await page.waitForTimeout(800);
  await page.evaluate(() => { const b = window.__e2e.brushSystem; if (b && b.brushes) b.brushes.length = 0; }); // 부쉬 안이면 정상적으로 안 보인다 - 시야 조건을 빼고 AI만 본다
  const r = {}, fails = [];
  const check = (name, ok) => { r[name] = !!ok; if (!ok) fails.push(name); };

  // 1) 목표 고르기
  const pick = async (difficulty) => page.evaluate(async (difficulty) => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.minions.length = 0;
    c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp; c.root.position.set(0, 0, 0); c.targetPos = null;
    E.applyStatus(c, { id: 'hold', type: 'STUN', duration: 4 });
    // 아군 봇(파란 팀, 빈사, 기절) - 적 봇에게는 두 번째 적 챔피언
    const ally = await E.spawnEnemyBot('ashe', { team: 'BLUE', position: new T.Vector3(L(330), 0, L(40)), difficulty: 'easy' }); // 플레이어(약 388)보다 조금 먼 약 422
    ally.hp = ally.maxHp * 0.2; ally.statusEffects = ally.statusEffects || []; E.applyStatus(ally, { id: 'hold', type: 'STUN', duration: 4 });
    const bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(L(80), 0, L(380)), difficulty });
    await E.realWait(1800);
    const focus = bot.brain && bot.brain.focus, ct = bot.currentTarget;
    const out = { allyDamaged: ally.hp < ally.maxHp * 0.2 - 1 || ally.hp <= 0, allyDead: ally.hp <= 0, hasAlly: !!ally, focusIsAlly: focus === ally, focusIsPlayer: focus === c, targetIsAlly: ct === ally, targetIsPlayer: ct === c,
      dPlayer: Math.round(E.worldDistanceToLol(Math.hypot(bot.root.position.x - c.root.position.x, bot.root.position.z - c.root.position.z))) };
    E.removeEnemyBot(bot); E.removeEnemyBot(ally);
    return out;
  }, difficulty);
  r.pickEasy = await pick('easy');
  r.pickHard = await pick('hard');
  check('target: hard bot goes for the low-health ally (focus or kills it) over the nearer healthy player; easy bot does not', r.pickHard.hasAlly && (r.pickHard.focusIsAlly || r.pickHard.targetIsAlly || r.pickHard.allyDead) && !r.pickEasy.allyDamaged);

  // 2) 카이팅
  const kite = async (difficulty) => page.evaluate(async (difficulty) => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c.statusEffects = []; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp; c.root.position.set(0, 0, 0); c.targetPos = null;
    const bot = await E.spawnEnemyBot('ashe', { position: new T.Vector3(0, 0, L(450)), difficulty });
    const bid = window.__e2eEntityId(bot), pid = window.__e2eEntityId(c);
    const seq0 = (window.gameSession.events(0).slice(-1)[0] || { seq: 0 }).seq;
    await E.realWait(800);
    let sum = 0, n = 0, kites = 0;
    E.applyStatus(c, { id: 'qa_slow', type: 'SLOW', duration: 9, value: 0.4 }); // 쫓는 쪽을 느리게 - 거리 유지가 되면 거리가 벌어진다(같은 속도면 차이가 작아 흔들렸다)
    for (let i = 0; i < 40; i++) { // 8초 동안 가렌이 계속 쫓는다(공격은 하지 않는다)
      c.hp = c.maxHp; c.moveTo(bot.root.position.clone());
      await E.realWait(200);
      sum += E.worldDistanceToLol(Math.hypot(bot.root.position.x - c.root.position.x, bot.root.position.z - c.root.position.z)); n++;
      if (bot.brain && bot.brain.lastOrder === 'kite') kites++;
    }
    const hits = window.gameSession.events(seq0).filter((e) => e.type === 'damage' && e.sourceId === bid && e.targetId === pid).length;
    E.removeEnemyBot(bot); c.targetPos = null;
    return { avgDist: Math.round(sum / n), kiteThinks: kites, hits };
  }, difficulty);
  r.kiteEasy = await kite('easy');
  r.kiteHard = await kite('hard');
  check('kite: hard Ashe steps back between attacks (kite orders, larger average distance than easy) and still lands attacks', r.kiteHard.kiteThinks > 0 && r.kiteHard.avgDist > r.kiteEasy.avgDist && r.kiteHard.hits >= 3 && r.kiteEasy.kiteThinks === 0);

  // 3) 스킬샷 피하기: 플레이어 럭스가 Q(직선 속박)를 1000 떨어진 봇에게 6번 쏜다(봇 위치를 정확히 겨냥, 예측 없음).
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'lux'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'lux', null, { timeout: 60000 }); await page.waitForTimeout(800);
  const dodge = async (difficulty) => page.evaluate(async (difficulty) => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    let hits = 0; const n = 6;
    for (let i = 0; i < n; i++) {
      c.statusEffects = []; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp; c.root.position.set(0, 0, 0); c.targetPos = null; c.cooldowns.Q = 0; c.mp = c.maxMp; c.skillLevels.Q = 1;
      const bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(1000)), difficulty });
      bot.brain._lane = () => null; bot.brain._fight = () => null; bot.brain._retreat = () => null; bot.targetPos = null; // 다른 행동은 끄고 피하기만 본다
      await E.realWait(900);
      c.castAbility('Q', bot.root.position.clone());
      await E.realWait(1600);
      if ((bot.statusEffects || []).some((s) => s.type === 'ROOT') || bot.hp < bot.maxHp - 1) hits++;
      E.removeEnemyBot(bot);
    }
    return { hits, n };
  }, difficulty);
  r.dodgeEasy = await dodge('easy');
  r.dodgeHard = await dodge('hard');
  check('dodge: hard bot sidesteps Lux Q more often than easy (easy is hit most times)', r.dodgeEasy.hits >= 4 && r.dodgeHard.hits <= r.dodgeEasy.hits - 2);
  r.errors = errors; r.fails = fails; if (errors.length) fails.push('page errors');
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})();
