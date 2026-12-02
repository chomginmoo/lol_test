// 150차 장애물·몸 충돌 점검(헤드리스 Chromium): 실패 항목이 있으면 종료 코드 1.
//  1) 포탑 반대편을 찍으면 세 방향(x축·z축·비스듬히) 모두 포탑을 돌아 도착한다. 예전엔 x축·비스듬히에서 6초 넘게 막혔다.
//  2) 포탑 한가운데를 찍으면 포탑 가장자리에서 도착한다(예전엔 영영 도착하지 못하고 달렸다).
//  3) 허수아비 너머를 찍으면 몸을 통과하지 않고 돌아서 도착한다. 허수아비 자리를 찍으면 옆에서 멈춘다.
//  4) 유체화(GHOST) 상태면 허수아비를 그대로 통과한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/obstacle_body_check.js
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
  await page.evaluate(() => { const p = window.controller.root.position; window.__startPos = new window.__e2e.THREE.Vector3(p.x, 0, p.z); });
  const r = await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE, out = {};
    const walk = async (from, to, ms) => {
      c.root.position.copy(from); c.targetPos = null; c.currentTarget = null; c.moveTo(to.clone());
      const t0 = E.gameNow(); let maxStep = 0, last = c.root.position.clone(), minTo = Infinity, sample = [];
      while (E.gameNow() - t0 < ms && c.targetPos) { await E.realWait(40); const p = c.root.position; maxStep = Math.max(maxStep, p.distanceTo(last)); last.copy(p); sample.push(p.clone()); }
      return { arrived: !c.targetPos, sec: +((E.gameNow() - t0) / 1000).toFixed(2), end: c.root.position.clone(), sample };
    };
    const speed = () => window.getFinalMoveSpeed(c.stats);
    c.isUntargetable = true; // 포탑 공격을 받지 않게(몸 충돌 점검 전 해제)
    const t = E.turrets.find((t) => !t.destroyed && t.team === 'RED' && !String(t.type).includes('WELL')) || E.turrets[0];
    const tp = E.getWorldPosition(t).clone(), tr = t.collisionRadius || t.radius;
    out.turret = {};
    for (const [name, dx, dz] of [['x', 1, 0], ['z', 0, 1], ['slant', 1, 0.15]]) {
      const dir = new T.Vector3(dx, 0, dz).normalize();
      const from = tp.clone().addScaledVector(dir, -(tr + L(250))), to = tp.clone().addScaledVector(dir, tr + L(250));
      const w = await walk(from, to, 6000);
      out.turret[name] = { arrived: w.arrived && w.end.distanceTo(to) < L(20), sec: w.sec, straightSec: +(from.distanceTo(to) / speed()).toFixed(2) };
    }
    const from = tp.clone().add(new T.Vector3(-(tr + L(300)), 0, 0));
    const wc = await walk(from, tp.clone(), 4000);
    out.turretCenterClick = { arrived: wc.arrived, edgeGapLol: Math.round((wc.end.distanceTo(tp) - tr - (c.pathingRadius ?? c.collisionRadius)) / L(1)) };
    c.isUntargetable = false;
    // 허수아비
    const start = window.__startPos;
    const a = E.createAllyDummy(start.clone().add(new T.Vector3(0, 0, L(300)))); E.placedAllies.push(a);
    const ap = E.getWorldPosition(a).clone(), sumR = (c.pathingRadius ?? c.collisionRadius) + E.getCollisionRadius(a);
    const wb = await walk(start.clone(), ap.clone().add(new T.Vector3(0, 0, L(300))), 5000);
    const minD = Math.min(...wb.sample.map((p) => Math.hypot(p.x - ap.x, p.z - ap.z)));
    out.dummyPass = { arrived: wb.arrived, minCenterDistLol: Math.round(minD / L(1)), sumRadiiLol: Math.round(sumR / L(1)) };
    const wd = await walk(start.clone(), ap.clone(), 4000);
    out.dummyClick = { arrived: wd.arrived, centerDistLol: Math.round(Math.hypot(wd.end.x - ap.x, wd.end.z - ap.z) / L(1)), sumRadiiLol: Math.round(sumR / L(1)) };
    // 유체화
    E.applyStatus(c, { id: 'e2eGhost', type: 'GHOST', duration: 10, value: 1, source: c });
    const wg = await walk(start.clone(), ap.clone().add(new T.Vector3(0, 0, L(300))), 5000);
    const minG = Math.min(...wg.sample.map((p) => Math.hypot(p.x - ap.x, p.z - ap.z)));
    out.ghostPass = { arrived: wg.arrived, minCenterDistLol: Math.round(minG / L(1)) };
    return out;
  });
  const fails = [];
  for (const [k, v] of Object.entries(r.turret)) if (!v.arrived || v.sec > v.straightSec * 1.4 + 0.3) fails.push(`포탑 돌아가기(${k}): 도착 ${v.arrived}, ${v.sec}s`);
  if (!r.turretCenterClick.arrived || Math.abs(r.turretCenterClick.edgeGapLol) > 30) fails.push('포탑 한가운데 클릭: 가장자리에서 도착하지 않음');
  if (!r.dummyPass.arrived || r.dummyPass.minCenterDistLol < r.dummyPass.sumRadiiLol - 2) fails.push('허수아비 몸을 통과하거나 도착하지 못함');
  if (!r.dummyClick.arrived || r.dummyClick.centerDistLol < r.dummyClick.sumRadiiLol - 2 || r.dummyClick.centerDistLol > r.dummyClick.sumRadiiLol + 40) fails.push('허수아비 자리 클릭: 옆에서 멈추지 않음');
  if (!r.ghostPass.arrived || r.ghostPass.minCenterDistLol > 40) fails.push('유체화 상태에서 허수아비를 통과하지 못함');
  r.errors = errors.filter((e) => !/ERR_TUNNEL|404/.test(e));
  if (r.errors.length) fails.push('페이지 오류');
  r.fails = fails;
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
