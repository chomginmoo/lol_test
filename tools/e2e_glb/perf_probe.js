// 113차: 성능·로딩 측정(숫자만 낸다). 머리 없는 Chromium + 소프트웨어 GL(swiftshader)이라 FPS는 실제 GPU보다 훨씬 낮다 -
// 같은 환경에서 "전후 비교"용으로만 쓴다.
//  - 로딩: 페이지 열기 → 게임 준비(window.__e2e), 챔피언 고른 뒤 모델 준비까지 시간, 요청 수·바이트, 같은 주소를 두 번 이상 받은 요청(중복).
//  - 프레임: 3초 동안 requestAnimationFrame 횟수(평균 FPS)·가장 긴 프레임 간격(최저 FPS) - 대기 / 봇 4명 전투.
//  - 메모리: JS 힙(performance.memory) - 시작, 전투 60초 뒤, 봇 제거·정리 뒤(누수 의심 확인).
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/perf_probe.js   (E2E_HIDE_MAP을 켜지 않아야 맵 포함 측정)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const page = await (await browser.newContext({ viewport: { width: Number(process.env.VW || 960), height: Number(process.env.VH || 540) } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  const reqs = new Map(); let bytes = 0, count = 0;
  page.on('response', async (resp) => {
    const u = resp.url().replace(/^https?:\/\/[^/]+/, '');
    count++; reqs.set(u, (reqs.get(u) || 0) + 1);
    try { const h = resp.headers(); const len = Number(h['content-length'] || 0); if (len) bytes += len; else { const b = await resp.body(); bytes += b.length; } } catch (e) {}
  });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  const tLoad = Date.now() - t0;
  await page.waitForFunction(() => window.__e2e, null, { timeout: 120000 });
  const tReady = Date.now() - t0;
  const tSel = Date.now();
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen' && window.controller.model, null, { timeout: 120000 });
  const tModel = Date.now() - tSel; // 챔피언 고른 뒤 모델 준비까지
  await page.waitForTimeout(1500);
  // 렌더 시간 따로 재기: renderer.render를 감싸 걸린 시간을 모은다(소프트웨어 GL에선 렌더가 대부분 - 로직 = 프레임 - 렌더)
  await page.evaluate(() => { const R = window.__e2e.renderer; if (R.__wrapped) return; const orig = R.render.bind(R); window.__rt = { ms: 0, n: 0 };
    R.render = (...a) => { const t = performance.now(); const v = orig(...a); window.__rt.ms += performance.now() - t; window.__rt.n++; return v; }; R.__wrapped = true; });
  const frames = (sec) => page.evaluate((sec) => new Promise((res) => { let n = 0, last = performance.now(), worst = 0; const t0 = last; const r0 = { ...window.__rt };
    const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < sec * 1000) requestAnimationFrame(f); else { const rms = window.__rt.ms - r0.ms, rn = window.__rt.n - r0.n, frameMs = (t - t0) / Math.max(1, n);
      res({ fps: +(n / ((t - t0) / 1000)).toFixed(2), worstFrameMs: Math.round(worst), avgFrameMs: Math.round(frameMs), avgRenderMs: rn ? Math.round(rms / rn) : null, avgLogicMs: rn ? Math.round(frameMs - rms / rn) : null }); } };
    requestAnimationFrame(f); }), sec);
  const heap = () => page.evaluate(() => { if (window.gc) window.gc(); return performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null; });
  const out = { loadMs: tLoad, readyMs: tReady, championModelMs: tModel, requestsAtStart: count, mbAtStart: +(bytes / 1048576).toFixed(1) };
  out.duplicateRequests = [...reqs.entries()].filter(([, n]) => n > 1).map(([u, n]) => `${u} ×${n}`).slice(0, 20);
  out.idle = await frames(3);
  out.heapStartMb = await heap();
  out.sceneObjectsStart = await page.evaluate(() => { let n = 0; window.__e2e.scene.traverse(() => n++); return n; });
  // 전투: 봇 4명(서로 다른 챔피언)
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller;
    c.itemBonusMaxHp = 50000; c.recomputeStats(); c.hp = c.maxHp;
    const ids = ['ahri', 'garen', 'yasuo', 'lux'];
    for (let i = 0; i < ids.length; i++) await E.spawnEnemyBot(ids[i], { position: new T.Vector3(L(300 + 120 * i), 0, L(200 - 120 * i)), difficulty: 'hard' });
  });
  await page.waitForTimeout(3000);
  out.combat = await frames(3);
  await page.waitForTimeout(55000);
  out.heapAfterCombat60sMb = await heap();
  out.sceneObjectsCombat = await page.evaluate(() => { let n = 0; window.__e2e.scene.traverse(() => n++); return n; });
  await page.evaluate(() => { const E = window.__e2e; for (const b of [...E.enemyBots]) E.removeEnemyBot(b); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } });
  await page.waitForTimeout(3000);
  out.heapAfterCleanupMb = await heap();
  out.sceneObjectsAfterCleanup = await page.evaluate(() => { let n = 0; window.__e2e.scene.traverse(() => n++); return n; });
  // 같은 전투를 한 번 더(30초) - 두 번째 뒤에도 힙이 계속 늘면 누수, 비슷하면 첫 전투에서 생긴 캐시(챔피언 모델 등)
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    const ids = ['ahri', 'garen', 'yasuo', 'lux'];
    for (let i = 0; i < ids.length; i++) await E.spawnEnemyBot(ids[i], { position: new T.Vector3(L(300 + 120 * i), 0, L(200 - 120 * i)), difficulty: 'hard' });
  });
  await page.waitForTimeout(30000);
  await page.evaluate(() => { const E = window.__e2e; for (const b of [...E.enemyBots]) E.removeEnemyBot(b); for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } });
  await page.waitForTimeout(3000);
  out.heapAfterSecondRoundMb = await heap();
  out.sceneObjectsAfterSecondRound = await page.evaluate(() => { let n = 0; window.__e2e.scene.traverse(() => n++); return n; });
  out.requestsTotal = count; out.mbTotal = +(bytes / 1048576).toFixed(1);
  out.errors = [...new Set(errors)].slice(0, 5);
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
