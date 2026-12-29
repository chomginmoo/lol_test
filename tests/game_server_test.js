// 104차 전용 서버(server/game_server.js) 테스트 - 진짜 서버를 띄우고, 시뮬레이션 페이지 대신 가짜 시뮬레이션(웹소켓 클라이언트)을 붙여
// 방 만들기·시뮬레이션 자리(열쇠)·참가·메시지 길(보낸 사람 표시·한 사람/전체에게)·내보내기·끊김·코드 무작위 대입 막기·방 수 제한을 확인한다.
const path = require('path');
const { createGameServer } = require(path.resolve(__dirname, '..', 'server', 'game_server.js'));
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); }

(async () => {
  if (typeof WebSocket === 'undefined') { console.log('ok: (이 Node에는 내장 WebSocket이 없어 전용 서버 테스트를 건너뜀)'); return; }
  const launched = [];
  const server = createGameServer({ maxRooms: 2, launchSim: async (room, info) => { launched.push({ room, info }); return { close: () => { launched.find((x) => x.room === room).closed = true; } }; } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `ws://127.0.0.1:${server.address().port}/ws`;
  const open = () => new Promise((res, rej) => {
    const ws = new WebSocket(url); ws.inbox = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); ws.inbox.push(m); if (ws.waiter && ws.waiter.pred(m)) { const w = ws.waiter; ws.waiter = null; w.res(m); } };
    ws.onopen = () => res(ws); ws.onerror = rej;
  });
  const next = (ws, pred, ms = 2000) => new Promise((res, rej) => {
    const hit = ws.inbox.find(pred); if (hit) { ws.inbox.splice(ws.inbox.indexOf(hit), 1); return res(hit); }
    ws.waiter = { pred, res: (m) => { ws.inbox.splice(ws.inbox.indexOf(m), 1); res(m); } };
    setTimeout(() => rej(new Error('시간 초과')), ms);
  });
  const tx = (ws, o) => ws.send(JSON.stringify(o));
  try {
    const a = await open(), b = await open();
    tx(a, { t: 'dcreate', name: '하나', size: 2 });
    const creating = await next(a, (m) => m.t === 'creating');
    assert(/^[A-Z2-9]{4}$/.test(creating.code) && creating.size === 2, '방 만들기: 코드와 인원(2:2)을 알려 주고 시뮬레이션을 띄운다');
    await new Promise((r) => setTimeout(r, 50));
    const L = launched[0];
    assert(L && L.info.simUrl.includes(`sim=${creating.code}`) && L.info.simUrl.includes(`key=${L.room.key}`) && L.info.simUrl.includes('size=2'), '시뮬레이션 페이지 주소: 방 코드·열쇠·인원·서버 주소');
    // 시뮬레이션 전에 들어온 사람은 기다린다
    tx(b, { t: 'join', code: creating.code.toLowerCase(), name: '둘' });
    await next(b, (m) => m.t === 'creating');
    // 열쇠가 틀리면 시뮬레이션 자리를 못 차지한다
    const fake = await open();
    tx(fake, { t: 'sim', code: creating.code, key: 'wrong' });
    const bad = await next(fake, (m) => m.t === 'error');
    assert(/시뮬레이션 자리가 아님/.test(bad.msg), '시뮬레이션 자리: 열쇠가 틀리면 거절');
    const sim = await open();
    tx(sim, { t: 'sim', code: creating.code, key: L.room.key });
    await next(sim, (m) => m.t === 'created');
    const ja = await next(a, (m) => m.t === 'joined'), jb = await next(b, (m) => m.t === 'joined');
    const pj1 = await next(sim, (m) => m.t === 'peer-join'), pj2 = await next(sim, (m) => m.t === 'peer-join');
    assert(ja.pid && jb.pid && ja.pid !== jb.pid && [pj1.pid, pj2.pid].includes(ja.pid) && [pj1.name, pj2.name].includes('둘'), '시뮬레이션이 붙으면 기다리던 사람들을 들인다(각자 다른 아이디)');
    // 메시지 길
    tx(a, { t: 'msg', d: { k: 'cmd', n: 1 } });
    const fromA = await next(sim, (m) => m.t === 'msg');
    assert(fromA.from === ja.pid && fromA.d.n === 1, '플레이어 → 시뮬레이션: 보낸 사람 아이디가 붙는다');
    tx(sim, { t: 'msg', to: jb.pid, d: { k: 'only-b' } });
    tx(sim, { t: 'msg', d: { k: 'all' } });
    const gb = await next(b, (m) => m.t === 'msg' && m.d.k === 'only-b'), ga = await next(a, (m) => m.t === 'msg' && m.d.k === 'all');
    await new Promise((r) => setTimeout(r, 100));
    assert(gb && ga && !a.inbox.some((m) => m.d && m.d.k === 'only-b'), '시뮬레이션 → 한 사람에게만 / 방 전체에게');
    // 내보내기
    tx(sim, { t: 'kick', pid: jb.pid, msg: '방이 가득 참' });
    const kicked = await next(b, (m) => m.t === 'error');
    assert(kicked.msg === '방이 가득 참', '시뮬레이션이 플레이어를 내보낸다');
    // 끊김 → 시뮬레이션에 알림
    a.close();
    const left = await next(sim, (m) => m.t === 'peer-leave');
    assert(left.pid === ja.pid, '플레이어가 끊기면 시뮬레이션에 알린다(판은 서버에 남는다)');
    // 방 수 제한
    const d1 = await open(), d2 = await open();
    tx(d1, { t: 'dcreate', name: 'x', size: 1 }); await next(d1, (m) => m.t === 'creating');
    tx(d2, { t: 'dcreate', name: 'y', size: 1 });
    const full = await next(d2, (m) => m.t === 'error');
    assert(/꽉 찼습니다/.test(full.msg), '동시에 돌릴 판 수(MAX_ROOMS)를 넘으면 거절');
    // 시뮬레이션이 끊기면 방이 닫힌다
    const b2 = await open(); tx(b2, { t: 'join', code: creating.code, name: '다시' }); await next(b2, (m) => m.t === 'joined');
    sim.close();
    const closed = await next(b2, (m) => m.t === 'room-closed');
    assert(closed && !server.rooms.has(creating.code) && L.closed, '시뮬레이션이 멈추면 방을 닫고 페이지도 닫는다');
    // 코드 무작위 대입 막기
    const c = await open();
    for (let i = 0; i < 10; i++) { tx(c, { t: 'join', code: 'ZZZ' + 'ABCDEFGHJK'[i], name: 'x' }); await next(c, (m) => m.t === 'error'); }
    tx(c, { t: 'join', code: creating.code, name: 'x' });
    const limited = await next(c, (m) => m.t === 'error');
    assert(/너무 많이/.test(limited.msg), '틀린 코드를 1분에 10번 넘게 넣으면 막는다(맞는 코드도)');
    const st = await fetch(`http://127.0.0.1:${server.address().port}/status`).then((r) => r.json());
    assert(st.kind === 'dedicated' && st.maxRooms === 2, '/status: 전용 서버임과 방 수를 알려 준다(로비가 주소를 저절로 채운다)');
    for (const w of [b, c, d1, d2, b2, fake]) try { w.close(); } catch (e) { /* 무시 */ }
  } catch (e) {
    console.error('FAIL:', e.message); process.exitCode = 1;
  } finally {
    server.close();
    setTimeout(() => Promise.all([global.__spareTest, global.__leaveTest, global.__relayTest]).then(() => process.exit(process.exitCode || 0)), 50);
  }
})();

