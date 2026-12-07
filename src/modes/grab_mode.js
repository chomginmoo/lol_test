/* ============================================================
   grab_mode.js — 171차: 노틸러스 그랩 대결(grab.html)
   ------------------------------------------------------------
   맵을 두 공간(배 갑판 두 척)으로 나누고 가운데에 구덩이를 둔다. 양쪽 노틸러스가 Q(닻줄 견인)로 서로를 끌어온다.
   끌려가다가 구덩이 위를 지나면 떨어져 그 판을 진다. 바닥(갑판)은 시간이 지나면 바깥쪽부터 줄어들고, 줄어든 가장자리
   밖에 서 있어도 떨어진다. 3판 2선승. 상대는 봇(쉬움·보통·어려움) 또는 온라인(방 만들기·코드로 참가 - net_session.js).

   grab.html은 index.html과 같은 런타임을 쓰고 window.GRAB_MODE = true만 다르다(tools/embed_runtime.py가 만든다).
   GRAB_MODE가 아니면 이 파일은 아무것도 하지 않는다(사이트 본편은 그대로).

   규칙 판정(낙사·라운드·점수)은 혼자 하기에서는 이 브라우저가, 온라인에서는 방장이 한다(방장 권위 - net_session.js와 같은 원칙).
   참가자는 방장이 보내는 상태({k:'grab'})로 바닥 크기·점수·라운드 안내만 그린다(위치·낙하 높이는 스냅샷이 옮긴다).

   이 모드에서 바뀌는 엔진 동작(모두 GRAB_MODE일 때만):
   - 칼바람 나락 맵·포탑·미니언·허수아비·상점·연습 도구를 쓰지 않는다(howling_abyss.js, 이 파일의 grabEnsureSetup).
   - 노틸러스 Q가 적을 맞히면 노틸러스는 제자리에 있고 대상만 노틸러스 앞까지 끌려온다(nautilus.js _nautilusQHitUnit) -
     원작처럼 서로 가운데서 만나면 둘 다 구덩이에 빠지기 때문이다. 끌려오는 시간은 원작과 같다(둘이 다가가던 속도를 합친 속도).
   - 피해로는 죽지 않는다(체력은 계속 가득) - 지는 방법은 떨어지는 것뿐이다.
   - 걷기·점멸은 자기 갑판 밖으로 나가지 못한다(목적지를 자기 갑판 안으로 고친다).
   ============================================================ */
// var(호이스팅): 메인 루프(champion_glb_loader.js)는 이 파일보다 먼저 돌기 시작한다 - 그때 아래 함수가 불려도 undefined(꺼짐)로 본다.
// _grabReady는 이 파일 끝에서 켠다(그 전에는 GRAB_CFG 등 아래 const를 아직 쓸 수 없다).
var GRAB_MODE = typeof window !== 'undefined' && !!window.GRAB_MODE;
var _grabReady = false;

// 경기장 크기(LoL 단위). z축으로 나눈다: 파랑 갑판은 +z(카메라 쪽), 빨강 갑판은 -z. 구덩이는 |z| < pitHalf.
const GRAB_CFG = {
  pitHalf: 260,              // 구덩이 폭의 절반(구덩이 폭 520 - 평타 사거리 175로는 닿지 않는다)
  depth0: 820, depth1: 300,  // 갑판 깊이(구덩이 가장자리 → 바깥 끝): 처음 → 가장 줄었을 때
  halfW0: 760, halfW1: 300,  // 갑판 폭의 절반(x): 처음 → 가장 줄었을 때
  shrinkDelaySec: 6,         // 라운드 시작 뒤 줄어들기 시작할 때까지
  shrinkSec: 50,             // 처음 크기 → 가장 작은 크기까지 걸리는 시간
  introSec: 3,               // 라운드 시작 전 카운트다운
  fallSec: 1.8,              // 떨어지는 장면
  roundsToWin: 2,            // 3판 2선승
  level: 18,                 // 모든 스킬 최고 랭크(Q5 W5 E5 R3)
  spells: ['flash', 'ghost'],
  netSendSec: 0.2,
};
const GRAB_TEAMS = ['BLUE', 'RED'];
const GRAB_TEAM_NAME = { BLUE: '파랑', RED: '빨강' };
const _gW = (lol) => lolRangeToWorld(lol);
const _gSide = (team) => (team === 'RED' ? -1 : 1);
const _gOther = (team) => (team === 'RED' ? 'BLUE' : 'RED');

// ---------------- 경기장 모양(순수 계산 - 테스트가 직접 부른다) ----------------
// shrink 0(처음) ~ 1(가장 작음)일 때 한쪽 갑판의 사각형(월드). 갑판은 구덩이 쪽 가장자리를 그대로 두고 바깥쪽과 양옆이 줄어든다.
function grabSideRect(team, shrink) {
  const s = Math.max(0, Math.min(1, shrink || 0));
  const depth = _gW(GRAB_CFG.depth0 + (GRAB_CFG.depth1 - GRAB_CFG.depth0) * s);
  const halfW = _gW(GRAB_CFG.halfW0 + (GRAB_CFG.halfW1 - GRAB_CFG.halfW0) * s);
  const near = _gW(GRAB_CFG.pitHalf), far = near + depth, sg = _gSide(team);
  return { minX: -halfW, maxX: halfW, minZ: sg > 0 ? near : -far, maxZ: sg > 0 ? far : -near, near, far, halfW, depth, sign: sg };
}
function grabRectContains(r, p, margin = 0) { return p.x >= r.minX + margin && p.x <= r.maxX - margin && p.z >= r.minZ + margin && p.z <= r.maxZ - margin; }
function grabClampToRect(r, p, margin = 0) {
  p.x = Math.min(r.maxX - margin, Math.max(r.minX + margin, p.x));
  p.z = Math.min(r.maxZ - margin, Math.max(r.minZ + margin, p.z));
  return p;
}
function grabInPit(p) { return Math.abs(p.z) < _gW(GRAB_CFG.pitHalf); }
// 시간(라운드 진행 초) → 줄어든 정도
function grabShrinkAt(playSec) { return Math.max(0, Math.min(1, (playSec - GRAB_CFG.shrinkDelaySec) / GRAB_CFG.shrinkSec)); }
function grabSpawnPoint(team) { const r = grabSideRect(team, 0); return new THREE.Vector3(0, 0, r.sign * (r.near + r.depth * 0.5)); }
// 한 판의 결과: 떨어진 팀 목록 → 이긴 팀(둘 다 떨어지면 비김 = null)
function grabRoundWinner(losers) { if (!losers || losers.length !== 1) return null; return _gOther(losers[0]); }

// ---------------- 상태 ----------------
// grabMatch: { mode:'bot'|'host', players:{BLUE,RED}, score:{BLUE,RED}, round, phase:'intro'|'play'|'fall'|'over', phaseT, playT, shrink, losers:[], winner }
let grabMatch = null;
let _grabClampSide = null;      // clampPosition이 이 팀 갑판으로 고친다(이동·점멸 명령을 처리하는 동안)
let _grabGuestState = null;     // 온라인 참가자: 방장이 보낸 마지막 상태
let _grabNetSendAcc = 0, _grabNetLastKey = '';
let _grabSetupDone = false, _grabPreppedController = null;
let _grabShownPhaseKey = '';

function grabActive() { return !!(GRAB_MODE && _grabReady); }
// 지금 규칙이 도는 판(방장·혼자) 또는 받은 상태(참가자)
function grabCurrentShrink() {
  if (typeof netGuestMode !== 'undefined' && netGuestMode) return _grabGuestState ? _grabGuestState.sh || 0 : 0;
  return grabMatch ? grabMatch.shrink : 0;
}
function grabCanAct(u) {
  if (!GRAB_MODE || !_grabReady) return true;
  if (u && u._grabFall) return false;
  if (!grabMatch) return true; // 판이 없을 때(메뉴 뒤 연습)는 자유
  return grabMatch.phase === 'play';
}

