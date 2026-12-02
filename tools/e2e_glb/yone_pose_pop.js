// 128차: 요네 자세 튐(모션 연결 끊김) 정밀 점검 - 가상 시간으로 33ms(30fps)씩 정확히 진행하며 매 프레임 주요 뼈의
// 골반 기준 위치(모델 좌표, 루트 이동 제외)를 기록하고, 클립이 바뀌는 프레임에서 앞뒤 프레임보다 자세가 크게 튀면 보고한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/yone_pose_pop.js <시나리오>   (가상 시간은 되돌릴 수 없어 장면 하나씩 실행: for s in q1 q1Move ...; do ...; done)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const only = process.argv.slice(2);
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 480, height: 300 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.addInitScript(() => { try { localStorage.setItem('lolsim.options.v1', JSON.stringify({ autoAttack: false })); } catch (e) {} });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'yone'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'yone', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const c = window.controller, T = window.__e2e.THREE, names = /^(R_Hand|L_Hand|Head|Sword|GhostSword|L_Foot|R_Foot|Spine2|R_Forearm|L_Forearm)$/i;
    const bones = []; let pel = null; c.model.traverse((o) => { if (o.isBone && names.test(o.name)) bones.push(o); if (o.isBone && /^pelvis$/i.test(o.name)) pel = o; });
    const inv = new T.Matrix4(), v = new T.Vector3(), pv = new T.Vector3();
    window.__poseNow = () => {
      c.model.updateMatrixWorld(true); inv.copy(c.model.matrixWorld).invert();
      if (pel) { pel.getWorldPosition(pv); pv.applyMatrix4(inv); } else pv.set(0, 0, 0);
      return bones.map((b) => { b.getWorldPosition(v); v.applyMatrix4(inv); return [v.x - pv.x, v.y, v.z - pv.z]; });
    };
    window.__boneNames = bones.map((b) => b.name);
  });
  const reset = () => page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    for (const b of [...E.enemyBots]) E.removeEnemyBot(b);
    for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; }
    if (c._yone && c._yone.eSpirit && c._yoneRecastE) { c._yone.eSpirit.recastLockedUntil = 0; c._yoneRecastE(); await E.realWait(400); }
    c._clearActionTimers && c._clearActionTimers(); if (c.sequencePlayer && c.sequencePlayer.isPlaying) c.sequencePlayer.stop();
    c.currentActionKey = null; c.currentPhase = null; c.targetPos = null; c.currentTarget = null; c.attackOrderActive = false; c.pendingMove = null; c.pendingCast = null;
    c.champLevel = 11; c.skillLevels = { Q: 5, W: 3, E: 3, R: 2 }; if (c._yone) { c._yone.qStacks = 0; } c.recomputeStats(); c.hp = c.maxHp; c.mp = c.maxMp; c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.statusEffects = [];
    c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0); c.setState('IDLE'); c._returnToLocomotion && c._returnToLocomotion();
    const b = await E.spawnEnemyBot('darius', { position: new T.Vector3(L(250), 0, L(0)), difficulty: 'easy' });
    b.itemBonusMaxHp = 50000; b.recomputeStats(); b.hp = b.maxHp; b.brain._lane = () => null; b.brain._fight = () => null; b.brain._retreat = () => null; b.targetPos = null;
    window.__bot = b; await E.realWait(900);
  });
  const cdp = await page.context().newCDPSession(page);
  const advance = (ms) => new Promise((res) => { cdp.once('Emulation.virtualTimeBudgetExpired', () => res()); cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms }); });
  const V = (x, z) => `new window.__e2e.THREE.Vector3(window.__e2e.lolRangeToWorld(${x}), 0, window.__e2e.lolRangeToWorld(${z}))`;
  const T = (x, z) => `window.__e2e.getWorldPosition(window.__bot).clone()`;
  const SC = {
    q1: `c.castAbility('Q', ${T()})`,
    q1Move: `c.moveTo(${V(-400, 300)}); setTimeout(() => c.castAbility('Q', ${T()}), 250)`,
    q1Q2: `c.castAbility('Q', ${T()}); setTimeout(() => { c.cooldowns.Q = 0; c.castAbility('Q', ${T()}); }, 600)`,
    q3: `c._yone.qStacks = 2; c._yone.qStackExpiresAt = performance.now() + 6000; c.castAbility('Q', ${V(600, 0)})`,
    q3Move: `c._yone.qStacks = 2; c._yone.qStackExpiresAt = performance.now() + 6000; c.castAbility('Q', ${V(600, 0)}); setTimeout(() => c.moveTo(${V(300, 500)}), 500)`,
    w: `c.castAbility('W', ${T()})`,
    wMove: `c.moveTo(${V(-300, -400)}); setTimeout(() => c.castAbility('W', ${T()}), 250)`,
    eIdle: `c.castAbility('E', ${V(-300, 200)}); setTimeout(() => { c._yone.eSpirit.recastLockedUntil = 0; c.castAbility('E'); }, 1300)`,
    eMove: `c.castAbility('E', ${V(-300, 200)}); setTimeout(() => c.moveTo(${V(-600, 600)}), 500); setTimeout(() => { c._yone.eSpirit.recastLockedUntil = 0; c.castAbility('E'); }, 1300); setTimeout(() => c.moveTo(${V(400, -400)}), 1700)`,
    r: `c.castAbility('R', ${V(700, 0)})`,
    rMove: `c.moveTo(${V(-300, 400)}); setTimeout(() => c.castAbility('R', ${V(700, 0)}), 250); setTimeout(() => c.moveTo(${V(900, 500)}), 900)`,
    attack: `c.selectTarget(window.__bot)`,
    attackMove: `c.selectTarget(window.__bot); setTimeout(() => c.moveTo(${V(-500, 300)}), 1100)`,
    moveStop: `c.moveTo(${V(-300, 0)})`,
  };
  const FR = { q1: 45, q1Move: 50, q1Q2: 60, q3: 70, q3Move: 75, w: 60, wMove: 55, eIdle: 120, eMove: 110, r: 80, rMove: 80, attack: 90, attackMove: 90, moveStop: 60 };
  const report = {};
  for (const [name, code] of Object.entries(SC)) {
    if (only.length && !only.includes(name)) continue;
    await reset();
    await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
    await page.evaluate(new Function(`const c = window.controller; ${code};`));
    const rows = [];
    for (let i = 0; i < FR[name]; i++) {
      await advance(33);
      rows.push(await page.evaluate(() => { const c = window.controller, a = c.currentAction; const acts = c.mixer && c.mixer._actions ? c.mixer._actions.filter((x) => x.isRunning() && x.getEffectiveWeight() > 0.01).map((x) => x.getClip().name.slice(0, 14) + '@' + x.time.toFixed(2) + 'w' + x.getEffectiveWeight().toFixed(2)) : []; return { acts, clip: c.currentClipKey || (a && a.getClip && a.getClip().name) || '', seq: !!(c.sequencePlayer && c.sequencePlayer.isPlaying), st: c.state, p: window.__poseNow() }; }));
    }
    await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pauseIfNetworkFetchesPending', budget: 0 }).catch(() => {});
    const d = rows.map((r, i) => (i === 0 ? 0 : r.p.reduce((s, b, k) => s + Math.hypot(b[0] - rows[i - 1].p[k][0], b[1] - rows[i - 1].p[k][1], b[2] - rows[i - 1].p[k][2]), 0) / r.p.length * 100));
    const pops = [];
    for (let i = 2; i < rows.length - 1; i++) {
      const near = [d[i - 2], d[i - 1], d[i + 1], d[i + 2] ?? d[i + 1]].sort((a, b) => a - b), ref = Math.max(near[2], 1.5);
      const switched = rows[i].clip !== rows[i - 1].clip || rows[i - 1].clip !== (rows[i - 2] || {}).clip;
      if (d[i] > ref * 2.2 && d[i] > 4) pops.push({ f: i, d: +d[i].toFixed(1), ref: +ref.toFixed(1), from: rows[i - 1].clip, to: rows[i].clip, switched });
    }
    const seqs = []; for (const r of rows) if (seqs[seqs.length - 1] !== r.clip) seqs.push(r.clip);
    report[name] = { clips: seqs, pops, maxD: +Math.max(...d).toFixed(1) };
    console.log(name.padEnd(11), seqs.join(' > '));
    for (const p of pops) console.log('   POP f' + p.f, p.d, '(주변', p.ref + ')', p.from, '→', p.to, p.switched ? '[전환]' : '');
    if (process.env.POSE_DEBUG) for (const p of pops) for (let k = Math.max(0, p.f - 3); k <= Math.min(rows.length - 1, p.f + 2); k++) console.log('      f' + k, d[k].toFixed(1), rows[k].acts.join(' | '));
  }
  console.log(JSON.stringify({ errors }));
  await browser.close(); srv.close();
})();
