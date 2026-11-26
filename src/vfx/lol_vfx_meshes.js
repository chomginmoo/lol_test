/* lol_vfx_meshes.js — 107차: 메시 입자(VfxPrimitiveMesh)의 근사 모양
 * 원작 메시(.scb)는 CommunityDragon 등 공개 자료에 없다(텍스처·정의만 공개). 그래서 메시 이름마다 모양을 만들어 둔다.
 * 크기는 원작 정의의 birthScale0·scale0와 공식 스킬 영상에서 보이는 크기를 맞춰 정했다(LoL 단위, Y 위, +Z 앞).
 * 모양 = 격자(rows × cols 칸): pos·uv는 (rows+1)×(cols+1)개, 칸마다 쿼드 하나로 그린다.
 * 원작과 같은 것: 텍스처·색·UV 흐름·침식·크기 변화(정의 그대로). 다른 것: 메시의 실제 굴곡.
 */
// o.a(선택): 꼭짓점 알파 - 원작 .scb에 있는 꼭짓점 색의 알파를 흉내 낸다(가장자리를 부드럽게 사라지게)
function _lolMeshGrid(rows, cols, fn) {
  const pos = [], uv = [], alpha = [];
  let hasA = false;
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const o = fn(c / cols, r / rows); pos.push(o.p); uv.push(o.uv); alpha.push(o.a ?? 1); if (o.a != null) hasA = true; }
  return { rows, cols, pos, uv, alpha: hasA ? alpha : null };
}
const _lolDeg = Math.PI / 180;
// 바닥 판(XZ), u = x, v = z(앞이 v 0)
const lolMeshPlane = (hx, hz, z0 = -hz) => _lolMeshGrid(1, 1, (a, b) => ({ p: [-hx + 2 * hx * a, 0, z0 + (hz - z0) * (1 - b)], uv: [a, b] }));
// 부채꼴 띠(XZ): 각도 a0→a1(0 = +Z 앞, 도), 반지름 rIn→rOut, u = 각도 방향, v = 바깥 0 → 안 1
const lolMeshBand = (rIn, rOut, a0, a1, segs = 24, y = 0) => _lolMeshGrid(1, segs, (a, b) => {
  const ang = (a0 + (a1 - a0) * a) * _lolDeg, r = rOut + (rIn - rOut) * b;
  return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [a, b] };
});
// 원판(XZ): planar면 u·v = 평면 좌표, polar면 u = 각도, v = 중심 0 → 가장자리 1, twist는 나선(바깥으로 갈수록 각도 이동, 바퀴 수)
const lolMeshDisc = (R, segs = 32, rings = 6, mode = 'planar', bump = 0, twist = 0) => _lolMeshGrid(rings, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = R * b, y = bump ? bump * Math.sin(ang * 6) * Math.sin(b * Math.PI) : 0;
  const x = Math.sin(ang) * r, z = Math.cos(ang) * r;
  return { p: [x, y, z], uv: mode === 'polar' ? [a + twist * b, b] : [0.5 + x / (2 * R), 0.5 - z / (2 * R)] };
});
// 가장자리가 사라지는 원판(XZ): u = 둘레, v = 중심 0 → 가장자리 1(세로로 긴 물결 텍스처를 중심에서 바깥으로), 알파 1 → 가장자리 0
const lolMeshSoftDisc = (R, segs = 40, rings = 8) => _lolMeshGrid(rings, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = R * b;
  return { p: [Math.sin(ang) * r, 0, Math.cos(ang) * r], uv: [a, b], a: Math.max(0, 1 - b * b) };
});
// 원뿔대 벽: 아래 반지름 r0(y = 0) → 위 r1(y = h), u = 둘레, v = 위 0 → 아래 1
const lolMeshFrustum = (r0, r1, h, segs = 32) => _lolMeshGrid(1, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = r1 + (r0 - r1) * b, y = h * (1 - b);
  return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [a, b] };
});
// 반구 껍질(+Z를 향함): u = 가로, v = 세로
const lolMeshShell = (R, segs = 16) => _lolMeshGrid(segs, segs, (a, b) => {
  const th = (a - 0.5) * Math.PI, ph = (b - 0.5) * Math.PI;
  return { p: [Math.sin(th) * Math.cos(ph) * R, Math.sin(-ph) * R * 0.6 + R * 0.5, Math.cos(th) * Math.cos(ph) * R], uv: [a, b] };
});
// 구(UV 구): 반지름 R, 중심 높이 y0 - u = 둘레, v = 위 0 → 아래 1
const lolMeshSphere = (R, segs = 24, rings = 12, y0 = 0) => _lolMeshGrid(rings, segs, (a, b) => {
  const th = a * Math.PI * 2, ph = b * Math.PI;
  return { p: [Math.sin(th) * Math.sin(ph) * R, y0 + Math.cos(ph) * R, Math.cos(th) * Math.sin(ph) * R], uv: [a, b] };
});
// 고리 판(XZ): 안 반지름 rIn → 바깥 rOut, 물결 bump, u = 둘레, v = 바깥 0 → 안 1
const lolMeshRing = (rIn, rOut, segs = 48, bump = 0) => _lolMeshGrid(4, segs, (a, b) => {
  const ang = a * Math.PI * 2, r = rOut + (rIn - rOut) * b, y = bump ? bump * Math.sin(ang * 8) * Math.sin(b * Math.PI) : 0;
  return { p: [Math.sin(ang) * r, y, Math.cos(ang) * r], uv: [a, b], a: Math.sin(b * Math.PI) }; // 안·바깥 가장자리는 투명
});
// 도넛(토러스): 큰 반지름 R, 관 반지름 r
const lolMeshTorus = (R, r, segs = 32, tube = 8) => _lolMeshGrid(tube, segs, (a, b) => {
  const u = a * Math.PI * 2, v = b * Math.PI * 2, k = R + r * Math.cos(v);
  return { p: [Math.sin(u) * k, r * Math.sin(v), Math.cos(u) * k], uv: [a, b] };
});