// ---------------- 맵 객체(howlingAbyssMap 자리) ----------------
// 이동 경계(clampPosition): 이동·점멸 명령을 처리하는 동안(_grabClampSide)에는 그 팀 갑판 안으로, 아니면 경기장 바깥 테두리 안으로.
// 지형(isInsidePlayableArea): 경기장에는 벽이 없다(허공) - 노틸러스 Q가 구덩이나 바깥에 "박히지" 않는다.
const grabArenaMap = {
  group: null, // 미니맵·구조물·미니언이 칼바람 맵으로 착각하지 않게 비워 둔다
  laneMinX: -_gW(GRAB_CFG.halfW0), laneMaxX: _gW(GRAB_CFG.halfW0),
  laneMinZ: -_gW(GRAB_CFG.pitHalf + GRAB_CFG.depth0), laneMaxZ: _gW(GRAB_CFG.pitHalf + GRAB_CFG.depth0),
  get spawnBlue() { return grabSpawnPoint('BLUE'); },
  get spawnRed() { return grabSpawnPoint('RED'); },
  blueNexus: null, redNexus: null, blueTurret: null, redTurret: null, pathBlueToRed: [], pathRedToBlue: [],
  clampPosition(p) {
    const sh = grabCurrentShrink();
    const side = _grabClampSide || _grabGuestDefaultSide();
    if (side) return grabClampToRect(grabSideRect(side, sh), p, _gW(10));
    const b = grabSideRect('BLUE', sh);
    p.x = Math.min(b.maxX, Math.max(b.minX, p.x));
    p.z = Math.min(b.far, Math.max(-b.far, p.z));
    return p;
  },
  isInsidePlayableArea() { return true; },
  updateSnow() {},
};
// 온라인 참가자 화면의 내 이동 예측(net_session.js)은 맵 경계로 clampPosition을 쓴다 - 참가자는 자기 갑판으로.
function _grabGuestDefaultSide() {
  if (typeof netGuestMode === 'undefined' || !netGuestMode) return null;
  return typeof controller !== 'undefined' && controller ? controller.team : null;
}
function grabWithSide(team, fn) {
  const prev = _grabClampSide; _grabClampSide = team || null;
  try { return fn(); } finally { _grabClampSide = prev; }
}

// ---------------- 경기장 화면 ----------------
const grabArena = { group: null, decks: {}, water: null, t: 0, shownShrink: 0 };
function _grabDeckTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#5a4128'; g.fillRect(0, 0, 512, 512);
  const plank = 64;
  for (let i = 0; i < 512 / plank; i++) {
    const tone = 70 + Math.floor(Math.random() * 30);
    g.fillStyle = `rgb(${tone + 25},${tone},${Math.floor(tone * 0.62)})`;
    g.fillRect(0, i * plank + 2, 512, plank - 4);
    for (let k = 0; k < 40; k++) { // 나뭇결
      g.strokeStyle = `rgba(30,18,8,${0.08 + Math.random() * 0.12})`; g.lineWidth = 1 + Math.random() * 1.5;
      const y = i * plank + 4 + Math.random() * (plank - 8);
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + (Math.random() - 0.5) * 6, 340, y + (Math.random() - 0.5) * 6, 512, y); g.stroke();
    }
    const cut = (i % 2 ? 128 : 320) + Math.floor(Math.random() * 40); // 판자 이음매 + 못
    g.fillStyle = '#26180b'; g.fillRect(cut, i * plank + 2, 3, plank - 4);
    g.fillStyle = '#9a9a92';
    for (const x of [cut - 10, cut + 13]) for (const y of [i * plank + 12, i * plank + plank - 12]) { g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill(); }
  }
  g.fillStyle = '#1e140a'; for (let i = 0; i <= 512 / plank; i++) g.fillRect(0, i * plank - 2, 512, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function _grabBuildArena() {
  if (grabArena.group || typeof scene === 'undefined') return;
  const group = new THREE.Group(); group.name = 'grabArena';
  scene.add(group); grabArena.group = group;
  scene.background = new THREE.Color(0x03101a);
  scene.fog = new THREE.Fog(0x03101a, 40, 120);
  // 바다 밑(구덩이 아래로 보이는 깊은 물)
  const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: 0x06283a, fog: true }));
  water.rotation.x = -Math.PI / 2; water.position.y = -16; group.add(water); grabArena.water = water;
  const baseTex = _grabDeckTexture();
  const H = 2.4; // 갑판 두께
  for (const team of GRAB_TEAMS) {
    const tex = baseTex.clone(); tex.needsUpdate = true;
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 });
    const side = new THREE.MeshStandardMaterial({ color: 0x2b1d10, roughness: 0.95 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [side, side, top, side, side, side]);
    box.receiveShadow = true; group.add(box);
    const color = team === 'BLUE' ? 0x3fa7ff : 0xff5a4a;
    // 구덩이 쪽 가장자리(팀 색 빛줄)와 바깥 세 가장자리(줄어들 때 빨갛게 깜빡이는 경고 줄)
    const stripMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
    const pitEdge = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), stripMat); pitEdge.rotation.x = -Math.PI / 2; group.add(pitEdge);
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, depthWrite: false });
    const warn = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), warnMat); m.rotation.x = -Math.PI / 2; group.add(m); return m; });
    // 갑판 아래로 늘어진 쇠사슬 기둥(장식) - 네 귀퉁이
    const posts = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 12, 6), new THREE.MeshStandardMaterial({ color: 0x3a4248, metalness: 0.6, roughness: 0.5 })); group.add(m); return m; });
    grabArena.decks[team] = { box, top, tex, pitEdge, warn, warnMat, posts, H };
  }
  _grabLayoutArena(0);
}
function _grabLayoutArena(shrink) {
  if (!grabArena.group) return;
  grabArena.shownShrink = shrink;
  for (const team of GRAB_TEAMS) {
    const d = grabArena.decks[team], r = grabSideRect(team, shrink);
    const w = r.maxX - r.minX, dz = r.maxZ - r.minZ, cz = (r.minZ + r.maxZ) / 2;
    d.box.scale.set(w, d.H, dz); d.box.position.set(0, -d.H / 2, cz);
    d.tex.repeat.set(w / 4, dz / 4); d.tex.offset.set(-w / 8, 0);
    d.tex.rotation = 0;
    const strip = _gW(22);
    d.pitEdge.scale.set(w, strip, 1); d.pitEdge.position.set(0, 0.03, r.sign * (r.near + strip / 2));
    // 경고 줄: 바깥 끝, 왼쪽, 오른쪽
    const ws = _gW(45);
    d.warn[0].scale.set(w, ws, 1); d.warn[0].position.set(0, 0.035, r.sign * (r.far - ws / 2));
    d.warn[1].scale.set(ws, dz, 1); d.warn[1].position.set(r.minX + ws / 2, 0.035, cz);
    d.warn[2].scale.set(ws, dz, 1); d.warn[2].position.set(r.maxX - ws / 2, 0.035, cz);
    const corners = [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ]];
    d.posts.forEach((m, i) => m.position.set(corners[i][0] * 0.96, -d.H - 6, corners[i][1] + (corners[i][1] > 0 ? -0.3 : 0.3)));
  }
}
function _grabTickArenaVisual(dt) {
  if (!grabArena.group) return;
  grabArena.t += dt;
  const target = grabCurrentShrink();
  // 참가자는 0.2초마다 받는 값 - 부드럽게 따라간다
  const s = Math.abs(target - grabArena.shownShrink) > 0.25 ? target : grabArena.shownShrink + (target - grabArena.shownShrink) * Math.min(1, dt * 8);
  if (Math.abs(s - grabArena.shownShrink) > 1e-5 || target === 0) _grabLayoutArena(s);
  const phase = _grabPhaseForView();
  const shrinking = phase === 'play' && target > 0 && target < 1;
  const soon = phase === 'play' && target === 0 && _grabPlaySecForView() > GRAB_CFG.shrinkDelaySec - 2;
  const pulse = 0.35 + 0.35 * Math.sin(grabArena.t * 7);
  for (const team of GRAB_TEAMS) grabArena.decks[team].warnMat.opacity = shrinking || soon ? pulse : 0;
}