// 221차: 예비 시뮬레이션 - 방이 없을 때 미리 띄워 두고, 방이 생기면 새로 띄우지 않고 그 페이지를 붙인다. 방이 닫히면 다시 하나 띄운다.
global.__spareTest = (async () => {
  if (typeof WebSocket === 'undefined') return;
  const spares = [], launched = [];
  const launcher = async (room) => { launched.push(room.code); return { close() {} }; };
  launcher.spare = async ({ simUrl }) => { const h = { simUrl, attached: null, closed: false, close() { h.closed = true; }, attach: async (room) => { h.attached = room.code; return h; } }; spares.push(h); return h; };
  const server = createGameServer({ maxRooms: 1, launchSim: launcher });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(50);
  assert(spares.length === 1 && /spare=1/.test(spares[0].simUrl) && !/key=/.test(spares[0].simUrl), '예비 시뮬레이션: 서버가 뜨면 하나를 미리 띄운다(열쇠 없이)');
  const ws = await new Promise((res, rej) => { const w = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws`); w.inbox = []; w.onmessage = (e) => w.inbox.push(JSON.parse(e.data)); w.onopen = () => res(w); w.onerror = rej; });
  ws.send(JSON.stringify({ t: 'dcreate', name: '하나', size: 1 }));
  await wait(100);
  const code = (ws.inbox.find((m) => m.t === 'creating') || {}).code;
  assert(code && spares[0].attached === code && launched.length === 0, '예비 시뮬레이션: 방을 만들면 새로 띄우지 않고 예비 페이지를 그 방에 붙인다');
  await wait(1100);
  assert(spares.length === 1, '예비 시뮬레이션: 방이 꽉 찼으면(maxRooms) 더 띄우지 않는다');
  ws.close(); await wait(50);
  server.close(); await wait(50);
  assert(spares.every((h) => h === spares[0] || h.closed), '예비 시뮬레이션: 서버를 닫으면 예비 페이지도 닫는다');
})().catch((e) => { console.error('FAIL: 예비 시뮬레이션 테스트 오류', e); process.exitCode = 1; });

// 225차: 사람이 모두 나가면 방을 곧 닫는다 - 실수로 나간 뒤에도 (동시 방 수가 1이어도) 새 방을 만들 수 있다.
global.__leaveTest = (async () => {
  if (typeof WebSocket === 'undefined') return;
  const rooms = [];
  const server = createGameServer({ maxRooms: 1, leaveCloseMs: 100, launchSim: async (room) => { rooms.push(room); return { close() { room.handleClosed = true; } }; } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `ws://127.0.0.1:${server.address().port}/ws`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const open = () => new Promise((res, rej) => { const w = new WebSocket(url); w.inbox = []; w.onmessage = (e) => w.inbox.push(JSON.parse(e.data)); w.onopen = () => res(w); w.onerror = rej; });
  // 1) 시뮬레이션이 붙은 뒤 한 명뿐인 사람이 나가면
  const a = await open(); a.send(JSON.stringify({ t: 'dcreate', name: '하나', size: 1 })); await wait(80);
  const R = rooms[0], sim = await open(); sim.send(JSON.stringify({ t: 'sim', code: R.code, key: R.key })); await wait(80);
  assert(a.inbox.some((m) => m.t === 'joined'), '나가면 방 닫기: (준비) 시뮬레이션이 붙어 참가함');
  a.close(); await wait(40);
  assert(server.rooms.has(R.code), '나가면 방 닫기: 바로 닫지 않고 잠깐(새로 고침·끊김) 기다린다');
  await wait(200);
  assert(!server.rooms.has(R.code) && R.handleClosed, '나가면 방 닫기: 모두 나가면 방과 시뮬레이션 페이지를 닫는다');
  // 2) 동시 방 수 1이어도 바로 새 방을 만들 수 있다. 시뮬레이션을 기다리는 중에 나가도 닫힌다.
  const b = await open(); b.send(JSON.stringify({ t: 'dcreate', name: '둘', size: 1 })); await wait(80);
  assert(b.inbox.some((m) => m.t === 'creating') && !b.inbox.some((m) => m.t === 'error'), '나가면 방 닫기: 나간 뒤 새 방을 만들 수 있다(꽉 참 아님)');
  const code2 = (b.inbox.find((m) => m.t === 'creating') || {}).code;
  b.close(); await wait(300);
  assert(!server.rooms.has(code2), '나가면 방 닫기: 시뮬레이션을 기다리던 사람이 나가도 방을 닫는다');
  try { sim.close(); } catch (e) { /* 이미 닫힘 */ }
  server.close(); await wait(50);
})().catch((e) => { console.error('FAIL: 나가면 방 닫기 테스트 오류', e); process.exitCode = 1; });

// 278차: 웹소켓 중계 방 - 브라우저끼리(판정은 방장 브라우저) 서버가 메시지만 넘긴다. 시뮬레이션을 띄우지 않는다.
global.__relayTest = (async () => {
  if (typeof WebSocket === 'undefined') return;
  let sims = 0;
  const server = createGameServer({ maxRooms: 1, launchSim: async () => { sims++; return { close() {} }; } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `ws://127.0.0.1:${server.address().port}/ws`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const open = () => new Promise((res, rej) => { const w = new WebSocket(url); w.inbox = []; w.onmessage = (e) => w.inbox.push(JSON.parse(e.data)); w.onopen = () => res(w); w.onerror = rej; });
  const tx = (w, o) => w.send(JSON.stringify(o));
  const got = (w, t) => w.inbox.filter((m) => m.t === t);
  const h = await open(), g = await open(), x = await open();
  tx(h, { t: 'create', name: '방장', code: 'AB12' }); await wait(60);
  assert(got(h, 'created')[0] && got(h, 'created')[0].code === 'AB12' && server.relays.has('AB12') && sims === 0, '웹소켓 중계: 방장이 정한 코드로 방을 연다(시뮬레이션은 띄우지 않는다)');
  tx(x, { t: 'create', name: '남', code: 'AB12' }); await wait(60);
  assert(got(x, 'error').some((m) => /이미 쓰이고/.test(m.msg)), '웹소켓 중계: 이미 쓰는 코드는 거절');
  tx(g, { t: 'probe', code: 'ab12', cid: 'gA', at: 5 }); await wait(60);
  const pr = got(h, 'probe')[0];
  assert(pr && pr.pid && pr.at === 5, '웹소켓 중계: 참가자의 길 재기를 방장에게 넘긴다');
  tx(h, { t: 'probe-ok', pid: pr.pid, at: pr.at }); await wait(60);
  assert(got(g, 'probe-ok').some((m) => m.at === 5), '웹소켓 중계: 방장의 답을 참가자에게 돌려준다(왕복 = 참가자 → 서버 → 방장 → 서버 → 참가자)');
  tx(x, { t: 'probe', code: 'QQQQ', at: 1 }); await wait(60);
  assert(got(x, 'probe-none').length === 1, '웹소켓 중계: 없는 방은 probe-none');
  tx(g, { t: 'join', code: 'AB12', name: '참가', cid: 'gA' }); await wait(60);
  assert(got(g, 'joined')[0] && got(g, 'joined')[0].host.name === '방장' && got(h, 'peer-join')[0].name === '참가', '웹소켓 중계: 참가 → 참가자에게 joined, 방장에게 peer-join');
  tx(h, { t: 'msg', d: { k: 'snap', n: 1 } }); tx(g, { t: 'msg', d: { k: 'cmd', n: 2 } }); await wait(60);
  assert(got(g, 'msg').some((m) => m.d.n === 1) && got(h, 'msg').some((m) => m.d.n === 2) && !got(x, 'msg').length, '웹소켓 중계: 방장 ↔ 참가자 메시지를 그대로 넘긴다(남에게는 안 간다)');
  tx(x, { t: 'join', code: 'AB12', name: '셋', cid: 'gB' }); await wait(60);
  assert(got(x, 'error').some((m) => m.msg === '방이 가득 참'), '웹소켓 중계: 1:1 - 다른 사람은 가득 참');
  // 같은 사람(cid)이 끊겼다 다시 오면 예전 연결을 바꿔 준다(방장에게 나감·참가를 다시 알리지 않는다)
  const g2 = await open(); tx(g2, { t: 'join', code: 'AB12', name: '참가', cid: 'gA' }); await wait(100);
  assert(got(g2, 'joined').length === 1 && got(h, 'peer-join').length === 1 && !got(h, 'peer-leave').length, '웹소켓 중계: 같은 사람이 다시 붙으면 이어 준다');
  tx(h, { t: 'msg', d: { k: 'after' } }); await wait(60);
  assert(got(g2, 'msg').some((m) => m.d.k === 'after'), '웹소켓 중계: 다시 붙은 연결로 메시지가 간다');
  tx(h, { t: 'kick' }); await wait(60);
  assert(got(g2, 'error').some((m) => /거절/.test(m.msg)), '웹소켓 중계: 방장이 참가자를 내보낸다');
  const g3 = await open(); tx(g3, { t: 'join', code: 'AB12', name: '넷', cid: 'gC' }); await wait(60);
  g3.close(); await wait(100);
  assert(got(h, 'peer-leave').length === 1, '웹소켓 중계: 참가자가 끊기면 방장에게 알린다');
  // 전용 서버 방(시뮬레이션)과 같이 돈다: 중계 방이 있어도 dcreate 한도(maxRooms)는 따로
  const d = await open(); tx(d, { t: 'dcreate', name: 'd', size: 1 }); await wait(60);
  assert(got(d, 'creating').length === 1 && sims === 1, '웹소켓 중계: 중계 방은 전용 서버 판 수에 들어가지 않는다');
  const g4 = await open(); tx(g4, { t: 'join', code: 'AB12', name: '다섯', cid: 'gD' }); await wait(60);
  h.close(); await wait(100);
  assert(got(g4, 'room-closed').length === 1 && !server.relays.has('AB12'), '웹소켓 중계: 방장이 나가면 방이 닫힌다');
  const st = await fetch(`http://127.0.0.1:${server.address().port}/status`).then((r) => r.json());
  assert(st.relay === true && st.relayRooms === 0, '/status: 웹소켓 중계를 한다고 알린다');
  for (const w of [g, g2, x, d, g4]) try { w.close(); } catch (e) { /* 무시 */ }
  server.close(); await wait(50);
})().catch((e) => { console.error('FAIL: 웹소켓 중계 테스트 오류', e); process.exitCode = 1; });