// 원작 메시 이름(파일 이름, 소문자) → 근사 모양
const LOL_VFX_MESH_SHAPES = {
  nilah_skin01_flatplane: () => lolMeshPlane(100, 100),
  nilah_base_flatplane: () => lolMeshPlane(100, 100),
  nilah_base_swipe2: () => lolMeshBand(15, 80, -180, 180, 48), // 한 바퀴 고리 - 원작 UV가 u 방향으로 흐르고(birthUvScrollRate)·uvScale 0.2로 한 바퀴에 늘이므로 360°여야 한다. R에서 ×5.5 = 반지름 440(R 범위 450)
  nilah_base_q_swipe_mesh_glow: () => lolMeshBand(15, 85, -95, 95, 24),
  nilah_base_r_cascircle_swirl: () => lolMeshFrustum(1.45, 1.9, 1, 48),
  taliya_aoe_waves: () => lolMeshRing(180, 300, 48, 30), // 퍼지는 물결 고리: 닐라 E에서 ×0.5 = 반지름 90~150(공식 영상 E 시작 물결 크기). 원판으로 두면 E에 큰 원판이 덮였다
  nilah_base_inhalewaves: () => lolMeshDisc(150, 48, 8, 'polar', 0, 0.35),
  nilah_base_r_puddle_mesh: () => lolMeshSoftDisc(100, 40, 8), // R 마무리 물웅덩이(×2~3 = 반지름 200~300). 텍스처가 거의 불투명이라 가장자리를 꼭짓점 알파로 지운다
  nilah_base_r_bubble: () => lolMeshFrustum(4, 1, 15, 24),
  upspike: () => lolMeshFrustum(1.5, 0, 10, 12),
  nilah_base_r_cone_blast: () => lolMeshFrustum(10, 100, 70, 40),
  nilah_base_e_cas_donut: () => lolMeshFrustum(55, 70, 40, 32),
  nilah_base_w_donutmesh: () => lolMeshTorus(120, 14, 40, 8), // W 무지개 고리: 균일 배율 0.3~1.3 → 반지름 35~155
  common_vlad_bloodking_torus: () => lolMeshTorus(260, 45, 40, 8), // W 나선 빛: 배율 (0.2~0.5, 0.8~2, 0.2~0.5) → 닐라를 감는 세로로 긴 고리
  jax_base_e_dodgemesh: () => lolMeshSphere(60, 24, 12, 0), // 닐라 W 감싸는 공: 균일 배율 2.2~3 → 반지름 130~180(공식 영상 W 공 크기), 중심은 에미터 위치(높이 100·185)
  akali_base_e_watersplash_2: () => lolMeshFrustum(20, 50, 40, 24),
  nilah_base_e_dash_front_big_02: () => lolMeshShell(80),
  nilah_base_e_dash_front_small_02: () => lolMeshShell(50),
  nilah_base_e_dash_ground_02: () => lolMeshPlane(60, 250, 0),
  nilah_base_e_wake_left: () => lolMeshBand(60, 110, -150, -30, 12),
  nilah_base_e_wake_right: () => lolMeshBand(60, 110, 30, 150, 12),
  e_musicsheetlayout: () => lolMeshPlane(40, 40),
  nilah_base_ba_trail_01: () => lolMeshBand(70, 150, -130, 130, 28, 60),
  nilah_base_ba_trail_02: () => lolMeshBand(70, 150, 130, -130, 28, 60),
  nilah_base_ba_crit_tar_whip_02: () => lolMeshBand(60, 140, -120, 120, 24, 40),
};
const _lolMeshCache = new Map();
function lolVfxMeshShape(path) {
  if (!path) return null;
  const key = String(path).replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(scb|sco)$/, '');
  if (_lolMeshCache.has(key)) return _lolMeshCache.get(key);
  const f = LOL_VFX_MESH_SHAPES[key], shape = f ? f() : null;
  _lolMeshCache.set(key, shape);
  return shape;
}
