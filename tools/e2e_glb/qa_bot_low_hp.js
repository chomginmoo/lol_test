// QA(277차): 체력이 낮은 봇이 포탑 뒤에서 멈춰 서 있지 않는지 - 기지 회복이 없는 칼바람에서 체력 20%로 만든 봇이
// 물러났다가(RETREAT) 잠깐 기다린 뒤 라인으로 돌아가는지(LANE·움직임), 그 체력에서 바로 다시 물러나지 않는지 본다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/qa_bot_low_hp.js  (실패하면 종료 코드 1)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen', null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, T = E.THREE, L = E.lolRangeToWorld;
    // 플레이어는 우리 분수에 묶어 둔다(봇이 싸울 상대가 없게)
    c.root.position.copy(E.getTeamSpawnPosition('BLUE')); E.applyStatus(c, { id: 'e2eHold', type: 'STUN', duration: 60 });
    const red = E.getTeamSpawnPosition('RED'), blue = E.getTeamSpawnPosition('BLUE');
    const mid = red.clone().lerp(blue, 0.45);
    const bot = await E.spawnEnemyBot('garen', { position: mid, difficulty: 'normal' });
    bot.hpRegen = 0; // 자연 재생 없이도 멈추지 않는지
    const keep = () => { bot.hp = Math.min(bot.hp, bot.maxHp * 0.2); };
    bot.hp = bot.maxHp * 0.2;
    const log = []; let moved = 0, last = bot.root.position.clone();
    const t0 = performance.now();
    while (performance.now() - t0 < 30000) {
      await new Promise((res) => setTimeout(res, 250));
      keep(); bot.hpRegen = 0;
      const p = bot.root.position; moved += Math.hypot(p.x - last.x, p.z - last.z); last = p.clone();
      log.push({ t: Math.round(performance.now() - t0), mode: bot.brain.mode, moved: +E.worldDistanceToLol(moved).toFixed(0) });
    }
    const modes = log.map((x) => x.mode);
    const firstLane = log.find((x, i) => i > 0 && x.mode !== 'RETREAT' && modes.slice(0, i).includes('RETREAT'));
    const afterLane = firstLane ? log.filter((x) => x.t >= firstLane.t) : [];
    const movedAfter = afterLane.length ? afterLane[afterLane.length - 1].moved - afterLane[0].moved : 0;
    return { retreated: modes.includes('RETREAT'), backToLaneAt: firstLane ? firstLane.t : null, movedAfterLane: movedAfter,
      lastModes: modes.slice(-8).join(','), accepted: bot.brain.acceptedHp };
  });
  const fails = [];
  if (!r.retreated) fails.push('bot retreats at 20% hp');
  if (!(r.backToLaneAt != null && r.backToLaneAt < 25000)) fails.push('bot returns to lane (no base heal)');
  if (!(r.movedAfterLane > 150)) fails.push('bot moves after returning');
  if (errors.length) fails.push('page errors');
  console.log(JSON.stringify({ r, errors, fails }, null, 1));
  await browser.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})();
