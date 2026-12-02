// 107차: 닐라 원작 이펙트 장면 찍기(헤드리스 Chromium) - 스킬마다 허수아비를 두고 시전한 뒤 일정 간격으로 화면을 찍는다.
// 공식 스킬 영상(ability_0895_*.webm)과 나란히 보며 비교하는 용도. 원작 이펙트가 실제로 켜졌는지(nilahLolVfxActive)와
// 재생 중인 원작 시스템 이름·입자 수, 페이지 오류도 함께 출력한다.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/nilah_vfx_shots.js <폴더> [Q,W,E,R,BA] [찍을 장수=14] [간격 ms=120]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const startServer = require('./server.js');
const OUT = process.argv[2] || 'shots';
const SKILLS = (process.argv[3] || 'Q,W,E,R,BA').split(',');
const N = Number(process.argv[4] || 14), GAP = Number(process.argv[5] || 120);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const page = await browser.newPage({ viewport: { width: Number(process.env.VW || 960), height: Number(process.env.VH || 600) } });
  const errors = [], logs = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (/LOL VFX|Nilah VFX/.test(t)) logs.push(t.slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=nilah&nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'nilah', null, { timeout: 90000 });
  await page.waitForFunction(() => typeof nilahLolVfxActive === 'function' ? nilahLolVfxActive() : (window.lolVfx && Object.keys(window.lolVfx.registry).length > 40), null, { timeout: 60000 }).catch(() => {});
  // 비교용 화면: HUD·체력바를 숨기고 카메라를 영상처럼 가깝게(ZOOM, 기본 10)
  await page.evaluate((z) => {
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    const rig = window.__e2e.cameraRig; rig.distance = z;
  }, Number(process.env.ZOOM || 10));
  const ready = await page.evaluate(() => (typeof nilahLolVfxActive === 'function' ? nilahLolVfxActive() : null));
  const report = { ready, skills: {}, errors, logs };
  for (const sk of SKILLS) {
    // 앞 스킬이 완전히 끝날 때까지(R 마무리 폭발 등이 다음 스킬 장면에 섞이지 않게)
    await page.waitForFunction(() => !window.controller._nilah.rSeq && !window.controller._nilah.eDash, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
    // 자리 잡기: 닐라는 가운데, 허수아비는 오른쪽 위(영상과 같은 배치)
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE;
      for (const s of window.lolVfx.systems) s.dispose(); window.lolVfx.systems = [];
      c.root.position.set(0, 0, 0); c.moveTo && c.moveTo(new T.Vector3(0, 0, 0));
      const d = E.dummies[0]; d.mesh.position.set(-L(330), 0, -L(260)); d.hp = d.maxHp;
      c.skillLevels = Object.assign({}, c.skillLevels, { Q: 5, W: 5, E: 5, R: 3 });
      c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c._nilah.eCharges = 2; c.mp = c.maxMp;
      c.currentTarget = d;
    }, sk);
    await page.waitForTimeout(700);
    // STEP: 스킬의 첫 원작 이펙트가 "만들어지는 순간" 게임과 이펙트 시계를 멈춘다(느린 헤드리스에서 기다리다 앞부분을 놓치지 않게)
    if (process.env.STEP) await page.evaluate((key) => {
      const v = window.lolVfx; if (!v.__origSpawn) v.__origSpawn = v.spawn;
      window.__freezeKey = key;
      v.spawn = function (n, o) { const s = v.__origSpawn.call(v, n, o); if (window.__freezeKey && s && (s.def.particleName || '').endsWith(window.__freezeKey)) { window.__freezeKey = null; v.timeScale = 0; const E = window.__e2e; if (!E.paused) E.togglePause(true); } return s; };
    }, { Q: 'Q_Impact', W: 'W_Spirit', E: 'E_Cas2', R: 'R_CasCircle', RF: 'R_full_explo', BA: 'BA_trail' }[sk]);
    await page.evaluate((sk) => {
      const E = window.__e2e, c = window.controller, d = E.dummies[0], T = E.THREE;
      const tp = d.mesh.position.clone();
      if (sk === 'Q') c._nilahCastQ(tp, true);
      else if (sk === 'W') c._nilahCastW(null, true);
      else if (sk === 'E') { c.currentTarget = d; c._nilahCastE(tp, true); }
      else if (sk === 'R' || sk === 'RF') { const L = E.lolRangeToWorld; d.mesh.position.set(-L(200), 0, -L(150)); c._nilahCastR(true); } // RF: R 마무리(R_full_explo)에서 멈춘다
      else if (sk === 'BA') { c.selectTarget ? c.selectTarget(d) : (c.currentTarget = d); }
      if (sk !== 'BA' && sk !== 'E') c.currentTarget = null; // 평타가 끼어들지 않게
    }, sk);
    const frames = [];
    // STEP=1: 스킬의 첫 원작 이펙트가 나오면 게임을 멈추고 이펙트 엔진만 1/30초씩(STEPN 단계마다 한 장) 진행하며 찍는다(헤드리스가 느려도 정확한 시각)
    const KEY = { Q: 'Q_Impact', W: 'W_Spirit', E: 'E_Cas2', R: 'R_CasCircle', RF: 'R_full_explo', BA: 'BA_trail' }[sk];
    if (process.env.STEP) {
      await page.waitForFunction(() => !window.__freezeKey, null, { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => { const E = window.__e2e; if (!E.paused) E.togglePause(true); const o = document.getElementById('pauseOverlay'); if (o) o.style.display = 'none'; window.lolVfx.timeScale = 0; });
      // SOLO=에미터 이름(쉼표로 여럿): 그 에미터만 보이게(하나씩 살펴볼 때)
      if (process.env.SOLO) await page.evaluate((solo) => { const keep = solo.split(','); for (const s of window.lolVfx.systems) for (const e of s.emitters) e.material.visible = keep.includes(e.def.emitterName); }, process.env.SOLO);
      const per = Number(process.env.STEPN || 3);
      if (process.env.DETAIL) await page.evaluate(() => { window.__vfxDetail = true; });
      for (let i = 0; i < N; i++) {
        await page.waitForTimeout(120);
        await page.screenshot({ path: `${OUT}/${sk}_${String(i).padStart(2, '0')}.png` });
        frames.push(await page.evaluate(() => window.lolVfx.systems.map((s) => `${(s.def.particleName || '').replace('Nilah_Base_', '')}@${s.time.toFixed(2)}:${(window.__vfxDetail ? s.emitters.map((e) => `${e.def.emitterName}=${e.particles.length}${e.particles[0] ? '/' + e.particles[0].age.toFixed(2) + 'a' + (e.particles[0].color[3]).toFixed(2) + 's' + e.particles[0].scale.map((x) => x.toFixed(0)).join('x') : ''}`).join(',') : s.emitters.reduce((a, e) => a + e.particles.length, 0))}`).join(' ')));
        await page.evaluate((per) => { const v = window.lolVfx; v.timeScale = 1; for (let k = 0; k < per; k++) v.update(1 / 30, window.__e2e.camera); v.timeScale = 0; }, per);
      }
      await page.evaluate(() => { const E = window.__e2e; window.lolVfx.timeScale = 1; if (E.paused) E.togglePause(true); });
      report.skills[sk] = frames;
      continue;
    }
    for (let i = 0; i < N; i++) {
      const t0 = Date.now();
      await page.screenshot({ path: `${OUT}/${sk}_${String(i).padStart(2, '0')}.png` });
      frames.push(await page.evaluate(() => window.lolVfx.systems.map((s) => `${(s.def.particleName || '').replace('Nilah_Base_', '')}:${s.emitters.reduce((a, e) => a + e.particles.length, 0)}`).join(' ')));
      const left = GAP - (Date.now() - t0); if (left > 0) await page.waitForTimeout(left);
    }
    report.skills[sk] = frames;
  }
  console.log(JSON.stringify(report, null, 1));
  await browser.close(); srv.close();
})();
