// QA(278차): 소환사의 협곡 우물·귀환 - 플레이어가 자기 우물에서 회복하고 귀환할 수 있는지, 체력이 낮은 봇이 귀환해서 회복한 뒤 라인으로 돌아가는지.
// 칼바람 나락은 예전처럼 우물 회복·귀환이 없는지도 본다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/qa_sr_fountain.js  (실패하면 종료 코드 1)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
async function open(browser, port, q) {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.championId === 'garen', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}
const playerCheck = (page) => page.evaluate(async () => {
  const E = window.__e2e, c = window.controller, T = E.THREE, L = E.lolRangeToWorld;
  const home = E.getTeamSpawnPosition(c.team);
  c.root.position.copy(home); c.targetPos = null; c.hp = c.maxHp * 0.3;
  const h0 = c.hp; await new Promise((r) => setTimeout(r, 1500));
  const healed = c.hp - h0;
  c.root.position.copy(home.clone().lerp(E.getTeamSpawnPosition(c.team === 'BLUE' ? 'RED' : 'BLUE'), 0.3)); c.targetPos = null;
  c.startRecall(); const recalling = c.state === 'RECALL';
  await new Promise((r) => setTimeout(r, 9000));
  const d = E.worldDistanceToLol(Math.hypot(c.root.position.x - home.x, c.root.position.z - home.z));
  return { healed: Math.round(healed), recalling, homeDist: Math.round(d) };
});
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const fails = [], out = {};
  const sr = await open(browser, port, '&map=sr');
  out.srPlayer = await playerCheck(sr.page);
  if (!(out.srPlayer.healed > 100)) fails.push('sr: well heals the player');
  if (!(out.srPlayer.recalling && out.srPlayer.homeDist < 300)) fails.push('sr: player recalls home');
  out.srBot = await sr.page.evaluate(async () => {
    const E = window.__e2e, c = window.controller;
    c.root.position.copy(E.getTeamSpawnPosition('BLUE')); E.applyStatus(c, { id: 'e2eHold', type: 'STUN', duration: 60 });
    const red = E.getTeamSpawnPosition('RED'), blue = E.getTeamSpawnPosition('BLUE');
    const bot = await E.spawnEnemyBot('garen', { position: red.clone().lerp(blue, 0.3), difficulty: 'normal' });
    await new Promise((r) => setTimeout(r, 500));
    bot.hp = bot.maxHp * 0.2;
    const modes = [], states = []; let minHomeDist = Infinity, maxHp = 0; const t0 = performance.now();
    while (performance.now() - t0 < 25000) {
      await new Promise((r) => setTimeout(r, 250));
      modes.push(bot.brain.mode); states.push(bot.state);
      minHomeDist = Math.min(minHomeDist, E.worldDistanceToLol(Math.hypot(bot.root.position.x - red.x, bot.root.position.z - red.z)));
      maxHp = Math.max(maxHp, bot.hp / bot.maxHp);
    }
    return { recalled: states.includes('RECALL'), minHomeDist: Math.round(minHomeDist), maxHp: +maxHp.toFixed(2), lastMode: modes[modes.length - 1],
      finalHomeDist: Math.round(E.worldDistanceToLol(Math.hypot(bot.root.position.x - red.x, bot.root.position.z - red.z))) };
  });
  if (!(out.srBot.recalled && out.srBot.minHomeDist < 300 && out.srBot.maxHp >= 0.95)) fails.push('sr: low bot recalls and heals');
  if (!(out.srBot.lastMode === 'LANE' && out.srBot.finalHomeDist > 500)) fails.push('sr: bot walks back to lane');
  out.srErrors = sr.errors; if (sr.errors.length) fails.push('sr page errors');
  await sr.page.close();
  const ha = await open(browser, port, '');
  out.aramPlayer = await playerCheck(ha.page);
  if (out.aramPlayer.healed > 50 || out.aramPlayer.recalling) fails.push('aram: still no well heal / recall');
  out.aramErrors = ha.errors; if (ha.errors.length) fails.push('aram page errors');
  console.log(JSON.stringify({ out, fails }, null, 1));
  await browser.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})();
