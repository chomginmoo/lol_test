#!/usr/bin/env python3
"""127차: 오른 이펙트 데이터 만들기 - 원작 정의 39개(CommunityDragon skins/skin0.bin) + 손본 곳.

오른은 스킬 이펙트 정의가 거의 다 공개돼 있다(Q 예고·균열·기둥·적중, W 불꽃·불안정, E 돌진·충격파, R 정령·폭발, 패시브 대장간).
원작 메시 중 숫양 정령(.skn)만 CommunityDragon이 OBJ로 풀어 두었다(tools/obj_to_lol_mesh.py → src/vfx/lol_vfx_mesh_data.js).
기둥·불꽃 곡면·돔 같은 .scb 메시는 공개되지 않아 src/vfx/lol_vfx_meshes.js에 근사 모양(ornn_*)을 만들었다.
원작 정의에 손댄 곳은 PATCHES에 적고 "authoredPatch"를 붙인다(공식 스킬 영상 ability_0516_* 과 비교해 정함).

사용법: python3 tools/ornn_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/ornn_skin0.json
"""
import json
import os
import subprocess
import sys

ROOT = 'Characters/Ornn/Skins/Skin0/Particles/'


def emitters(vfx, system):
    s = vfx[ROOT + system]
    return (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or [])


def patch(vfx):
    """원작 정의에 손댄 곳(영상 비교). 없으면 그대로."""
    for fn in PATCHES:
        fn(vfx)


def _scale_const(e, k):
    v = e['birthScale0']['constantValue']
    e['birthScale0']['constantValue'] = [v[0] * k, v[1] * k, v[2] * k]


def patch_r_indicator(vfx):
    """R 소환 자리 표식: 진로 안내선(Left·Right - 오른 본인에게만 보이는 파란 겹)은 공식 영상에 보이지 않아 뺀다. 주황 눈금(mark)만."""
    for name in ('Ornn_Base_R_indicator', 'Ornn_Base_R_indicator_enemy', 'Ornn_Base_R_indicator_OrnnOnly'):
        s = vfx[ROOT + name]
        s['complexEmitterDefinitionData'] = [e for e in s['complexEmitterDefinitionData'] if not e.get('emitterName', '').startswith(('Left', 'Right'))]
        s['authoredPatch'] = 1


def patch_e_indicator(vfx):
    """E 범위 고리: 이 엔진에서 바닥 판 크기가 공식 영상보다 커 보여(약 1.6~1.8배) 충격파 반경(360)에 맞게 줄인다."""
    s = vfx[ROOT + 'Ornn_Base_E_Indicator_Red']
    for e in s['complexEmitterDefinitionData']:
        if e.get('emitterName') == 'GroundGlow2':
            _scale_const(e, 0.55)
        elif e.get('emitterName') == 'GroundGlow1':
            _scale_const(e, 0.55)
    s['authoredPatch'] = 1


def _scale_value(v, kx, ky):
    if not isinstance(v, dict):
        return
    if 'constantValue' in v:
        c = v['constantValue']
        v['constantValue'] = [c[0] * kx, c[1] * ky] + list(c[2:])
    dyn = v.get('dynamics')
    if dyn and dyn.get('values'):
        dyn['values'] = [[x[0] * kx, x[1] * ky] + list(x[2:]) for x in dyn['values']]


def patch_ground_quads(vfx):
    """바닥 판(VfxPrimitiveArbitraryQuad): 이 엔진은 판의 반폭을 배율 그대로 그린다(전체 = 배율 × 2). 공식 영상과 비교하면
    Q 용암 표식·E 범위 고리·R 표식이 모두 약 1.7~2배 컸다 - 엔진 주석의 원작 대응(u = y + 0.5, 전체 = 배율)대로 오른 정의만 반으로 줄인다.
    (엔진 자체는 고치지 않았다 - 다른 챔피언 이펙트를 다시 확인하지 않았기 때문)"""
    for k, s in vfx.items():
        if s.get('__type') != 'VfxSystemDefinitionData':
            continue
        hit = False
        for e in (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or []):
            if (e.get('primitive') or {}).get('__type') == 'VfxPrimitiveArbitraryQuad':
                _scale_value(e.get('birthScale0'), 0.5, 0.5)
                hit = True
        if hit:
            s['authoredPatch'] = 1


def patch_r_ram(vfx):
    """129차: 숫양 정령(.skn)은 원작에서 등장 애니메이션(ram_spawn.anm)의 뼈대가 메시를 세우고 땅 위로 올린다. 정의의 회전(-90°)과
    생성 위치(아래 300)는 그 애니메이션을 전제로 한 값이라, 뼈대 없이 묶인 자세(OBJ)만 그리는 이 엔진에서는 숫양이 앞으로 눕고
    땅속에 묻혀(사용자 지적: "함몰") 보였다. 뼈대 대신 묶인 자세를 그대로 땅 위에 세우고, 머리를 정령이 가는 쪽(+Z)으로 돌린다."""
    for sysname in ('Ornn_Base_R_Wave_Mis', 'Ornn_Base_R_Wave_Mis2'):
        for e in emitters(vfx, sysname):
            if e.get('emitterName') in ('Temp_Mesh', 'Temp_Mesh1'):
                e['birthRotation0'] = {'constantValue': [0.0, RAM_YAW, 0.0], '__type': 'ValueVector3'}
                e['SpawnShape']['emitOffset'] = [0.0, 0.0, -60.0]
        vfx[ROOT + sysname]['authoredPatch'] = 1


RAM_YAW = 0.0


def patch_r_pillars(vfx):
    """129차: Q 기둥 근사 메시를 공식 영상 크기로 키웠다(src/vfx/lol_vfx_meshes.js _ornnMeshPillar). 같은 메시를 쓰는 R 정령 옆
    바위 가시(ice_pillar*)는 커지지 않게(공식 영상에서 거의 안 보인다) 배율을 줄인다."""
    for sysname in ('Ornn_Base_R_Wave_Mis', 'Ornn_Base_R_Wave_Mis2'):
        for e in emitters(vfx, sysname):
            if (e.get('emitterName') or '').startswith('ice_pillar') and (lambda m: (m.get('mSimpleMeshName') or m.get('mMeshName') or '').endswith('Q_pillar.scb'))((e.get('primitive') or {}).get('mMesh') or {}):
                v = e.get('birthScale0') or {}
                if 'constantValue' in v:
                    v['constantValue'] = [x * 0.6 for x in v['constantValue']]
                if (v.get('dynamics') or {}).get('values'):
                    v['dynamics']['values'] = [[x * 0.6 for x in row] for row in v['dynamics']['values']]


def patch_q_ring(vfx):
    """129차: Q 기둥 둘레 용암 고리(ice_cracks, lava_border)는 공식 영상과 오른 키를 맞춘 화면에서 지름이 약 1.4배 작았다
    (patch_ground_quads로 반으로 줄인 뒤 - 그때 비교 화면의 배율이 달랐던 것으로 보인다)."""
    for k, s in vfx.items():
        if '/Ornn_Base_Q_tar' not in k:
            continue
        for e in (s.get('complexEmitterDefinitionData') or []):
            if e.get('emitterName') == 'ice_cracks':
                _scale_value(e.get('birthScale0'), 1.4, 1.4)


PATCHES = [patch_r_indicator, patch_ground_quads, patch_r_ram, patch_r_pillars, patch_q_ring]


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    patch(data['vfx'])
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'원작 정의 {sum(1 for v in data["vfx"].values() if v.get("__type") == "VfxSystemDefinitionData")}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
