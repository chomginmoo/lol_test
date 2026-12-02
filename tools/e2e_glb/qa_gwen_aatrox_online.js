// QA(110차): 온라인 대전에서 그웬·아트록스 - 참가자가 스킬을 쓰면 방장이 판정하고, 참가자 화면에 상태·메시(안개·바늘·사슬)가 맞게 오는지.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 CHAMP=gwen|aatrox|darius|garen|yone node tools/e2e_glb/qa_gwen_aatrox_online.js
// (아래 머리는 qa_online_feel.js와 같은 방 만들기·픽 흐름)
// 원래 설명: 온라인 대전 체감 점검 - 참가자 화면을 프레임마다 기록해 "덜컥거림"을 숫자로 잰다.
//  A) 내 챔피언 걷기(긴 직선·맵 밖 클릭·미니언 무리 통과): 보정 횟수·순간 이동·뒤로 밀림·멈춘 뒤 방장 자리와의 차이
//  B) 상대 챔피언 걷기(방장이 왕복): 참가자 화면에서 멈칫(속도 30% 미만)·튐(250% 초과) 프레임 비율, 걷기/대기 동작 어긋남
//  C) 걷는 중 둔화·기절(풀리면 기억한 이동을 이어 감)
//  D) 미니언 공격(추격 → 평타)
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 [LAG=60] node tools/e2e_glb/qa_online_feel.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const startServer = require('./server.js');
const { createRelayServer } = require(path.resolve(__dirname, '../../server/relay.js'));
const LAG = Number(process.env.LAG || 60);
const CHAMP = process.env.CHAMP || 'gwen';
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const relay = createRelayServer({ lagMs: LAG }); await new Promise((r) => relay.listen(0, '127.0.0.1', r));
  const wsUrl = `ws://127.0.0.1:${relay.address().port}/ws`;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (champ, tag) => {
    const page = await (await browser.newContext({ viewport: { width: Number(process.env.VW || 640), height: Number(process.env.VH || 400) } })).newPage();
    page.on('pageerror', (e) => errors.push(tag + ': ' + e.message.slice(0, 200)));
    await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
    await page.evaluate((id) => { const s = document.getElementById('libraryChampSelect'); s.value = id; s.dispatchEvent(new Event('change')); }, champ);
    await page.waitForFunction((id) => window.controller && window.controller.championId === id, champ, { timeout: 60000 });
    await page.waitForTimeout(800);
    return page;
  };
  const host = await open('garen', 'host'), guest = await open(CHAMP, 'guest');
  const r = { lag: LAG }, fails = [];
  const check = (name, ok) => { r[name] = !!ok; if (!ok) fails.push(name); };
  const realWait = (p, ms) => p.evaluate((ms) => window.__e2e.realWait(ms), ms);
  await host.evaluate((u) => window.netHostCreateRoom(u, '방장'), wsUrl);
  await host.waitForFunction(() => window.netState && window.netState.code, null, { timeout: 10000 });
  const code = await host.evaluate(() => window.netState.code);
  await guest.evaluate(([u, c]) => window.netGuestJoin(u, c, '참가자'), [wsUrl, code]);
  await host.waitForFunction(() => window.netState.pick, null, { timeout: 15000 });
  await guest.waitForFunction(() => window.netState && window.netState.pick, null, { timeout: 15000 });
  await realWait(guest, 3 * LAG + 300);
  await guest.evaluate(() => window.netPickLock()); await host.evaluate(() => window.netPickLock());
  await guest.waitForFunction(() => window.netState && window.netState.ready, null, { timeout: 90000 });
  await host.waitForFunction(() => window.netState && window.netState.guestReady && !window.netState.locked, null, { timeout: 30000 });
  await guest.waitForFunction(() => !window.netState.locked, null, { timeout: 15000 });
  for (const p of [host, guest]) await p.evaluate(() => { const b = window.__e2e.brushSystem; if (b && b.brushes) b.brushes.length = 0; });
  await host.evaluate(() => {
    const E = window.__e2e, L = E.lolRangeToWorld, c = window.controller, b = E.enemyBots[0];
    E.setGameTimeSec(5); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.minions.length = 0;
    c.itemBonusMaxHp = 20000; c.recomputeStats(); c.hp = c.maxHp;
    c.root.position.set(L(300), 0, 0); c.targetPos = null; b.root.position.set(L(-300), 0, 0); b.targetPos = null;
    b.skillLevels = { Q: 5, W: 5, E: 5, R: 1 }; b.mp = b.maxMp;
  });
  await realWait(guest, 1500 + 4 * LAG);
  const L1 = await guest.evaluate(() => window.__e2e.lolRangeToWorld(1));
  const cast = (slot, x) => guest.evaluate(([s, x]) => window.gameSession.submit(x == null ? { type: 'cast', slot: s } : { type: 'cast', slot: s, point: { x, y: 0, z: 0 } }), [slot, x == null ? null : x * L1]);
  const hostHp = () => host.evaluate(() => window.controller.hp);
  const bot = (fn) => host.evaluate(fn);
  r.champ = await guest.evaluate(() => window.controller.championId);
  check('guest plays ' + CHAMP, r.champ === CHAMP);
  if (CHAMP === 'darius') { // 114차: 다리우스 원작 텍스처 이펙트가 참가자 화면에도 만들어지는가(netMirror via → 참가자 쪽 _dariusFx)
    const m0 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    await cast('Q'); await realWait(guest, 500 + 4 * LAG);
    const m1 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    await realWait(guest, 900);
    const hp0 = await hostHp();
    r.dariusQ = { m0, m1 };
    check('guest Q (Darius): windup ring / swing / hit effects are mirrored to the guest', m1 > m0);
  } else if (CHAMP === 'yone') { // 120차: 요네 원작 텍스처 이펙트(Q 찌르기·W 베기)가 참가자 화면에도 만들어지는가
    await host.evaluate(() => { const c = window.controller; c.root.position.set(window.__e2e.lolRangeToWorld(-50), 0, 0); c.targetPos = null; });
    await realWait(guest, 300 + 4 * LAG);
    const m0 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    await cast('Q', 300); await realWait(guest, 700 + 4 * LAG);
    const m1 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    await realWait(guest, 1500);
    const mw0 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0); // 살아 있는 복제 수(효과가 끝나면 줄어든다)
    await cast('W', 300);
    // W는 시전 시간 0.5초 뒤 베기(이펙트 0.7초) - 2초 동안 살아 있는 복제 수의 최댓값을 본다.
    const m2 = await guest.evaluate(async () => { let mx = 0; const t0 = performance.now(); while (performance.now() - t0 < 2000) { mx = Math.max(mx, window.netState.mirrors ? window.netState.mirrors.size : 0); await window.__e2e.realWait(50); } return mx; });
    r.yone = { m0, m1, mw0, m2 };
    check('guest Q/W (Yone): stab / slash effects are mirrored to the guest', m1 > m0 && m2 > mw0);
  } else if (CHAMP === 'garen') { // 115차: 가렌 원작 텍스처 이펙트(W 빛기둥·바닥 빛, E 회전 고리)가 참가자 화면에도 만들어지는가
    const m0 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    await cast('W'); await realWait(guest, 400 + 4 * LAG);
    const m1 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    await cast('E'); await realWait(guest, 400 + 4 * LAG);
    const m2 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    r.garen = { m0, m1, m2 };
    check('guest W/E (Garen): pillar / ground glow / spin ring effects are mirrored to the guest', m1 > m0 && m2 > m1);
  } else if (CHAMP === 'gwen') {
    // Q: 방장 가렌(앞 600)이 맞고, 쿨이 참가자에게 보인다
    await host.evaluate(() => { const c = window.controller; c.root.position.set(window.__e2e.lolRangeToWorld(50), 0, 0); c.targetPos = null; }); // 그웬 Q는 앞 465까지 - 400 거리로
    await realWait(guest, 300 + 4 * LAG);
    let hp0 = await hostHp(); await cast('Q', 300); await realWait(guest, 1200 + 4 * LAG);
    r.Q = { dmg: Math.round(hp0 - await hostHp()), guestCd: await guest.evaluate(() => window.controller.cooldowns.Q > 0) };
    check('guest Q: host Garen takes damage, guest sees the cooldown', r.Q.dmg > 20 && r.Q.guestCd);
    await host.evaluate(() => { const c = window.controller; c.root.position.set(window.__e2e.lolRangeToWorld(300), 0, 0); c.targetPos = null; }); // 안개(반경 480) 밖 600 거리로 되돌린다
    await realWait(guest, 300 + 4 * LAG);
    // W: 방장 쪽 안개 상태가 참가자 내부 상태로, 안개 메시가 참가자 화면에 복제
    const m0 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    await cast('W'); await realWait(guest, 600 + 4 * LAG);
    r.W = { host: await bot(() => !!window.__e2e.enemyBots[0]._gwen.mist), guest: await guest.evaluate(() => !!(window.controller._gwen || {}).mist),
      m1: await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0), m0,
      hostCantTarget: await host.evaluate(() => { const b = window.__e2e.enemyBots[0]; return !window.__e2e.getAllEnemyUnits(window.controller).includes(b); }) };
    check('guest W: mist state synced to the guest, mist mesh mirrored, host Garen outside cannot target Gwen', r.W.host && r.W.guest && r.W.m1 > r.W.m0 && r.W.hostCantTarget);
    await realWait(guest, 4300);
    // R: 1·3번째 시전 - 방장 가렌 피해, 재시전 횟수 동기화
    hp0 = await hostHp(); await cast('R', 300); await realWait(guest, 900 + 4 * LAG);
    r.R1 = { dmg: Math.round(hp0 - await hostHp()), host: await bot(() => (window.__e2e.enemyBots[0]._gwen.r || {}).casts), guest: await guest.evaluate(() => ((window.controller._gwen || {}).r || {}).casts),
      slowed: await host.evaluate(() => (window.controller.statusEffects || []).some((s) => s.type === 'SLOW')) };
    await realWait(guest, 400); hp0 = await hostHp(); await cast('R', 300); await realWait(guest, 1100 + 4 * LAG);
    r.R2 = { dmg: Math.round(hp0 - await hostHp()), host: await bot(() => (window.__e2e.enemyBots[0]._gwen.r || {}).casts), guest: await guest.evaluate(() => ((window.controller._gwen || {}).r || {}).casts) };
    check('guest R: first needle damages and slows Garen; recast fires 3 needles; cast count synced to the guest', r.R1.dmg > 20 && r.R1.slowed && r.R1.host === 1 && r.R1.guest === 1
      && r.R2.dmg > r.R1.dmg * 1.5 && r.R2.host === 2 && r.R2.guest === 2);
  } else {
    // Q 1타: 방장 가렌 피해, 단계가 참가자에게
    let hp0 = await hostHp(); await cast('Q', 600); await realWait(guest, 1000 + 4 * LAG);
    r.Q = { dmg: Math.round(hp0 - await hostHp()), host: await bot(() => (window.__e2e.enemyBots[0]._aatrox.q || {}).stage), guest: await guest.evaluate(() => ((window.controller._aatrox || {}).q || {}).stage) };
    check('guest Q: first strike damages Garen, next stage (2) synced to the guest', r.Q.dmg > 20 && r.Q.host === 2 && r.Q.guest === 2);
    await realWait(guest, 4500);
    // W: 사슬 - 가렌 둔화·사슬 메시 복제
    const m0 = await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0);
    hp0 = await hostHp(); await cast('W', 600); await realWait(guest, 700 + 4 * LAG);
    r.W = { dmg: Math.round(hp0 - await hostHp()), slowed: await host.evaluate(() => (window.controller.statusEffects || []).some((s) => s.type === 'SLOW')),
      host: await bot(() => !!window.__e2e.enemyBots[0]._aatrox.w), guest: await guest.evaluate(() => !!(window.controller._aatrox || {}).w),
      m1: await guest.evaluate(() => window.netState.mirrors ? window.netState.mirrors.size : 0), m0 };
    check('guest W: chain damages and slows Garen, tether state synced, chain mesh mirrored', r.W.dmg > 20 && r.W.slowed && r.W.host && r.W.guest && r.W.m1 > r.W.m0);
    await realWait(guest, 2000);
    // R: 크기·변신 동작이 참가자 화면에
    await cast('R'); await realWait(guest, 800 + 4 * LAG);
    r.R = { host: await bot(() => window.__e2e.enemyBots[0]._aatrox.rUntil > window.__e2e.gameNow()), guestUntil: await guest.evaluate(() => (window.controller._aatrox || {}).rUntil > 0),
      guestIdle: await guest.evaluate(() => window.controller._idleClips()[0]), hostSize: await bot(() => (window.__e2e.enemyBots[0]._sizeMods || {}).aatroxR),
      puppetScale: await host.evaluate(() => { const b = window.__e2e.enemyBots[0]; return +(b.root.scale.x).toFixed(3); }) };
    check('guest R: transformation on the host, synced to the guest (ult idle clip), +5% size', r.R.host && r.R.guestUntil && r.R.guestIdle === 'Idle_Ult_Base' && Math.abs((r.R.hostSize || 0) - 1.05) < 0.001);
  }
  r.errors = errors; r.fails = fails;
  if (errors.length) fails.push('page errors');
  console.log(JSON.stringify(r, null, 1));
  await browser.close(); srv.close(); relay.close();
  process.exit(fails.length ? 1 : 0);
})();
