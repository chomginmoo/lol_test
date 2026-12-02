// 152차: 미니언 멈춤·뒤로 걷기 장시간 관찰(헤드리스 Chromium). 실제 게임처럼 웨이브가 계속 나오게 두고(포탑까지 밀고 들어감)
// 0.25초마다 모든 미니언의 위치·대상·웨이포인트를 기록해,
//  - 멈춤: 대상이 없는데 1.0초 넘게 거의 안 움직임(라인 끝 제외)
//  - 뒤로: 대상이 없는데 라인 진행 방향 반대로 0.75초 넘게 걸음
//  - 대상 뒤로: 대상(미니언·챔피언)을 쫓느라 진행 반대로 1.5초 넘게 걸음(정상일 수 있음 - 따로 셈)
// 을 그때의 상태(주변 아군 수, 가까운 구조물, 웨이포인트 번호, 대상)와 함께 보고한다.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/minion_stall_watch.js [관찰 초(실제)] [시작 게임 시각]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const watchSec = Number(process.argv[2] || 120), startT = Number(process.argv[3] || 64.5);
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/index.html${process.env.MATCH ? '?nolobby&match=1' : ''}`, { waitUntil: 'load', timeout: 120000 }); // MATCH=1: 실전(적 봇 챔피언이 라인전을 함)
  await page.waitForFunction(() => window.__e2e, null, { timeout: 120000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  if (process.env.MATCH) await page.evaluate(() => { window.__match = true; });
  if (process.env.PLAYER) await page.evaluate(() => { window.__player = true; });
  if (process.env.PUSH) await page.evaluate(() => { // PUSH=1: 레드 포탑·억제기를 미리 부숴 블루 미니언이 넥서스까지 밀고 들어가는 장면
    const E = window.__e2e; for (const t of [...(E.turrets || []), ...(E.inhibitorBuildings || [])]) if (t && t.team === 'RED' && !t.destroyed) { try { t.hp = 1; E.applyDamageToTurret ? E.applyDamageToTurret(t, 99999, null) : (t.hp = 0); } catch (e) { t.hp = 0; } }
  });
  await page.evaluate((startT) => {
    const E = window.__e2e, c = window.controller;
    for (const d of E.dummies) d.mesh.position.set(200, 0, 200);
    if (!window.__match) c.root.position.set(14, 0, 0);
    E.setGameTimeSec(startT);
    window.__log = [];
    const structs = () => [...(E.turrets || []), ...(E.inhibitorBuildings || []), ...(E.nexusBuildings || [])].filter((s) => s && !s.destroyed && s.hp > 0 && s.mesh);
    if (window.__player) { // PLAYER=1: 플레이어(가렌)가 라인 가운데에서 적 미니언을 치고, 앞뒤로 오가며 미니언을 끌고 다닌다
      c.root.position.set(0, 0, 0);
      let k = 0;
      window.__piv = setInterval(() => {
        k++; const red = E.minions.filter((m) => !m.isDead && m.team === 'RED' && m.mesh);
        if (k % 3 === 0 && red.length) { let best = null, bd = 1e9; for (const m of red) { const d = m.mesh.position.distanceTo(c.root.position); if (d < bd) { bd = d; best = m; } } if (best) c.selectTarget(best); }
        else if (k % 3 === 1) { const a = (k * 0.7) % (Math.PI * 2); c.moveTo(new E.THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6 - 4)); }
        if (c.hp < c.maxHp * 0.3) c.hp = c.maxHp;
      }, 1200);
    }
    window.__iv = setInterval(() => {
      const ms = E.minions.filter((m) => !m.isDead && m.hp > 0 && m.mesh);
      const ss = structs();
      window.__log.push({ t: E.gameNow(), ms: ms.map((m) => {
        const wps = E.getMinionLaneWaypoints(m.team), wi = m.waypointIndex, wp = wps[wi], prev = wps[wi - 1] || null;
        let fx = 0, fz = 0; if (wp) { const from = prev || m.mesh.position; fx = wp.x - from.x; fz = wp.z - from.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; }
        let nearS = null, nd = 1e9; for (const s of ss) { const d = Math.hypot(s.mesh.position.x - m.mesh.position.x, s.mesh.position.z - m.mesh.position.z); if (d < nd) { nd = d; nearS = s; } }
        const allies = ms.filter((o) => o !== m && o.team === m.team && Math.hypot(o.mesh.position.x - m.mesh.position.x, o.mesh.position.z - m.mesh.position.z) < 1.6).length;
        const t = m.attackTarget;
        return { la: m._lastAttackAt || 0, id: m.mesh.uuid.slice(0, 6), team: m.team, type: m.type, x: m.mesh.position.x, z: m.mesh.position.z, wi, nwp: wps.length, fx, fz, off: m.laneOffset || 0,
          tgt: t ? (t.isMinion ? 'minion' : (t.isTurret || t.isStructure || t.structureType || t.type === 'TURRET') ? 'struct' : (t.root ? 'champ' : 'other')) : '',
          tgtD: t && t.mesh ? +Math.hypot(t.mesh.position.x - m.mesh.position.x, t.mesh.position.z - m.mesh.position.z).toFixed(2) : (t && t.root ? +Math.hypot(t.root.position.x - m.mesh.position.x, t.root.position.z - m.mesh.position.z).toFixed(2) : null),
          allies, sD: +nd.toFixed(2), sTeam: nearS ? nearS.team : null, sType: nearS ? (nearS.type || nearS.structureType || '') : '' };
      }) });
    }, 250);
  }, startT);
  for (let s = 0; s < watchSec; s += 10) await page.waitForTimeout(10000);
  const log = await page.evaluate(() => { clearInterval(window.__iv); return window.__log; });
  const byId = new Map();
  for (const snap of log) for (const m of snap.ms) { if (!byId.has(m.id)) byId.set(m.id, []); byId.get(m.id).push({ t: snap.t, ...m }); }
  const events = { stall: [], backward: [], chaseBack: [], tgtStall: [] };
  for (const [id, arr] of byId) {
    let still = null, back = null, cb = null, ts = null;
    for (let i = 1; i < arr.length; i++) {
      const a = arr[i - 1], b = arr[i], dt = (b.t - a.t) / 1000; if (dt <= 0) continue;
      const vx = (b.x - a.x) / dt, vz = (b.z - a.z) / dt, v = Math.hypot(vx, vz), along = vx * b.fx + vz * b.fz;
      const endOfLane = b.wi >= b.nwp;
      if (!b.tgt && !endOfLane && v < 0.25) { still = still || { from: a.t, s: b }; if (b.t - still.from > 1000 && !still.rep) { still.rep = true; events.stall.push({ id, team: b.team, type: b.type, at: +(still.from / 1000).toFixed(1), x: +b.x.toFixed(1), z: +b.z.toFixed(1), wi: b.wi, allies: b.allies, sD: b.sD, sTeam: b.sTeam, sType: b.sType }); } } else still = null;
      if (!b.tgt && !endOfLane && along < -0.4 && v > 0.4) { back = back || { from: a.t }; if (b.t - back.from > 750 && !back.rep) { back.rep = true; events.backward.push({ id, team: b.team, type: b.type, at: +(back.from / 1000).toFixed(1), x: +b.x.toFixed(1), z: +b.z.toFixed(1), wi: b.wi, off: +b.off.toFixed(2), along: +along.toFixed(2), v: +v.toFixed(2), allies: b.allies, sD: b.sD, sTeam: b.sTeam }); } } else back = null;
      if (b.la !== a.la) b._laT = b.t; else b._laT = a._laT ?? a.t; // 마지막으로 공격한 시각(미니언 시계가 달라 값이 바뀐 순간으로 잰다)
      if (b.tgt && v < 0.25 && (b.t - b._laT) > 1500) { ts = ts || { from: a.t }; if (b.t - ts.from > 1500 && !ts.rep) { ts.rep = true; events.tgtStall.push({ id, team: b.team, type: b.type, at: +(ts.from / 1000).toFixed(1), tgt: b.tgt, tgtD: b.tgtD, x: +b.x.toFixed(1), z: +b.z.toFixed(1), allies: b.allies, sD: b.sD }); } } else ts = null;
      if (b.tgt && along < -0.4 && v > 0.4) { cb = cb || { from: a.t }; if (b.t - cb.from > 1500 && !cb.rep) { cb.rep = true; events.chaseBack.push({ id, team: b.team, type: b.type, at: +(cb.from / 1000).toFixed(1), tgt: b.tgt, tgtD: b.tgtD, x: +b.x.toFixed(1), z: +b.z.toFixed(1) }); } } else cb = null;
    }
  }
  // 검산: 이동 표본 수·진행 방향 성분 분포·대상 있는 비율
  const chk = { moveSamples: 0, fwd: 0, back: 0, still: 0, withTgt: 0, total: 0 };
  for (const [, arr] of byId) for (let i = 1; i < arr.length; i++) { const a = arr[i - 1], b = arr[i], dt = (b.t - a.t) / 1000; if (dt <= 0) continue; const vx = (b.x - a.x) / dt, vz = (b.z - a.z) / dt, v = Math.hypot(vx, vz), al = vx * b.fx + vz * b.fz; chk.total++; if (b.tgt) chk.withTgt++; if (v < 0.25) chk.still++; else { chk.moveSamples++; if (al > 0.4) chk.fwd++; else if (al < -0.4) chk.back++; } }
  const gameSec = log.length ? (log[log.length - 1].t - log[0].t) / 1000 : 0;
  console.log(JSON.stringify({ chk, gameSec: +gameSec.toFixed(1), minionsSeen: byId.size, counts: { stall: events.stall.length, backward: events.backward.length, chaseBack: events.chaseBack.length, tgtStall: events.tgtStall.length }, events, errors }, null, 1));
  await browser.close(); srv.close();
})();
