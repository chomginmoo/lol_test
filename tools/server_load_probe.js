#!/usr/bin/env node
// 113차: 전용 서버(server/game_server.js) 실측 - 판(방)을 하나씩 늘리며 서버 + 시뮬레이션 Chromium의 메모리(RSS 합)·CPU를 잰다.
//  - 방은 팀당 1명(1:1). 방마다 플레이어 둘이 들어가(만든 사람 + 참가자) 대전이 시작된 상태로 잰다. 플레이어는 명령을 보내지 않는다(서 있기만).
//  - 단계마다 10초 동안 /proc로 서버 프로세스와 그 자식(Chromium) 전체의 RSS 합·CPU 사용률을 잰다.
//  - 마지막에 모든 연결을 끊고, 빈 방이 닫히고(기권패 처리 1분 + 정리) 메모리가 돌아오는지 본다.
// 사용법: THREE_DIR=<three package> node tools/server_load_probe.js [최대 방 수=3]
// 주의: 이 환경(클라우드 컨테이너, CPU 몇 개)에서 잰 값이다 - 다른 서버에서는 달라진다.
'use strict';
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const MAX = Number(process.argv[2] || 3);
const PORT = 18000 + Math.floor(Math.random() * 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function tree(pid) { // pid와 모든 자손
  const out = [pid];
  for (let i = 0; i < out.length; i++) {
    try { const kids = execSync(`pgrep -P ${out[i]}`).toString().trim().split(/\s+/).filter(Boolean).map(Number); out.push(...kids); } catch (e) {}
  }
  return out;
}
function rssMb(pids) { let kb = 0; for (const p of pids) { try { const m = /VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${p}/status`, 'utf8')); if (m) kb += Number(m[1]); } catch (e) {} } return Math.round(kb / 1024); }
function cpuTicks(pids) { let t = 0; for (const p of pids) { try { const f = fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); t += Number(f[11]) + Number(f[12]); } catch (e) {} } return t; }
async function measure(pid, sec = 10) {
  const hz = 100; const p0 = tree(pid); const c0 = cpuTicks(p0); let peak = 0;
  for (let i = 0; i < sec; i++) { await sleep(1000); peak = Math.max(peak, rssMb(tree(pid))); }
  const p1 = tree(pid); const c1 = cpuTicks(p1);
  return { processes: p1.length, rssMb: rssMb(p1), peakRssMb: peak, cpuCores: +(((c1 - c0) / hz) / sec).toFixed(2) };
}
function connect(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    const msgs = [];
    ws.onmessage = (e) => { try { msgs.push(JSON.parse(e.data)); } catch (er) {} };
    ws.onopen = () => resolve({ ws, msgs, name });
    ws.onerror = (e) => reject(new Error('ws error'));
  });
}
(async () => {
  const env = { ...process.env, PORT: String(PORT), MAX_ROOMS: String(MAX) };
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'game_server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const logs = []; srv.stdout.on('data', (d) => logs.push(d.toString())); srv.stderr.on('data', (d) => logs.push(d.toString()));
  await sleep(1500);
  const out = { cpus: require('os').cpus().length, memTotalMb: Math.round(require('os').totalmem() / 1048576), steps: [] };
  out.steps.push({ rooms: 0, ...(await measure(srv.pid, 5)) });
  const clients = [];
  for (let n = 1; n <= MAX + 1; n++) {
    const c = await connect('p' + n); clients.push(c);
    const t0 = Date.now();
    c.ws.send(JSON.stringify({ t: 'dcreate', name: 'p' + n, size: 1 }));
    let state = 'timeout';
    for (let i = 0; i < 180; i++) { await sleep(500); if (c.msgs.find((m) => m.t === 'joined')) { state = 'joined'; break; } const err = c.msgs.find((m) => m.t === 'error'); if (err) { state = 'error: ' + err.msg; break; } }
    const readySec = +((Date.now() - t0) / 1000).toFixed(1);
    // 두 번째 플레이어가 같은 방에 들어가 1:1 대전이 시작되게 한다(대기 상태가 아니라 실제 대전 부하를 잰다)
    let started = false;
    if (state === 'joined') {
      const code = (c.msgs.find((m) => m.code) || {}).code;
      const c2 = await connect('q' + n); clients.push(c2);
      c2.ws.send(JSON.stringify({ t: 'join', code, name: 'q' + n }));
      for (let i = 0; i < 40; i++) { await sleep(250); if (c2.msgs.find((m) => m.t === 'joined')) { started = true; break; } }
      // 챔피언 선택 완료 → 불러오기(hello) → 준비(ready)까지 보내 실제 대전(미니언·포탑이 도는 상태)으로 만든다.
      // 단계에 맞지 않는 메시지는 시뮬레이션이 무시하므로 몇 번 되풀이해 보낸다.
      const say = (cl, d) => { try { cl.ws.send(JSON.stringify({ t: 'msg', d })); } catch (e) {} };
      const both = [[c, 'garen'], [c2, 'ashe']];
      for (const [cl, ch] of both) { say(cl, { k: 'hi', name: cl.name, token: 'probe-' + cl.name }); say(cl, { k: 'pick', champ: ch, spells: ['flash', 'heal'], locked: true }); }
      for (let i = 0; i < 10; i++) { await sleep(1000); for (const [cl, ch] of both) { say(cl, { k: 'hello', champ: ch, spells: ['flash', 'heal'] }); say(cl, { k: 'ready' }); } }
      const seen = new Set(); for (const cl of [c, c2]) for (const m of cl.msgs) if (m.t === 'msg' && m.d && m.d.k) seen.add(m.d.k);
      started = started && (seen.has('snap') || seen.has('s') || seen.has('match') || seen.has('countdown') || seen.size > 4);
      out.lastMsgKinds = [...seen].slice(0, 30);
      await sleep(8000); // 카운트다운·미니언이 나올 시간
    }
    const health = await fetch(`http://127.0.0.1:${PORT}/healthz`).then((r) => r.text()).catch(() => '');
    out.steps.push({ rooms: n, create: state, secondPlayer: started, readySec, health, ...(state === 'joined' ? await measure(srv.pid, 10) : {}) });
    process.stderr.write(JSON.stringify(out.steps[out.steps.length - 1]) + '\n');
    if (state !== 'joined') break;
  }
  for (const c of clients) try { c.ws.close(); } catch (e) {}
  // 모두 나간 뒤: 빈 방은 90초(ROOM_IDLE_MS) 뒤 닫힌다 - 150초까지 기다린다
  for (let i = 0; i < 15; i++) { await sleep(10000); const h = await fetch(`http://127.0.0.1:${PORT}/healthz`).then((r) => r.text()).catch(() => ''); if (/rooms=0\//.test(h)) { out.cleanupAfterSec = (i + 1) * 10; break; } }
  out.afterCleanup = { health: await fetch(`http://127.0.0.1:${PORT}/healthz`).then((r) => r.text()).catch(() => ''), ...(await measure(srv.pid, 5)) };
  out.serverLogTail = logs.join('').split('\n').filter(Boolean).slice(-12);
  console.log(JSON.stringify(out, null, 1));
  srv.kill('SIGTERM'); await sleep(500); try { process.kill(srv.pid, 'SIGKILL'); } catch (e) {}
  process.exit(0);
})();
