// QA(113차): 챔피언 봇을 싸우게 한 뒤 지우면 그 봇이 만든 장면 객체(스킬 영역·투사체·이펙트 메시)가 남지 않는가 - 전 챔피언.
// 봇 4명씩 15초 싸우게 하고 지운 뒤 5초 기다려, 시작 때 없던 객체가 남았으면 실패(종류·색·위치를 적는다).
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/cleanup_check.js  (CHAMPS="lux ahri"로 일부만)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen', null, { timeout: 60000 }); await page.waitForTimeout(1500);
  const all = (process.env.CHAMPS || 'garen darius masteryi leesin nautilus yasuo yone sett mordekaiser renekton nilah chogath ezreal ashe varus ahri vex rammus lux shen gwen aatrox').split(' ');
  const res = [];
  for (let i = 0; i < all.length; i += 4) {
    const ids = all.slice(i, i + 4);
    await page.evaluate(() => { const s = new Set(); window.__e2e.scene.traverse((o) => s.add(o.uuid)); window.__before = s; });
    await page.evaluate(async (ids) => {
      const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
      E.setGameTimeSec(5); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; }
      if (c.state === 'DEAD' && c._respawn) c._respawn();
      c.itemBonusMaxHp = 50000; c.recomputeStats(); c.hp = c.maxHp; c.root.position.set(0, 0, 0); c.targetPos = null;
      for (let k = 0; k < ids.length; k++) { const b = await E.spawnEnemyBot(ids[k], { position: new T.Vector3(L(300 + 120 * k), 0, L(200 - 120 * k)), difficulty: 'hard' }); b.skillLevels = { Q: 3, W: 3, E: 3, R: 1 }; }
    }, ids);
    await page.waitForTimeout(15000);
    await page.evaluate(() => { const E = window.__e2e; for (const b of [...E.enemyBots]) E.removeEnemyBot(b); E.setGameTimeSec(5); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } });
    await page.waitForTimeout(5000);
    const left = await page.evaluate(() => { const out = []; window.__e2e.scene.traverse((o) => { if (!window.__before.has(o.uuid) && o.parent && o.parent.type === 'Scene')
      out.push({ t: o.type, name: o.name, geo: o.geometry && o.geometry.type, color: o.material && o.material.color ? o.material.color.getHexString() : '', texFx: typeof getTexFx === 'function' && getTexFx() ? getTexFx().list.findIndex((f) => f.obj === o) : -2, pos: [o.position.x, o.position.z].map((v) => +v.toFixed(1)) }); }); return out; });
    res.push({ ids: ids.join(' '), left });
    process.stderr.write(JSON.stringify(res[res.length - 1]) + '\n');
  }
  const fails = res.filter((r) => r.left.length).map((r) => r.ids);
  console.log(JSON.stringify({ results: res, errors: [...new Set(errors)].slice(0, 5), fails }, null, 1));
  await browser.close(); srv.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})();
