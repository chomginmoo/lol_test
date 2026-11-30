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
// 직접 쓴 정의가 쓰는 모양(aatrox_*)은 aatrox.js가 엔진 모양 표에 더한다
const meshes = new Set((JSON.stringify(d.vfx).match(/aatrox_[a-z0-9_]+\.scb/g) || []).map((m) => m.replace('.scb', '')));
const unreg = [...meshes].filter((m) => !new RegExp(`\\b${m}:`).test(src));
assert(meshes.size >= 5 && unreg.length === 0, `모양 ${[...meshes].join(', ')}이 aatrox.js에 있다${unreg.length ? ' - 없음: ' + unreg.join(',') : ''}`);
// 온라인: 공용 파일을 고치지 않고 vfx.spawn('aatroxLol', ...)로 복제한다
assert(/vfx\.spawn\('aatroxLol'/.test(src) && /name === 'aatroxLol'/.test(src), '온라인 복제: vfx.spawn에 aatroxLol 이름을 얹는다');
console.log(`\n${pass}개 통과`);
