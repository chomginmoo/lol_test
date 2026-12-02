// 149차 입력·이동 점검(헤드리스 Chromium, 실제 마우스·키보드): 실패 항목이 있으면 종료 코드 1.
//  1) 오른쪽 버튼을 누른 채 끌면 목적지가 커서를 따라간다(원작). 예전엔 누른 순간 지점으로만 갔다.
//  2) 카메라 고정 상태에서 마우스를 그대로 둔 채 걸은 뒤 Q - 지금 커서 아래 지점 방향으로 나간다. 예전엔 옛 지점으로(61° 어긋남).
//  3) 넓은 기지 쪽 → 좁은 다리 쪽으로 비스듬히 걸어도 벽 밖으로 나가지 않는다. 예전엔 직선 경로가 벽 밖으로 약 670유닛 나갔다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/input_move_check.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 30000 });
  if (await page.evaluate(() => document.getElementById('lobbyOverlay').classList.contains('show'))) { await page.click('#lobbyChampGrid [data-champ="ezreal"]'); await page.click('#lobbyStartBtn'); }
  await page.waitForFunction(() => window.controller && window.controller.championId === 'ezreal', null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const L = (v) => page.evaluate((v) => window.__e2e.lolRangeToWorld(v), v);
  const reset = (x, z) => page.evaluate(([x, z]) => { const c = window.controller; c.root.position.set(x, 0, z); c.targetPos = null; c.currentTarget = null; c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.mp = c.maxMp; c.skillLevels = { Q: 1, W: 1, E: 1, R: 1 }; }, [x, z]);
  const screenOf = (wx, wz) => page.evaluate(([x, z]) => { const E = window.__e2e; const v = new E.THREE.Vector3(x, 0, z).project(E.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, [wx, wz]);
  const start = await page.evaluate(() => { const p = window.controller.root.position; return { x: p.x, z: p.z }; });
  const r = {}, fails = [];

  // 1) 오른쪽 버튼 누른 채 끌기
  await reset(start.x, start.z); await page.waitForTimeout(300);
  const d = await L(500);
  const p1 = await screenOf(start.x + d, start.z), p2 = await screenOf(start.x - d, start.z);
  await page.mouse.move(p1.x, p1.y); await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= 10; i++) { await page.mouse.move(p1.x + (p2.x - p1.x) * i / 10, p1.y + (p2.y - p1.y) * i / 10); await page.waitForTimeout(60); }
  await page.waitForTimeout(250);
  r.heldDragTargetDxLol = await page.evaluate((sx) => { const t = window.controller.targetPos; return t ? Math.round((t.x - sx) / window.__e2e.lolRangeToWorld(1)) : null; }, start.x);
  await page.mouse.up({ button: 'right' });
  if (!(r.heldDragTargetDxLol != null && r.heldDragTargetDxLol < -300)) fails.push('누른 채 끌기: 목적지가 커서를 따라가지 않음');
  // 뗀 뒤에는 더 이상 따라가지 않는다
  await page.waitForTimeout(200);
  const afterUp = await page.evaluate(() => { const t = window.controller.targetPos; return t ? t.x : null; });
  await page.mouse.move(p1.x, p1.y); await page.waitForTimeout(300);
  r.releasedStillFollows = await page.evaluate((x0) => { const t = window.controller.targetPos; return !!(t && x0 != null && Math.abs(t.x - x0) > 1e-3); }, afterUp);
  if (r.releasedStillFollows) fails.push('버튼을 뗀 뒤에도 커서를 따라감');

  // 2) 걸은 뒤 스킬 조준 방향
  await reset(start.x, start.z); await page.waitForTimeout(400);
  const cur = await screenOf(start.x + await L(400), start.z);
  await page.mouse.move(cur.x, cur.y); await page.waitForTimeout(200);
  await page.evaluate((dz) => { const c = window.controller; c.moveTo(new window.__e2e.THREE.Vector3(c.root.position.x, 0, c.root.position.z + dz)); }, await L(700));
  await page.waitForTimeout(3000);
  await page.keyboard.press('KeyQ'); await page.waitForTimeout(250);
  r.skillAimErrorDeg = await page.evaluate(([cx, cy]) => {
    const c = window.controller, p = c.root.position, g = window.getGroundPoint(cx, cy);
    const want = Math.atan2(g.x - p.x, g.z - p.z), fwd = new window.__e2e.THREE.Vector3(0, 0, 1).applyQuaternion(c.root.quaternion), got = Math.atan2(fwd.x, fwd.z);
    let diff = Math.abs(got - want) * 180 / Math.PI; if (diff > 180) diff = 360 - diff;
    return +diff.toFixed(1);
  }, [cur.x, cur.y]);
  if (!(r.skillAimErrorDeg < 5)) fails.push(`걸은 뒤 Q 방향이 커서와 ${r.skillAimErrorDeg}° 어긋남`);

  // 3) 벽 밖으로 걸어 나가지 않기
  r.wall = await page.evaluate(async () => {
    const E = window.__e2e, M = E.howlingAbyssMap, T = E.THREE, L = E.lolRangeToWorld, c = window.controller;
    const edge = (z) => M.clampPosition(new T.Vector3(1e6, 0, z)).x;
    const prof = []; for (let z = M.laneMinZ * 0.98; z <= M.laneMaxZ * 0.98; z += (M.laneMaxZ - M.laneMinZ) / 200) prof.push([z, edge(z)]);
    let worst = null;
    for (const [za, xa] of prof) for (const [zb, xb] of prof) {
      if (Math.abs(za - zb) > L(4000)) continue; // 걷는 시간이 너무 길지 않게(4,000유닛 이하 경로 중 가장 많이 벗어나는 것)
      const A = new T.Vector3(xa * 0.99, 0, za), B = new T.Vector3(xb * 0.99, 0, zb);
      for (let k = 1; k < 20; k++) { const P = A.clone().lerp(B, k / 20); const out = P.x - edge(P.z); if (out > 0 && (!worst || out > worst.out)) worst = { out, A, B }; }
    }
    if (!worst) return { predictedOutLol: 0, walkedMaxOutsideLol: 0 };
    c.isUntargetable = true; c.root.position.copy(worst.A); c.targetPos = null; c.moveTo(worst.B.clone());
    let maxOut = 0; const t0 = E.gameNow(), limitMs = (worst.A.distanceTo(worst.B) / window.getFinalMoveSpeed(c.stats)) * 1500 + 3000;
    while (E.gameNow() - t0 < limitMs && c.targetPos) { await E.realWait(40); const p = c.root.position; maxOut = Math.max(maxOut, p.x - edge(p.z)); }
    const arrived = !c.targetPos && c.root.position.distanceTo(worst.B) < L(30);
    c.isUntargetable = false;
    return { predictedOutLol: Math.round(worst.out / L(1)), walkedMaxOutsideLol: Math.round(maxOut / L(1)), arrived};
  });
  if (r.wall.walkedMaxOutsideLol > 1) fails.push(`벽 밖으로 ${r.wall.walkedMaxOutsideLol}유닛 나감`);
  if (r.wall.predictedOutLol > 0 && !r.wall.arrived) fails.push('벽을 따라 목적지에 도착하지 못함');

  r.errors = errors.filter((e) => !/ERR_TUNNEL|404/.test(e));
  if (r.errors.length) fails.push('페이지 오류');
  r.fails = fails;
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
