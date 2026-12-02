// 114차: 원작 텍스처 조준 표시 촬영 - 표시기 사용 빠른 시전(키를 누르고 있는 동안 표시)으로 스킬 키를 누른 채 화면을 찍는다.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/aim_texture_capture.js <outdir>   (champ:slot 목록은 아래 SHOTS)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const SHOTS = (process.env.SHOTS || 'darius:Q darius:E darius:R ezreal:Q lux:E').split(' ').map((s) => s.split(':'));
(async () => {
  const outDir = process.argv[2] || 'aim_out'; fs.mkdirSync(outDir, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  await page.addInitScript(() => { try { localStorage.setItem('lolCastMode', 'indicator'); localStorage.setItem('lolsim.options.v1', JSON.stringify({ autoAttack: false, castMode: 'indicator' })); } catch (e) {} });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#hud, .hud, #skillBar, #topBar, #minimap, #practiceToolsBtn, #onlineBtn, .champBar, #gameScreen, #scoreBar, #bottomHud, #hudBottom, .hudBottom { visibility: hidden !important; }' });
  const res = [];
  for (const [champ, slot] of SHOTS) {
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); }, champ);
    await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 60000 });
    await page.waitForTimeout(1200);
    await page.evaluate(async () => {
      const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
      for (const b of [...E.enemyBots]) E.removeEnemyBot(b);
      const bs = E.brushSystem; if (bs && bs.brushes) bs.brushes.length = 0;
      c.root.position.set(0, 0, 0); c.targetPos = null; c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.skillLevels = { Q: 3, W: 3, E: 3, R: 2 };
      const b = await E.spawnEnemyBot('garen', { position: new T.Vector3(L(380), 0, L(60)), difficulty: 'easy' }); b.brain._lane = () => null; b.brain._fight = () => null; b.brain._retreat = () => null; window.__tb = b;
      await E.realWait(400);
    });
    const p = await page.evaluate(() => { const E = window.__e2e, b = window.__tb; const v = b.root.position.clone().add(new E.THREE.Vector3(0, E.lolRangeToWorld(40), 0)); v.project(E.camera); const r = E.renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; });
    await page.mouse.move(p.x, p.y); await page.waitForTimeout(200);
    await page.keyboard.down('Key' + slot); await page.waitForTimeout(500);
    const file = path.join(outDir, `${champ}_${slot}.png`); await page.screenshot({ path: file });
    await page.mouse.click(p.x, p.y, { button: 'right' }); await page.keyboard.up('Key' + slot); // 우클릭으로 조준 취소(Esc는 설정 창) await page.waitForTimeout(300);
    res.push(file);
  }
  console.log(JSON.stringify({ res, errors: [...new Set(errors)] }));
  await browser.close(); srv.close();
})();
