// 171차: 노틸러스 그랩 대결(grab.html) 점검 - 봇 대전을 시작하고 규칙(갑판 줄어듦·끌려가 낙사·가장자리 낙사·점수·3판 2선승)을 확인한다.
// 사용법: THREE_DIR=<three package> node tools/e2e_glb/grab_check.js [스크린샷 폴더]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');
const path = require('path');
const startServer = require('./server.js');
const OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => { if (c) console.log('ok: ' + m); else { fails++; console.log('FAIL: ' + m); } };
(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${port}/grab.html`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'nautilus', null, { timeout: 90000 });
  const ev = (src) => page.evaluate((s) => window.__e2eEval(s), src);
  ok(await ev("document.getElementById('grabMenu').style.display !== 'none'"), '처음엔 메뉴가 보인다');
  ok(await ev("!document.getElementById('lobbyOverlay').classList.contains('show') || getComputedStyle(document.getElementById('lobbyOverlay')).display === 'none'"), '로비(챔피언 고르기)는 보이지 않는다');
  ok(await ev('howlingAbyssMap === grabArenaMap && turrets.length === 0 && !dummy && placedDummies.length === 0'), '칼바람 맵·포탑·허수아비 없음');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'grab_menu.png') });
  await page.click('#grabMenu [data-diff="normal"]');
  await page.waitForFunction(() => window.__e2eEval('!!grabMatch && grabMatch.phase === "play"'), null, { timeout: 60000 });
  ok(await ev("controller.skillLevels.Q === 5 && controller.skillLevels.R === 3 && controller.champLevel === 18"), '18레벨·스킬 최고 랭크');
  ok(await ev("controller.summoners.D.id === 'flash' && controller.summoners.F.id === 'ghost'"), '점멸·유체화');
  ok(await ev("enemyBots.length === 1 && enemyBots[0].championId === 'nautilus' && enemyBots[0].brain instanceof GrabBotBrain"), '상대 = 노틸러스 그랩 봇');
  ok(await ev("controller.root.position.z > 0 && enemyBots[0].root.position.z < 0"), '파랑은 +z 갑판, 빨강은 -z 갑판');
  await page.waitForTimeout(1500);
  if (OUT) await page.screenshot({ path: path.join(OUT, 'grab_play.png') });
  // 규칙 점검 동안은 봇 두뇌를 끈다(봇이 먼저 맞히면 순서가 꼬인다) - 마지막 "다시 하기"에서 새 봇으로 실제 대전을 본다
  await ev('enemyBots[0].brain = null; grabStartRound(); grabMatch.round = 1;');
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "play"'), null, { timeout: 8000 });
  // 걸어서 구덩이로 못 들어간다
  await ev("controller.moveTo(new THREE.Vector3(0, 0, -5))");
  await page.waitForTimeout(2500);
  const z = await ev('controller.root.position.z'), pitEdge = await ev('lolRangeToWorld(GRAB_CFG.pitHalf)');
  ok(z >= pitEdge - 1e-3 && !(await ev('!!controller._grabFall')), `걸어서는 구덩이에 못 들어간다 (z=${z.toFixed(2)}, 구덩이 끝 ${pitEdge.toFixed(2)})`);
  // 끌려가 낙사: 봇의 두뇌를 멈추고 내 Q를 봇에게 맞힌다
  await ev("enemyBots[0].brain = null; const b = enemyBots[0]; b.root.position.set(0, 0, -lolRangeToWorld(420)); b.targetPos = null; controller.root.position.set(0, 0, lolRangeToWorld(300)); controller._grabLastPos = controller.root.position.clone(); b._grabLastPos = b.root.position.clone(); controller.targetPos = null; controller.cooldowns.Q = 0;");
  await page.waitForTimeout(300);
  await ev("controller.castAbility('Q', enemyBots[0].root.position.clone())");
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "fall"'), null, { timeout: 8000 }).catch(() => {});
  ok(await ev("grabMatch.phase === 'fall' && grabMatch.losers.join() === 'RED' && !!enemyBots[0]._grabFall && enemyBots[0]._grabFall.cause === 'pit'"), 'Q에 끌려가던 빨강이 구덩이에 떨어진다');
  ok(await ev("Math.abs(controller.root.position.z - lolRangeToWorld(300)) < 0.05"), '노틸러스(시전자)는 제자리에 있다');
  await page.waitForTimeout(700);
  if (OUT) await page.screenshot({ path: path.join(OUT, 'grab_fall.png') });
  await page.waitForFunction(() => window.__e2eEval('grabMatch.round === 2'), null, { timeout: 8000 }).catch(() => {});
  ok(await ev("grabMatch.round === 2 && grabMatch.score.BLUE === 1 && grabMatch.score.RED === 0"), '파랑 1점, 2라운드');
  ok(await ev("!enemyBots[0]._grabFall && Math.abs(enemyBots[0].root.position.y) < 0.01 && enemyBots[0].root.position.z < 0"), '다음 라운드: 봇이 갑판으로 돌아왔다');
  // 갑판 줄어듦 + 가장자리 낙사: 시간을 빨리 돌린다
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "play"'), null, { timeout: 8000 });
  await ev("enemyBots[0].brain = null; const r0 = grabSideRect('BLUE', 0); controller.root.position.set(0, 0, r0.far - lolRangeToWorld(20)); controller._grabLastPos = controller.root.position.clone(); controller.targetPos = null; grabMatch.playT = GRAB_CFG.shrinkDelaySec + 5;");
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "fall"'), null, { timeout: 8000 }).catch(() => {});
  ok(await ev("grabMatch.losers.join() === 'BLUE' && controller._grabFall && controller._grabFall.cause === 'edge'"), '줄어든 가장자리에 서 있던 파랑이 떨어진다');
  ok(await ev('grabMatch.shrink > 0'), '갑판이 줄어들었다');
  await page.waitForFunction(() => window.__e2eEval('grabMatch.round === 3'), null, { timeout: 8000 }).catch(() => {});
  ok(await ev("grabMatch.score.BLUE === 1 && grabMatch.score.RED === 1 && grabMatch.round === 3"), '1:1, 3라운드');
  // 마지막 판: 봇을 바깥 끝에 두고 시간을 돌려 빨강이 떨어지게 → 파랑 승리, 결과 화면
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "play"'), null, { timeout: 8000 });
  await ev("const b = enemyBots[0]; b.brain = null; const r0 = grabSideRect('RED', 0); b.root.position.set(0, 0, -(r0.far - lolRangeToWorld(20))); b._grabLastPos = b.root.position.clone(); b.targetPos = null; grabMatch.playT = GRAB_CFG.shrinkDelaySec + 5;");
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "over"'), null, { timeout: 10000 }).catch(() => {});
  ok(await ev("grabMatch.phase === 'over' && grabMatch.winner === 'BLUE' && !!document.getElementById('grabEnd') && document.getElementById('grabEnd').dataset.result === 'win'"), '2:1 파랑 승리, 결과 화면');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'grab_end.png') });
  // 다시 하기 → 봇이 실제로 움직이고 Q를 쓰는지(보통 봇 15초)
  await page.click('#grabAgain');
  await page.waitForFunction(() => window.__e2eEval('!!grabMatch && grabMatch.phase === "play" && grabMatch.round === 1'), null, { timeout: 30000 });
  await ev("window.__botQ = 0; const b = enemyBots[0]; const f = b._nautilusCastQ; b._nautilusCastQ = function(...a) { window.__botQ++; return f.apply(this, a); };");
  await page.waitForTimeout(15000);
  ok(await ev('window.__botQ > 0'), `봇이 Q를 던진다 (${await ev('window.__botQ')}번)`);
  // 172차: 검토에서 고친 것들
  const setup = "enemyBots[0].brain = null; const b = enemyBots[0]; b.root.position.set(0, 0, -lolRangeToWorld(420)); b.targetPos = null; controller.root.position.set(0, 0, lolRangeToWorld(420)); controller.targetPos = null; controller._grabLastPos = controller.root.position.clone(); b._grabLastPos = b.root.position.clone(); controller.cooldowns.Q = 0; b.cooldowns.Q = 0;";
  await ev('enemyBots[0].brain = null; grabStartRound();');
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "play"'), null, { timeout: 8000 });
  await ev(setup);
  await page.waitForTimeout(200);
  await ev("controller.castAbility('Q', enemyBots[0].root.position.clone()); enemyBots[0].castAbility('Q', controller.root.position.clone());");
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase !== "play"'), null, { timeout: 8000 }).catch(() => {});
  ok(await ev("grabMatch.phase === 'fall' && grabMatch.losers.length === 2"), `동시에 맞힌 닻: 둘 다 끌려가 떨어진다(무승부) (${await ev("grabMatch.phase + ' ' + grabMatch.losers.join()")})`);
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "play"'), null, { timeout: 10000 });
  await ev(setup);
  await page.waitForTimeout(200);
  await ev("controller.castAbility('Q', enemyBots[0].root.position.clone())");
  await page.waitForFunction(() => window.__e2eEval('!!enemyBots[0]._pullState'), null, { timeout: 5000 }).catch(() => {});
  await ev("grabStartFall(controller, 'edge')");
  await page.waitForTimeout(400);
  ok(await ev("!enemyBots[0]._pullState && !enemyBots[0]._grabFall && enemyBots[0].root.position.z < 0"), '시전자가 떨어지면 닻줄이 끊겨 끌려오던 상대는 갑판에 남는다');
  await page.waitForFunction(() => window.__e2eEval('grabMatch.phase === "play"'), null, { timeout: 10000 }).catch(() => {});
  await page.mouse.move(400, 300);
  await page.keyboard.press('F6');
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(200);
  ok(await ev("!(typeof dummyPlaceMode !== 'undefined' && dummyPlaceMode) && controller.state !== 'RECALL'"), 'F6(허수아비 놓기)·B(귀환) 키는 듣지 않는다');
  await page.keyboard.press('Escape');
  ok(await ev("getComputedStyle(document.getElementById('optRestartBtn') || document.body).display === 'none' || !document.getElementById('optRestartBtn')"), '설정 창의 "게임 다시 시작" 버튼은 숨긴다');
  await ev('window.__oldC = controller; resetGame();');
  await page.waitForFunction(() => window.__e2eEval('controller !== window.__oldC && controller.championId === "nautilus" && !!grabMatch && grabMatch.players.BLUE === controller'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(800);
  ok(await ev("grabMatch.players.BLUE === controller && grabMatch.round === 1 && controller.root.position.z > 0 && !controller._grabFall"), `챔피언이 다시 불려와도 봇 대전이 새 챔피언으로 이어진다 (z=${await ev('controller.root.position.z.toFixed(2)')})`);
  ok(errors.length === 0, '페이지 오류 없음' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  await browser.close(); srv.close();
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