// ---------------- 챔피언 준비 ----------------
function grabPrepUnit(u) {
  if (!u) return;
  withCombatActor(u, () => {
    u.champLevel = GRAB_CFG.level; u.currentExp = 0; u.skillPoints = 0;
    u.skillLevels = { Q: 5, W: 5, E: 5, R: 3 };
    if (typeof setSummonerSpell === 'function') { setSummonerSpell(u, 'D', GRAB_CFG.spells[0]); setSummonerSpell(u, 'F', GRAB_CFG.spells[1]); }
    u.items = []; u.gold = 0;
    if (typeof recomputeItemStats === 'function') recomputeItemStats(u);
    u.recomputeStats(); u.hp = u.maxHp; u.mp = u.maxMp;
  });
  if (typeof updateBars === 'function') updateBars(u);
  if (u === (typeof controller !== 'undefined' ? controller : null)) {
    if (typeof updateSkillUI === 'function') updateSkillUI(u.cooldowns);
    if (typeof updateExpUI === 'function') updateExpUI(u); // 초상화 레벨 숫자
    if (typeof _updateSkillLevelUpButtons === 'function') _updateSkillLevelUpButtons(u);
    if (typeof updateHudStats === 'function') updateHudStats(u, true);
  }
}
// 한 판을 새로 시작할 때: 상태·쿨다운·떨어짐을 지우고 자기 갑판 가운데로.
function grabResetUnitForRound(u, team) {
  if (!u) return;
  withCombatActor(u, () => {
    try { u._clearPending(); u._clearActionTimers(); } catch (e) { /* 없음 */ }
    if (typeof u._nautilusLolStopAll === 'function') u._nautilusLolStopAll();
    if (typeof u._nautilusReset === 'function') u._nautilusReset();
    if (typeof clearUnitCombatState === 'function') clearUnitCombatState(u);
    u._pullState = null; u._dashState = null; u.pendingCast = null; u.pendingMove = null; u._ccBufferedMove = null;
    u.currentActionKey = null; u.currentPhase = null;
    u.cooldowns = { Q: 0, W: 0, E: 0, R: 0 };
    if (u.summoners) for (const k of Object.keys(u.summoners)) if (u.summoners[k]) u.summoners[k].readyAt = 0;
    u.hp = u.maxHp; u.mp = u.maxMp;
    u.targetPos = null; u.currentTarget = null; u.attackOrderActive = false; u.attackOrderAnchor = null; u.isChasing = false;
    u._grabFall = null;
    u.root.position.copy(grabSpawnPoint(team)); u.root.position.y = 0;
    u.root.rotation.set(0, 0, 0);
    const look = new THREE.Vector3(0, 0, -_gSide(team));
    if (typeof u.faceDirectionInstant === 'function') u.faceDirectionInstant(look);
    if (typeof u.setState === 'function') u.setState(STATE.IDLE);
    if (u.actionData && u.actionData.idle && typeof u.playFirstAvailable === 'function') u.playFirstAvailable(u.actionData.idle.clips, { fade: 0.1 });
  });
  if (u._hpLabel3d) u._hpLabel3d.visible = true;
  u._grabLastPos = u.root.position.clone();
  if (typeof updateBars === 'function') updateBars(u);
}

// ---------------- 판(매치) ----------------
function grabNewMatch(blue, red, mode) {
  grabMatch = { mode, players: { BLUE: blue, RED: red }, score: { BLUE: 0, RED: 0 }, round: 0, phase: 'intro', phaseT: 0, playT: 0, shrink: 0, losers: [], winner: null, lastRoundWinner: null };
  blue.team = 'BLUE'; red.team = 'RED';
  grabPrepUnit(blue); grabPrepUnit(red);
  _grabNetLastKey = '';
  grabStartRound();
  return grabMatch;
}
function grabStartRound() {
  const m = grabMatch; if (!m) return;
  m.round += 1; m.phase = 'intro'; m.phaseT = 0; m.playT = 0; m.shrink = 0; m.losers = [];
  for (const team of GRAB_TEAMS) grabResetUnitForRound(m.players[team], team);
  if (typeof projectiles !== 'undefined' && projectiles && typeof projectiles.clear === 'function') projectiles.clear();
  if (typeof snapCameraTo === 'function' && typeof controller !== 'undefined' && controller) snapCameraTo(cameraFocusPoint(controller.root.position, 1));
}
// 떨어지기 시작(cause: 'pit' 구덩이 | 'edge' 줄어든 가장자리)
function grabStartFall(u, cause) {
  if (!u || u._grabFall) return;
  u._grabFall = { t: 0, vy: 0, cause, spin: (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random()) };
  withCombatActor(u, () => {
    try { u._clearPending(); u._clearActionTimers(); } catch (e) { /* 없음 */ }
    u._pullState = null; u._dashState = null; u.targetPos = null; u.currentTarget = null; u.attackOrderActive = false;
    // 172차: 떨어지는 노틸러스가 던지던 닻·궁은 끝낸다(예전엔 떨어지는 중에 날아가던 닻이 살아남은 쪽을 맞혀 구덩이 위로 끌어갔다)
    const n = u._nautilus;
    if (n) { n.qPending = null; n.qTravel = null; n.qPull = null; n.rPending = null; n.rTravel = null; }
    if (typeof u._nautilusLolStopAll === 'function') u._nautilusLolStopAll();
    if (typeof applyStatus === 'function') applyStatus(u, { id: 'grabFall', type: 'STUN', duration: 30, value: 1, source: u });
  });
  if (u._hpLabel3d) u._hpLabel3d.visible = false; // 머리 위 바(CSS2D)는 visible로 감춘다 - 떨어지는 동안 앞 갑판 위에 떠 보였다
  const m = grabMatch;
  if (m && !m.losers.includes(u.team)) m.losers.push(u.team);
  if (m && m.phase === 'play') { m.phase = 'fall'; m.phaseT = 0; }
}
function _grabTickFall(u, dt) {
  const f = u && u._grabFall; if (!f) return;
  f.t += dt; f.vy += 30 * dt;
  u.root.position.y -= f.vy * dt;
  u.root.rotation.z += f.spin * dt * 0.6;
  if (u.root.position.y < -30) u.root.position.y = -30;
}
// 매 단계: 한 챔피언의 위치 규칙. 반환: 떨어지기 시작했으면 원인.
// - 자기 갑판 안: 지난 위치로 기억
// - 적 Q에 끌려가는 중(_pullState.grabPull): 구덩이 위(또는 경기장 밖)면 떨어진다. 이번 단계에 구덩이를 건너뛰었어도(빠른 끌림) 떨어진다.
// - 그 밖에 갑판을 벗어났는데 지난 위치가 지금 갑판 안이면: 스스로 걸어 나간 것 - 안으로 되돌린다.
// - 지난 위치도 지금 갑판 밖이면: 갑판이 줄어 발밑이 사라졌다 - 떨어진다.
function grabApplyPositionRule(u, team, shrink) {
  if (!u || u._grabFall) return null;
  const p = u.root.position, rect = grabSideRect(team, shrink);
  const last = u._grabLastPos || p.clone();
  if (grabRectContains(rect, p)) { u._grabLastPos = p.clone(); return null; }
  const pulled = u._pullState && u._pullState.grabPull;
  if (pulled) {
    const crossed = Math.sign(p.z || 1e-9) !== Math.sign(last.z || 1e-9);
    if (grabInPit(p) || crossed || Math.abs(p.x) > rect.halfW) { grabStartFall(u, 'pit'); return 'pit'; }
    u._grabLastPos = p.clone();
    return null;
  }
  if (grabRectContains(rect, last)) { grabClampToRect(rect, p, _gW(2)); u._grabLastPos = p.clone(); return null; }
  grabStartFall(u, grabInPit(p) ? 'pit' : 'edge');
  return u._grabFall ? u._grabFall.cause : null;
}
// 172차: 떨어진 노틸러스의 닻줄은 끊긴다 - 그 닻에 끌려오던 상대는 그 자리에서 멈춘다(구덩이 위였다면 같은 단계의 규칙이 이미 떨어뜨렸다).
// 두 챔피언의 규칙을 다 적용한 뒤에 부른다(파랑을 먼저 보고 바로 끊으면, 같은 단계에 구덩이에 들어선 빨강이 되돌려져 살았다).
function _grabCutRopes(m) {
  for (const t of GRAB_TEAMS) {
    const u = m.players[t], p = u && u._pullState;
    if (!p || !p.grabPull || !p.grabPull._grabFall || u._grabFall) continue;
    u._pullState = null;
    const rect = grabSideRect(t, m.shrink);
    if (!grabRectContains(rect, u.root.position)) grabClampToRect(rect, u.root.position, _gW(2));
    u._grabLastPos = u.root.position.clone();
  }
}
// 규칙 한 단계(혼자 하기·방장). 시뮬레이션 단계 끝에서 부른다.
function grabRulesStep(dt) {
  const m = grabMatch; if (!m) return;
  const units = GRAB_TEAMS.map((t) => m.players[t]);
  if (units.some((u) => !u || u._removed)) { grabMatch = null; return; }
  m.phaseT += dt;
  for (const u of units) {
    if (!u._grabFall && m.phase !== 'over') { u.hp = u.maxHp; } // 피해로는 죽지 않는다
    _grabTickFall(u, dt);
  }
  if (m.phase === 'intro') {
    for (const t of GRAB_TEAMS) { const u = m.players[t]; u._grabLastPos = u.root.position.clone(); }
    if (m.phaseT >= GRAB_CFG.introSec) { m.phase = 'play'; m.phaseT = 0; }
    return;
  }
  if (m.phase === 'play') {
    m.playT += dt; m.shrink = grabShrinkAt(m.playT);
    for (const t of GRAB_TEAMS) grabApplyPositionRule(m.players[t], t, m.shrink);
    _grabCutRopes(m);
    return;
  }
  if (m.phase === 'fall') {
    // 같은 순간(떨어지는 장면 0.15초 안)에 상대도 떨어지면 비김
    if (m.phaseT < 0.15) for (const t of GRAB_TEAMS) grabApplyPositionRule(m.players[t], t, m.shrink);
    _grabCutRopes(m);
    if (m.phaseT >= GRAB_CFG.fallSec) {
      const w = grabRoundWinner(m.losers);
      m.lastRoundWinner = w;
      if (w) m.score[w] += 1;
      if (w && m.score[w] >= GRAB_CFG.roundsToWin) { m.phase = 'over'; m.phaseT = 0; m.winner = w; grabOnMatchOver(w); }
      else grabStartRound();
    }
  }
}
function grabOnMatchOver(winner) {
  const m = grabMatch;
  if (m && m.mode === 'host') {
    if (typeof netState !== 'undefined' && netState && netState.client) _grabNetSend(true);
    if (typeof emitGameEvent === 'function') emitGameEvent('gameOver', { winnerTeam: winner }); // net_session.js가 참가자에게 'end'를 보내고 결과 화면을 띄운다
  } else {
    _grabShowEndOverlay(winner);
  }
}

