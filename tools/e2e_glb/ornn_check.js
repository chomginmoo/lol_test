// 126차: 오른 브라우저 점검 - 실제 index.html에서 오른을 불러와 Q·W·평타(불안정)·E(기둥 충돌)·R(박치기)을 차례로 쓰고
// 판정 결과(피해·상태·기둥·정령)와 재생된 동작 이름, 콘솔 오류를 확인한다. 장면마다 스크린샷을 남긴다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/ornn_check.js <폴더>
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'ornn_check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=ornn&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'ornn', null, { timeout: 90000 });
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    E.cameraRig.distance = 16;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(400)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp;
    const c = window.controller; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
    if (E.setGameTimeSec) E.setGameTimeSec(5);
    window.__clips = [];
    const orig = c.playFirstAvailable.bind(c);
    c.playFirstAvailable = (names, o) => { window.__clips.push(names[0]); return orig(names, o); };
  });
  const reset = (botZ) => page.evaluate((botZ) => {
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, b = window.__bot;
    c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null;
    c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
    c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp;
    b.root.position.set(0, 0, L(botZ)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; b.statusEffects = []; b._pullState = null;
    c.faceDirectionInstant(new E.THREE.Vector3(0, 0, 1));
    if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; if (m.mesh) m.mesh.visible = false; } E.minions.length = 0; }
    window.__clips.length = 0;
  }, botZ);
  const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
  const info = () => page.evaluate(() => {
    const c = window.controller, b = window.__bot, L = window.__e2e.lolRangeToWorld;
    const st = (id) => !!(b.statusEffects || []).find((e) => e.id === id && e.expiresAt > performance.now());
    return { botLost: Math.round(b.maxHp - b.hp), brittle: st('ornnBrittle'), slowQ: st('ornnQ_slow'), knockE: st('ornnE_knockup'), knockR: st('ornnR_knockup'),
      pillars: ornnPillars.length, wave: c._ornnFx.wave ? { phase: c._ornnFx.wave.phase } : null, clips: window.__clips.slice(), act: c.currentActionKey,
      botZ: Math.round(b.root.position.z / L(1)), ornnZ: Math.round(c.root.position.z / L(1)) };
  });
  const out = {};
  await page.waitForTimeout(1500);
  await shot('0_idle');
  // Q - 균열과 기둥
  await reset(400);
  await page.evaluate(() => { const L = window.__e2e.lolRangeToWorld, T = window.__e2e.THREE; window.controller.castAbility('Q', new T.Vector3(0, 0, L(750))); });
  await page.waitForTimeout(550); await shot('1_q');
  await page.waitForTimeout(1700); out.Q = await info(); await shot('1_q_pillar'); // 127차: 기둥은 균열 끝에서 1.25초 뒤
  // E - 기둥에 부딪혀 충격파(대상은 기둥 옆)
  await page.evaluate(() => { const L = window.__e2e.lolRangeToWorld, b = window.__bot; b.root.position.set(L(200), 0, L(600)); b.hp = b.maxHp; b.statusEffects = []; window.__clips.length = 0;
    const c = window.controller; c.root.position.set(0, c.root.position.y, 0); c.cooldowns.E = 0; c.mp = c.maxMp; c.castAbility('E', new window.__e2e.THREE.Vector3(0, 0, L(750))); });
  await page.waitForTimeout(800); await shot('2_e'); out.E = await info();
  // W - 불꽃 + 불안정, 이어서 평타 밀어내기
  await reset(350);
  await page.evaluate(() => { const L = window.__e2e.lolRangeToWorld, T = window.__e2e.THREE; window.controller.castAbility('W', new T.Vector3(0, 0, L(500))); });
  await page.waitForTimeout(400); await shot('3_w');
  await page.waitForTimeout(800); out.W = await info();
  await page.evaluate(() => { const c = window.controller, b = window.__bot; window.__lostBeforeAA = b.maxHp - b.hp; c.selectTarget ? c.selectTarget(b) : (c.currentTarget = b); });
  await page.waitForTimeout(2200); out.AA = await info(); await shot('4_aa');
  await page.evaluate(() => { const c = window.controller; c.currentTarget = null; c.attackOrderActive = false; if (c.stop) c.stop(); });
  // R - 정령 소환 → 재시전 박치기
  await reset(700);
  await page.evaluate(() => { const L = window.__e2e.lolRangeToWorld, T = window.__e2e.THREE; window.controller.castAbility('R', new T.Vector3(0, 0, L(1400))); });
  await page.waitForTimeout(900); await shot('5_r');
  // 정령이 대상을 지나 오른 앞 350 안으로 오면 박치기
  await page.waitForFunction(() => { const c = window.controller, w = c._ornnFx.wave, L = window.__e2e.lolRangeToWorld; return !w || w.pos.z < L(350); }, null, { timeout: 8000 }).catch(() => {});
  out.R1 = await info();
  await page.evaluate(() => { const c = window.controller, w = c._ornnFx.wave, T = window.__e2e.THREE; if (w) c.castAbility('R', new T.Vector3(w.pos.x, 0, w.pos.z)); });
  await page.waitForTimeout(1600); out.R2 = await info(); await shot('6_r_bump');
  await page.waitForTimeout(2500);
  out.after = await info();
  out.modelHeightLol = await page.evaluate(() => { const T = window.__e2e.THREE, L = window.__e2e.lolRangeToWorld; const h = (u) => { const box = new T.Box3().setFromObject(u.mesh || u.root, true); return Math.round((box.max.y - box.min.y) / L(1)); }; return { ornn: h(window.controller), garen: h(window.__bot) }; });
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
