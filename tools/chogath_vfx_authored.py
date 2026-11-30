#!/usr/bin/env python3
"""113차: 초가스 이펙트 데이터 만들기 - 원작 정의 7개 + 원작 텍스처로 직접 쓴 정의.

원작 정의가 공개된 것(CommunityDragon skins/skin0.bin): Q 파열 분출(Chogath_Base_Q_cas)과 E 가시(Chogath_Base_E_mis, _mis2~6 - 크기 단계별).
Q·E 가시 메시는 CommunityDragon이 .skn을 OBJ로 풀어 둔 것을 쓴다(tools/obj_to_lol_mesh.py → src/vfx/lol_vfx_mesh_data.js).
그 밖의 이펙트(Q 예고 원, W 음파·적중, E 활성화·적중, E 가시가 내는 자식 연기, R 포식, 패시브 회복)는 원작 정의가 공개되지 않아
원작 이름(ResourceResolver에 남은 이름)과 원작 텍스처(skins/base/particles/*.png)로 직접 썼다. 모양·크기·시간·색은 공식 스킬 영상
(ability_0031_P1/Q1/W1/E1/R1)을 보고 정했다. 직접 쓴 정의에는 "authored": 1을 붙여 둔다.
원작 정의에 손댄 것: Q 가시 메시의 뼈 애니메이션(.anm, 가시가 땅에서 솟는 움직임)이 공개되지 않아, 바깥 가시 고리에 같은 움직임을
크기 변화(scale0)로 넣었다("authoredPatch" 표시).

사용법: python3 tools/chogath_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/chogath_skin0.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shen_vfx_authored as base  # 정의를 쓰는 작은 도우미(em·A·C·R·fade·offset·system)를 같이 쓴다  # noqa: E402

base.P = 'ASSETS/Characters/Chogath/skins/base/Particles/'
base.ROOT = 'Characters/Chogath/Skins/Skin0/Particles/'
ROOT = base.ROOT
em, A, C, R, fade, system = base.em, base.A, base.C, base.R, base.fade, base.system


def box(x, y, z):
    return {'flags': 1, 'Size': [x, y, z], '__type': 'VfxShapeBox'}



SYSTEMS = [
    # ---------------- Q 파열 예고(원작 이름 Chogath_Q_Ally_team·_Enemy_team) ----------------
    # 공식 영상: 시전이 끝나면 착탄 지점에 반지름 250의 얇은 파랑-보라 원이 생기고, 안쪽은 아주 옅다. 0.63초 뒤 분출.
    system('Chogath_Base_Q_Ally_team', [
        em('ring', 'Chogath_Base_W_Cas_SoundRingWhite', prim='ground', life=0.75, birthScale0=[262, 0, 262], birthColor=[0.45, 0.25, 1.2, 1.0],
           Color=A([0.0, 0.08, 0.85, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0]]), pass_=-4),
        em('fill', 'Chogath_Base_Z_Glow', prim='ground', life=0.75, birthScale0=[250, 0, 250], birthColor=[0.35, 0.2, 0.7, 0.22],
           Color=A([0.0, 0.1, 0.85, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0]]), blend=1, pass_=-5),
    ]),
    # ---------------- W 야생의 울부짖음 ----------------
    # 공식 영상: 입에서 노랑-초록 불꽃이 터지고, 앞쪽 60° 부채꼴(사거리 650)에 진한 분홍 음파가 0.3초쯤 휩쓴 뒤 붉은 자국이 남아 사라진다.
    system('Chogath_Base_W_cas', [
        em('fan', 'Rakan_Skin01_Spirit_Explosion', prim='mesh:chogath_w_fan', isLocalOrientation=1, life=0.55, birthColor=[1.8, 0.3, 1.4, 1.0], birthUvScrollRate=[0.0, -1.2],
           scale0=A([0.0, 0.3, 1.0], [[0.3, 1, 0.3], [1, 1, 1], [1.05, 1, 1.05]]), Color=A([0.0, 0.1, 0.4, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0.8], [1, 1, 1, 0]]), pass_=1, EmitterPosition=[0, 15, 0]),
        em('fan_core', 'Chogath_Base_Z_Glow', prim='mesh:chogath_w_fan', isLocalOrientation=1, life=0.45, birthColor=[1.5, 0.3, 1.2, 1.0],
           scale0=A([0.0, 0.3, 1.0], [[0.3, 1, 0.3], [1, 1, 1], [1, 1, 1]]), Color=fade(1, 0.1, 0.4), pass_=1, EmitterPosition=[0, 20, 0]),
        em('cone', 'Chogath_Base_W_Cas_ConeAOE', prim='mesh:chogath_w_cone', isLocalOrientation=1, life=0.6, birthColor=[1.0, 0.3, 0.9, 1.0],
           scale0=A([0.0, 0.35, 1.0], [[0.5, 1, 0.35], [1, 1, 1], [1, 1, 1.05]]), Color=A([0.0, 0.1, 0.45, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0.8], [1, 1, 1, 0]]), pass_=2),
        em('streaks', 'Chogath_Base_W_Cas_AOE_Streaks', prim='mesh:chogath_w_cone', isLocalOrientation=1, life=0.5, birthColor=[1.0, 0.35, 0.95, 1.0],
           scale0=A([0.0, 0.5, 1.0], [[0.6, 1, 0.3], [1, 1, 1], [1.05, 1, 1.1]]), Color=A([0.0, 0.1, 0.5, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0.7], [1, 1, 1, 0]]), pass_=3),
        em('decal', 'Chogath_Base_W_GroundDecalFinal', prim='mesh:chogath_w_cone', isLocalOrientation=1, life=1.3, blend=1, birthColor=[0.45, 0.05, 0.2, 0.75],
           Color=A([0.0, 0.15, 0.5, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0.7], [1, 1, 1, 0]]), pass_=-3),
        em('glow', 'Chogath_Base_Z_Glow', isLocalOrientation=1, life=0.55, EmitterPosition=[0, 80, 470], birthScale0=[430, 330, 0], birthColor=[1.5, 0.25, 1.1, 0.9],
           Color=fade(1, 0.15, 0.4)),
        em('rings', 'Chogath_Base_W_Cas_SoundRingWhite', single=False, rate=22, lifetime=0.35, isLocalOrientation=1, life=0.4, bindWeight=0,
           EmitterPosition=[0, 160, 90], birthVelocity=[0, -150, 1500], birthScale0=[60, 60, 0], scale0=A([0.0, 1.0], [[1, 1, 1], [4.5, 4.5, 1]]),
           birthColor=[1.0, 0.4, 0.95, 1.0], Color=fade(0.8, 0.1, 0.5)),
        em('mouth', 'Chogath_Base_Flash', life=0.4, EmitterPosition=[0, 130, 90], isLocalOrientation=1, birthScale0=[90, 90, 0], birthColor=[0.5, 1.0, 0.1, 1.0],
           scale0=A([0.0, 0.3, 1.0], [[0.6, 0.6, 1], [1.2, 1.2, 1], [0.8, 0.8, 1]]), Color=fade(1, 0.1, 0.5), pass_=8),
        em('mouth_flame', 'Rakan_Skin01_Spirit_Explosion', single=False, rate=40, lifetime=0.3, life=R(0.45, 0.7, 1.0), bindWeight=0, isLocalOrientation=1,
           EmitterPosition=[0, 140, 90], SpawnShape=box(25, 10, 25), birthVelocity=R([0, 300, 120], 0.6, 1.0), birthScale0=R([80, 80, 0], 0.6, 1.2),
           birthRotation0=R([180, 0, 0], 0, 1), birthColor=[0.45, 1.0, 0.1, 0.8], Color=fade(0.9, 0.1, 0.4), pass_=7),
    ]),
    # 적중: 대상 몸에 분홍 번쩍임 + 주황 불티(공식 영상)
    system('Chogath_Base_W_tar', [
        em('flash', 'Chogath_Base_Flash', life=0.4, EmitterPosition=[0, 80, 0], birthScale0=[190, 190, 0], birthColor=[1.0, 0.3, 0.85, 1.0],
           Color=fade(1, 0.1, 0.4)),
        em('specs', 'Chogath_Base_Stars_2x2', texDiv=[2.0, 2.0], isRandomStartFrame=1, rate=120.0, lifetime=0.1, single=False, life=R(0.8, 0.6, 1.2), bindWeight=0,
           EmitterPosition=[0, 90, 0], SpawnShape=box(40, 40, 40), birthVelocity=R([0, 160, 0], 0.3, 1.0), worldAcceleration=[0, -260, 0],
           birthScale0=R([18, 18, 0], 0.6, 1.2), birthColor=[1.0, 0.6, 0.1, 1.0], Color=fade(1, 0.05, 0.7)),
    ]),
    # ---------------- E 흉포한 가시 ----------------
    # 활성화: 초가스 몸을 감싸는 보랏빛 기운(공식 영상)
    system('Chogath_Base_E_Cas', [
        # 공식 영상: 등 가시들 끝에 분홍 빛점이 켜지고, 몸 둘레에 옅은 보라 연기
        em('spike_glow', 'Chogath_Base_Flare', single=False, rate=40.0, lifetime=0.1, life=R(0.6, 0.8, 1.0), bindWeight=1, EmitterPosition=[0, 170, -20],
           SpawnShape=box(90, 30, 60), birthScale0=R([70, 70, 0], 0.7, 1.2), birthColor=[1.6, 0.3, 1.0, 1.0], Color=fade(1, 0.1, 0.6), pass_=6),
        em('smoke', 'Rakan_Skin01_Spirit_Explosion', life=0.7, EmitterPosition=[0, 110, 0], birthScale0=[130, 130, 0], birthRotationalVelocity0=[60, 0, 0],
           birthColor=[0.45, 0.12, 0.8, 0.6], Color=fade(1, 0.15, 0.5)),
    ]),
    # 가시 평타 적중: 대상에 분홍 번쩍임(공식 영상)
    system('Chogath_Base_E_tar', [
        em('glow', 'Chogath_Base_Z_Glow', life=0.35, EmitterPosition=[0, 90, 0], birthScale0=[150, 150, 0], birthColor=[1.6, 0.25, 0.8, 1.0], Color=fade(1, 0.05, 0.4)),
        em('flash', 'Chogath_Base_Flash', life=0.3, EmitterPosition=[0, 90, 0], birthScale0=[150, 150, 0], birthColor=[1.5, 0.35, 0.8, 1.0],
           scale0=A([0.0, 1.0], [[0.7, 0.7, 1], [1.2, 1.2, 1]]), Color=fade(1, 0.05, 0.4)),
    ]),
    # 114차: E 가시가 대상을 지나 나아간 자리의 짙은 보라 연기 줄기(공식 영상: 대상 뒤쪽으로 약 0.3초 남는다). 원작 E_mis의 연기(DUST_Nebula_Smoke)는
    #   붙은 대상을 따라가며(bindWeight 0.1) 옅어, 영상의 진한 줄기가 나오지 않았다 - 원작 정의는 그대로 두고 이 줄기를 더한다.
    system('Chogath_Base_E_mis_trail', [
        em('smoke', 'Rakan_Skin01_Spirit_Explosion', single=False, rate=180.0, lifetime=0.3, life=R(0.45, 0.7, 1.0), bindWeight=0, blend=1, EmitterPosition=[0, 40, 0],
           SpawnShape=box(45, 25, 45), birthScale0=R([85, 85, 0], 0.7, 1.2), birthRotation0=R([360, 0, 0], 0, 1), scale0=A([0.0, 1.0], [[0.8, 0.8, 1], [1.3, 1.3, 1]]),
           birthColor=[0.42, 0.1, 0.8, 0.85], Color=fade(1, 0.1, 0.45), pass_=-1),
    ]),
    # E 가시 뼈마다 생기는 자식 이펙트(원작 이름 Chogath_E_mis_child - 정의 미공개): 가시 끝의 짙은 보라 연기
    system('Chogath_Base_E_mis_child', [
        em('puff', 'Rakan_Skin01_Spirit_Explosion', life=0.45, bindWeight=0, birthScale0=[40, 40, 0], scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.4, 1.4, 1]]),
           birthColor=[0.5, 0.15, 0.9, 0.6], Color=fade(1, 0.1, 0.4)),
    ]),
    # ---------------- R 포식 ----------------
    # 날아가는 이빨 자국(원작 이름 Chogath_R_mis): 초가스 → 대상 보라 줄
    system('Chogath_Base_R_mis', [
        em('streak', 'Chogath_Base_R_Tar_SpikeMeshBlur_Panner', prim='beam', life=0.25, birthScale0=[90, 0, 0], birthColor=[0.6, 0.25, 1.0, 1.0],
           Color=A([0.0, 0.2, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0]]), beamSrc=[0, 120, 0], beamDst=[0, 80, 0]),
    ]),
    # 대상(원작 이름 Chogath_R_tar): 바닥 큰 분홍 섬광 + 대상 몸의 노랑-초록 물어뜯기 + 보라 소용돌이(공식 영상)
    system('Chogath_Base_R_tar', [
        em('ground_flash', 'Chogath_Base_Z_Glow', prim='ground', life=0.7, birthScale0=[260, 0, 260], birthColor=[1.6, 0.25, 1.2, 1.0],
           scale0=A([0.0, 0.25, 1.0], [[0.6, 1, 0.6], [1.0, 1, 1.0], [1.1, 1, 1.1]]), Color=fade(1, 0.05, 0.55), pass_=-2),
        em('pillar', 'Chogath_Base_Z_Glow', life=0.55, EmitterPosition=[0, 60, 0], birthScale0=[200, 260, 0], birthColor=[1.4, 0.2, 0.9, 1.0],
           Color=fade(1, 0.05, 0.5)),
        em('bite', 'Chogath_Base_Z_Star', life=0.45, EmitterPosition=[0, 150, 0], birthScale0=[170, 170, 0], birthColor=[0.85, 1.0, 0.2, 1.0],
           Color=fade(1, 0.05, 0.5), pass_=6),
        em('teeth', 'Chogath_Base_R_Spike_Slash', life=0.3, EmitterPosition=[0, 140, 0], birthScale0=[110, 110, 0], birthColor=[0.9, 0.35, 1.0, 0.9],
           scale0=A([0.0, 1.0], [[1.4, 1.4, 1], [0.8, 0.8, 1]]), Color=fade(1, 0.05, 0.6), pass_=5),
        em('swirl', 'Chogath_Base_R_Tar_VoidSwirl', life=0.8, bindWeight=0, EmitterPosition=[0, 90, 0], birthScale0=[200, 200, 0], birthRotationalVelocity0=[-300, 0, 0],
           scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.3, 1.3, 1]]), birthColor=[0.7, 0.3, 1.0, 1.0], Color=fade(1, 0.1, 0.5)),
        em('plasma', 'Chogath_Base_R_Tar_VoidPlasmas', single=False, rate=60.0, lifetime=0.15, life=R(0.35, 0.6, 1.0), bindWeight=0, EmitterPosition=[0, 90, 0],
           SpawnShape=box(70, 50, 70), birthScale0=R([60, 60, 0], 0.6, 1.2), birthRotation0=R([360, 0, 0], 0, 1), birthColor=[1.0, 0.5, 1.0, 1.0], Color=fade(1, 0.05, 0.5)),
        em('smoke', 'Chogath_Base_Z_Darkness', single=False, rate=50.0, lifetime=0.2, life=R(0.8, 0.6, 1.0), bindWeight=0, blend=1, EmitterPosition=[0, 60, 0],
           SpawnShape=box(80, 30, 80), birthVelocity=R([0, 70, 0], 0.3, 1.0), birthScale0=R([90, 90, 0], 0.6, 1.2),
           birthColor=[0.4, 0.1, 0.65, 0.7], Color=fade(1, 0.1, 0.5)),
    ]),
    # ---------------- 패시브 육식: 처치하면 몸에서 초록 불꽃이 솟는다(공식 영상) ----------------
    system('Chogath_Base_P_heal', [
        em('flame', 'Rakan_Skin01_Spirit_Explosion', single=False, rate=30.0, lifetime=0.3, life=R(0.55, 0.6, 1.0), bindWeight=0.6, EmitterPosition=[0, 130, 0], SpawnShape=box(40, 20, 40),
           birthVelocity=R([0, 220, 0], 0.5, 1.0), birthScale0=R([55, 55, 0], 0.6, 1.2), birthRotation0=R([180, 0, 0], 0, 1),
           scale0=A([0.0, 1.0], [[0.7, 0.7, 1], [1.1, 1.3, 1]]), birthColor=[0.5, 1.0, 0.1, 0.8], Color=fade(0.9, 0.15, 0.4)),
        em('flash', 'Chogath_Base_Flash', life=0.35, EmitterPosition=[0, 140, 0], birthScale0=[100, 100, 0], birthColor=[0.6, 1.0, 0.15, 0.8], Color=fade(1, 0.1, 0.4)),
    ]),
]

# 원작 짧은 이름(ResourceResolver) → 여기서 쓴 정의
EXTRA_ALIASES = {
    'Chogath_Q_Ally_team': 'Chogath_Base_Q_Ally_team', 'Chogath_Q_Enemy_team': 'Chogath_Base_Q_Ally_team',
    'Chogath_W_cas': 'Chogath_Base_W_cas', 'Chogath_W_tar': 'Chogath_Base_W_tar',
    'Chogath_E_Cas': 'Chogath_Base_E_Cas', 'Chogath_E_tar': 'Chogath_Base_E_tar', 'Chogath_E_mis_child': 'Chogath_Base_E_mis_child', 'Chogath_E_mis_trail': 'Chogath_Base_E_mis_trail',
    'Chogath_R_mis': 'Chogath_Base_R_mis', 'Chogath_R_tar': 'Chogath_Base_R_tar', 'Chogath_P_heal': 'Chogath_Base_P_heal',
}


def patch_q_spikes(vfx):
    """Q 바깥 가시 고리: 뼈 애니메이션(가시가 땅에서 솟았다 들어감)이 공개되지 않아 크기 변화로 대신한다.
    원작 안쪽 가시(Smaller_Inner)의 scale0(0.1초까지 높이 0 → 0.14초 1.5배 → 0.6초 1배)과 같은 모양으로 맞춘다."""
    q = vfx.get(ROOT + 'Chogath_Base_Q_cas')
    for e in (q or {}).get('complexEmitterDefinitionData', []):
        if e.get('emitterName') in ('Big_Outer_Anim', 'Big_Outer_Anim_TWIST') and not e.get('scale0'):
            e['scale0'] = A([0.0, 0.06, 0.12, 0.3, 0.6, 1.0], [[0.92, 0.0, 0.92], [0.92, 0.0, 0.92], [1.0, 1.35, 1.0], [1.0, 1.35, 1.0], [1.0, 1.0, 1.0], [1.0, 0.6, 1.0]])
            e['authoredPatch'] = 'scale0(.anm 미공개)'


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    vfx = data['vfx']
    patch_q_spikes(vfx)
    for s in SYSTEMS:
        vfx[ROOT + s['particleName']] = s
    res = next(v for v in vfx.values() if v.get('__type') == 'ResourceResolver')
    for short, name in EXTRA_ALIASES.items():
        res['resourceMap'][short] = ROOT + name
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'원작 정의 {sum(1 for v in vfx.values() if v.get("__type") == "VfxSystemDefinitionData" and not v.get("authored"))}개 + 직접 쓴 정의 {len(SYSTEMS)}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