// ---------------- 봇 ----------------
const GRAB_BOT_DIFFICULTY = {
  easy: { think: 0.4, react: 0.55, dodge: 0.25, aimErrLol: 140, lead: 0.3, flash: false, qChance: 0.6, rUse: 0.3 },
  normal: { think: 0.22, react: 0.3, dodge: 0.6, aimErrLol: 70, lead: 0.75, flash: false, qChance: 0.85, rUse: 0.7 },
  hard: { think: 0.1, react: 0.12, dodge: 0.9, aimErrLol: 25, lead: 1, flash: true, qChance: 1, rUse: 1 },
};
class GrabBotBrain {
  constructor(bot, difficulty) {
    this.bot = bot; this.setDifficulty(difficulty);
    this.acc = 0; this.vel = new THREE.Vector3(); this.lastEnemyPos = null; this.strafe = Math.random() < 0.5 ? -1 : 1; this.nextStrafeAt = 0;
    this.memo = new WeakMap(); this.mode = 'GRAB';
  }
  setDifficulty(name) { this.difficulty = GRAB_BOT_DIFFICULTY[name] ? name : 'normal'; this.cfg = GRAB_BOT_DIFFICULTY[this.difficulty]; }
  _enemy() { const m = grabMatch; return m ? m.players[_gOther(this.bot.team)] : null; }
  tick(dt) {
    const b = this.bot;
    if (!grabCanAct(b)) { this.acc = 0; return; }
    this.acc += dt;
    if (this.acc < this.cfg.think) return;
    const step = this.acc; this.acc = 0;
    this.think(step);
  }
  _rect() { return grabSideRect(this.bot.team, grabMatch ? grabMatch.shrink : 0); }
  _move(p) { const b = this.bot; grabClampToRect(this._rect(), p, _gW(70)); b.moveTo(p); }
  _speed() { const b = this.bot; return (typeof getFinalMoveSpeed === 'function' ? getFinalMoveSpeed(b.stats) : _gW(340)) || _gW(340); }
  _now() { return performance.now(); }
  // 날아오는(또는 던지려는) 닻을 옆으로 피한다
  _dodge(enemy) {
    const b = this.bot, n = enemy._nautilus; if (!n) return false;
    const t = n.qTravel, pend = n.qPending;
    if (!t && !pend) return false;
    if (typeof isCrowdControlled === 'function' && isCrowdControlled(b)) return false;
    const key = t || pend;
    let memo = this.memo.get(key);
    if (!memo) { memo = { at: this._now(), will: Math.random() < this.cfg.dodge }; this.memo.set(key, memo); }
    if (!memo.will || this._now() - memo.at < this.cfg.react * 1000) return false;
    const origin = t ? t.origin : enemy.root.position, dir = t ? t.dir : pend.dir;
    const traveled = t ? t.traveled : 0, halfW = t ? t.halfWidth : _gW(90);
    const p = b.root.position, r = getCollisionRadius(b) || 0;
    const rel = new THREE.Vector3(p.x - origin.x, 0, p.z - origin.z);
    const along = rel.dot(dir); if (along < traveled - r) return false; // 이미 지나갔다
    const side = rel.x * -dir.z + rel.z * dir.x;
    const need = halfW + r + _gW(35) - Math.abs(side); if (need <= 0) return false;
    const speedQ = t ? t.speed : _gW(2000);
    const tHit = Math.max(0, along - r - traveled) / Math.max(1e-6, speedQ) + (pend ? Math.max(0, pend.remainingFireSec) : 0);
    // 피할 방향: 지금 있는 쪽(가운데에 걸쳤으면 갑판 가운데 쪽), 그쪽이 가장자리라 못 가면 반대쪽
    const rect = this._rect();
    let sg = side >= 0 ? 1 : -1;
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    const room = (s) => { const q = p.clone().addScaledVector(perp, s * (need + _gW(60))); return grabRectContains(rect, q, _gW(40)); };
    if (!room(sg) && room(-sg)) sg = -sg;
    const dest = p.clone().addScaledVector(perp, sg * (need + _gW(80)));
    const tMove = (need + _gW(10)) / Math.max(1e-6, this._speed());
    if (tMove > tHit && this.cfg.flash && b.summoners) { // 걸어서는 늦다 - 점멸
      const slot = Object.keys(b.summoners).find((k) => b.summoners[k] && b.summoners[k].id === 'flash' && !(b.summoners[k].readyAt > this._now()));
      if (slot && typeof castSummonerSpell === 'function') { castSummonerSpell(b, slot, p.clone().addScaledVector(perp, sg * _gW(400)), null); return true; }
    }
    this._move(dest);
    return true;
  }
  think(step) {
    const b = this.bot, enemy = this._enemy();
    if (!enemy || enemy._grabFall || !isChampionAlive(b)) return;
    const ep = enemy.root.position.clone();
    if (this.lastEnemyPos && step > 0) this.vel.set((ep.x - this.lastEnemyPos.x) / step, 0, (ep.z - this.lastEnemyPos.z) / step);
    this.lastEnemyPos = ep.clone();
    if (this._dodge(enemy)) return;
    if (b.currentActionKey) return; // 시전 중
    const p = b.root.position, rect = this._rect(), now = this._now();
    const dist = getHorizontalDistance(p, ep);
    const cd = b._champData ? b._champData() : {};
    const qRange = _gW((cd.Q && cd.Q.range) || 1122) + (getCollisionRadius(enemy) || 0);
    const enemyHelpless = typeof isCrowdControlled === 'function' && isCrowdControlled(enemy);
    const qReady = !(b.cooldowns && b.cooldowns.Q > 0);
    // 1) 가장자리가 다가오면 안쪽으로
    const edgeGap = Math.min(p.x - rect.minX, rect.maxX - p.x, rect.sign > 0 ? rect.maxZ - p.z : p.z - rect.minZ);
    if (edgeGap < _gW(140)) { this._move(new THREE.Vector3(p.x * 0.5, 0, rect.sign * (rect.near + rect.depth * 0.45))); return; }
    // 2) 궁극기: 닿으면 기절 - 바로 이어서 닻
    if (qReady && !(b.cooldowns && b.cooldowns.R > 0) && dist <= _gW((cd.R && cd.R.range) || 825) && Math.random() < this.cfg.rUse * step * 3) {
      b.currentTarget = enemy; b.castAbility('R', ep.clone()); return;
    }
    // 3) E(역류)는 가까우면
    if (!(b.cooldowns && b.cooldowns.E > 0) && dist <= _gW(((cd.E && cd.E.radius) || 590) - 40)) { b.castAbility('E', ep.clone()); return; }
    // 4) 닻(Q): 상대가 움직이는 방향을 앞질러 겨눈다
    if (qReady && dist <= qRange && (enemyHelpless || Math.random() < this.cfg.qChance * Math.min(1, step * 4))) {
      const speedQ = _gW((cd.Q && cd.Q.missileSpeed) || 2000);
      const tHit = (cd.Q && cd.Q.castTimeSec || 0.25) + dist / Math.max(1e-6, speedQ);
      const aim = ep.clone();
      if (!enemyHelpless) {
        aim.addScaledVector(this.vel, tHit * this.cfg.lead);
        const err = _gW(this.cfg.aimErrLol) * (Math.random() * 2 - 1);
        aim.x += err;
      }
      b.castAbility('Q', aim);
      return;
    }
    // 5) W(보호막)는 상대가 가까우면 가끔
    if (!(b.cooldowns && b.cooldowns.W > 0) && dist < qRange * 0.8 && Math.random() < 0.15) { b.castAbility('W', p.clone()); return; }
    // 6) 자리 잡기: 내 닻이 준비됐으면 사거리 안으로, 아니면 상대 닻 사거리 밖으로(갑판이 허락하는 만큼). 옆으로는 계속 흔든다.
    const enemyQReady = !(enemy.cooldowns && enemy.cooldowns.Q > 0);
    let wantDz;
    if (qReady) wantDz = Math.max(_gW(80), Math.min(rect.depth - _gW(80), (qRange * 0.85) - Math.abs(ep.z) - rect.near));
    else if (enemyQReady) wantDz = rect.depth - _gW(110);
    else wantDz = rect.depth * 0.5;
    if (now >= this.nextStrafeAt) { this.strafe = -this.strafe; this.nextStrafeAt = now + 600 + Math.random() * 1200; }
    const x = Math.max(rect.minX + _gW(90), Math.min(rect.maxX - _gW(90), ep.x * 0.4 + this.strafe * _gW(260) + (Math.random() - 0.5) * _gW(120)));
    const dest = new THREE.Vector3(x, 0, rect.sign * (rect.near + Math.max(_gW(60), wantDz)));
    if (getHorizontalDistance(p, dest) > _gW(40)) this._move(dest);
  }
}

