// 120차: 요네 원작 이펙트(가렌 촬영기를 본뜸) 확인용 연속 촬영 - 원작 위키 영상과 같은 장면(적 둘: 날 거리·자루 거리)을 만들고 스킬을 써서
// 매 프레임 화면을 찍는다. 결과: <outdir>/<skill>_NN.png, <outdir>/<skill>_meta.json(프레임별 게임 시각·이펙트 수·오류).
// 사용법(시연 녹화: FRAMES=90 CAM=0.62 - 프레임 수·카메라 거리 배율): THREE_DIR=<three package> node tools/e2e_glb/yone_vfx_capture.js <outdir> [Q|W|E|R|P ...]   (E2E_HIDE_MAP=1이면 맵 없이 빠르게)
// 주의: 가상 시간을 쓴 뒤엔 실제 시간으로 못 돌아오므로 스킬 하나씩 따로 실행한다(for s in Q W E R P; do ... $s; done).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
(async () => {
  const outDir = process.argv[2] || 'yone_vfx_out';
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
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'yone'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'yone', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // HUD를 숨겨 장면만 찍는다
  await page.addStyleTag({ content: '#buffBar, .rewardText, .rewardBanner, #killFeed, .killFeed, #hud, .hud, #skillBar, #topBar, #minimap, #practiceToolsBtn, #onlineBtn, .champBar, #gameScreen, #scoreBar { visibility: hidden !important; }' });
  const ORG = (process.env.ORIGIN || '0,0').split(',').map(Number); // 116차: 장면 위치(LoL 단위) - 덤불 없는 곳에서 찍기
  const setup = (opts) => page.evaluate(async (opts) => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    for (const b of [...E.enemyBots]) E.removeEnemyBot(b);
    for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.setGameTimeSec(5);
    const bs = E.brushSystem; if (bs && bs.brushes) bs.brushes.length = 0;
    if (c.state === 'DEAD' && c._respawn) c._respawn();
    c.champLevel = 11; c.skillLevels = { Q: 5, W: 3, E: 3, R: 2 }; if (c._yone) { c._yone.qStacks = 0; } c.recomputeStats(); c.hp = c.maxHp * 0.55; c.mp = c.maxMp; c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 };
    c.statusEffects = []; c.currentTarget = null; c.attackOrderActive = false; c.targetPos = null;
    const [ox, oz] = opts.org || [0, 0]; window.__org = [ox, oz];
    c.root.position.set(L(ox), 0, L(oz)); c.root.rotation.set(0, 0, 0);
    const bots = [];
    for (const [id, x, z] of opts.bots) {
      const b = await E.spawnEnemyBot(id, { position: new T.Vector3(L(x + ox), 0, L(z + oz)), difficulty: 'easy' });
      b.itemBonusMaxHp = 20000; b.recomputeStats(); b.hp = opts.lowHp ? b.maxHp * 0.08 : b.maxHp;
      b.brain._lane = () => null; b.brain._fight = () => null; b.brain._retreat = () => null; b.targetPos = null;
      bots.push(b);
    }
    window.__bots = bots;
    await E.realWait(600);
  }, Object.assign({ org: ORG }, opts));
  // 가상 시간: 스크린샷이 느려도 게임이 건너뛰지 않게, 시간을 멈춰 두고 STEP ms씩 정확히 진행시키며 찍는다(원작 영상 30fps와 같은 간격).
  const cdp = await page.context().newCDPSession(page);
  const STEP = Number(process.env.STEP_MS || 33);
  const advance = (ms) => new Promise((res) => { cdp.once('Emulation.virtualTimeBudgetExpired', () => res()); cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms }); });
  const shoot = async (tag, n, act) => {
    if (process.env.FRAMES) n = Number(process.env.FRAMES); // 116차: 시연 녹화 - 이펙트가 끝날 때까지 길게
    if (process.env.CAM) await page.evaluate((f) => { const r = window.__e2e.cameraRig; r.__d0 = r.__d0 || r.distance; r.distance = r.__d0 * f; return window.__e2e.realWait(900); }, Number(process.env.CAM)); // 원작 영상과 같은 배율
    const meta = [];
    if (process.env.HIDE_EM) { // 점검용: 'System:Emitter,...' 원작 파츠 일부를 빼고 찍기(어느 파츠가 그리는지 찾기)
      await page.evaluate(() => window.__lolVfxE2E.ensureYone()); await page.waitForFunction(() => window.__lolVfxE2E.yoneReady(), null, { timeout: 30000 });
      console.log(await page.evaluate((list) => { const out = []; for (const it of list.split(',')) { const [sn, en] = it.split(':'); const d = window.__lolVfxE2E.mgr.registry[sn]; if (!d) { out.push('no ' + sn); continue; }
        for (const k of Object.keys(d)) if (Array.isArray(d[k])) { const n0 = d[k].length; d[k] = d[k].filter((e) => !(e && e.emitterName === en)); if (d[k].length !== n0) out.push('hid ' + it); } } return out.join(' '); }, process.env.HIDE_EM));
    }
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
  const P = (x, z) => `new window.__e2e.THREE.Vector3(window.__e2e.lolRangeToWorld(${x} + window.__org[0]), 0, window.__e2e.lolRangeToWorld(${z} + window.__org[1]))`;
  if (skills.includes('Q')) { // Q 두 번(2중첩 → 발밑 바람) 뒤 Q3
    await setup({ bots: [['darius', 300, 0]] });
    await shoot('Q', Number(process.env.FRAMES || 60), () => page.evaluate(new Function(`const c = window.controller; c.castAbility('Q', ${P(300, 0)}); setTimeout(() => { c.cooldowns.Q = 0; c.castAbility('Q', ${P(300, 0)}); }, 700); setTimeout(() => { c.cooldowns.Q = 0; c.castAbility('Q', ${P(600, 0)}); }, 1400);`)));
  }
  if (skills.includes('W')) {
    await setup({ bots: [['darius', 350, 60], ['ashe', 300, -80]] });
    await shoot('W', 30, () => page.evaluate(new Function(`window.controller.castAbility('W', ${P(400, 0)});`)));
  }
  if (skills.includes('E')) {
    await setup({ bots: [['darius', 500, 0]] });
    await shoot('E', Number(process.env.FRAMES || 60), () => page.evaluate(new Function(`const c = window.controller; c.castAbility('E', ${P(300, 0)}); setTimeout(() => { c.castAbility('Q', ${P(500, 0)}); }, 500); setTimeout(() => { c._yoneRecastE(); }, 1300);`)));
  }
  if (skills.includes('R')) {
    await setup({ bots: [['darius', 500, 0]] });
    await shoot('R', 50, () => page.evaluate(new Function(`window.controller.castAbility('R', ${P(700, 0)});`)));
  }
  if (skills.includes('A')) { // 122차: 평타(강철 검/아자카나 검 번갈아, 원작 BA_Tar 적중 파티클) - 치명타 확률 50%로 둘 다 보이게
    await setup({ bots: [['darius', 180, 0]] });
    await page.evaluate(() => { const c = window.controller; c.itemBonusCritChance = 0.5; if (c.stats) c.stats.critChance = 0.5; });
    await shoot('A', 90, () => page.evaluate(() => { const c = window.controller; const b = window.__e2e.enemyBots[0]; if (b) c.selectTarget(b); }));
  }
  fs.writeFileSync(path.join(outDir, 'errors.json'), JSON.stringify([...new Set(errors)]));
  console.log(JSON.stringify({ outDir, errors: [...new Set(errors)].slice(0, 10) }));
  await browser.close(); srv.close();
})();
