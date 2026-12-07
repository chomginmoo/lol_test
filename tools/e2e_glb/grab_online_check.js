// 171차: 노틸러스 그랩 대결 온라인 점검 - 중계 서버(server/relay.js)를 띄우고 브라우저 두 개(방장·참가자)를 grab.html로 연결한다.
// 방 만들기 → 코드로 참가 → 노틸러스 자동 확정 → 판 시작, 참가자는 빨강 갑판·반대쪽 카메라, 방장 판정(끌려가 낙사)이 참가자 화면 점수로,
// 참가자 이동 명령도 자기 갑판 안, 2승 → 양쪽 결과 화면, 재대결 → 새 판.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/grab_online_check.js [스크린샷 폴더]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('path');
const fs = require('fs');
const startServer = require('./server.js');
const { createRelayServer } = require(path.resolve(__dirname, '../../server/relay.js'));
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => { if (c) console.log('ok: ' + m); else { fails++; console.log('FAIL: ' + m); } };
(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const relay = createRelayServer({ lagMs: 60 }); await new Promise((r) => relay.listen(0, '127.0.0.1', r));
  const wsUrl = `ws://127.0.0.1:${relay.address().port}/ws`;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (tag) => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(tag + ': ' + e.message.slice(0, 300)));
    await page.goto(`http://127.0.0.1:${port}/grab.html?server=${encodeURIComponent(wsUrl)}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.controller && window.controller.championId === 'nautilus', null, { timeout: 90000 });
    return page;
  };
  const host = await open('host'), guest = await open('guest');
  const ev = (p, src) => p.evaluate((s) => window.__e2eEval(s), src);
  await host.fill('#grabName', '방장A'); await host.click('#grabCreate');
  await host.waitForFunction(() => window.__e2eEval('!!(netState && netState.code)'), null, { timeout: 30000 });
  const code = await ev(host, 'netState.code');
  ok(/^[A-Z0-9]{4}$/.test(code) && await ev(host, "document.getElementById('grabRoomCode').textContent") === code, `방 코드가 메뉴에 보인다 (${code})`);
  await guest.fill('#grabName', '참가B'); await guest.fill('#grabCode', code); await guest.click('#grabJoin');
  await host.waitForFunction(() => window.__e2eEval('!!grabMatch && grabMatch.mode === "host" && grabMatch.phase === "play"'), null, { timeout: 90000 });
  await guest.waitForFunction(() => window.__e2eEval('!!_grabGuestState && _grabGuestState.ph === "play"'), null, { timeout: 30000 });
  ok(await ev(host, "grabMatch.players.RED === netState.remote && netState.remote.championId === 'nautilus' && netState.remote.skillLevels.Q === 5"), '방장: 상대(원격)도 노틸러스·스킬 최고 랭크');
  ok(await ev(guest, "netGuestMode && controller.team === 'RED' && cameraRig.yaw === Math.PI"), '참가자: 빨강 팀, 반대쪽에서 보는 카메라');
  ok(await ev(guest, "document.getElementById('grabMenu').style.display === 'none' && document.getElementById('grabHud').style.display === 'block'"), '참가자: 메뉴가 닫히고 점수판이 보인다');
  ok(await ev(guest, "document.getElementById('grabNameR').textContent.includes('참가B') && document.getElementById('grabNameB').textContent.includes('방장A')"), '점수판 이름');
  await guest.waitForTimeout(1200);
  if (OUT) await guest.screenshot({ path: path.join(OUT, 'grab_online_guest.png') });
  // 참가자가 구덩이 건너편을 찍어도 자기 갑판 끝에서 멈춘다(방장 판정)
  await ev(guest, "gameSession.submit({ type: 'move', point: { x: 0, y: 0, z: 6 } })");
  await host.waitForTimeout(3000);
  const rz = await ev(host, 'netState.remote.root.position.z'), pit = await ev(host, 'lolRangeToWorld(GRAB_CFG.pitHalf)');
  ok(rz <= -pit + 1e-3 && !(await ev(host, '!!netState.remote._grabFall')), `참가자 이동은 자기 갑판 안 (z=${rz.toFixed(2)})`);
  // 방장이 참가자를 끌어와 구덩이에 빠뜨린다
  await ev(host, "const b = netState.remote; b.root.position.set(0, 0, -lolRangeToWorld(420)); b.targetPos = null; b._grabLastPos = b.root.position.clone(); controller.root.position.set(0, 0, lolRangeToWorld(300)); controller._grabLastPos = controller.root.position.clone(); controller.targetPos = null; controller.cooldowns.Q = 0;");
  await host.waitForTimeout(400);
  await ev(host, "controller.castAbility('Q', netState.remote.root.position.clone())");
  await guest.waitForFunction(() => window.__e2eEval('_grabGuestState && _grabGuestState.ph === "fall"'), null, { timeout: 15000 }).catch(() => {});
  ok(await ev(guest, "_grabGuestState.ph === 'fall' && _grabGuestState.ls.join() === 'RED'"), '참가자 화면: 내가 떨어졌다는 상태를 받는다');
  await guest.waitForTimeout(500);
  ok(await ev(guest, "controller.root.position.y < -0.5"), `참가자 화면: 내 챔피언이 아래로 떨어진다 (y=${(await ev(guest, 'controller.root.position.y')).toFixed(2)})`);
  ok(await ev(guest, "document.getElementById('grabBanner').textContent.includes('내가 추락')"), '참가자 화면: "내가 추락!" 안내');
  if (OUT) await guest.screenshot({ path: path.join(OUT, 'grab_online_guest_fall.png') });
  await guest.waitForFunction(() => window.__e2eEval('_grabGuestState && _grabGuestState.rd === 2'), null, { timeout: 15000 }).catch(() => {});
  ok(await ev(guest, "_grabGuestState.sb === 1 && _grabGuestState.sr === 0 && document.getElementById('grabScoreB').textContent === '1'"), '참가자 화면 점수 1:0, 2라운드');
  // 2승: 바로 한 번 더 떨어뜨린다(가장자리)
  await host.waitForFunction(() => window.__e2eEval('grabMatch.phase === "play"'), null, { timeout: 15000 });
  await ev(host, "const b = netState.remote; const r0 = grabSideRect('RED', 0); b.root.position.set(0, 0, -(r0.far - lolRangeToWorld(20))); b._grabLastPos = b.root.position.clone(); b.targetPos = null; grabMatch.playT = GRAB_CFG.shrinkDelaySec + 5;");
  await guest.waitForFunction(() => !!document.getElementById('netEndScreen'), null, { timeout: 20000 }).catch(() => {});
  ok(await ev(guest, "!!document.getElementById('netEndScreen') && document.getElementById('netEndScreen').dataset.result === 'lose' && document.querySelector('#netEndScreen .grabEndScore') && document.querySelector('#netEndScreen .grabEndScore').textContent.replace(/\\s/g,'') === '2:0'"), '참가자: 패배 화면 2:0');
  ok(await ev(host, "!!document.getElementById('netEndScreen') && document.getElementById('netEndScreen').dataset.result === 'win'"), '방장: 승리 화면');
  if (OUT) await guest.screenshot({ path: path.join(OUT, 'grab_online_end.png') });
  // 재대결 → 노틸러스 자동 확정 → 새 판
  await host.click('#netRematchBtn'); await guest.click('#netRematchBtn');
  await host.waitForFunction(() => window.__e2eEval('!!grabMatch && grabMatch.round === 1 && grabMatch.score.BLUE === 0 && grabMatch.phase === "play" && grabMatch.players.RED === netState.remote'), null, { timeout: 90000 }).catch(() => {});
  ok(await ev(host, "!!grabMatch && grabMatch.round === 1 && grabMatch.score.BLUE === 0 && grabMatch.players.RED === netState.remote"), '재대결: 새 판 시작');
  await guest.waitForFunction(() => window.__e2eEval('_grabGuestState && _grabGuestState.sb === 0 && _grabGuestState.rd === 1'), null, { timeout: 20000 }).catch(() => {});
  ok(await ev(guest, "_grabGuestState.sb === 0 && _grabGuestState.rd === 1 && !document.getElementById('netEndScreen')"), '참가자: 새 판 상태');
  ok(errors.length === 0, '페이지 오류 없음' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  await browser.close(); srv.close(); relay.close();
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
