// 120차: 아트록스 원작 형식 이펙트 데이터 - 원작 정의 3개 + 직접 쓴 정의, 쓰는 텍스처가 모두 저장소에 있고, 스킬 코드가 부르는 이름이 데이터에 있다
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }

const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/lolvfx/data/aatrox_skin0.json'), 'utf8'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.filter((v) => !v.authored).length === 3, '원작 정의 3개(E_Dash, E_Active_buff, P_Ready)');
for (const n of ['Aatrox_Base_E_Dash', 'Aatrox_Base_E_Active_buff', 'Aatrox_Base_P_Ready']) assert(names.has(n) && !sys.find((v) => v.particleName === n).authored, `원작 정의: ${n}`);
// aatrox.js가 부르는 이펙트 이름이 모두 데이터에 있다
const src = fs.readFileSync(path.join(ROOT, 'src/champions/aatrox.js'), 'utf8');
const called = new Set([...src.matchAll(/'(Aatrox_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
for (const st of [1, 2, 3]) { called.add('Aatrox_Base_Q_Indicator_0' + st); called.add('Aatrox_Base_Q_Trail_0' + st); called.add('Aatrox_Base_Q_cas' + st); }
called.delete('Aatrox_Base_Q_Indicator_0'); called.delete('Aatrox_Base_Q_Trail_0'); called.delete('Aatrox_Base_Q_cas');
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 20 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 쓰는 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size > 25 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// 121차: 쉔·초가스와 같은 방식 - 재생 코드는 aatrox_lol_vfx.js(빌드 목록), 모양은 lol_vfx_meshes.js, 온라인은 NET_FX_METHODS
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/build_manifest.json'), 'utf8'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/aatrox_lol_vfx.js') > files.indexOf('src/champions/aatrox.js'), '빌드 목록: aatrox_lol_vfx.js가 aatrox.js 뒤에 있다');
const meshSrc = fs.readFileSync(path.join(ROOT, 'src/vfx/lol_vfx_meshes.js'), 'utf8');
const meshes = new Set((JSON.stringify(d.vfx).match(/aatrox_[a-z0-9_]+\.scb/g) || []).map((m) => m.replace('.scb', '')));
const unreg = [...meshes].filter((m) => !new RegExp(`\\b${m}:`).test(meshSrc));
assert(meshes.size >= 7 && unreg.length === 0, `모양 ${[...meshes].join(', ')}이 lol_vfx_meshes.js에 있다${unreg.length ? ' - 없음: ' + unreg.join(',') : ''}`);
const net = fs.readFileSync(path.join(ROOT, 'src/net/net_session.js'), 'utf8');
assert(/\['aatroxLolFxNet', 'play'\]/.test(net) && /\['aatroxLolFxNet', 'stop'\]/.test(net) && /aatroxLolFxNet: typeof aatroxLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 aatroxLolFxNet.play/stop');
assert(!/aatroxLol'/.test(src) && !/vfx\.spawn = function/.test(fs.readFileSync(path.join(ROOT, 'src/champions/aatrox_lol_vfx.js'), 'utf8')), '예전 vfx.spawn 얹기는 없앴다');
// W 영역: 친구 112차의 판정 사다리꼴(zoneNearWidth·zoneFarWidth·zoneLength)과 같은 값으로 그린다
const cd = fs.readFileSync(path.join(ROOT, 'src/champions/champion_data.js'), 'utf8');
assert(/zoneFarWidth: \d+/.test(cd) && /zoneLength: \d+/.test(cd) && /CHAMPION_DATA\.aatrox\.W/.test(meshSrc.slice(meshSrc.indexOf('aatrox_w_zone'))), 'W 영역 그림: 판정 사다리꼴 크기(champion_data.js)를 읽는다');
assert(/position: anchor, dir: toMe, key: 'warea'/.test(src) && /anchor = new THREE\.Vector3\(zw\.x/.test(src), 'W 영역 그림: 판정과 같은 가운데·방향');
console.log(`\n${pass}개 통과`);
