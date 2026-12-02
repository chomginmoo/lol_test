// QA(113차): 온라인 대전에서 초가스 원작 형식 이펙트 - 참가자(초가스)가 Q·W·E·R을 쓰면 방장(서버)이 판정하고,
// 참가자 화면에도 같은 이펙트(chogathLolFxNet.play 복제)가 나오는지. 방 만들기·픽 흐름은 qa_shen_online.js와 같다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [LAG=60] node tools/e2e_glb/qa_chogath_online.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const startServer = require('./server.js');
const { createRelayServer } = require(path.resolve(__dirname, '../../server/relay.js'));
const LAG = Number(process.env.LAG || 60);
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const relay = createRelayServer({ lagMs: LAG }); await new Promise((r) => relay.listen(0, '127.0.0.1', r));
  const wsUrl = `ws://127.0.0.1:${relay.address().port}/ws`;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (champ, tag) => {
    const page = await (await browser.newContext({ viewport: { width: Number(process.env.VW || 640), height: Number(process.env.VH || 400) } })).newPage();
    page.on('pageerror', (e) => errors.push(tag + ': ' + e.message.slice(0, 200)));
    await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); }, champ);
    await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 60000 });
    await page.waitForTimeout(800);
    return page;
  };
  const host = await open('garen', 'host'), guest = await open('chogath', 'guest');
  const r = { lag: LAG }, fails = [];
  const check = (name, ok) => { r[name] = !!ok; if (!ok) fails.push(name); };
  const realWait = (p, ms) => p.evaluate((ms) => window.__e2e.realWait(ms), ms);
  await host.evaluate((u) => window.netHostCreateRoom(u, '방장'), wsUrl);
  await host.waitForFunction(() => window.netState && window.netState.code, null, { timeout: 10000 });
  const code = await host.evaluate(() => window.netState.code);
  await guest.evaluate(([u, c]) => window.netGuestJoin(u, c, '참가자'), [wsUrl, code]);
  await host.waitForFunction(() => window.netState.pick, null, { timeout: 15000 });
  await guest.waitForFunction(() => window.netState && window.netState.pick, null, { timeout: 15000 });
  await realWait(guest, 3 * LAG + 300);
  await guest.evaluate(() => window.netPickLock()); await host.evaluate(() => window.netPickLock());
  await guest.waitForFunction(() => window.netState && window.netState.ready, null, { timeout: 90000 });
  await host.waitForFunction(() => window.netState && window.netState.guestReady && !window.netState.locked, null, { timeout: 30000 });
  await guest.waitForFunction(() => !window.netState.locked, null, { timeout: 15000 });
  for (const p of [host, guest]) await p.evaluate(() => { const b = window.__e2e.brushSystem; if (b && b.brushes) b.brushes.length = 0; });
  await host.evaluate(() => {
    const E = window.__e2e, L = E.lolRangeToWorld, c = window.controller, b = E.enemyBots[0];
    E.setGameTimeSec(5); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.minions.length = 0;
    c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
    c.root.position.set(L(300), 0, 0); c.targetPos = null; b.root.position.set(L(-300), 0, 0); b.targetPos = null;
    b.skillLevels = { Q: 5, W: 5, E: 5, R: 1 }; b.mp = b.maxMp;
  });
  await realWait(guest, 1500 + 4 * LAG);
  const L1 = await guest.evaluate(() => window.__e2e.lolRangeToWorld(1));
  await guest.evaluate(() => { window.__seenFx = new Set(); const v = window.lolVfx, sp = v.spawn; v.spawn = function (n, o) { const s = sp.call(v, n, o); if (s) window.__seenFx.add(s.def.particleName); return s; }; });
  await host.evaluate(() => { const b = window.__e2e.enemyBots[0]; b.skillLevels = { Q: 5, W: 5, E: 5, R: 3 }; b.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; b.mp = b.maxMp; });
  // Q(가렌 자리) → 예고 원 + 분출
  await guest.evaluate(([x]) => window.gameSession.submit({ type: 'cast', slot: 'Q', point: { x, y: 0, z: 0 } }), [300 * L1]);
  await realWait(guest, 1800 + 4 * LAG);
  // W(가렌 쪽) → 음파 + 적중
  await host.evaluate(() => { const b = window.__e2e.enemyBots[0]; b.root.position.set(window.__e2e.lolRangeToWorld(-50), 0, 0); });
  await guest.evaluate(([x]) => window.gameSession.submit({ type: 'cast', slot: 'W', point: { x, y: 0, z: 0 } }), [300 * L1]);
  await realWait(guest, 1500 + 4 * LAG);
  // E 켜기 → 활성화 이펙트
  await host.evaluate(() => { const b = window.__e2e.enemyBots[0]; b.cooldowns.E = 0; b.mp = b.maxMp; });
  await realWait(guest, 300 + 4 * LAG);
  await guest.evaluate(([x]) => window.gameSession.submit({ type: 'cast', slot: 'E', point: { x, y: 0, z: 0 } }), [300 * L1]);
  await realWait(guest, 1000 + 4 * LAG);
  r.hostE = await host.evaluate(() => { const b = window.__e2e.enemyBots[0]; return { charges: b._chogath.eChargesRemaining, cd: b.cooldowns.E, action: b.currentActionKey }; });
  r.hostHp = await host.evaluate(() => Math.round(window.controller.hp));
  r.guestFx = await guest.evaluate(() => [...window.__seenFx]);
  check('guest: Cho\'Gath effects are replayed on the guest screen (Q telegraph + eruption, W cone + hit, E activation)',
    ['Chogath_Base_Q_Ally_team', 'Chogath_Base_Q_cas', 'Chogath_Base_W_cas', 'Chogath_Base_W_tar', 'Chogath_Base_E_Cas'].every((n) => r.guestFx.includes(n)));
  r.hostFx = await host.evaluate(() => window.lolVfx.registry && Object.keys(window.lolVfx.registry).some((k) => /Chogath_Base_Q_cas/.test(k)));
  check('host: the host also loaded the Cho\'Gath effect data (it plays them for the guest\'s Cho\'Gath too)', r.hostFx);
  r.errors = errors; r.fails = fails;
  if (errors.length) fails.push('page errors');
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close(); relay.close();
  process.exit(fails.length ? 1 : 0);
})();
