// 111차: 쉔 이펙트 장면 찍기(헤드리스 Chromium) - 영혼의 검·Q·W·E·R을 차례로 써 보고 일정 간격으로 화면을 찍는다.
// 공식 스킬 영상(ability_0098_*.webm)과 나란히 보며 비교하는 용도. 원작 형식 이펙트가 켜졌는지(shenLolVfxActive),
// 재생 중인 시스템 이름·입자 수, 페이지 오류도 출력한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/shen_vfx_shots.js <폴더> [IDLE,Q,W,E,R] [장수=10] [간격 ms=150]
//   SLOW=k: 게임 시계를 k배 느리게(헤드리스가 느려 장면을 놓칠 때) - 기본 1
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'shots';
const SKILLS = (process.argv[3] || 'IDLE,Q,W,E,R').split(',');
const N = Number(process.argv[4] || 10), GAP = Number(process.argv[5] || 150);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const page = await browser.newPage({ viewport: { width: Number(process.env.VW || 960), height: Number(process.env.VH || 600) } });
  const errors = [], logs = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (/LOL VFX|Shen VFX/.test(t)) logs.push(t.slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=shen&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'shen', null, { timeout: 90000 });
  await page.waitForFunction(() => typeof shenLolVfxActive === 'function' && shenLolVfxActive(), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate((z) => {
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    window.__e2e.cameraRig.distance = z;
  }, Number(process.env.ZOOM || 11));
  // QBX·QBZ: Q 검의 출발 자리(LoL 단위, 쉔 기준). 허수아비는 그 가운데에 둔다.
  const ready = await page.evaluate(([slow, qbx, qbz]) => { window.__slow = slow; window.__qbx = qbx; window.__qbz = qbz; return typeof shenLolVfxActive === 'function' ? shenLolVfxActive() : null; }, [Number(process.env.SLOW || 1), Number(process.env.QBX || 420), Number(process.env.QBZ || 0)]);
  const report = { ready, skills: {}, errors, logs };
  for (const sk of SKILLS) {
    await page.waitForFunction(() => { const c = window.controller; return !c._shen.r && !c._dashState && !c._shen.recall; }, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld;
      c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null;
      c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c._shen.kiReadyAt = 0;
      c._shenParkBladeBeside();
      const d = E.dummies[0]; if (d) { d.mesh.position.set(-L(250), 0, -L(250)); d.hp = d.maxHp; }
      E.placedAllies.length = 0;
    }, sk);
    await page.waitForTimeout(500);
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE, d = E.dummies[0];
      const q = c._champData().Q, slow = Number(window.__slow || 1);
      if (!q.__orig) q.__orig = { a: q.bladeSpeedMin, b: q.bladeSpeedMax, c: q.bladeAccel };
      q.bladeSpeedMin = q.__orig.a / slow; q.bladeSpeedMax = q.__orig.b / slow; q.bladeAccel = q.__orig.c / slow / slow;
      const ed = c._champData().E; if (!ed.__orig) ed.__orig = { a: ed.dashSpeedBase, b: ed.dashSpeedMsRatio }; ed.dashSpeedBase = ed.__orig.a / slow; ed.dashSpeedMsRatio = ed.__orig.b / slow;
      if (sk === 'Q') { c._shen.blade = { x: L(window.__qbx), z: L(window.__qbz) }; if (d) d.mesh.position.set(c._shen.blade.x / 2, 0, c._shen.blade.z / 2); c.castAbility('Q', null); } // 검이 허수아비를 지나 쉔에게 온다
      else if (sk === 'QA') { c._shen.blade = { x: -L(550), z: -L(550) }; c.castAbility('Q', null); window.__qa = true; }
      else if (sk === 'W') { c._shen.blade = { x: L(150), z: -L(100) }; c.castAbility('W', new T.Vector3(0, 0, 0)); }
      else if (sk === 'E') c.castAbility('E', d ? d.mesh.position.clone() : new T.Vector3(-L(400), 0, -L(400)));
      else if (sk === 'R') { const ap = new T.Vector3(L(450), 0, -L(250)); const ally = E.createAllyDummy(ap); E.placedAllies.push(ally); ally.hp = ally.maxHp * 0.5; c.castAbility('R', ap.clone()); }
    }, sk);
    const frames = [];
    for (let i = 0; i < N; i++) {
      const t0 = Date.now();
      if (sk === 'QA' && i === 3) await page.evaluate(() => { const c = window.controller, d = window.__e2e.dummies[0]; c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); });
      await page.screenshot({ path: `${OUT}/${sk}_${String(i).padStart(2, '0')}.png` });
      frames.push(await page.evaluate(() => window.lolVfx.systems.map((s) => `${(s.def.particleName || '').replace('Shen_Base_', '')}:${s.emitters.reduce((a, e) => a + e.particles.length, 0)}`).join(' ')));
      const left = GAP - (Date.now() - t0); if (left > 0) await page.waitForTimeout(left);
    }
    report.skills[sk] = frames;
  }
  console.log(JSON.stringify(report, null, 1));
  await browser.close(); srv.close();
})();
