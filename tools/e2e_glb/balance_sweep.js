// 113차: 전 챔피언 같은 조건 성능 비교(밸런스 점검용 측정 - 통과/실패 판정 없음, 숫자만 낸다).
//  - 조건: 적 봇(어려움)으로 만들고 9레벨, 스킬 Q3·W3·E2·R1, 아이템 없음. 상대는 플레이어 가렌(9레벨, 기절로 묶고 최대 체력 2500 - 0.2초마다 다시 채움).
//    (체력을 크게 키우면 최대 체력 비례 피해가 부풀어 비교가 틀어진다 - 처음 측정에서 요네·모데카이저·세트가 그랬다)
//  - A 공격: 봇이 가렌에게 준 피해 - 처음 맞힌 뒤 3초(순간 피해)와 10초(지속 피해), 시전 횟수.
//  - B 생존: 봇에게 0.25초마다 고정 피해 75(초당 300)를 계속 넣어 쓰러질 때까지 버틴 피해량(체력 + 회복 + 보호막, 봇이 스킬로 버티는 것 포함).
//            가렌이 묶여 있어 봇은 맞받아칠 상대가 없다 - 회피·회복·보호막 스킬만 차이가 난다.
//  - 정적 값: 9레벨 체력·방어력·마저로 물리/마법 유효 체력.
// 사용법: THREE_DIR=<three package> E2E_HIDE_MAP=1 node tools/e2e_glb/balance_sweep.js  (CHAMPS="garen ahri"로 일부만)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const startServer = require('./server.js');
(async () => {
  const srv = await startServer(); const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  await page.addInitScript(() => { try { localStorage.setItem('lolsim.options.v1', JSON.stringify({ autoAttack: false })); } catch (e) {} });
  await page.goto(`http://127.0.0.1:${port}/index.html?nolobby`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__e2e, null, { timeout: 60000 });
  await page.evaluate(() => { const s = document.getElementById('libraryChampSelect'); s.value = 'garen'; s.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.controller && window.controller.championId === 'garen', null, { timeout: 60000 }); await page.waitForTimeout(800);
  const champs = (process.env.CHAMPS || 'garen darius masteryi leesin nautilus yasuo yone sett mordekaiser renekton nilah chogath ezreal ashe varus ahri vex rammus lux shen gwen aatrox').split(' ');
  const res = [];
  for (const ch of champs) {
    errors.length = 0;
    const r = await page.evaluate(async (ch) => {
      const E = window.__e2e, c = window.controller, T = E.THREE, L = E.lolRangeToWorld;
      const wait = (ms) => E.realWait(ms);
      const setLevel = (u, lv) => { u.champLevel = lv; if (u.recomputeStats) u.recomputeStats(); u.hp = u.maxHp; u.mp = u.maxMp; };
      for (const m of [...E.minions]) { m.hp = 0; m.isDead = true; } E.minions.length = 0;
      if (c.state === 'DEAD' && c._respawn) c._respawn();
      c.runePage = null; setLevel(c, 9); c.itemBonusMaxHp = 0; c.recomputeStats(); c.itemBonusMaxHp = Math.max(0, 2500 - c.maxHp); c.recomputeStats(); c.hp = c.maxHp; // 체력 2500(최대 체력 비례 피해가 부풀지 않게) - 0.2초마다 다시 채운다 c.statusEffects = []; c.shield = 0; c.currentTarget = null; c.attackOrderActive = false;
      c.root.position.set(0, 0, 0); c.targetPos = null;
      E.applyStatus(c, { id: 'e2eHold', type: 'STUN', duration: 30 });
      const bot = await E.spawnEnemyBot(ch, { position: new T.Vector3(0, 0, L(500)), difficulty: 'hard' });
      bot.runePage = null; setLevel(bot, 9); bot.skillLevels = { Q: 3, W: 3, E: 2, R: 1 }; bot.cooldowns = { Q: 0, W: 0, E: 0, R: 0 };
      const st = bot.stats || {};
      const out = { ch, hp: Math.round(bot.maxHp), armor: Math.round(st.armor || 0), mr: Math.round(st.magicResist || 0), ad: Math.round(st.attackDamage || 0) };
      out.ehpPhys = Math.round(bot.maxHp * (1 + (st.armor || 0) / 100)); out.ehpMagic = Math.round(bot.maxHp * (1 + (st.magicResist || 0) / 100));
      // A) 공격
      const bid = window.__e2eEntityId(bot), pid = window.__e2eEntityId(c);
      const seq0 = (window.gameSession.events(0).slice(-1)[0] || { seq: 0 }).seq;
      const t0 = E.gameNow(); let first = null; const samples = [];
      for (let i = 0; i < 70; i++) {
        await wait(200); c.hp = c.maxHp; if (c.state === 'DEAD' && c._respawn) c._respawn();
        const ev = window.gameSession.events(seq0).filter((e) => e.type === 'damage' && e.sourceId === bid && e.targetId === pid);
        if (ev.length && first == null) first = E.gameNow();
        samples.push([E.gameNow(), ev.reduce((a, e) => a + e.amount, 0)]);
        if (first != null && E.gameNow() - first > 10000) break;
      }
      const at = (ms) => { if (first == null) return 0; let v = 0; for (const [t, d] of samples) if (t - first <= ms) v = d; return Math.round(v); };
      const ev = window.gameSession.events(seq0);
      out.firstHitSec = first == null ? null : +((first - t0) / 1000).toFixed(1);
      out.burst3s = at(3000); out.dmg10s = at(10000);
      out.casts = ev.filter((e) => e.type === 'cast' && e.entityId === bid).map((e) => e.slot).join('');
      // B) 생존: 봇을 다시 채우고 고정 피해를 계속 준다
      setLevel(bot, 9); bot.cooldowns = { Q: 0, W: 0, E: 0, R: 0 }; bot.statusEffects = []; bot.shield = 0;
      await wait(300);
      let absorbed = 0, ticks = 0; const tStart = E.gameNow();
      while (bot.hp > 0 && bot.state !== 'DEAD' && ticks < 200) {
        const before = bot.hp + (bot.shield || 0);
        E.applyDamage(bot, { rawDamage: 75, damageType: 'TRUE', isCritical: false, critMultiplier: 1, source: { isStructure: true, team: 'BLUE' } });
        absorbed += 75; ticks++;
        await wait(250);
      }
      out.survivedTrue = absorbed; out.surviveSec = +((E.gameNow() - tStart) / 1000).toFixed(1);
      out.surviveRatio = +(absorbed / out.hp).toFixed(2); // 1보다 크면 회복·보호막·회피로 체력 이상을 버텼다
      E.removeEnemyBot(bot);
      return out;
    }, ch);
    r.errors = [...new Set(errors)].slice(0, 4);
    res.push(r);
    process.stderr.write(JSON.stringify(r) + '\n');
  }
  const med = (k) => { const v = res.map((x) => x[k]).filter((x) => typeof x === 'number').sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
  const m = { burst3s: med('burst3s'), dmg10s: med('dmg10s'), surviveRatio: med('surviveRatio') };
  for (const x of res) {
    x.flags = [];
    if (x.dmg10s > m.dmg10s * 2) x.flags.push('지속 피해 중앙값의 2배 초과');
    if (x.dmg10s < m.dmg10s * 0.4) x.flags.push('지속 피해 중앙값의 40% 미만');
    if (x.burst3s > m.burst3s * 2.2) x.flags.push('순간 피해 중앙값의 2.2배 초과');
    if (x.surviveRatio > m.surviveRatio * 1.8) x.flags.push('생존 중앙값의 1.8배 초과');
  }
  console.log(JSON.stringify({ medians: m, results: res }, null, 1));
  await browser.close(); srv.close();
})();
