// 113차: 조작 반응 측정(숫자만). 실제 마우스·키보드 입력(Playwright)으로:
//  - 오른쪽 클릭 → 이동 목표가 정해지기까지 / 캐릭터가 실제로 움직이기 시작하기까지(ms, 프레임 수)
//  - 이동 중 반대 방향 클릭 → 방향이 바뀌기까지
//  - 스킬 키(Q) → 시전 동작 시작까지, 평타 명령(적 클릭) → 공격 시작까지
//  - 연속 입력: 스킬 두 개를 50ms 간격으로 → 둘 다 시전됐는지(입력 누락)
// 소프트웨어 GL이라 프레임 간격이 길다 - "프레임 수"를 같이 본다(1프레임 안에 반영되면 입력 처리 쪽 지연은 없는 것).
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/input_latency_probe.js [챔피언=garen]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const champ = process.argv[2] || 'garen';
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.addInitScript(() => { try { localStorage.setItem('lolsim.options.v1', JSON.stringify({ autoAttack: false })); } catch (e) {} });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); }, champ);
  await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 60000 }); await page.waitForTimeout(1200);
  // 프레임 기록기: rAF마다 시각·위치·상태·동작 키
  await page.evaluate(() => { window.__fr = []; const c = () => window.controller; const f = () => { const k = c(); window.__fr.push([performance.now(), k.root.position.x, k.root.position.z, !!k.targetPos, k.currentActionKey || '', k.state]); if (window.__fr.length > 4000) window.__fr.shift(); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  // 입력 이벤트가 페이지에 도착한 시각(자동화 도구의 왕복 시간을 빼고 잰다)
  await page.evaluate(() => { window.__inAt = 0; const mark = () => { window.__inAt = performance.now(); }; window.addEventListener('pointerdown', mark, true); window.addEventListener('keydown', mark, true); });
  const fromInput = (pred) => page.evaluate((src) => { const p = new Function('f', 'return ' + src); const t0 = window.__inAt; const fr = window.__fr.filter((f) => f[0] >= t0); const i = fr.findIndex((f) => p(f)); return i < 0 ? null : { ms: Math.round(fr[i][0] - t0), frames: i + 1 }; }, pred.toString().replace(/^\(?f\)?\s*=>\s*/, ''));
  const screenOf = (dx, dz) => page.evaluate(([dx, dz]) => { const E = window.__e2e, c = window.controller; const v = c.root.position.clone().add(new E.THREE.Vector3(E.lolRangeToWorld(dx), 0, E.lolRangeToWorld(dz))); v.project(E.camera); const r = E.renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }, [dx, dz]);
  const stamp = () => page.evaluate(() => performance.now());
  const after = (t0, pred) => page.evaluate(([t0, src]) => { const p = new Function('f', 'return ' + src); const fr = window.__fr.filter((f) => f[0] >= t0); const i = fr.findIndex((f) => p(f)); return i < 0 ? null : { ms: Math.round(fr[i][0] - t0), frames: i + 1, frameMs: fr.length > 1 ? Math.round((fr[fr.length - 1][0] - fr[0][0]) / (fr.length - 1)) : null }; }, [t0, pred.toString().replace(/^\(?f\)?\s*=>\s*/, '')]);
  const out = { champ };
  // 1) 이동
  await page.evaluate(() => { const c = window.controller; c.root.position.set(0, 0, 0); c.targetPos = null; });
  await page.waitForTimeout(300);
  let p = await screenOf(400, 0); let t0 = await stamp();
  const x0 = await page.evaluate(() => window.controller.root.position.x);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForTimeout(600);
  out.moveOrder = await after(t0, (f) => f[3]);
  out.moveOrderFromInput = await fromInput((f) => f[3]);
  out.moveStart = await page.evaluate(([t0, x0]) => { const fr = window.__fr.filter((f) => f[0] >= t0); const i = fr.findIndex((f) => Math.abs(f[1] - x0) > 1e-3); return i < 0 ? null : { ms: Math.round(fr[i][0] - t0), frames: i + 1 }; }, [t0, x0]);
  // 2) 방향 전환
  p = await screenOf(-400, 0); t0 = await stamp();
  const xr = await page.evaluate(() => window.controller.root.position.x);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForTimeout(600);
  out.reverse = await page.evaluate(([t0, xr]) => { const fr = window.__fr.filter((f) => f[0] >= t0); let prev = xr; for (let i = 0; i < fr.length; i++) { if (fr[i][1] < prev - 1e-4) return { ms: Math.round(fr[i][0] - t0), frames: i + 1 }; prev = fr[i][1]; } return null; }, [t0, xr]);
  // 3) 스킬 키
  await page.evaluate(() => { const c = window.controller; c.targetPos = null; c.cooldowns.Q = 0; c.mp = c.maxMp; });
  await page.waitForTimeout(300);
  p = await screenOf(300, 0); await page.mouse.move(p.x, p.y); t0 = await stamp();
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(500);
  out.skillQ = await after(t0, (f) => f[4] && !/^attack/.test(f[4]) || /CAST/.test(f[5]));
  out.skillQFromInput = await fromInput((f) => f[4] && !/^attack/.test(f[4]) || /CAST/.test(f[5]));
  out.qCooldownStarted = await page.evaluate(() => window.controller.cooldowns.Q > 0 || !!window.controller._garen);
  // 4) 평타 명령(적 봇 클릭)
  await page.evaluate(async () => { const E = window.__e2e, c = window.controller; c.currentTarget = null; c.attackOrderActive = false; const b = await E.spawnEnemyBot('garen', { position: c.root.position.clone().add(new E.THREE.Vector3(E.lolRangeToWorld(140), 0, 0)), difficulty: 'easy' }); E.applyStatus(b, { id: 'h', type: 'STUN', duration: 10 }); window.__tb = b; });
  await page.waitForTimeout(800);
  p = await page.evaluate(() => { const E = window.__e2e, b = window.__tb; const v = b.root.position.clone().add(new E.THREE.Vector3(0, E.lolRangeToWorld(60), 0)); v.project(E.camera); const r = E.renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; });
  t0 = await stamp();
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForTimeout(800);
  out.attackStart = await after(t0, (f) => /^(attack|crit)/i.test(f[4]));
  out.attackStartFromInput = await fromInput((f) => /^(attack|crit)/i.test(f[4]));
  // 5) 연속 입력(W 바로 뒤 E, 50ms)
  await page.evaluate(() => { const c = window.controller; c.cooldowns.W = 0; c.cooldowns.E = 0; c.mp = c.maxMp; c.currentTarget = null; c.attackOrderActive = false; });
  await page.waitForTimeout(800);
  await page.keyboard.press('KeyW'); await page.waitForTimeout(50); await page.keyboard.press('KeyE');
  await page.waitForTimeout(700);
  out.burstInputs = await page.evaluate(() => ({ W: window.controller.cooldowns.W > 0, E: window.controller.cooldowns.E > 0 }));
  out.errors = [...new Set(errors)];
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
