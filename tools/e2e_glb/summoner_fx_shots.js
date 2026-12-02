// 158차: 소환사 주문 이펙트 확인 - 주문마다 시전하고 몇 순간을 찍는다(가렌, 적 더미 앞).
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/summoner_fx_shots.js <출력 폴더> [주문...]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const out = process.argv[2] || '.'; const only = process.argv.slice(3);
  require('fs').mkdirSync(out, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200))); page.on('console', (m) => { if (/SSFX|TEXFX/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 120000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen', null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  const SP = { flash: [60, 250, 450], heal: [100, 300, 600], ghost: [150, 1200, 2500], barrier: [100, 700, 2000], exhaust: [150, 600, 1500], ignite: [100, 1000, 3000], cleanse: [80, 300, 600], clarity: [100, 350, 650], mark: [250, 700, 1200, 1700] };
  for (const [id, times] of Object.entries(SP)) {
    if (only.length && !only.includes(id)) continue;
    await page.evaluate((id) => {
      const E = window.__e2e, c = window.controller, T = E.THREE;
      c.root.position.set(0, 0, 0); c.hp = c.maxHp * 0.5; c.mp = 0; c.champLevel = 11;
      c.summoners.D = { id, readyAt: 0 }; c.summoners.F = { id: 'flash', readyAt: 0 };
      const d = E.dummies[0]; if (d) { d.mesh.position.set(E.lolRangeToWorld(450), 0, 0); d.hp = d.maxHp; }
      if (id === 'ghost') c.moveTo(new T.Vector3(-6, 0, 3));
      if (id === 'cleanse' && E.applyStatus) E.applyStatus(c, { id: 't', type: 'STUN', duration: 3, value: 1 });
      const target = d && { x: d.mesh.position.x, y: 0, z: 0 };
      const mp = id === 'flash' ? new T.Vector3(-4, 0, 0) : id === 'mark' ? new T.Vector3(target.x, 0, 0) : c.root.position.clone();
      if (id === 'clarity') window.__e2eEval('summonerFxNet.play("clarity", controller)'); else window.__r = E.castSummonerSpell(c, 'D', mp, null, { target: d }); // 총명: 가렌은 마나가 없어 이펙트만
      if (id === 'mark') setTimeout(() => { c.summoners.D.readyAt = 0; E.castSummonerSpell(c, 'D', mp, null, {}); }, 900);
    }, id);
    let last = 0;
    for (const t of times) { await page.waitForTimeout(t - last); last = t; await page.screenshot({ path: `${out}/${id}_${t}.png` }); }
    await page.waitForTimeout(1500);
  }
  console.log(JSON.stringify({ errors }));
  await browser.close(); srv.close();
})();
