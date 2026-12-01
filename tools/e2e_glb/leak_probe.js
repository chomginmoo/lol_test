// 113차: 메모리 누수 확인 - 봇 4명 전투(15초) → 제거 → 5초 대기를 여러 번 되풀이하며 JS 힙(gc 뒤)·장면 객체 수·타이머 수를 잰다.
// 미니언 웨이브가 섞이지 않게 매 판 게임 시각을 5초로 되돌리고 미니언을 지운다. 판이 거듭돼도 계속 늘면 누수, 첫 판 뒤 평평하면 캐시.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/leak_probe.js [판 수=5]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const rounds = Number(process.argv[2] || 5);
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.addInitScript(() => { // 타이머 수 세기(남아 있는 setTimeout/setInterval)
    const live = new Set(); const st = window.setTimeout, ct = window.clearTimeout, si = window.setInterval, ci = window.clearInterval;
    window.setTimeout = (f, ms, ...a) => { const id = st(() => { live.delete(id); typeof f === 'function' && f(...a); }, ms); live.add(id); return id; };
    window.clearTimeout = (id) => { live.delete(id); return ct(id); };
    window.setInterval = (f, ms, ...a) => { const id = si(f, ms, ...a); live.add('i' + id); return id; };
    window.clearInterval = (id) => { live.delete('i' + id); return ci(id); };
    window.__liveTimers = () => live.size;
  });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen', null, { timeout: 60000 }); await page.waitForTimeout(1500);
  const snap = () => page.evaluate(() => { if (window.gc) window.gc(); let n = 0; window.__e2e.scene.traverse(() => n++);
    return { heapMb: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, sceneObjects: n, timers: window.__liveTimers(), projectiles: (window.__e2e.projectiles && window.__e2e.projectiles.list ? window.__e2e.projectiles.list.length : null), enemyBots: window.__e2e.enemyBots.length }; });
  const out = { start: await snap(), rounds: [] };
  for (let i = 0; i < rounds; i++) {
    await page.evaluate(async () => {
      const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
      E.setGameTimeSec(5); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; }
      if (c.state === 'DEAD' && c._respawn) c._respawn();
      c.itemBonusMaxHp = 50000; c.recomputeStats(); c.hp = c.maxHp; c.root.position.set(0, 0, 0); c.targetPos = null;
      const ids = ['ahri', 'garen', 'yasuo', 'lux'];
      for (let k = 0; k < ids.length; k++) await E.spawnEnemyBot(ids[k], { position: new T.Vector3(L(300 + 120 * k), 0, L(200 - 120 * k)), difficulty: 'hard' });
    });
    await page.waitForTimeout(15000);
    await page.evaluate(() => { const E = window.__e2e; for (const b of [...E.enemyBots]) E.removeEnemyBot(b); E.setGameTimeSec(5); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } });
    await page.waitForTimeout(5000);
    out.rounds.push(await snap());
    process.stderr.write(JSON.stringify(out.rounds[out.rounds.length - 1]) + '\n');
  }
  const r = out.rounds; out.growthFromRound2 = r.length > 2 ? { heapMb: +(r[r.length - 1].heapMb - r[1].heapMb).toFixed(1), sceneObjects: r[r.length - 1].sceneObjects - r[1].sceneObjects, timers: r[r.length - 1].timers - r[1].timers } : null;
  out.errors = [...new Set(errors)].slice(0, 5);
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
