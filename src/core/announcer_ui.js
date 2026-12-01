/* announcer_ui.js — 117차: 원작 처치 알림.
 *  - 화면 위 가운데 배너: [처치자 초상(팀 색 테두리)] ⚔ [희생자 초상(붉은 X)] + 아래 문구 띠. 3초, 여러 개면 차례로.
 *    문구(내 시점): 선취점! / 적을 처치했습니다! / 당했습니다! / 아군이 적을 처치했습니다! / 아군이 당했습니다! / 처형당했습니다!
 *    멀티킬(같은 챔피언이 10초 안에 이어서 처치, 펜타는 30초): 더블킬! 트리플킬! 쿼드라킬! 펜타킬!
 *    연속 처치(죽지 않고 3명부터): 학살 중입니다! / 미쳐 날뛰고 있습니다! / 도저히 막을 수 없습니다! / 전장의 지배자입니다! / 신의 경지에 올랐습니다! / 전설의 출현입니다!
 *    제압(연속 처치 중인 적을 잡으면): 제압!
 *  - 포탑: 적 포탑을 파괴했습니다! / 아군 포탑이 파괴되었습니다!
 *  - 오른쪽 위 처치 기록(킬 피드): 처치자 → 희생자 작은 초상, 10초.
 */
const ANNOUNCE_MULTI_WINDOW_MS = 10000, ANNOUNCE_PENTA_WINDOW_MS = 30000;
const ANNOUNCE_MULTI_TEXT = { 2: '더블킬!', 3: '트리플킬!', 4: '쿼드라킬!', 5: '펜타킬!' };
const ANNOUNCE_SPREE_TEXT = { 3: '학살 중입니다!', 4: '미쳐 날뛰고 있습니다!', 5: '도저히 막을 수 없습니다!', 6: '전장의 지배자입니다!', 7: '신의 경지에 올랐습니다!', 8: '전설의 출현입니다!' };
const _announce = { queue: [], showing: null, firstBloodDone: false, stats: new WeakMap(), feed: null, banner: null };
function _annStats(u) { let s = _announce.stats.get(u); if (!s) { s = { spree: 0, multi: 0, lastKillAt: 0 }; _announce.stats.set(u, s); } return s; }
function _annName(u) {
  if (!u) return '';
  if (u.netName) return u.netName;
  const cd = u.championId && typeof CHAMPION_DATA !== 'undefined' ? CHAMPION_DATA[u.championId] : null;
  return (cd && cd.displayName) || u.championId || '';
}
function _annIcon(u) {
  if (!u) return '';
  if (u.isTurret) return 'turret';
  const dir = typeof HUD_ICON_DIR !== 'undefined' ? HUD_ICON_DIR : 'assets/champion_icons/';
  return u.championId ? `${dir}${u.championId}/icon.png` : '';
}
function _annMyTeam() { return (typeof controller !== 'undefined' && controller && controller.team) || (typeof PLAYER_TEAM !== 'undefined' ? PLAYER_TEAM : 'BLUE'); }
function _annEls() {
  if (_announce.banner || typeof document === 'undefined') return;
  const b = document.createElement('div'); b.id = 'announceBanner'; b.className = 'ann-banner'; document.body.appendChild(b); _announce.banner = b;
  const f = document.createElement('div'); f.id = 'killFeed'; f.className = 'ann-feed'; document.body.appendChild(f); _announce.feed = f;
}
function _annPortrait(u, cls) {
  const icon = _annIcon(u);
  const side = u ? (u.team === _annMyTeam() ? 'ally' : 'enemy') : 'neutral';
  const inner = icon === 'turret' ? '<span class="ann-tower">♜</span>' : icon ? `<img src="${icon}" alt="">` : '<span class="ann-tower">✦</span>';
  return `<div class="ann-portrait ${side} ${cls || ''}">${inner}</div>`;
}
// 처치 한 번 - reward_system의 rewardChampionKill에서(방장·혼자 하기), 온라인 참가자는 이벤트에서 부른다.
function announceChampionKill(killer, victim, assisters = []) {
  if (!victim) return;
  const now = performance.now(), my = _annMyTeam(), me = typeof controller !== 'undefined' ? controller : null;
  const vs = _annStats(victim); const victimSpree = vs.spree; vs.spree = 0; vs.multi = 0;
  let text = '', sub = '';
  let multi = 0, spree = 0;
  if (killer && killer.championId) {
    const ks = _annStats(killer);
    const win = ks.multi >= 4 ? ANNOUNCE_PENTA_WINDOW_MS : ANNOUNCE_MULTI_WINDOW_MS;
    ks.multi = now - ks.lastKillAt <= win && ks.multi < 5 ? ks.multi + 1 : 1; ks.lastKillAt = now;
    ks.spree += 1; multi = ks.multi; spree = ks.spree;
  }
  if (!_announce.firstBloodDone && killer) { _announce.firstBloodDone = true; text = '선취점!'; }
  else if (multi >= 2) text = ANNOUNCE_MULTI_TEXT[multi];
  else if (victimSpree >= 3 && killer) text = '제압!';
  else if (!killer) text = victim === me ? '처형당했습니다!' : '처형되었습니다!';
  else if (killer === me) text = '적을 처치했습니다!';
  else if (victim === me) text = '당했습니다!';
  else if (killer.team === my) text = '아군이 적을 처치했습니다!';
  else text = '아군이 당했습니다!';
  if (killer && spree >= 3 && multi < 2) sub = `${_annName(killer)} - ${ANNOUNCE_SPREE_TEXT[Math.min(8, spree)]}`;
  const tone = victim.team === my ? 'bad' : 'good';
  // 118차: 원작 알림 그림 - 가운데 문장(우리 팀 처치 파랑 / 당함 빨강, 트리플킬 이상은 큰 방패 문장), 초상화 금테, 글자 아래 빛줄.
  const crest = `ann-crest ${tone === 'bad' ? 'red' : 'blue'}${multi >= 3 ? ' big' : ''}`;
  _annEnqueue({ html: `<div class="ann-row">${_annPortrait(killer, 'killer')}<div class="${crest}"></div>${_annPortrait(victim, 'victim')}</div>`, text, sub, tone });
  _annFeed(killer, victim);
}
function announceStructure(structure) {
  if (!structure || !structure.isTurret) return;
  const mine = structure.team === _annMyTeam();
  _annEnqueue({ html: `<div class="ann-row">${_annPortrait(structure, 'victim')}</div>`, text: mine ? '아군 포탑이 파괴되었습니다!' : '적 포탑을 파괴했습니다!', sub: '', tone: mine ? 'bad' : 'good' });
}
function announceText(text, tone = 'good') { _annEnqueue({ html: '', text, sub: '', tone }); }
function _annEnqueue(item) { _annEls(); _announce.queue.push(item); if (_announce.queue.length > 4) _announce.queue.shift(); if (!_announce.showing) _annNext(); }
function _annNext() {
  const b = _announce.banner; if (!b) return;
  const it = _announce.queue.shift();
  if (!it) { _announce.showing = null; b.classList.remove('show'); return; }
  _announce.showing = it;
  b.className = `ann-banner ${it.tone}`;
  b.innerHTML = `${it.html}<div class="ann-text">${it.text}</div>${it.sub ? `<div class="ann-sub">${it.sub}</div>` : ''}`;
  void b.offsetWidth; b.classList.add('show');
  setTimeout(() => { b.classList.remove('show'); setTimeout(_annNext, 260); }, 2800);
}
function _annFeed(killer, victim) {
  const f = _announce.feed; if (!f) return;
  const row = document.createElement('div'); row.className = 'ann-feed-row';
  row.innerHTML = `${_annPortrait(killer, 'small')}<span class="ann-feed-sw">⚔</span>${_annPortrait(victim, 'small victim')}`;
  f.prepend(row); while (f.children.length > 5) f.lastChild.remove();
  setTimeout(() => { row.classList.add('fade'); setTimeout(() => row.remove(), 600); }, 10000);
}
function resetAnnouncer() { _announce.queue = []; _announce.firstBloodDone = false; _announce.stats = new WeakMap(); if (_announce.feed) _announce.feed.innerHTML = ''; }