// ---------------- 시작(메뉴) ----------------
function _grabWaitController(timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const poll = () => {
      if (typeof controller !== 'undefined' && controller && controller.championId === 'nautilus' && controller.root) { resolve(controller); return; }
      if (Date.now() - t0 > timeoutMs) { reject(new Error('노틸러스를 불러오지 못했습니다')); return; }
      setTimeout(poll, 100);
    };
    poll();
  });
}
function grabEnsureNautilus() {
  if (typeof controller !== 'undefined' && controller && controller.championId === 'nautilus') return Promise.resolve(controller);
  if (typeof loadChampionFromLibrary === 'function') loadChampionFromLibrary('nautilus');
  return _grabWaitController();
}
async function grabStartBotMatch(difficulty = 'normal') {
  _grabMenuStatus('노틸러스를 불러오는 중…');
  try {
    const me = await grabEnsureNautilus();
    if (typeof netState !== 'undefined' && netState && typeof netLeave === 'function') netLeave(true);
    if (typeof clearEnemyBots === 'function') clearEnemyBots();
    _grabCloseEndOverlay();
    const bot = await spawnEnemyBot('nautilus', { team: 'RED', difficulty, position: grabSpawnPoint('RED'), name: '노틸러스 봇' });
    bot.brain = new GrabBotBrain(bot, difficulty);
    me.team = 'BLUE';
    if (typeof visionSystem !== 'undefined' && visionSystem && visionSystem.setViewTeam) visionSystem.setViewTeam('BLUE');
    grabNewMatch(me, bot, 'bot');
    grabMatch.difficulty = difficulty;
    _grabShowMenu(false);
    if (typeof paused !== 'undefined' && paused && typeof togglePause === 'function') togglePause(true);
  } catch (e) {
    console.error('[GRAB]', e); _grabMenuStatus('시작하지 못했습니다: ' + (e.message || e));
  }
}
function grabBackToMenu() {
  grabMatch = null;
  if (typeof netState !== 'undefined' && netState && typeof netLeave === 'function') netLeave(true);
  if (typeof clearEnemyBots === 'function') clearEnemyBots();
  _grabCloseEndOverlay();
  if (typeof controller !== 'undefined' && controller) { controller.team = 'BLUE'; grabResetUnitForRound(controller, 'BLUE'); }
  _grabShowMenu(true);
}

// ---------------- 온라인 ----------------
// 방장: 대전이 시작되면(원격 챔피언이 생기고 참가자가 준비되면) 새 판. 참가자 쪽 노틸러스도 같은 준비(레벨·주문).
function _grabHostWatch() {
  if (typeof netState === 'undefined' || !netState || netState.role !== 'host' || netState.dedicated) return;
  const st = netState;
  const remote = st.remote;
  if (!remote || remote._removed || !st.guestReady || typeof controller === 'undefined' || !controller) return;
  if (grabMatch && grabMatch.mode === 'host' && grabMatch.players.RED === remote && grabMatch.players.BLUE === controller) return;
  grabNewMatch(controller, remote, 'host');
  _grabShowMenu(false);
}
// 방장 → 참가자: 판 상태(0.2초마다 + 단계가 바뀌면 바로)
function _grabNetState() {
  const m = grabMatch;
  return { k: 'grab', ph: m.phase, rd: m.round, sb: m.score.BLUE, sr: m.score.RED, sh: Math.round(m.shrink * 1000) / 1000, pt: Math.round(m.playT * 10) / 10, ls: m.losers.slice(), lw: m.lastRoundWinner, w: m.winner };
}
function _grabNetSend(force) {
  const st = typeof netState !== 'undefined' ? netState : null;
  if (!st || st.role !== 'host' || !st.client || !st.guestReady || !grabMatch || grabMatch.mode !== 'host') return;
  const s = _grabNetState();
  const key = [s.ph, s.rd, s.sb, s.sr, s.ls.join()].join('|');
  if (force || key !== _grabNetLastKey || _grabNetSendAcc >= GRAB_CFG.netSendSec) {
    _grabNetLastKey = key; _grabNetSendAcc = 0;
    st.client.sendMsg(s);
  }
}
// 참가자: 받은 상태
function grabModeOnNet(d) {
  if (!GRAB_MODE || !_grabReady || !d) return;
  _grabGuestState = { ph: String(d.ph || ''), rd: d.rd | 0, sb: d.sb | 0, sr: d.sr | 0, sh: Number(d.sh) || 0, pt: Number(d.pt) || 0, ls: Array.isArray(d.ls) ? d.ls.map(String) : [], lw: d.lw || null, w: d.w || null, at: Date.now() };
  _grabShowMenu(false);
}
// 픽창은 노틸러스로 바로 확정한다(로비 화면은 띄우지 않는다)
function _grabAutoPick() {
  if (typeof netPickActive !== 'function' || !netPickActive() || !netState.pick || netState.pick.locked) return;
  if (typeof lobbyState !== 'undefined' && lobbyState) {
    lobbyState.champ = 'nautilus'; lobbyState.spells = GRAB_CFG.spells.slice();
    if (typeof runePageFor === 'function' && (!lobbyState.page)) lobbyState.page = runePageFor('nautilus');
  }
  if (typeof netPickLock === 'function') netPickLock();
}

