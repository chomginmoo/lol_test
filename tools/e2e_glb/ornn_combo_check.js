// 128차: 오른 콤보 점검 - 실제 index.html에서 사람이 누르는 것처럼 castAbility(키 입력과 같은 진입점)·selectTarget(우클릭 공격)을
// 정해진 시각에 눌러, 단계마다 무슨 일이 일어났는지(대상 피해·상태·오른 행동·기둥·정령) 30ms 간격으로 기록한다.
// 시나리오: QE_fast(Q 직후 E), QE_wait(기둥이 솟은 뒤 E), QREREAWA(Q-R-E-R-평타-W-평타)
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/ornn_combo_check.js [시나리오,...]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
const ONLY = (process.argv[2] || 'QE_fast,QE_wait,QREREAWA').split(',');
// [시각(초), 동작, 인자] - 동작: Q/W/E/R(지점 z, LoL 단위·오른 앞), A(대상 평타), Rw(그 시각부터 정령이 오른에게 인자 거리 안으로 오면
// 대상 쪽으로 R 재시전 - 사람이 정령을 보고 박치기하듯)
const SCENARIOS = {
  QE_fast: { botZ: 500, steps: [[0, 'Q', 750], [0.45, 'E', 750]] },
  QE_wait: { botZ: 500, steps: [[0, 'Q', 750], [2.1, 'E', 750]] },
  QREREAWA: { botZ: 500, steps: [[0, 'Q', 750], [0.4, 'R', 2500], [2.1, 'E', 750], [2.6, 'Rw', 300], [4.4, 'A'], [5.6, 'W', 0], [6.6, 'A']] },
};
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 560 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  const toasts = [];
  page.on('console', (m) => { const t = m.text(); if (/SKILL (BLOCKED|QUEUED)/.test(t)) toasts.push(t.slice(0, 120)); });
  await page.goto(`http://127.0.0.1:${port}/index.html?champ=ornn&nolobby`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__e2e && window.controller && window.controller.championId === 'ornn', null, { timeout: 90000 });
  await page.evaluate(async () => {
    const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE;
    for (const d of E.dummies) d.mesh.position.set(L(4000), 0, L(4000));
    window.__bot = await E.spawnEnemyBot('garen', { position: new T.Vector3(0, 0, L(500)), difficulty: 'easy' });
    window.__bot.brain = null;
    if (E.setGameTimeSec) E.setGameTimeSec(5);
  });
  await page.waitForTimeout(2500);
  const out = {};
  for (const name of ONLY) {
    const sc = SCENARIOS[name];
    toasts.length = 0;
    out[name] = await page.evaluate(async (sc) => {
      const E = window.__e2e, L = E.lolRangeToWorld, T = E.THREE, c = window.controller, b = window.__bot;
      // 초기화: 레벨 18·스킬 최대·쿨다운·마나, 대상은 가만히 서서 잘 안 죽게
      for (const p of [...window.ornnPillars]) window.ornnPillars.splice(window.ornnPillars.indexOf(p), 1);
      c.champLevel = 18; c.skillLevels = { Q: 5, W: 5, E: 5, R: 3 }; c.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; c.recomputeStats(); c.mp = c.maxMp; c.hp = c.maxHp;
      c.root.position.set(0, c.root.position.y, 0); c.targetPos = null; c.currentTarget = null; c.attackOrderActive = false; c.pendingCast = null;
      c.faceDirectionInstant(new T.Vector3(0, 0, 1));
      b.itemBonusMaxHp = 20000; b.recomputeStats(); b.hp = b.maxHp; b.statusEffects = []; b._pullState = null; b.root.position.set(0, 0, L(sc.botZ)); b.targetPos = null;
      if (E.minions) { for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.minions.length = 0; }
      const ev0 = (window.gameSession.events() || []).slice(-1)[0], seq0 = ev0 ? ev0.seq : 0;
      const log = [], t0 = performance.now(), hp0 = b.hp;
      let last = '';
      const snap = () => {
        const now = performance.now(), st = (b.statusEffects || []).filter((e) => e.expiresAt > now).map((e) => e.id + (e.type === 'KNOCKUP' ? '(' + Math.round((e.expiresAt - now) / 10) / 100 + 's)' : '')).sort();
        const w = c._ornnFx.wave;
        const s = JSON.stringify({ act: c.currentActionKey, dash: !!c._dashState, st: st.map((x) => x.replace(/\(.*\)/, '')), pil: window.ornnPillars.length, wave: w ? w.phase : 0, rec: !!(c._ornn.r && c._ornn.r.recastable), pend: c.pendingCast ? c.pendingCast.slot : null });
        if (s !== last) { last = s; log.push({ t: Math.round((now - t0) / 10) / 100, lost: Math.round(hp0 - b.hp), act: c.currentActionKey, dash: !!c._dashState, st, pil: window.ornnPillars.length, wave: w ? w.phase : 0, rec: !!(c._ornn.r && c._ornn.r.recastable), pend: c.pendingCast ? c.pendingCast.slot : null, botZ: Math.round(b.root.position.z / L(1)), ornnZ: Math.round(c.root.position.z / L(1)) }); }
      };
      const iv = setInterval(snap, 30);
      const press = (st) => {
        const [, k, z] = st;
        let r;
        if (k === 'A') { c.selectTarget ? c.selectTarget(b) : (c.currentTarget = b); r = 'attack'; }
        else if (k === 'Rw') {
          const t1 = performance.now();
          const poll = setInterval(() => {
            const w = c._ornnFx.wave, d = w ? Math.hypot(w.pos.x - c.root.position.x, w.pos.z - c.root.position.z) / L(1) : -1;
            if (w && d > z && performance.now() - t1 < 4000) return;
            clearInterval(poll);
            c.castAbility('R', b.root.position.clone());
            log.push({ t: Math.round((performance.now() - t0) / 10) / 100, press: 'R recast toward target (wave ' + (w ? Math.round(d) + ' away)' : 'gone)'), cd: { ...c.cooldowns } });
          }, 20);
          return;
        }
        else { c.castAbility(k, new T.Vector3(0, 0, L(z))); r = k; }
        log.push({ t: Math.round((performance.now() - t0) / 10) / 100, press: r, cd: { ...c.cooldowns } });
      };
      for (const st of sc.steps) setTimeout(() => press(st), st[0] * 1000);
      const end = sc.steps[sc.steps.length - 1][0] + 2.5;
      await new Promise((r) => setTimeout(r, end * 1000));
      clearInterval(iv);
      c.currentTarget = null; c.attackOrderActive = false;
      // 대상이 받은 피해·상태(게임 이벤트 기록) - 시각은 시뮬레이션 시간
      const bid = window.__e2e.entityId ? window.__e2e.entityId(b) : null;
      const evs = (window.gameSession.events() || []).filter((e) => e.seq > seq0 && (e.type === 'damage' || e.type === 'status') && (!bid || e.targetId === bid));
      log.push({ events: evs.map((e) => e.type === 'damage' ? `${e.simTimeSec} dmg ${e.amount} ${e.damageType}${e.basicAttack ? ' 평타' : ''}${e.ability ? ' 스킬' : ''}` : `${e.simTimeSec} ${e.statusType} ${e.statusId} ${e.durationSec}s`) });
      return log;
    }, sc);
    out[name].push({ queued: toasts.slice() });
    await page.waitForTimeout(1500);
  }
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
