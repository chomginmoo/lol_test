// 114차: 다리우스 원작 이펙트 확인용 연속 촬영 - 원작 위키 영상과 같은 장면(적 둘: 날 거리·자루 거리)을 만들고 스킬을 써서
// 매 프레임 화면을 찍는다. 결과: <outdir>/<skill>_NN.png, <outdir>/<skill>_meta.json(프레임별 게임 시각·이펙트 수·오류).
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/darius_vfx_capture.js <outdir> [Q|W|E|R|P ...]   (E2E_HIDE_MAP=1이면 맵 없이 빠르게)
// 주의: 가상 시간을 쓴 뒤엔 실제 시간으로 못 돌아오므로 스킬 하나씩 따로 실행한다(for s in Q W E R P; do ... $s; done).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
(async () => {
  const outDir = process.argv[2] || 'darius_vfx_out';
  const skills = process.argv.slice(3).length ? process.argv.slice(3) : ['Q', 'W', 'E', 'R', 'P'];
  fs.mkdirSync(outDir, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' || /TEXFX/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.addInitScript(() => { try { localStorage.setItem('lolsim.options.v1', JSON.stringify({ autoAttack: false })); } catch (e) {} });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'darius'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'darius', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // HUD를 숨겨 장면만 찍는다
  await page.addStyleTag({ content: '#hud, .hud, #skillBar, #topBar, #minimap, #practiceToolsBtn, #onlineBtn, .champBar, #gameScreen, #scoreBar { visibility: hidden !important; }' });
  const setup = (opts) => page.evaluate(async (opts) => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    for (const b of [...E.enemyBots]) E.removeEnemyBot(b);
    for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.setGameTimeSec(5);
    const bs = E.brushSystem; if (bs && bs.brushes) bs.brushes.length = 0;
    if (c.state === 'DEAD' && c._respawn) c._respawn();
    c.champLevel = 11; c.skillLevels = { Q: 5, W: 3, E: 3, R: 2 }; c.recomputeStats(); c.hp = c.maxHp * 0.55; c.mp = c.maxMp; c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 };
    c.statusEffects = []; c.currentTarget = null; c.attackOrderActive = false; c.targetPos = null;
    c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0);
    const bots = [];
    for (const [id, x, z] of opts.bots) {
      const b = await E.spawnEnemyBot(id, { position: new T.Vector3(L(x), 0, L(z)), difficulty: 'easy' });
      b.itemBonusMaxHp = 20000; b.recomputeStats(); b.hp = opts.lowHp ? b.maxHp * 0.08 : b.maxHp;
      b.brain._lane = () => null; b.brain._fight = () => null; b.brain._retreat = () => null; b.targetPos = null;
      bots.push(b);
    }
    window.__bots = bots;
    await E.realWait(600);
  }, opts);
  // 가상 시간: 스크린샷이 느려도 게임이 건너뛰지 않게, 시간을 멈춰 두고 STEP ms씩 정확히 진행시키며 찍는다(원작 영상 30fps와 같은 간격).
  const cdp = await page.context().newCDPSession(page);
  const STEP = Number(process.env.STEP_MS || 33);
  const advance = (ms) => new Promise((res) => { cdp.once('Emulation.virtualTimeBudgetExpired', () => res()); cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms }); });
  const shoot = async (tag, n, act) => {
    const meta = [];
    await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
    await act();
    for (let i = 0; i < n; i++) {
      await advance(STEP);
      const file = path.join(outDir, `${tag}_${String(i).padStart(2, '0')}.png`);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
      meta.push(await page.evaluate(() => ({ t: Math.round(performance.now()), key: window.controller.currentActionKey || '', clip: window.controller.currentClipKey || '' })));
    }
    await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 1 });
    await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pauseIfNetworkFetchesPending', budget: 0 }).catch(() => {});
    fs.writeFileSync(path.join(outDir, `${tag}_meta.json`), JSON.stringify(meta));
  };
  if (skills.includes('Q')) {
    await setup({ bots: [['garen', 330, 120], ['ashe', -150, 60]] }); // 날 거리(350) · 자루 거리(160)
    await shoot('Q', 48, () => page.evaluate(() => { window.controller.castAbility('Q', null); }));
  }
  if (skills.includes('W')) {
    await setup({ bots: [['garen', 150, 0]] });
    await shoot('W', 16, () => page.evaluate(() => { const c = window.controller; c.castAbility('W', null); c.selectTarget(window.__bots[0]); }));
  }
  if (skills.includes('E')) {
    await setup({ bots: [['garen', 420, 40], ['ashe', 380, -90]] });
    await shoot('E', 16, () => page.evaluate(() => { const E = window.__e2e; window.controller.castAbility('E', new E.THREE.Vector3(E.lolRangeToWorld(400), 0, 0)); }));
  }
  if (skills.includes('R')) {
    await setup({ bots: [['garen', 300, 0]], lowHp: true });
    await shoot('R', 20, () => page.evaluate(() => { const c = window.controller; c.selectTarget(window.__bots[0]); c.attackOrderActive = false; c.castAbility('R', null); }));
  }
  if (skills.includes('S')) { // 114차: 출혈 중첩 표시 - 1·2·3·5중첩(5중첩은 머리 위 문장)
    await setup({ bots: [['garen', 200, 60]] });
    for (const n of [1, 2, 3, 5]) {
      await shoot('S' + n, 3, () => page.evaluate((n) => { const c = window.controller, t = window.__bots[0]; c._darius.empoweredUntil = 0; c._darius.stacksOnTarget.delete(t); for (let i = 0; i < n; i++) c._dariusApplyBleed(t); }, n));
    }
  }
  if (skills.includes('P')) {
    await setup({ bots: [['garen', 150, 0]] });
    await shoot('P', 8, () => page.evaluate(() => { window.controller._dariusEmpower(); }));
  }
  fs.writeFileSync(path.join(outDir, 'errors.json'), JSON.stringify([...new Set(errors)]));
  console.log(JSON.stringify({ outDir, errors: [...new Set(errors)].slice(0, 10) }));
  await browser.close(); srv.close();
})();
