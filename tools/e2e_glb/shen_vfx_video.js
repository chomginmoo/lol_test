// 112차: 쉔 이펙트를 실제 속도로 녹화(헤드리스 Chromium 화면 녹화) - 공식 스킬 영상(ability_0098_*.webm)과 같은 크기(1056×720)로.
// 스크린샷은 찍는 동안 게임이 멈춰 빠른 이펙트(Q 검·E 돌진)를 놓친다 - 녹화는 실제 시간 그대로다.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/shen_vfx_video.js <폴더> [IDLE,Q,W,E,R]
//   결과: <폴더>/shen.webm 과 <폴더>/marks.json(스킬마다 녹화 시작부터의 시전 시각, 초). ZOOM=카메라 거리(기본 11.8 = 공식 영상과 같은 챔피언 크기)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'video';
const SKILLS = (process.argv[3] || 'IDLE,Q,W,E,R').split(',');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const W = 1056, H = 720;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } } });
  const page = await ctx.newPage();
  const t0 = Date.now();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=shen&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'shen', null, { timeout: 90000 });
  await page.waitForFunction(() => typeof shenLolVfxActive === 'function' && shenLolVfxActive(), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate((z) => {
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    window.__e2e.cameraRig.distance = z;
  }, Number(process.env.ZOOM || 11.8));
  // 대상은 실제 챔피언(가렌) - 허수아비는 큰 원기둥이라 대상 둘레 이펙트(E 도발 고리 등)를 가린다
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(-L(250), 0, -L(250)), difficulty: 'easy' });
    window.__bot.brain = null; window.__bot.itemBonusMaxHp = 60000; window.__bot.recomputeStats(); window.__bot.hp = window.__bot.maxHp; // 가만히 서 있고 죽지 않는 대상
    const c = window.controller; c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
  });
  // SOLO=정규식: 이름이 맞는 이펙트 시스템만 보이게(어느 이펙트가 무엇을 그리는지 가려 볼 때)
  // BLOCK=정규식: 이름이 맞는 이펙트는 만들지 않는다(무엇이 그리는지 가려 볼 때)
  if (process.env.BLOCK) await page.evaluate((re) => { const r = new RegExp(re), v = window.lolVfx, sp = v.spawn.bind(v); v.spawn = (n, o) => (r.test(typeof n === 'string' ? n : (n && n.particleName) || '') ? null : sp(n, o)); }, process.env.BLOCK);
  if (process.env.NOLOL) await page.evaluate(() => { window.lolVfx.root.visible = false; }); // 원작 형식 이펙트를 모두 끄고(다른 연출과 구별)
  if (process.env.SOLO) await page.evaluate((re) => { const r = new RegExp(re); const f = () => { for (const s of window.lolVfx.systems) for (const e of s.emitters) e.material.visible = r.test(s.def.particleName || ''); requestAnimationFrame(f); }; f(); }, process.env.SOLO);
  const marks = {};
  for (const sk of SKILLS) {
    await page.waitForFunction(() => { const c = window.controller; return !c._shen.r && !c._dashState && !c._shen.recall; }, null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld;
      c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null;
      c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c._shen.kiReadyAt = 0;
      c._shenParkBladeBeside();
      const b = window.__bot; if (b) { b.root.position.set(-L(250), 0, -L(250)); b.hp = b.maxHp; b.targetPos = null; b.currentTarget = null; }
      E.placedAllies.length = 0;
    });
    await page.waitForTimeout(1500);
    if (sk === 'Q') { await page.evaluate(() => { const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, b = window.__bot; c._shen.blade = { x: L(600), z: -L(150) }; if (b) b.root.position.set(L(300), 0, -L(75)); }); await page.waitForTimeout(700); } // 검이 먼저 그 자리에 가 있게
    marks[sk] = (Date.now() - t0) / 1000;
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE, d = window.__bot;
      if (sk === 'Q') c.castAbility('Q', null);
      else if (sk === 'W') { c._shen.blade = { x: L(120), z: -L(60) }; c.castAbility('W', new T.Vector3(0, 0, 0)); }
      else if (sk === 'E') c.castAbility('E', d ? d.root.position.clone() : new T.Vector3(-L(400), 0, -L(400)));
      else if (sk === 'R') { const ap = new T.Vector3(L(300), 0, -L(50)); const ally = E.createAllyDummy(ap); E.placedAllies.push(ally); ally.hp = ally.maxHp * 0.5; c.castAbility('R', ap.clone()); }
    }, sk);
    if (sk === 'Q') { await page.waitForTimeout(1200); await page.evaluate(() => { const c = window.controller, d = window.__bot; c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); }); }
    await page.waitForTimeout(sk === 'R' ? 5000 : sk === 'W' ? 4500 : sk === 'IDLE' ? 1500 : 3500);
  }
  const video = page.video();
  await ctx.close();
  const vp = await video.path();
  fs.renameSync(vp, path.join(OUT, 'shen.webm'));
  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 1));
  console.log(JSON.stringify({ marks, errors }, null, 1));
  await browser.close(); srv.close();
})();
