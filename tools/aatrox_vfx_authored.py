#!/usr/bin/env python3
"""120차: 아트록스 이펙트 데이터 만들기 - 원작 정의 3개 + 원작 텍스처로 직접 쓴 정의.

원작 정의가 공개된 것(CommunityDragon skins/skin0.bin): E 돌진 잔상(Aatrox_Base_E_Dash), E 지속 몸 빛(Aatrox_Base_E_Active_buff),
패시브 준비(Aatrox_Base_P_Ready). 나머지(Q 예고·휘두르기·적중, W 사슬, E 회복, R, 패시브 적중)는 원작에서 여러 스킨이 같이 쓰는 파일에
있어 공개되지 않았다. 원작 이름(ResourceResolver에 남은 이름)과 원작 텍스처(skins/base/particles/*.png)로 직접 썼다.
모양·크기·시간·색은 공식 스킬 영상(ability_0266_P1/Q1/W1/E1/R1)을 보고 정했다. 직접 쓴 정의에는 "authored": 1을 붙인다.
메시 모양(aatrox_*)은 src/vfx/lol_vfx_meshes.js에 있다(원작 메시 이름이 아님). 재생 코드는 src/champions/aatrox_lol_vfx.js.

사용법: python3 tools/aatrox_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/aatrox_skin0.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shen_vfx_authored as base  # 정의를 쓰는 작은 도우미(em·A·C·R·fade·system)를 같이 쓴다  # noqa: E402

base.P = 'ASSETS/Characters/Aatrox/Skins/Base/Particles/'
base.ROOT = 'Characters/Aatrox/Skins/Skin0/Particles/'
ROOT = base.ROOT
em, A, R, fade, system = base.em, base.A, base.R, base.fade, base.system


def box(x, y, z):
    return {'flags': 1, 'Size': [x, y, z], '__type': 'VfxShapeBox'}


def ind_color(a=1.0):
    """예고 표시: 0.6초 시전 동안 진해졌다가 판정 순간 사라진다(공식 영상)"""
    return A([0.0, 0.15, 0.9, 1.0], [[1, 1, 1, 0], [1, 1, 1, a * 0.8], [1, 1, 1, a], [1, 1, 1, 0]])


RED = [1.0, 0.12, 0.08, 1.0]
ORANGE = [1.0, 0.55, 0.15, 1.0]


def q_indicator(n, mesh):
    return system(f'Aatrox_Base_Q_Indicator_0{n}', [
        em('lines', f'Aatrox_Base_Q_Indicator_0{n}', prim=f'mesh:{mesh}', isLocalOrientation=1, life=0.62, blend=1, birthColor=[1.0, 0.08, 0.05, 1.0],
           Color=ind_color(), EmitterPosition=[0, 6, 0], pass_=-5),
        em('glow', f'Aatrox_Base_Q_Indicator_0{n}', prim=f'mesh:{mesh}', isLocalOrientation=1, life=0.62, birthColor=[1.6, 0.1, 0.06, 1.0],
           Color=ind_color(), EmitterPosition=[0, 7, 0], pass_=-4),  # 공식 영상의 예고는 굵고 진한 빨강 - 더하기 겹으로 밝힌다
    ])


def q_trail(n, reach, scale=1.0):
    """휘두르기 궤적: 아트록스 등 뒤 위에서 앞 땅(reach)까지 내려치는 호. 122차: 공식 영상의 검기는 몸통이 검붉은 색이고
    앞쪽 가장자리만 얇게 주황빛이 돈다(예전엔 주황 몸통에 노르스름한 심이라 노랗게 보였다)."""
    return system(f'Aatrox_Base_Q_Trail_0{n}', [
        em('arc', 'Aatrox_Base_E_Temp_Trail', prim='mesh:aatrox_q_arc', isLocalOrientation=1, life=0.32, blend=1, birthScale0=[scale, 1.0, reach / 400.0],
           birthColor=[0.42, 0.02, 0.03, 0.95], Color=A([0.0, 0.12, 1.0], [[1, 1, 1, 0.3], [1, 1, 1, 1], [1, 1, 1, 0]]), pass_=4),  # 검붉은 몸통(알파로 덮는다)
        em('arc_glow', 'Aatrox_Base_E_Temp_Trail', prim='mesh:aatrox_q_arc', isLocalOrientation=1, life=0.26, birthScale0=[scale * 0.9, 1.0, reach / 400.0],
           birthColor=[0.75, 0.05, 0.03, 1.0], Color=A([0.0, 0.12, 1.0], [[1, 1, 1, 0.3], [1, 1, 1, 0.8], [1, 1, 1, 0]]), pass_=5),  # 붉은 빛(더하기)
        em('arc_edge', 'Aatrox_Base_E_Temp_Trail', prim='mesh:aatrox_q_arc', isLocalOrientation=1, life=0.16, birthScale0=[scale * 0.25, 1.01, reach / 400.0 * 1.01],
           birthColor=[0.9, 0.3, 0.05, 1.0], Color=A([0.0, 0.2, 1.0], [[1, 1, 1, 0.3], [1, 1, 1, 0.7], [1, 1, 1, 0]]), pass_=6),  # 앞 가장자리의 얇은 주황(짧게)
    ])


def q_cas(n, at, big=False):
    """검이 땅에 닿는 자리(at, 아트록스 앞)의 불꽃·균열·연기"""
    k = 1.6 if big else 1.0
    return system(f'Aatrox_Base_Q_cas{n}', [
        em('flash', 'Aatrox_Base_Magma_Flash001', isLocalOrientation=1, life=0.25, EmitterPosition=[0, 40, at], birthScale0=[120, 90, 0],
           scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.3, 1.3, 1]]), Color=fade(1, 0.05, 0.4), pass_=6),
        *([em('disc', 'Aatrox_Base_Q_Magma_Hit', prim='ground', isLocalOrientation=1, life=0.7, EmitterPosition=[0, 0, at], birthScale0=[300, 0, 300],
              scale0=A([0.0, 0.2, 1.0], [[0.5, 1, 0.5], [1.0, 1, 1.0], [1.05, 1, 1.05]]), birthColor=[1.5, 0.6, 0.25, 1.0], Color=fade(1, 0.05, 0.5), pass_=-2),
           em('scorch', 'Aatrox_Base_W_Ground_Burn', prim='ground', isLocalOrientation=1, life=1.4, blend=1, EmitterPosition=[0, 0, at], birthScale0=[320, 0, 320],
              birthColor=[0.45, 0.08, 0.03, 0.8], Color=fade(1, 0.1, 0.5), pass_=-5)] if big else []),
        em('swipe', 'Aatrox_Base_Q_Impact_Swipe', prim='mesh:aatrox_ground_sq', isLocalOrientation=1, life=0.3, EmitterPosition=[0, 10, at - 60],
           birthScale0=[0.9 * k, 1, 1.4], birthColor=[1.0, 0.5, 0.12, 1.0], Color=fade(1, 0.03, 0.4), pass_=-1),  # 검이 땅을 긁은 주황 자국(공식 영상)
        em('crack', 'Aatrox_Base_Q_Ground_Crack_01' if not big else 'Aatrox_Base_Q_Ground_Crack_03', prim='mesh:aatrox_ground_sq', isLocalOrientation=1, life=1.2, blend=1,
           EmitterPosition=[0, 5, at], birthScale0=[1.2 * k, 1, 1.2 * k], birthColor=[0.35, 0.05, 0.03, 0.9], Color=fade(1, 0.05, 0.6), pass_=-4),
        em('burn', 'Aatrox_Base_Q_Magma_Hit', prim='mesh:aatrox_ground_sq', isLocalOrientation=1, life=0.6, EmitterPosition=[0, 8, at],
           birthScale0=[1.3 * k, 1, 1.3 * k], scale0=A([0.0, 1.0], [[0.7, 1, 0.7], [1.1, 1, 1.1]]), Color=fade(1, 0.05, 0.4), pass_=-3),
        em('sparks', 'Aatrox_Base_Q_Hit_Burst', single=False, rate=200.0, lifetime=0.1, life=R(0.45, 0.6, 1.0), isLocalOrientation=1, bindWeight=0,
           EmitterPosition=[0, 40, at], SpawnShape=box(40 * k, 10, 40 * k), birthVelocity=R([0, 380, 0], 0.4, 1.0), worldAcceleration=[0, -900, 0],
           birthScale0=R([22, 22, 0], 0.5, 1.2), birthColor=[1.0, 0.6, 0.2, 1.0], Color=fade(1, 0.05, 0.6)),
        em('smoke', 'Aatrox_Base_Q_Smoke_01', single=False, rate=60.0, lifetime=0.15, life=R(0.8, 0.7, 1.0), isLocalOrientation=1, bindWeight=0, blend=1,
           EmitterPosition=[0, 40, at], SpawnShape=box(70 * k, 20, 70 * k), birthVelocity=R([0, 60, 0], 0.3, 1.0), birthScale0=R([110 * k, 110 * k, 0], 0.7, 1.2),
           birthRotation0=R([360, 0, 0], 0, 1), birthColor=[0.25, 0.05, 0.03, 0.55], Color=fade(1, 0.1, 0.5)),
    ])


SYSTEMS = [
    # ---------------- Q 다르킨의 검 ----------------
    # 예고(공식 영상): 시전 0.6초 동안 땅에 붉은 모양 - 1타 직사각형(먼 끝 강타 막대), 2타 사다리꼴, 3타 원(가운데 강타 고리)
    q_indicator(1, 'aatrox_q_ind1'),
    q_indicator(2, 'aatrox_q_ind2'),
    q_indicator(3, 'aatrox_q_ind3'),
    # 3타: 판정 직전 안쪽 강타 원이 주황으로 차오른다(공식 영상)
    system('Aatrox_Base_Q_Indicator_03_fill', [
        em('fill', 'Aatrox_Base_Q_Impact_Glow', prim='ground', isLocalOrientation=1, life=0.62, EmitterPosition=[0, 0, 200], birthScale0=[180, 0, 180],
           birthColor=[1.0, 0.45, 0.1, 1.0], Color=A([0.0, 0.4, 0.9, 1.0], [[1, 1, 1, 0], [1, 1, 1, 0.2], [1, 1, 1, 0.9], [1, 1, 1, 0]]), pass_=-3),
        em('ring', 'Aatrox_Basic_Impact_Ring', prim='ground', isLocalOrientation=1, life=0.62, EmitterPosition=[0, 0, 200], birthScale0=[185, 0, 185],
           birthColor=[1.0, 0.55, 0.15, 1.0], Color=A([0.0, 0.5, 0.92, 1.0], [[1, 1, 1, 0], [1, 1, 1, 0.3], [1, 1, 1, 1], [1, 1, 1, 0]]), pass_=-2),
    ]),
    q_trail(1, 560), q_trail(2, 420), q_trail(3, 230, 1.3),
    q_cas(1, 560), q_cas(2, 400), q_cas(3, 200, True),
    # 적중: 붉은 번쩍임 / 강타 지점: 큰 주황 불꽃(공식 영상)
    system('Aatrox_Base_Q_Hit_Tar', [
        em('flash', 'Aatrox_Base_AA_Hit_Flash', life=0.25, EmitterPosition=[0, 90, 0], birthScale0=[120, 120, 0], birthColor=[1.0, 0.25, 0.15, 1.0], Color=fade(1, 0.05, 0.4)),
        em('splash', 'Aatrox_Base_AA_Hit_Splash', life=0.3, EmitterPosition=[0, 90, 0], birthScale0=[110, 110, 0], birthRotation0=R([360, 0, 0], 0, 1),
           birthColor=[1.0, 0.2, 0.1, 1.0], Color=fade(1, 0.05, 0.5)),
    ]),
    system('Aatrox_Base_Q_Sweet_hit_tar', [
        em('burst', 'Aatrox_Base_Q_Indicator_Sweetspot_01', life=0.35, EmitterPosition=[0, 90, 0], birthScale0=[190, 190, 0], birthRotation0=R([360, 0, 0], 0, 1),
           scale0=A([0.0, 1.0], [[0.7, 0.7, 1], [1.3, 1.3, 1]]), Color=fade(1, 0.05, 0.5), pass_=6),
        em('flash', 'Aatrox_Base_Magma_Flash001', life=0.3, EmitterPosition=[0, 90, 0], birthScale0=[150, 150, 0], Color=fade(1, 0.05, 0.4), pass_=7),
    ]),
    # ---------------- W 지옥사슬 ----------------
    # 날아가는 사슬 끝: 붉은 불덩이(공식 영상)
    system('Aatrox_Base_W_mis', [
        em('core', 'Aatrox_Base_W_Mis_Core', life=-1.0, EmitterPosition=[0, 90, 0], birthScale0=[90, 90, 0], birthColor=[1.0, 0.5, 0.3, 1.0], pass_=6),
        em('glow', 'Aatrox_Base_Z_Glow_03', life=-1.0, EmitterPosition=[0, 90, 0], birthScale0=[140, 140, 0], birthColor=[1.0, 0.15, 0.05, 0.7]),
        em('trail', 'Aatrox_Base_Wisp', single=False, rate=90.0, life=R(0.3, 0.6, 1.0), bindWeight=0, EmitterPosition=[0, 90, 0], SpawnShape=box(15, 15, 15),
           birthScale0=R([60, 60, 0], 0.6, 1.0), birthColor=[1.0, 0.2, 0.05, 1.0], Color=fade(1, 0.05, 0.5)),
    ]),
    system('Aatrox_Base_W_Hit_Tar', [
        em('flare', 'Aatrox_Base_W_Tar_Flare', life=0.3, EmitterPosition=[0, 90, 0], birthScale0=[160, 160, 0], birthColor=[1.0, 0.4, 0.2, 1.0], Color=fade(1, 0.05, 0.4)),
        em('splash', 'Aatrox_Base_W_Splash_Tar', life=0.35, EmitterPosition=[0, 90, 0], birthScale0=[120, 120, 0], birthColor=[1.0, 0.15, 0.1, 1.0], Color=fade(1, 0.05, 0.5)),
    ]),
    # 사슬 영역(공식 영상): 붉은 오각형 테두리(아트록스 쪽이 좁고 대상은 좁은 쪽 가까이) + 처음엔 진한 붉은 바닥, 1.5초. 크기는 판정 사다리꼴과 같다(lol_vfx_meshes.js)
    system('Aatrox_Base_W_Core_Area', [
        em('fill', 'Aatrox_Base_Q_Indicator_Mask', prim='mesh:aatrox_w_zone', isLocalOrientation=1, life=1.5, EmitterPosition=[0, 4, 0],
           birthColor=[0.55, 0.03, 0.02, 1.0], Color=A([0.0, 0.06, 0.3, 0.85, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0.35], [1, 1, 1, 0.3], [1, 1, 1, 0]]), pass_=-6),  # 공식 영상: 처음엔 진한 붉은 바닥, 곧 옅어진다(더하기 - 알파로 덮으면 판 네모가 어둡게 보였다)
        em('edge', 'Aatrox_Base_W_Indicator', prim='mesh:aatrox_w_zone', isLocalOrientation=1, life=1.5, blend=1, EmitterPosition=[0, 6, 0],
           birthColor=[0.9, 0.05, 0.05, 0.95], Color=A([0.0, 0.08, 0.85, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0]]), pass_=-5),
        em('burn', 'Aatrox_Base_Q_Magma_Hit', prim='ground', life=1.5, birthScale0=[130, 0, 130], birthColor=[1.0, 0.4, 0.15, 0.9], birthRotationalVelocity0=[0, 60, 0],
           Color=A([0.0, 0.1, 0.8, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0]]), pass_=-4),
    ]),
    # 사슬에 묶인 대상: 몸에 붉은 불꽃 덩이(공식 영상), 사슬 동안
    system('Aatrox_Base_W_Core', [
        em('core', 'Aatrox_Base_W_Mis_Core', life=-1.0, EmitterPosition=[0, 80, 0], birthScale0=[120, 120, 0], birthColor=[1.0, 0.45, 0.25, 0.9], pass_=6),
        em('glow', 'Aatrox_Base_Magma_Flash001', life=-1.0, EmitterPosition=[0, 70, 0], birthScale0=[130, 130, 0], birthRotationalVelocity0=[90, 0, 0], birthColor=[1.0, 0.6, 0.4, 0.7]),
    ]),
    # 영역 가운데 → 대상 사슬
    system('Aatrox_Base_W_Beam_Tar', [
        em('chain', 'Aatrox_Base_W_Chain_Beam', prim='beam', life=-1.0, birthScale0=[45, 0, 0], birthColor=[1.0, 0.25, 0.15, 1.0], beamSrc=[0, 50, 0], beamDst=[0, 80, 0],
           birthUvScrollRate=[0.0, -1.5]),
    ]),
    system('Aatrox_Base_W_Beam_Tar_Pull', [
        em('flash', 'Aatrox_Base_W_Zone_Activate', prim='ground', life=0.4, birthScale0=[320, 0, 320], birthColor=[1.0, 0.3, 0.1, 1.0],
           scale0=A([0.0, 1.0], [[1.0, 1, 1.0], [0.4, 1, 0.4]]), Color=fade(1, 0.05, 0.5)),
        em('circle', 'Aatrox_Base_W_Circle_Break', prim='ground', life=0.4, birthScale0=[320, 0, 320], birthColor=[1.0, 0.2, 0.1, 1.0], Color=fade(1, 0.05, 0.5)),
    ]),
    system('Aatrox_Base_W_Beam_Tar_Break', [
        em('swirl', 'Aatrox_Base_W_Chain_Break_Swirl', life=0.35, EmitterPosition=[0, 80, 0], birthScale0=[110, 110, 0], birthColor=[1.0, 0.2, 0.1, 1.0], Color=fade(1, 0.05, 0.5)),
    ]),
    # ---------------- E 파멸의 돌진 ----------------
    # 출발: 아트록스 몸의 주황 불꽃 구(공식 영상) + 지나간 자리의 붉은 불씨
    system('Aatrox_Base_E_Dash_trail', [
        em('burst', 'Aatrox_Base_Magma_Flash001', life=0.3, bindWeight=0, EmitterPosition=[0, 100, 0], birthScale0=[170, 170, 0],
           scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.2, 1.2, 1]]), Color=fade(1, 0.05, 0.4), pass_=6),
        em('ring', 'Aatrox_Basic_Impact_Ring', life=0.3, bindWeight=0, EmitterPosition=[0, 100, 0], birthScale0=[110, 110, 0], birthColor=[1.0, 0.35, 0.12, 1.0],
           scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.3, 1.3, 1]]), Color=fade(1, 0.05, 0.5)),  # 공식 영상: 출발 자리의 둥근 주황-빨강 고리
        em('smear', 'Aatrox_Base_E_Temp_Trail', prim='mesh:aatrox_e_smear', isLocalOrientation=1, life=0.35, birthColor=[0.9, 0.1, 0.05, 0.85], blend=1,
           Color=fade(1, 0.05, 0.45), pass_=2),  # 121차: 아트록스 뒤로 남는 붉은 번짐(공식 영상)
        em('embers', 'Aatrox_Base_Wisp', single=False, rate=120.0, lifetime=0.35, life=R(0.4, 0.6, 1.0), bindWeight=0, EmitterPosition=[0, 70, 0], SpawnShape=box(30, 40, 30),
           birthScale0=R([55, 55, 0], 0.6, 1.0), birthColor=[0.9, 0.12, 0.05, 1.0], Color=fade(1, 0.05, 0.5)),
    ]),
    # E 회복(기본 지속): 초록 불씨가 몸에서 떠오른다(공식 영상)
    system('Aatrox_Base_E_Heal', [
        em('sparks', 'Aatrox_Base_Wisp003', single=False, rate=40.0, lifetime=0.2, life=R(0.6, 0.6, 1.0), bindWeight=0.8, EmitterPosition=[0, 120, 0],
           SpawnShape=box(45, 50, 45), birthVelocity=R([0, 160, 0], 0.4, 1.0), birthScale0=R([30, 30, 0], 0.5, 1.0), birthColor=[0.4, 1.0, 0.2, 0.8], Color=fade(1, 0.1, 0.5)),
        em('glow', 'Aatrox_Base_Z_Glow_03', life=0.4, EmitterPosition=[0, 140, 0], birthScale0=[60, 60, 0], birthColor=[0.4, 1.0, 0.2, 0.35], Color=fade(1, 0.1, 0.4)),
    ]),
    # ---------------- 패시브 사신 태세: 강화 평타 적중 - 대상에 주황 불꽃 + 흰 가시 번쩍임(공식 영상) ----------------
    system('Aatrox_Base_P_Hit_Tar', [
        em('flash', 'Aatrox_Base_Magma_Flash001', life=0.35, EmitterPosition=[0, 90, 0], birthScale0=[190, 190, 0], scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.2, 1.2, 1]]),
           Color=fade(1, 0.05, 0.4), pass_=6),
        em('spikes', 'Aatrox_Base_AA_Hit_Splash', life=0.25, EmitterPosition=[0, 90, 0], birthScale0=[160, 160, 0], birthColor=[1.0, 0.95, 0.9, 1.0], Color=fade(1, 0.05, 0.5), pass_=7),
        em('symbol', 'Aatrox_Base_Passive_Debuff_Symbol', life=0.6, EmitterPosition=[0, 200, 0], birthScale0=[45, 45, 0], Color=fade(1, 0.1, 0.6), pass_=8),
    ]),
    # ---------------- R 세계의 종결자 ----------------
    # 해방(공식 영상): 아트록스 발밑에 어두운 붉은 연기 원(반지름 약 350)이 퍼지고 가운데 주황 불꽃
    system('Aatrox_Base_R_Cas', [
        em('flash', 'Aatrox_Base_Magma_Flash001', life=0.4, EmitterPosition=[0, 100, 0], birthScale0=[220, 220, 0], scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.3, 1.3, 1]]),
           Color=fade(1, 0.05, 0.4), pass_=6),
        em('ground', 'Aatrox_Base_W_Ground_Burn', prim='ground', life=1.6, birthScale0=[420, 0, 420], blend=1, birthColor=[0.25, 0.05, 0.02, 0.9],
           scale0=A([0.0, 0.2, 1.0], [[0.4, 1, 0.4], [1.0, 1, 1.0], [1.1, 1, 1.1]]), Color=fade(1, 0.05, 0.5), pass_=-4),
        em('rays', 'Aatrox_Base_E_Temp_Trail', prim='mesh:aatrox_r_rays', isLocalOrientation=1, life=0.45, blend=1, EmitterPosition=[0, 6, 0],
           birthColor=[0.05, 0.01, 0.01, 0.9], scale0=A([0.0, 0.25, 1.0], [[0.3, 1, 0.3], [1.0, 1, 1.0], [1.05, 1, 1.05]]), Color=fade(1, 0.03, 0.5), pass_=-3),  # 121차: 사방으로 뻗는 검은 줄(공식 영상)
        em('ring', 'Aatrox_Base_R_Revive_Circle', prim='ground', life=0.5, birthScale0=[400, 0, 400], birthColor=[0.6, 0.12, 0.04, 0.6],
           scale0=A([0.0, 1.0], [[0.3, 1, 0.3], [1.1, 1, 1.1]]), Color=fade(1, 0.05, 0.4), pass_=-3),
        em('embers', 'Aatrox_Base_Z_Flecks_01', single=False, rate=250.0, lifetime=0.15, life=R(0.8, 0.6, 1.0), bindWeight=0, EmitterPosition=[0, 30, 0],
           SpawnShape=box(250, 10, 250), birthVelocity=R([0, 200, 0], 0.3, 1.0), birthScale0=R([25, 25, 0], 0.5, 1.0), birthColor=[1.4, 0.7, 0.2, 1.0], Color=fade(1, 0.05, 0.6)),
    ]),
    # 공포에 걸린 미니언: 머리 위 붉은 번쩍임
    system('Aatrox_Base_R_Fear', [
        em('shock', 'Aatrox_Base_R_Fear_Shock', life=0.5, EmitterPosition=[0, 120, 0], birthScale0=[80, 80, 0], birthColor=[1.0, 0.3, 0.2, 1.0], Color=fade(1, 0.05, 0.6)),
    ]),
    # R 동안: 발밑에 붉은 불씨가 남는다(빠른 이동)
    system('Aatrox_Base_R_SpeedBuff', [
        em('embers', 'Aatrox_Base_Wisp', single=False, rate=25.0, life=R(0.5, 0.6, 1.0), bindWeight=0, EmitterPosition=[0, 40, 0], SpawnShape=box(40, 20, 40),
           birthScale0=R([50, 50, 0], 0.6, 1.0), birthColor=[0.8, 0.1, 0.05, 0.8], Color=fade(1, 0.1, 0.5)),
    ]),
]

EXTRA_ALIASES = {s['particleName'].replace('Aatrox_Base_', 'Aatrox_'): s['particleName'] for s in SYSTEMS}


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    vfx = data['vfx']
    for s in SYSTEMS:
        vfx[ROOT + s['particleName']] = s
    res = next(v for v in vfx.values() if v.get('__type') == 'ResourceResolver')
    for short, name in EXTRA_ALIASES.items():
        res['resourceMap'].setdefault(short, ROOT + name)
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'원작 정의 {sum(1 for v in vfx.values() if v.get("__type") == "VfxSystemDefinitionData" and not v.get("authored"))}개 + 직접 쓴 정의 {len(SYSTEMS)}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
