// 112차: 이펙트 하나만 따로 띄워 보는 도구 - 페이지를 열고 <설정 코드>를 실행한 뒤 일정 간격으로 찍는다.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/fx_probe.js <폴더> <챔피언> '<설정 코드(JS, window.__probe(i) 정의 가능)>' [장수=6] [간격 ms=150]
//   설정 코드 안에서 E(=window.__e2e), c(=controller), L(=lolRangeToWorld), T(=THREE)를 쓸 수 있다. __probe(i)는 i번째 사진 직전에 불린다.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const startServer = require('./server.js');
const [OUT, CHAMP, CODE] = [process.argv[2] || 'probe', process.argv[3] || 'shen', process.argv[4] || ''];
const N = Number(process.argv[5] || 6), GAP = Number(process.argv[6] || 150);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: Number(process.env.VW || 1056), height: Number(process.env.VH || 720) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (/PROBE/.test(m.text())) console.log(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=${CHAMP}&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction((ch) => window.__e2e && window.controller && window.controller.championId === ch, CHAMP, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.evaluate(([code, z]) => {
    const cv = document.querySelector('canvas');
    for (const el of document.body.children) if (el !== cv && !el.contains(cv)) el.style.display = 'none';
    window.__e2e.cameraRig.distance = z;
    const E = window.__e2e, c = window.controller, L = E.lolRangeToWorld, T = E.THREE; // eslint-disable-line no-unused-vars
    eval(code); // eslint-disable-line no-eval
  }, [CODE, Number(process.env.ZOOM || 11.8)]);
  for (let i = 0; i < N; i++) {
    await page.evaluate((i) => window.__probe && window.__probe(i), i);
    await page.waitForTimeout(GAP);
    await page.screenshot({ path: `${OUT}/p_${String(i).padStart(2, '0')}.png` });
  }
  console.log(JSON.stringify({ errors, systems: await page.evaluate(() => window.lolVfx.systems.map((s) => s.def.particleName + ':' + s.emitters.map((e) => e.def.emitterName + '=' + e.particles.length).join(','))) }));
  await browser.close(); srv.close();
})();