// ---------------- 화면(메뉴·점수·안내) ----------------
const GRAB_CSS = `
body.grab-mode #lobbyOverlay, body.grab-mode #glbEntry, body.grab-mode #stateLabel, body.grab-mode #debugPanelToggle, body.grab-mode #debugPanel,
body.grab-mode #helpBox, body.grab-mode #rangeIndicatorToggle, body.grab-mode #shopOverlay, body.grab-mode #scoreboardOverlay, body.grab-mode #championPanel,
body.grab-mode #hudInv, body.grab-mode #gameStats, body.grab-mode #minimap, body.grab-mode #practiceToolsBtn, body.grab-mode #killFeed, body.grab-mode #deathTimer,
body.grab-mode #deathBanner, body.grab-mode .xp-bar, body.grab-mode #levelUpFx, body.grab-mode #skillPointText, body.grab-mode #hudStats, body.grab-mode #hudTabs,
body.grab-mode #optionsBtn, body.grab-mode #optRestartBtn, body.grab-mode #hudRecallBtn, body.grab-mode #netLobbyBtn, body.grab-mode #hud.clarity #hudInv, body.grab-mode .goldText, body.grab-mode #netEndScreen table, body.grab-mode .rewardText { display: none !important; }
body.grab-mode .skill-levelup, body.grab-mode [id^="levelUpBtn"] { display: none !important; }
#grabHud { position: fixed; top: 10px; left: 12px; z-index: 900; pointer-events: none; font-family: sans-serif; color: #e8e2d0; text-align: center; display: none; }
#grabHud .score { display: flex; align-items: center; gap: 14px; background: rgba(6,12,20,.78); border: 1px solid #785a28; padding: 6px 18px; font-size: 15px; }
#grabHud .score b { font-size: 24px; min-width: 22px; display: inline-block; }
#grabHud .blue { color: #6fc0ff; } #grabHud .red { color: #ff7d70; }
#grabHud .pips span { display: inline-block; width: 10px; height: 10px; border-radius: 50%; border: 1px solid #888; margin: 0 2px; }
#grabHud .pips span.on.blue { background: #3fa7ff; border-color: #3fa7ff; } #grabHud .pips span.on.red { background: #ff5a4a; border-color: #ff5a4a; }
#grabHud .round { font-size: 12px; color: #c8b98a; margin-top: 3px; text-align: left; text-shadow: 0 1px 2px #000; }
#grabHud .shrinkBar { width: 100%; height: 5px; background: rgba(255,255,255,.12); margin: 4px 0 0; }
#grabHud .shrinkBar div { height: 100%; width: 0; background: linear-gradient(90deg,#ffb040,#ff3020); }
#grabBanner { position: fixed; top: 24%; left: 50%; transform: translate(-50%,-50%); z-index: 901; pointer-events: none; font: bold 54px/1.1 sans-serif; letter-spacing: .06em;
  color: #f0d899; text-shadow: 0 0 18px #000, 0 2px 4px #000; text-align: center; display: none; }
#grabBanner small { display: block; font-size: 18px; letter-spacing: 0; color: #d8d0b8; margin-top: 8px; font-weight: normal; }
#grabMenu { position: fixed; inset: 0; z-index: 2000; display: flex; align-items: center; justify-content: center; background: radial-gradient(ellipse at center, rgba(4,24,36,.82), rgba(2,8,14,.95)); font-family: sans-serif; color: #e8e2d0; }
#grabMenu .box { width: min(560px, 92vw); background: rgba(8,16,24,.92); border: 1px solid #785a28; padding: 22px 26px; box-shadow: 0 0 40px rgba(0,0,0,.6); }
#grabMenu h1 { margin: 0 0 6px; font-size: 28px; color: #f0d899; letter-spacing: .04em; }
#grabMenu .rules { font-size: 13px; line-height: 1.6; color: #c9c2ad; margin: 0 0 14px; }
#grabMenu h2 { font-size: 14px; color: #c8aa6e; margin: 16px 0 8px; border-bottom: 1px solid #3a2e18; padding-bottom: 4px; }
#grabMenu .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
#grabMenu button { background: #1e2a33; color: #f0e6c8; border: 1px solid #c8aa6e; padding: 8px 16px; font-size: 14px; cursor: pointer; }
#grabMenu button:hover { background: #2c3d4a; }
#grabMenu button:disabled { opacity: .45; cursor: default; }
#grabMenu input { background: #0b1218; color: #e8e2d0; border: 1px solid #4a4a58; padding: 7px 8px; font-size: 14px; width: 130px; }
#grabMenu #grabCode { width: 80px; text-transform: uppercase; letter-spacing: .15em; }
#grabMenu .status { min-height: 18px; font-size: 12px; color: #9cf; margin-top: 10px; white-space: pre-line; }
#grabMenu .roomCode { font: bold 26px monospace; letter-spacing: .25em; color: #f0d899; }
#grabMenu .keys { font-size: 12px; color: #8f8a7a; margin-top: 12px; }
#grabEnd { position: fixed; inset: 0; z-index: 1900; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: rgba(5,8,14,.72); font-family: sans-serif; color: #e8e2d0; }
#grabEnd .big { font: bold 64px/1 sans-serif; letter-spacing: .12em; text-shadow: 0 0 18px #000; }
#grabEnd button { background: #1e2a33; color: #f0e6c8; border: 1px solid #c8aa6e; padding: 8px 18px; font-size: 14px; cursor: pointer; }
.grabEndScore { font-size: 20px; }
#grabMenuBtn { position: fixed; top: 10px; right: 12px; z-index: 900; background: rgba(6,12,20,.78); color: #e8e2d0; border: 1px solid #785a28; padding: 5px 12px; font: 13px sans-serif; cursor: pointer; display: none; }
`;
function _grabEl(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; }
function _grabBuildUi() {
  if (typeof document === 'undefined' || _grabEl('grabMenu')) return;
  document.body.classList.add('grab-mode');
  const style = document.createElement('style'); style.id = 'grabStyle'; style.textContent = GRAB_CSS; document.head.appendChild(style);
  document.title = '노틸러스 그랩 대결';
  const hud = document.createElement('div'); hud.id = 'grabHud';
  hud.innerHTML = '<div class="score"><span class="blue" id="grabNameB">파랑</span><span class="pips" id="grabPipsB"></span><b class="blue" id="grabScoreB">0</b><span>:</span><b class="red" id="grabScoreR">0</b><span class="pips" id="grabPipsR"></span><span class="red" id="grabNameR">빨강</span></div>'
    + '<div class="round" id="grabRound"></div><div class="shrinkBar"><div id="grabShrink"></div></div>';
  document.body.appendChild(hud);
  const banner = document.createElement('div'); banner.id = 'grabBanner'; document.body.appendChild(banner);
  const menuBtn = document.createElement('button'); menuBtn.id = 'grabMenuBtn'; menuBtn.type = 'button'; menuBtn.textContent = '메뉴';
  menuBtn.addEventListener('click', () => { if (confirm('지금 대전을 끝내고 메뉴로 갈까요?')) grabBackToMenu(); });
  document.body.appendChild(menuBtn);
  const savedName = (() => { try { return localStorage.getItem('netName') || ''; } catch (e) { return ''; } })();
  const q = new URLSearchParams(location.search);
  const menu = document.createElement('div'); menu.id = 'grabMenu';
  menu.innerHTML = `<div class="box">
    <h1>노틸러스 그랩 대결</h1>
    <p class="rules">두 갑판 사이에 깊은 구덩이가 있습니다. <b>Q(닻줄 견인)</b>로 상대를 끌어오세요 - 끌려오다 구덩이에 빠지면 그 판을 집니다.<br>
    갑판은 시간이 지나면 바깥쪽부터 줄어듭니다. 줄어든 가장자리에 서 있어도 떨어집니다. <b>3판 2선승</b>.<br>
    노틸러스의 기술(Q·W·E·R)과 점멸(D)·유체화(F)를 모두 쓸 수 있습니다. 피해로는 죽지 않습니다.</p>
    <h2>봇과 대전</h2>
    <div class="row"><button type="button" data-diff="easy">쉬움</button><button type="button" data-diff="normal">보통</button><button type="button" data-diff="hard">어려움</button></div>
    <h2>온라인 대전 (친구와)</h2>
    <div class="row"><input id="grabName" maxlength="24" placeholder="내 이름" value="${savedName.replace(/"/g, '&quot;')}"><button type="button" id="grabCreate">방 만들기</button>
      <input id="grabCode" maxlength="4" placeholder="코드" value="${(q.get('room') || '').toUpperCase().slice(0, 4)}"><button type="button" id="grabJoin">참가</button></div>
    <div class="row" id="grabRoomRow" style="display:none;margin-top:10px">방 코드 <span class="roomCode" id="grabRoomCode"></span><button type="button" id="grabCopyLink">초대 링크 복사</button><button type="button" id="grabLeave">나가기</button></div>
    <div class="status" id="grabStatus"></div>
    <div class="keys">조작: 오른쪽 클릭 이동 · Q W E R 기술 · D 점멸 · F 유체화 · 휠 확대/축소</div>
  </div>`;
  document.body.appendChild(menu);
  for (const b of menu.querySelectorAll('[data-diff]')) b.addEventListener('click', () => grabStartBotMatch(b.dataset.diff));
  const nameOf = () => { const v = (_grabEl('grabName').value || '').trim(); try { localStorage.setItem('netName', v); } catch (e) { /* 저장 불가 */ } return v; };
  _grabEl('grabCreate').addEventListener('click', async () => {
    const name = nameOf() || '방장';
    _grabMenuStatus('노틸러스를 불러오는 중…');
    try { await grabEnsureNautilus(); } catch (e) { _grabMenuStatus(e.message); return; }
    grabMatch = null; if (typeof clearEnemyBots === 'function') clearEnemyBots();
    netHostCreateRoom(_grabServerUrl(), name).catch((e) => _grabMenuStatus('방을 만들지 못했습니다: ' + (e.message || e)));
  });
  const join = async () => {
    const code = (_grabEl('grabCode').value || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4);
    if (!/^[A-Z0-9]{4}$/.test(code)) { _grabMenuStatus('방 코드 4자리를 입력하세요'); return; }
    const name = nameOf() || '참가자';
    _grabMenuStatus('노틸러스를 불러오는 중…');
    try { await grabEnsureNautilus(); } catch (e) { _grabMenuStatus(e.message); return; }
    grabMatch = null; if (typeof clearEnemyBots === 'function') clearEnemyBots();
    netGuestJoin(_grabServerUrl(), code, name).catch((e) => _grabMenuStatus('참가하지 못했습니다: ' + (e.message || e)));
  };
  _grabEl('grabJoin').addEventListener('click', join);
  _grabEl('grabCode').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') join(); });
  _grabEl('grabName').addEventListener('keydown', (e) => e.stopPropagation());
  _grabEl('grabCopyLink').addEventListener('click', () => {
    const link = typeof netInviteLink === 'function' ? netInviteLink() : '';
    if (!link) return;
    try { navigator.clipboard.writeText(link).then(() => _grabMenuStatus('초대 링크를 복사했습니다 - 친구에게 보내세요'), () => window.prompt('초대 링크:', link)); } catch (e) { window.prompt('초대 링크:', link); }
  });
  _grabEl('grabLeave').addEventListener('click', () => { if (typeof netLeave === 'function') netLeave(false); _grabMenuStatus('방을 나왔습니다'); });
}
// 연결 방법: 기본은 브라우저끼리 자동 연결(직접 → 막히면 우회 중계, net_transport.js). 주소에 ?server=ws(s)://…/ws가 있으면 그 중계 서버(server/relay.js).
function _grabServerUrl() {
  try { const v = new URLSearchParams(location.search).get('server') || ''; return /^wss?:\/\//.test(v) ? v : ''; } catch (e) { return ''; }
}
let _grabMenuMsg = '';
function _grabMenuStatus(msg) { _grabMenuMsg = msg || ''; const el = _grabEl('grabStatus'); if (el) el.textContent = _grabMenuMsg; }
function _grabShowMenu(show) {
  const m = _grabEl('grabMenu'); if (m) m.style.display = show ? 'flex' : 'none';
  const b = _grabEl('grabMenuBtn'); if (b) b.style.display = show ? 'none' : '';
  const h = _grabEl('grabHud'); if (h) h.style.display = show ? 'none' : 'block';
}
function _grabMenuRefresh() {
  const m = _grabEl('grabMenu'); if (!m || m.style.display === 'none') return;
  const st = typeof netState !== 'undefined' ? netState : null;
  const row = _grabEl('grabRoomRow');
  if (st && st.code && st.role === 'host') { row.style.display = 'flex'; _grabEl('grabRoomCode').textContent = st.code; } else row.style.display = 'none';
  const busy = !!(st && st.client);
  for (const id of ['grabCreate', 'grabJoin']) { const b = _grabEl(id); if (b) b.disabled = busy; }
  if (st && st.status && st.status !== _grabMenuMsg) { _grabMenuMsg = st.status; const el = _grabEl('grabStatus'); if (el) el.textContent = st.status; }
}
function _grabCloseEndOverlay() { const el = _grabEl('grabEnd'); if (el) el.remove(); }
function _grabShowEndOverlay(winner) {
  _grabCloseEndOverlay();
  const m = grabMatch; if (!m || typeof document === 'undefined') return;
  const myTeam = (typeof controller !== 'undefined' && controller && controller.team) || 'BLUE';
  const win = winner === myTeam;
  const el = document.createElement('div'); el.id = 'grabEnd'; el.dataset.result = win ? 'win' : 'lose';
  el.innerHTML = `<div class="big" style="color:${win ? '#f0d899' : '#c0c4cc'}">${win ? '승리' : '패배'}</div>`
    + `<div class="grabEndScore"><span style="color:#6fc0ff">${m.score.BLUE}</span> : <span style="color:#ff7d70">${m.score.RED}</span></div>`
    + '<div style="display:flex;gap:10px"><button type="button" id="grabAgain">다시 하기</button><button type="button" id="grabToMenu">메뉴로</button></div>';
  document.body.appendChild(el);
  el.querySelector('#grabAgain').addEventListener('click', () => grabStartBotMatch(m.difficulty || 'normal'));
  el.querySelector('#grabToMenu').addEventListener('click', () => grabBackToMenu());
}
// 보이는 상태(방장·혼자 = 판, 참가자 = 받은 상태)
function _grabViewState() {
  if (typeof netGuestMode !== 'undefined' && netGuestMode) return _grabGuestState;
  const m = grabMatch; if (!m) return null;
  return { ph: m.phase, rd: m.round, sb: m.score.BLUE, sr: m.score.RED, sh: m.shrink, pt: m.playT, ls: m.losers, lw: m.lastRoundWinner, w: m.winner, phaseT: m.phaseT };
}
function _grabPhaseForView() { const v = _grabViewState(); return v ? v.ph : null; }
function _grabPlaySecForView() { const v = _grabViewState(); return v ? v.pt || 0 : 0; }
function _grabNames() {
  const st = typeof netState !== 'undefined' ? netState : null;
  const myTeam = (typeof controller !== 'undefined' && controller && controller.team) || 'BLUE';
  if (st && st.client) {
    const host = st.role === 'host' ? (st.name || '방장') : (st.hostName || '방장');
    const guest = st.role === 'host' ? (st.guestName || '참가자') : (st.name || '참가자');
    return { BLUE: host, RED: guest, myTeam };
  }
  return { BLUE: '나', RED: '봇', myTeam };
}
function _grabTickHud() {
  const v = _grabViewState();
  const hud = _grabEl('grabHud'); if (!hud) return;
  if (!v) { _grabBanner(null); return; }
  const n = _grabNames();
  _grabEl('grabNameB').textContent = n.BLUE + (n.myTeam === 'BLUE' ? ' (나)' : '');
  _grabEl('grabNameR').textContent = n.RED + (n.myTeam === 'RED' ? ' (나)' : '');
  _grabEl('grabScoreB').textContent = v.sb; _grabEl('grabScoreR').textContent = v.sr;
  const pips = (score, cls) => Array.from({ length: GRAB_CFG.roundsToWin }, (_, i) => `<span class="${i < score ? 'on ' : ''}${cls}"></span>`).join('');
  _grabEl('grabPipsB').innerHTML = pips(v.sb, 'blue'); _grabEl('grabPipsR').innerHTML = pips(v.sr, 'red');
  const shrinkLeft = Math.max(0, GRAB_CFG.shrinkDelaySec - (v.pt || 0));
  const note = v.ph === 'play' ? (v.sh >= 1 ? '갑판이 가장 작아졌습니다' : v.sh > 0 ? '갑판이 줄어드는 중' : `${Math.ceil(shrinkLeft)}초 뒤 갑판이 줄어듭니다`) : '';
  _grabEl('grabRound').textContent = `${v.rd}라운드${note ? ' · ' + note : ''}`;
  _grabEl('grabShrink').style.width = `${Math.round((v.sh || 0) * 100)}%`;
  // 안내 문구: 단계가 바뀔 때
  const key = `${v.ph}|${v.rd}|${(v.ls || []).join()}`;
  if (v.ph === 'intro') {
    const left = typeof v.phaseT === 'number' ? GRAB_CFG.introSec - v.phaseT : GRAB_CFG.introSec - (Date.now() - (_grabGuestState ? _grabGuestState.introAt || Date.now() : Date.now())) / 1000;
    if (_grabGuestState && key !== _grabShownPhaseKey) _grabGuestState.introAt = Date.now();
    const sec = Math.max(1, Math.ceil(left));
    _grabBanner(`${v.rd}라운드<small>${sec}</small>`);
  } else if (v.ph === 'play') {
    if (key !== _grabShownPhaseKey) { _grabBanner('시작!'); _grabBannerHideAt = Date.now() + 700; }
    else if (_grabBannerHideAt && Date.now() > _grabBannerHideAt) { _grabBanner(null); _grabBannerHideAt = 0; }
  } else if (v.ph === 'fall') {
    const ls = v.ls || [];
    const w = grabRoundWinner(ls);
    if (key !== _grabShownPhaseKey) {
      if (!w) _grabBanner('둘 다 추락!<small>비긴 판 - 다시 합니다</small>');
      else _grabBanner(`${w === n.myTeam ? '상대가' : '내가'} 추락!<small>${n[w]} 승리</small>`);
    }
  } else if (v.ph === 'over') {
    if (key !== _grabShownPhaseKey) _grabBanner(null);
  }
  _grabShownPhaseKey = key;
}
let _grabBannerHideAt = 0;
function _grabBanner(html) {
  const el = _grabEl('grabBanner'); if (!el) return;
  if (!html) { el.style.display = 'none'; el.innerHTML = ''; return; }
  if (el.innerHTML !== html) el.innerHTML = html;
  el.style.display = 'block';
}

// 두 갑판이 한 화면에 들어오게: 조금 더 위에서(원작 56° → 66°), 조금 더 멀리. 챔피언을 불러오면 카메라 거리가 원작 값으로
// 돌아가므로(applyCameraDistanceForChampion) 챔피언이 바뀔 때마다 다시 맞춘다.
function _grabCameraSetup() {
  if (typeof cameraRig === 'undefined') return;
  cameraRig.maxDistance = 23; cameraRig.minDistance = 14; cameraRig.distance = 23; cameraRig.pitch = THREE.MathUtils.degToRad(66);
}
// ---------------- 엔진 연결(GRAB_MODE일 때만) ----------------
function grabEnsureSetup() {
  if (!GRAB_MODE) return;
  if (!_grabSetupDone) {
    _grabSetupDone = true;
    _grabBuildArena();
    _grabBuildUi();
    _grabShowMenu(true);
    if (typeof ground !== 'undefined' && ground) ground.visible = false;
    if (typeof visionSystem !== 'undefined' && visionSystem && typeof visionSystem.setEnabled === 'function') visionSystem.setEnabled(false); // 서로 훤히 보이는 경기장
    if (typeof lobbyState !== 'undefined' && lobbyState) { lobbyState.champ = 'nautilus'; lobbyState.spells = GRAB_CFG.spells.slice(); }
  }
  // 챔피언이 (다시) 불러와질 때마다: 허수아비를 치우고 그랩 규칙의 챔피언으로
  const c = typeof controller !== 'undefined' ? controller : null;
  if (c && c !== _grabPreppedController) {
    _grabPreppedController = c;
    if (typeof dummy !== 'undefined' && dummy && typeof removeDummyVisual === 'function') { removeDummyVisual(dummy); dummy = null; }
    if (typeof clearPlacedDummies === 'function') clearPlacedDummies();
    grabPrepUnit(c);
    _grabCameraSetup();
    // 172차: 판 도중에 내 챔피언이 다시 불러와지면(설정 창 "게임 다시 시작" 등) 판이 옛 챔피언을 붙잡고 새 챔피언은 구덩이 한가운데
    // (0,0,0)에 서 있었다. 봇 대전은 새 챔피언으로 새 판을 시작하고, 판이 없으면 자기 갑판으로 보낸다(온라인은 방장 흐름이 새로 시작한다).
    if (grabMatch && grabMatch.mode === 'bot' && grabMatch.players.BLUE !== c) {
      const bot = grabMatch.players.RED, diff = grabMatch.difficulty;
      if (bot && !bot._removed) { c.team = 'BLUE'; grabNewMatch(c, bot, 'bot'); grabMatch.difficulty = diff; _grabCloseEndOverlay(); }
      else grabMatch = null;
    }
    if (!grabMatch) { const team = c.team || 'BLUE'; grabResetUnitForRound(c, team); }
  }
}
// 시뮬레이션 단계 끝(champion_glb_loader.js simulateStep)
function grabModeStep(dt) {
  if (!GRAB_MODE || !_grabReady) return;
  grabEnsureSetup();
  _grabHostWatch();
  grabRulesStep(dt);
  if (grabMatch && grabMatch.mode === 'host') { _grabNetSendAcc += dt; _grabNetSend(false); }
  // 판이 없을 때(메뉴): 갑판 밖으로 나가지 않게만
  if (!grabMatch && typeof controller !== 'undefined' && controller) grabApplyPositionRule(controller, controller.team || 'BLUE', 0);
}
// 화면 프레임(방장·혼자·참가자 모두)
function grabModeFrame(dt) {
  if (!GRAB_MODE || !_grabReady) return;
  grabEnsureSetup();
  _grabAutoPick();
  _grabTickArenaVisual(dt);
  _grabTickHud();
  _grabMenuRefresh();
  // 카메라: 내 편이 화면 아래(파랑은 +z 쪽에서, 빨강은 -z 쪽에서 본다)
  if (typeof cameraRig !== 'undefined' && typeof controller !== 'undefined' && controller) cameraRig.yaw = controller.team === 'RED' ? Math.PI : 0;
  // 온라인 대전이 끝나 방을 나왔으면 메뉴
  const st = typeof netState !== 'undefined' ? netState : null;
  if (!st && _grabGuestState && !(typeof netGuestMode !== 'undefined' && netGuestMode)) { _grabGuestState = null; grabBackToMenu(); }
  if (grabMatch && grabMatch.mode === 'host' && (!st || st.role !== 'host')) { grabMatch = null; _grabShowMenu(true); }
}

_grabReady = true;
if (GRAB_MODE) {
  // 맵: 칼바람 나락 대신 경기장(howling_abyss.js는 GRAB_MODE에서 맵을 만들지 않는다)
  howlingAbyssMap = grabArenaMap;
  if (typeof window !== 'undefined') window.HOWLING_ABYSS_MAP = grabArenaMap;
  // 로비(챔피언·룬 고르기)는 띄우지 않는다 - 노틸러스만, 주문은 점멸·유체화로 정해져 있다
  openLobby = function grabNoLobby() {};
  // 이동·점멸은 자기 갑판 안으로, 라운드 사이·떨어지는 중에는 명령을 받지 않는다
  const _moveTo = CharacterController.prototype.moveTo;
  CharacterController.prototype.moveTo = function(point) {
    if (!grabCanAct(this)) return;
    return grabWithSide(this.team, () => _moveTo.call(this, point));
  };
  const _cast = CharacterController.prototype.castAbility;
  CharacterController.prototype.castAbility = function(slot, p) {
    if (!grabCanAct(this)) return false;
    return grabWithSide(this.team, () => _cast.call(this, slot, p));
  };
  // 172차: 귀환은 이 대결에 없다(B 키·HUD 버튼·명령 어디로 와도 무시)
  if (typeof CharacterController.prototype.startRecall === 'function') CharacterController.prototype.startRecall = function() { return false; };
  const _selectTarget = CharacterController.prototype.selectTarget;
  if (typeof _selectTarget === 'function') CharacterController.prototype.selectTarget = function(t) { if (!grabCanAct(this)) return false; return _selectTarget.call(this, t); };
  const _castSummoner = castSummonerSpell;
  castSummonerSpell = function(ctrl, slot, mousePoint, pointerClient, opts) {
    if (!grabCanAct(ctrl)) return false;
    return grabWithSide(ctrl && ctrl.team, () => _castSummoner(ctrl, slot, mousePoint, pointerClient, opts));
  };
  // 카메라: 경기장 가운데와 내 챔피언 사이(상대 갑판도 보이게)
  const _focus = cameraFocusPoint;
  cameraFocusPoint = function(champPos, dt) {
    if (typeof cameraRig !== 'undefined' && !cameraRig.locked && !cameraRig.centerHeld) return _focus(champPos, dt);
    // 경기장 가운데(구덩이) 쪽으로 많이 당긴다 - 상대 갑판이 화면 위쪽 점수판 아래로 숨지 않게
    const p = new THREE.Vector3(champPos.x * 0.3, 0, champPos.z * 0.15);
    if (typeof cameraRig !== 'undefined') cameraRig.freePos.copy(p);
    return p;
  };
  _grabCameraSetup();
  // 온라인 결과 화면: 전적표 대신 판 점수
  if (typeof _netShowEndScreen === 'function') {
    const _end = _netShowEndScreen;
    _netShowEndScreen = function(winnerTeam, reason, stats) {
      _end(winnerTeam, reason, stats);
      const el = typeof document !== 'undefined' ? document.getElementById('netEndScreen') : null;
      const v = _grabViewState();
      if (el && v) {
        const d = document.createElement('div'); d.className = 'grabEndScore';
        d.innerHTML = `<span style="color:#6fc0ff">${v.sb}</span> : <span style="color:#ff7d70">${v.sr}</span>`;
        const big = el.firstElementChild; if (big && big.nextSibling) el.insertBefore(d, big.nextSibling); else el.appendChild(d);
      }
    };
  }
  // 172차: 이 대결에 없는 연습장·원작 키를 막는다 - F6~F8(허수아비·아군·부쉬 놓기: 놓은 허수아비가 닻을 막았다), B(귀환),
  // 4(와드: 와드도 닻을 막는다), P(상점), Tab·O(전적표). 게임 키 처리(global_system_instances.js)보다 먼저 받는다.
  const GRAB_BLOCKED_KEYS = new Set(['F6', 'F7', 'F8', 'KeyB', 'Digit4', 'Numpad4', 'KeyP', 'Tab', 'KeyO']);
  if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => {
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (GRAB_BLOCKED_KEYS.has(e.code) && !e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  // 챔피언 모델을 미리 불러 둔다(메뉴를 보는 동안)
  if (typeof document !== 'undefined') setTimeout(() => { try { grabEnsureSetup(); if (typeof loadChampionFromLibrary === 'function' && !(typeof controller !== 'undefined' && controller)) loadChampionFromLibrary('nautilus'); } catch (e) { console.error('[GRAB] 준비 실패', e); } }, 0);
}
