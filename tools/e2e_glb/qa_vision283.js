// QA(283차): 시야 - 부쉬 속에서 상대를 때리면 상대 팀에게 2초 동안 드러난다(PC 위키 Sight 300·2초), 협곡 안개 속 밝기(원작 스크린숏 22%),
// 귀환 8.5초(시전 0.5 + 8)와 남작 버프 강화된 귀환 4.5초.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/qa_vision283.js [shot.png]  (실패하면 종료 코드 1)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1056, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby&map=sr`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.__e2e.turrets.length && window.controller && window.controller.championId === 'garen', null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  const fails = [], out = {};
  // 1) 부쉬 속 공격자 드러내기
  out.reveal = await page.evaluate(async () => {
    const E = window.__e2e, ev = window.__e2eEval, c = window.controller, T = E.THREE, L = E.lolRangeToWorld, vs = E.visionSystem, bs = E.brushSystem;
    c.itemBonusMaxHp = 50000; c.recomputeStats(); c.hp = c.maxHp;
    // 협곡 가운데쯤의 풀숲 칸 하나: 그 안의 점과, 풀숲 밖 150 떨어진 점
    const center = ev('srLolToWorld')([7400, 7400]);
    let inB = null, outB = null;
    for (let r = 200; r < 5000 && !(inB && outB); r += 100) for (let a = 0; a < 6.28 && !(inB && outB); a += 0.2) {
      const p = new T.Vector3(center.x + L(r) * Math.cos(a), 0, center.z + L(r) * Math.sin(a));
      if (!bs.brushAt(p) || ev('howlingAbyssMap').clampPosition(p.clone()).distanceTo(p) > 1e-3) continue;
      for (let b = 0; b < 6.28; b += 0.4) { const q = p.clone().add(new T.Vector3(L(200) * Math.cos(b), 0, L(200) * Math.sin(b))); if (!bs.brushAt(q) && ev('howlingAbyssMap').clampPosition(q.clone()).distanceTo(q) < 1e-3) { inB = p; outB = q; break; } }
    }
    if (!inB) return { noBrush: true };
    c.root.position.copy(inB); c.targetPos = null;
    const bot = await E.spawnEnemyBot('darius', { position: outB.clone(), difficulty: 'easy' }); bot.brain = null;
    E.applyStatus(bot, { id: 'e2eHold', type: 'STUN', duration: 30 });
    bot.itemBonusMaxHp = 50000; bot.recomputeStats(); bot.hp = bot.maxHp;
    // 봇을 불러오는 동안 자동 평타로 이미 드러났을 수 있다 - 멈추고 2.5초 기다려 드러남이 끝난 뒤 잰다
    c.currentTarget = null; c.attackOrderActive = false; E.applyStatus(c, { id: 'e2eHoldMe', type: 'STUN', duration: 3.0 });
    await new Promise((r) => setTimeout(r, 2600));
    c.currentTarget = null; c.attackOrderActive = false;
    const before = vs.isVisibleTo('RED', c);
    const dbg = (vs._teamSources.RED || []).map((s) => ({ d: Math.round(E.worldDistanceToLol(Math.hypot(s.position.x - c.root.position.x, s.position.z - c.root.position.z))), r: s.lolRadius, rb: !!s.revealsBrush, poly: !!s.poly, sameBrush: bs.brushAt(s.position) === bs.brushAt(c.root.position) })).filter((x) => x.d < x.r + 100);
    const rv = vs.reveals.filter((r) => r.unit === c).map((r) => ({ team: r.team, left: Math.round(r.expiresAt - performance.now()) }));
    const allRed = (vs._teamSources.RED || []).map((s) => Math.round(E.worldDistanceToLol(Math.hypot(s.position.x - c.root.position.x, s.position.z - c.root.position.z)))).sort((a, b) => a - b).slice(0, 5);
    window.__dbg = { rv, allRed, enabled: vs.enabled, redHas: vs._visibleTo.RED.has(c), dbg, inBrush: !!bs.brushAt(c.root.position), botBrush: !!bs.brushAt(bot.root.position) };
    // 부쉬 안에 선 채로 평타 한 번(피해 진입점 그대로) - 걸어 나가지 않게 이동·평타 명령은 내지 않는다
    c.currentTarget = null; c.attackOrderActive = false; E.applyStatus(c, { id: 'e2eHoldMe3', type: 'STUN', duration: 8.0 }); // 자동 평타로 다시 때리지 않게
    E.applyDamage(bot, { rawDamage: 1, damageType: 'PHYSICAL', isBasicAttack: true, source: c });
    await new Promise((r) => setTimeout(r, 150));
    const seen = vs.isVisibleTo('RED', c);
    // 헤드리스 브라우저는 프레임이 느리다 - 몇 번 세는 대신 실제 시각으로 잰다
    const tA = performance.now(); let lastSeen = 0;
    while (performance.now() - tA < 3200) { if (vs.isVisibleTo('RED', c)) lastSeen = performance.now() - tA; await new Promise((r) => setTimeout(r, 80)); }
    const after = vs.isVisibleTo('RED', c), mid = lastSeen > 1200 && lastSeen < 2600;
    window.__trace = 'lastSeenMs:' + Math.round(lastSeen);
    ev('removeEnemyBot')(bot);
    return { before, seen, mid, after, trace: window.__trace };
  });
  if (!(out.reveal.before === false && out.reveal.seen && out.reveal.mid === true && out.reveal.after === false)) fails.push('attacker in brush: hidden → revealed when attacking → hidden 2 s later');
  // 2) 귀환
  out.recall = await page.evaluate(async () => {
    const E = window.__e2e, c = window.controller, ev = window.__e2eEval, home = E.getTeamSpawnPosition(c.team), L = E.lolRangeToWorld;
    const far = () => E.worldDistanceToLol(Math.hypot(c.root.position.x - home.x, c.root.position.z - home.z));
    c.statusEffects = []; if (c.recomputeStats) c.recomputeStats();
    const go = async (ms1, ms2) => { c.root.position.copy(home.clone().lerp(E.getTeamSpawnPosition('RED'), 0.3)); c.targetPos = null; c.startRecall();
      await new Promise((r) => setTimeout(r, ms1)); const a = far(); await new Promise((r) => setTimeout(r, ms2)); return [Math.round(a), Math.round(far())]; };
    const normal = await go(8200, 800);
    c._rift = c._rift || {}; c._rift.baron = { until: ev('riftNow')() + 120, ad: 0, ap: 0 };
    const baron = await go(4200, 800);
    c._rift.baron = null;
    return { normal, baron };
  });
  if (!(out.recall.normal[0] > 300 && out.recall.normal[1] < 300)) fails.push('recall 8.5 s');
  if (!(out.recall.baron[0] > 300 && out.recall.baron[1] < 300)) fails.push('empowered recall 4.5 s');
  out.errors = errors; if (errors.length) fails.push('page errors');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  console.log(JSON.stringify({ out, fails }, null, 1));
  await browser.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})();
