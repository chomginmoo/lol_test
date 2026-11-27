#!/usr/bin/env python3
"""111차: 쉔 이펙트 데이터 만들기 - 원작 정의 10개 + 원작 텍스처로 직접 쓴 정의.

원작 정의가 공개된 것: 영혼의 검(Shen_Base_P_sword·_enemy·_hilt·_hilt_enemy·_Sword_flash), Q 강화 검
(Shen_Base_Q_ready_Strong·_Weak와 _outro), Shen_Base_Idle_sword - CommunityDragon skins/skin0.bin.json에 있다.
그 밖의 스킬 이펙트(Q 날아오는 검·W 영역·E 돌진·R·패시브 보호막)는 원작에서 여러 스킨이 같이 쓰는 파일
(DATA/Characters/Shen/Shen_Multi_Skins_*.bin)에 있는데, 이 파일은 CommunityDragon에 올라와 있지 않다.
그래서 이름(ResourceResolver에 원작 이름은 남아 있다)과 원작 텍스처(skins/base/particles/*.png, 공개)를 그대로 쓰고,
모양·크기·시간·색은 공식 스킬 영상(ability_0098_P1/Q1/W1/E1/R1)을 보며 이 도구에서 정했다. 정의 형식은 원작과 같다
(VfxSystemDefinitionData) - 같은 엔진(src/vfx)이 그대로 재생한다. 직접 쓴 정의에는 "authored": 1을 붙여 둔다.

사용법: python3 tools/shen_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/shen_skin0.json
"""
import json
import subprocess
import sys
import os

P = 'ASSETS/Characters/Shen/Skins/Base/Particles/'
ROOT = 'Characters/Shen/Skins/Skin0/Particles/'


def T(name):
    return P + name + '.tex'


def C(v):
    return {'constantValue': v}


def A(times, values):
    """시간에 따라 바뀌는 값(입자 나이 0→1)"""
    return {'dynamics': {'times': times, 'values': values}}


def R(v, lo, hi):
    """birth 값에 무작위 배율(lo~hi) - 원작 probabilityTables 형식(성분마다)"""
    n = len(v) if isinstance(v, list) else 1
    tables = [{'keyTimes': [0.0, 1.0], 'keyValues': [lo, hi]} for _ in range(n)]
    return {'constantValue': v, 'dynamics': {'probabilityTables': tables, 'times': [0.0], 'values': [v]}}


def fade(a=1.0, t_in=0.1, t_out=0.6):
    """알파: 0 → a(t_in) → a(t_out) → 0"""
    return A([0.0, t_in, t_out, 1.0], [[1, 1, 1, 0], [1, 1, 1, a], [1, 1, 1, a], [1, 1, 1, 0]])


def em(name, tex, **k):
    e = {'emitterName': name, 'texture': T(tex) if tex else None, 'rate': C(k.pop('rate', 1.0)),
         'particleLifetime': k.pop('life') if isinstance(k.get('life'), dict) else C(k.pop('life', 1.0)), 'blendMode': k.pop('blend', 4),
         'importance': 3}
    single = k.pop('single', True)
    if single:
        e['isSingleParticle'] = 1
    prim = k.pop('prim', None)
    if prim == 'quad':
        e['primitive'] = {'__type': 'VfxPrimitiveArbitraryQuad'}
    elif prim == 'ground':
        e['primitive'] = {'__type': 'VfxPrimitivePlanarProjection'}
        e['isGroundLayer'] = 1
    elif prim == 'beam':
        e['primitive'] = {'__type': 'VfxPrimitiveBeam', 'mBeam': {'mMode': k.pop('beamMode', 0), 'mLocalSpaceSourceOffset': k.pop('beamSrc', [0, 0, 0]),
                                                           'mLocalSpaceTargetOffset': k.pop('beamDst', [0, 0, 0])}}
    elif prim == 'trail':
        e['primitive'] = {'__type': 'VfxPrimitiveCameraTrail', 'mTrail': {'mCutoff': k.pop('cutoff', 0.0), 'mBirthTilingSize': C(k.pop('tiling', [0.0, 0.0, 0.0]))}}
    elif prim and prim.startswith('mesh:'):
        e['primitive'] = {'__type': 'VfxPrimitiveMesh', 'mMesh': {'mSimpleMeshName': P + prim[5:] + '.scb'}}
    # 붙은 대상을 따라가게(원작 기본 bindWeight 0은 태어난 자리에 남는다) - 연기·꼬리처럼 남겨야 하는 것만 bindWeight=0을 준다
    if 'bindWeight' not in k:
        k['bindWeight'] = 1.0
    # 끝없는 입자(-1)는 멈추면 바로 사라지게(링거 기본값이 길어 9초 남았다)
    if e['particleLifetime'].get('constantValue') == -1.0 and 'particleLinger' not in k:
        k['particleLinger'] = 0.0
    if 'pass_' in k:
        k['pass'] = k.pop('pass_')
    for key, v in list(k.items()):
        if key in ('birthScale0', 'scale0', 'birthColor', 'Color', 'birthVelocity', 'birthRotation0', 'birthRotationalVelocity0', 'EmitterPosition', 'bindWeight', 'birthUvScrollRate', 'worldAcceleration', 'birthDrag') and not isinstance(v, dict):
            v = C(v)
        e[key] = v
    return {k2: v2 for k2, v2 in e.items() if v2 is not None}


def offset(v):
    return {'emitOffset': v, '__type': '{ee39916f}'}


def sphere_offset(r):
    """반지름 r 구면 위 무작위(원작 SpawnShape 구 형식)"""
    return {'radius': r, '__type': 'VfxShapeSphere'}


def system(name, emitters, **k):
    d = {'__type': 'VfxSystemDefinitionData', 'particleName': name, 'particlePath': ROOT + name, 'authored': 1,
         'complexEmitterDefinitionData': emitters}
    d.update(k)
    return d


PINK = [0.95, 0.45, 1.0, 1.0]
VIOLET = [0.62, 0.45, 1.0, 1.0]
BLUE = [0.55, 0.75, 1.0, 1.0]

SYSTEMS = [
    # ---------------- 영혼의 검 바닥 고리(원작 Shen_P_sword_ground·_enemy - 텍스처 shen_base_p_sword_ground_ring·enemyring) ----------------
    system('Shen_Base_P_sword_ground', [
        em('ring', 'Shen_Base_P_sword_ground_ring', prim='ground', life=-1.0, birthScale0=[55, 0, 55], birthColor=[0.6, 0.7, 1.0, 0.6], pass_=-5),
        em('ring_pulse', 'Shen_Base_P_sword_ring', prim='ground', single=False, rate=0.8, life=1.25, birthScale0=[30, 0, 30],
           scale0=A([0.0, 1.0], [[1, 1, 1], [2.1, 1, 2.1]]), birthColor=[0.55, 0.6, 1.0, 0.6], Color=fade(1, 0.2, 0.5), pass_=-4),
    ]),
    system('Shen_Base_P_sword_ground_enemy', [
        em('ring', 'Shen_Base_P_sword_enemyring', prim='ground', life=-1.0, birthScale0=[55, 0, 55], birthColor=[1, 1, 1, 0.7], pass_=-5),
    ]),
    # ---------------- 패시브 기 보호막(원작 이름 Shen_P_Shield·Shen_P_Shield_deactivate) ----------------
    system('Shen_Base_P_Shield', [
        em('shield', 'Shen_Base_P_shield', life=-1.0, EmitterPosition=[0, 95, 0], birthScale0=[115, 115, 0], birthColor=[1.0, 0.55, 1.0, 0.9],
           birthRotationalVelocity0=[25, 0, 0], pass_=5),
        em('activate', 'Shen_Base_P_shield_activate', life=0.35, EmitterPosition=[0, 95, 0], birthScale0=[90, 90, 0],
           scale0=A([0.0, 1.0], [[0.8, 0.8, 1], [1.5, 1.5, 1]]), Color=A([0.0, 0.3, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0.8], [1, 1, 1, 0]]), pass_=6),
        em('ground', 'Shen_Ring_Purp_02', prim='ground', life=-1.0, birthScale0=[95, 0, 95], birthColor=[1.0, 0.6, 1.0, 0.55], pass_=-3),
    ]),
    system('Shen_Base_P_Shield_deactivate', [
        em('pop', 'Shen_Base_P_shield', life=0.3, EmitterPosition=[0, 95, 0], birthScale0=[115, 115, 0], scale0=A([0.0, 1.0], [[1, 1, 1], [1.35, 1.35, 1]]),
           birthColor=[1.0, 0.55, 1.0, 0.9], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
    ]),
    # ---------------- Q 황혼의 습격 ----------------
    # 시전: 검에서 쉔으로 잠깐 이어지는 빛줄기(Shen_Q_recall_beam)
    system('Shen_Base_Q_recall_beam', [
        em('beam', 'Shen_Base_Q_laser', prim='beam', life=0.35, birthScale0=[70, 0, 0], birthColor=[0.75, 0.55, 1.0, 1.0],
           Color=A([0.0, 0.2, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0]]), beamSrc=[0, 130, 0], beamDst=[0, 110, 0]),
        em('beam_core', 'Shen_Base_Q_recall_beam', prim='beam', life=0.3, birthScale0=[30, 0, 0], birthColor=[1, 1, 1, 0.9],
           Color=A([0.0, 0.2, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0]]), beamSrc=[0, 130, 0], beamDst=[0, 110, 0]),
        em('flash', 'Shen_Base_P_flash', life=0.3, EmitterPosition=[0, 130, 0], birthScale0=[150, 150, 0],
           Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]]), scale0=A([0.0, 1.0], [[0.5, 0.5, 1], [1.2, 1.2, 1]])),
    ]),
    # 날아오는 검 뒤의 꼬리(Shen_Q_mis_trail / 적을 맞히면 _Strong) - 검에 붙어 따라간다
    system('Shen_Base_Q_mis_trail', [
        em('trail', 'Shen_Base_Q_mis_trail', prim='trail', single=False, rate=90, life=0.3, birthScale0=[38, 38, 38], tiling=[450, 0, 0], cutoff=700,
           EmitterPosition=[0, 110, 0], bindWeight=0, birthColor=[0.85, 0.8, 1.0, 1.0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('swirl', 'Shen_Base_Q_mis_swirls', single=False, rate=30, life=0.35, EmitterPosition=[0, 110, 0], bindWeight=0, birthScale0=R([55, 55, 0], 0.7, 1.0),
           birthRotation0=R([360, 0, 0], 0.0, 1.0), birthRotationalVelocity0=[400, 0, 0], birthColor=[0.7, 0.55, 1.0, 0.8], Color=fade(1, 0.15, 0.4)),
        em('head', 'common_ball32_02', life=-1.0, EmitterPosition=[0, 110, 0], birthScale0=[60, 60, 0], birthColor=[0.6, 0.6, 1.0, 0.7]),
    ]),
    system('Shen_Base_Q_mis_trail_Strong', [
        em('trail', 'Shen_Base_Q_mis_trail_empowered', prim='trail', single=False, rate=90, life=0.35, birthScale0=[48, 48, 48], tiling=[450, 0, 0], cutoff=800,
           EmitterPosition=[0, 110, 0], bindWeight=0, birthColor=[1.0, 0.8, 1.0, 1.0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('flames', 'Shen_Base_Q_mis_flames', single=False, rate=40, life=0.3, EmitterPosition=[0, 110, 0], bindWeight=0, birthScale0=R([45, 45, 0], 0.6, 1.0),
           texDiv=[2, 2], numFrames=4, isRandomStartFrame=1, birthRotation0=R([360, 0, 0], 0.0, 1.0), birthColor=[1.0, 0.5, 1.0, 0.9], Color=fade(1, 0.1, 0.4)),
        em('head', 'common_ball32_02', life=-1.0, EmitterPosition=[0, 110, 0], birthScale0=[75, 75, 0], birthColor=[0.9, 0.5, 1.0, 0.8]),
    ]),
    # 검이 지나가며 맞힌 적(Shen_Q_hit_tar) + 둔화 표시(Shen_Q_Slow_hit)
    system('Shen_Base_Q_hit_tar', [
        em('slash', 'Shen_Base_Q_hit_tar', life=0.3, EmitterPosition=[0, 100, 0], birthScale0=[40, 150, 0], birthRotation0=R([360, 0, 0], 0.0, 1.0),
           scale0=A([0.0, 1.0], [[0.6, 1, 1], [1.2, 1.2, 1]]), Color=A([0.0, 0.3, 1.0], [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0]])),
        em('swirl', 'Shen_Base_Q_hit_swirls', life=0.45, EmitterPosition=[0, 100, 0], birthScale0=[110, 110, 0], birthRotationalVelocity0=[-300, 0, 0],
           birthColor=[0.8, 0.6, 1.0, 1.0], Color=fade(1, 0.1, 0.4), scale0=A([0.0, 1.0], [[0.7, 0.7, 1], [1.2, 1.2, 1]])),
        em('spark', 'Shen_Base_Q_sparks_instant', single=False, rate=40, life=R(0.3, 0.6, 1.0), EmitterPosition=[0, 100, 0], lifetime=0.1,
           birthVelocity=R([0, 350, 0], -1.0, 1.0), SpawnShape=sphere_offset(20), birthScale0=R([12, 45, 0], 0.6, 1.0), isDirectionOriented=1,
           birthColor=[0.85, 0.6, 1.0, 1.0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
    ]),
    system('Shen_Base_Q_Slow_hit', [
        em('ring', 'Shen_Base_Q_slowring_slowed', prim='mesh:shen_q_slow_band', life=2.0, EmitterPosition=[0, 10, 0], birthScale0=[1, 1, 1],
           birthUvScrollRate=[0.6, 0], Color=fade(0.8, 0.1, 0.75), birthColor=[0.8, 0.6, 1.0, 1.0]),
    ]),
    # Q 강화 평타 적중(Shen_Q_hit_tar_empowered) - 강화 평타 세 번 각각
    system('Shen_Base_Q_hit_tar_empowered', [
        em('slash', 'Shen_Base_Q_slash_fade2', life=0.3, EmitterPosition=[0, 100, 0], birthScale0=[110, 110, 0], birthRotation0=R([360, 0, 0], 0.0, 1.0),
           birthColor=[0.95, 0.75, 1.0, 1.0], scale0=A([0.0, 1.0], [[0.7, 0.7, 1], [1.25, 1.25, 1]]), Color=A([0.0, 0.25, 1.0], [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0]])),
        em('cut', 'Shen_Base_Q_hit_tar2', life=0.25, EmitterPosition=[0, 100, 0], birthScale0=[35, 160, 0], birthRotation0=R([360, 0, 0], 0.0, 1.0),
           Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('flash', 'Shen_Base_Q_bard_base_p_speed_flash', life=0.2, EmitterPosition=[0, 100, 0], birthScale0=[90, 90, 0], birthColor=[0.8, 0.7, 1.0, 1.0],
           Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('spark', 'Shen_Base_Q_spark', single=False, rate=30, lifetime=0.1, life=R(0.35, 0.6, 1.0), EmitterPosition=[0, 100, 0], birthVelocity=R([0, 300, 0], -1.0, 1.0),
           SpawnShape=sphere_offset(25), birthScale0=R([20, 40, 0], 0.6, 1.0), isDirectionOriented=1, birthColor=[1.0, 0.6, 1.0, 1.0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
    ]),
    system('Shen_Base_Q_hit_tar_weak', [
        em('cut', 'Shen_Base_Q_hit_tar2', life=0.22, EmitterPosition=[0, 100, 0], birthScale0=[30, 140, 0], birthRotation0=R([360, 0, 0], 0.0, 1.0),
           birthColor=[0.7, 0.7, 1.0, 1.0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('flash', 'Shen_Base_Q_bard_base_p_speed_flash', life=0.18, EmitterPosition=[0, 100, 0], birthScale0=[70, 70, 0], birthColor=[0.6, 0.6, 1.0, 1.0],
           Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
    ]),
    # ---------------- W 영혼의 피난처 ----------------
    # 준비(2초 - 아직 막지 않음): 검 둘레 바닥 고리가 희미하게 돈다(Shen_W_BufPreCast)
    system('Shen_Base_W_BufPreCast', [
        em('ring', 'Shen_Base_W_buf_precast_ring_blend', prim='ground', life=-1.0, birthScale0=[350, 0, 350], birthColor=[0.55, 0.65, 1.0, 0.7],
           Color=A([0.0, 0.15, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 1]]), pass_=-4),
        em('zone', 'Shen_Base_W_zone', prim='ground', life=-1.0, birthScale0=[330, 0, 330], birthColor=[0.5, 0.6, 1.0, 0.35], pass_=-5),
        em('core', 'Shen_Base_W_buf_precast_flash', life=-1.0, EmitterPosition=[0, 150, 0], birthScale0=[70, 70, 0], birthRotationalVelocity0=[90, 0, 0], birthColor=[0.7, 0.75, 1.0, 0.7]),
    ]),
    # 켜짐(1.75초 - 막는 중): 검을 중심으로 반지름 350의 반투명 파란 돔(Shen_W_Buf)
    system('Shen_Base_W_Buf', [
        em('dome', 'Shen_Base_W_ring', prim='mesh:shen_w_dome', life=-1.0, birthScale0=[1, 1, 1], birthUvScrollRate=[0.05, 0.12], birthColor=[0.75, 0.8, 1.0, 1.0],
           disableBackfaceCull=True, pass_=4),
        em('dome_glint', 'common_ball32_02', prim='mesh:shen_w_dome', life=-1.0, birthScale0=[1, 1, 1], birthColor=[0.55, 0.6, 1.0, 0.55], disableBackfaceCull=True, pass_=4),
        em('dome_rim', 'Shen_Base_W_glow_bright', prim='mesh:shen_w_dome_rim', life=-1.0, birthScale0=[1, 1, 1], birthColor=[0.85, 0.85, 1.0, 1.0], disableBackfaceCull=True, pass_=5),
        em('ground', 'Shen_Base_W_buf_ring', prim='ground', life=-1.0, birthScale0=[350, 0, 350], birthColor=[0.75, 0.8, 1.0, 1.0], pass_=-4),
        em('swipe', 'Shen_Base_W_swipe', life=0.5, EmitterPosition=[0, 120, 0], birthScale0=[300, 300, 0], birthColor=[1.0, 0.6, 1.0, 0.8],
           Color=A([0.0, 0.3, 1.0], [[1, 1, 1, 0], [1, 1, 1, 1], [1, 1, 1, 0]])),
        em('sparks', 'Shen_Base_W_spark', single=False, rate=14, life=R(1.0, 0.6, 1.0), SpawnShape=sphere_offset(300), birthVelocity=[0, 40, 0],
           birthScale0=R([18, 18, 0], 0.5, 1.0), birthColor=[0.7, 0.8, 1.0, 1.0], Color=fade(1, 0.2, 0.6)),
    ]),
    # 켜지는 순간(Shen_W_Nova) / 꺼지는 순간(Shen_W_Deactivate)
    system('Shen_Base_W_Nova', [
        em('flash', 'Shen_Base_W_diana_base_z_flash', life=0.35, EmitterPosition=[0, 150, 0], birthScale0=[260, 260, 0], birthColor=[1.0, 0.95, 0.85, 1.0],
           scale0=A([0.0, 1.0], [[0.4, 0.4, 1], [1.0, 1.0, 1]]), Color=A([0.0, 0.3, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0.8], [1, 1, 1, 0]])),
        em('wave', 'Shen_Base_W_glow_bright', prim='ground', life=0.4, birthScale0=[350, 0, 350], scale0=A([0.0, 1.0], [[0.2, 1, 0.2], [1.0, 1, 1.0]]),
           birthColor=[0.6, 0.75, 1.0, 1.0], Color=A([0.0, 0.7, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0.8], [1, 1, 1, 0]]), pass_=-2),
    ]),
    system('Shen_Base_W_Deactivate', [
        em('dome', 'Shen_Base_W_ring', prim='mesh:shen_w_dome', life=0.35, birthScale0=[1, 1, 1], birthColor=[0.45, 0.6, 1.0, 0.75], disableBackfaceCull=True,
           scale0=A([0.0, 1.0], [[1, 1, 1], [1.08, 0.9, 1.08]]), Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('ground', 'Shen_Base_W_buf_ring', prim='ground', life=0.35, birthScale0=[350, 0, 350], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]]), pass_=-4),
    ]),
    # 막은 기본 공격(Shen_W_OrbPop) - 맞을 뻔한 아군에게
    system('Shen_Base_W_OrbPop', [
        em('pop', 'Shen_Base_W_spark', life=0.3, EmitterPosition=[0, 110, 0], birthScale0=[90, 90, 0], scale0=A([0.0, 1.0], [[0.5, 0.5, 1], [1.3, 1.3, 1]]),
           Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('sparks', 'Shen_Base_W_sparks', single=False, rate=30, lifetime=0.08, life=R(0.35, 0.6, 1.0), EmitterPosition=[0, 110, 0], SpawnShape=sphere_offset(20),
           birthVelocity=R([0, 250, 0], -1.0, 1.0), birthScale0=R([16, 16, 0], 0.5, 1.0), birthColor=[0.6, 0.8, 1.0, 1.0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
    ]),
    # ---------------- E 그림자 돌진 ----------------
    # 돌진하는 동안 쉔에게 붙음(Shen_E_mis): 보라·주황 고리와 붉은 그림자 연기
    system('Shen_Base_E_mis', [
        em('ring_orange', 'Shen_Base_BA_blast_nova_bunny_04', life=-1.0, EmitterPosition=[0, 100, 0], birthScale0=[85, 85, 0], birthRotationalVelocity0=[-200, 0, 0],
           birthColor=[1.0, 0.8, 0.55, 1.0]),
        em('ring', 'Shen_Base_E_blast_ring_09', life=-1.0, EmitterPosition=[0, 100, 0], birthScale0=[70, 70, 0], birthRotationalVelocity0=[260, 0, 0],
           birthColor=[1.0, 0.6, 1.0, 0.6]),
        em('ground', 'Shen_Ring_Purp_02', prim='ground', life=-1.0, birthScale0=[105, 0, 105], birthColor=[0.85, 0.5, 1.0, 0.9], pass_=-3),
        em('smoke', 'Shen_Base_E_sand_04', single=False, rate=60, life=R(0.5, 0.7, 1.0), EmitterPosition=[0, 80, 0], bindWeight=0, SpawnShape=sphere_offset(30),
           birthScale0=R([80, 80, 0], 0.7, 1.0), birthRotation0=R([360, 0, 0], 0.0, 1.0), birthColor=[0.85, 0.2, 0.3, 0.6],
           scale0=A([0.0, 1.0], [[0.8, 0.8, 1], [1.4, 1.4, 1]]), Color=fade(1, 0.1, 0.4), blend=1),
        em('trail', 'Shen_Base_BA_swipe_mult2', prim='trail', single=False, rate=90, life=0.3, birthScale0=[70, 70, 70], tiling=[400, 0, 0], cutoff=600,
           EmitterPosition=[0, 90, 0], bindWeight=0, birthColor=[1.0, 0.35, 0.55, 0.9], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('flare', 'Shen_Base_E_flare-rainbow_white_03', life=-1.0, EmitterPosition=[0, 100, 0], birthScale0=[110, 110, 0], birthColor=[1.0, 0.6, 0.9, 0.7]),
    ]),
    # 도발당한 적(Shen_E_hit)
    system('Shen_Base_E_hit', [
        em('ring', 'Shen_Base_BA_blast_nova_bunny_04', life=0.45, EmitterPosition=[0, 100, 0], birthScale0=[60, 60, 0], scale0=A([0.0, 1.0], [[0.6, 0.6, 1], [1.6, 1.6, 1]]),
           Color=A([0.0, 0.5, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0.8], [1, 1, 1, 0]])),
        em('ring2', 'Shen_Base_E_blast_ring_09', life=0.4, EmitterPosition=[0, 100, 0], birthScale0=[80, 80, 0], scale0=A([0.0, 1.0], [[0.5, 0.5, 1], [1.4, 1.4, 1]]),
           Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('flash', 'Shen_Base_E_flare-rainbow_white_03', life=0.25, EmitterPosition=[0, 100, 0], birthScale0=[170, 170, 0], birthColor=[1.0, 0.75, 0.6, 1.0],
           Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('hit', 'Shen_hiteffect', life=0.2, EmitterPosition=[0, 100, 0], birthScale0=[90, 90, 0], birthColor=[1.0, 0.55, 0.45, 1.0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
    ]),
    # ---------------- R 단결된 의지 ----------------
    # 보호받는 아군: 분홍 보호막 구(Shen_R_tar_Shield) - 시전 순간 반짝임(Shen_R_tar_ShieldPowerUp)
    system('Shen_Base_R_tar_Shield', [
        em('bubble', 'Shen_Base_R_ghost_overlay_08', prim='mesh:shen_r_bubble', life=-1.0, EmitterPosition=[0, 0, 0], birthScale0=[1, 1, 1], birthUvScrollRate=[0.1, -0.15],
           birthColor=[1.0, 0.45, 1.0, 0.65], disableBackfaceCull=True, pass_=4),
        em('glow', 'common_ball32_02', life=-1.0, EmitterPosition=[0, 100, 0], birthScale0=[150, 150, 0], birthColor=[1.0, 0.4, 1.0, 0.35]),
        em('ring', 'Shen_Ring_Purp_02', prim='ground', life=-1.0, birthScale0=[110, 0, 110], birthColor=[1.0, 0.55, 1.0, 0.8], pass_=-3),
    ]),
    system('Shen_Base_R_tar_ShieldPowerUp', [
        em('sparkle', '_template_sparkle', single=False, rate=80, lifetime=0.15, life=R(0.7, 0.6, 1.0), EmitterPosition=[0, 100, 0], SpawnShape=sphere_offset(110),
           birthVelocity=R([0, 120, 0], 0.3, 1.0), birthScale0=R([40, 40, 0], 0.5, 1.0), birthColor=[1.0, 0.5, 1.0, 1.0], Color=fade(1, 0.1, 0.5)),
        em('flash', 'Shen_Base_R_flare-rainbow_purp_02', life=0.4, EmitterPosition=[0, 100, 0], birthScale0=[240, 240, 0], Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
    ]),
    # 정신 집중 중 쉔 발밑(Shen_R_tar_IncomingGround - 공식 영상에서 집중하는 쉔 발밑에 겹고리가 안으로 모인다)
    system('Shen_Base_R_tar_IncomingGround', [
        em('rings', 'Shen_Ring_Purp_02', prim='ground', single=False, rate=2.5, life=1.2, birthScale0=[150, 0, 150], scale0=A([0.0, 1.0], [[1.0, 1, 1.0], [0.25, 1, 0.25]]),
           birthColor=[1.0, 0.55, 1.0, 1.0], Color=fade(1, 0.2, 0.7), pass_=-3),
        em('base', 'Shen_Ring_Purp_02', prim='ground', life=-1.0, birthScale0=[90, 0, 90], birthColor=[1.0, 0.6, 1.0, 0.9], pass_=-4),
    ], buildUpTime=0),
    # 정신 집중하는 쉔(Shen_R_Buf_Teleport): 분홍 빛기둥 + 올라가는 반짝임
    system('Shen_Base_R_Buf_Teleport', [
        em('column', 'Shen_Base_R_laser', life=-1.0, EmitterPosition=[0, 300, 0], birthScale0=[90, 340, 0], birthColor=[1.0, 0.5, 1.0, 0.9]),
        em('spiral', 'Shen_Base_R_spiral-teleport', life=-1.0, EmitterPosition=[0, 140, 0], birthScale0=[110, 160, 0], birthColor=[1.0, 0.6, 1.0, 0.8]),
        em('sparkle', '_template_sparkle', single=False, rate=25, life=R(0.9, 0.6, 1.0), SpawnShape=sphere_offset(70), birthVelocity=R([0, 260, 0], 0.5, 1.0),
           birthScale0=R([30, 30, 0], 0.5, 1.0), birthColor=[1.0, 0.55, 1.0, 1.0], Color=fade(1, 0.1, 0.6)),
        em('glow', 'common_ball32_02', life=-1.0, EmitterPosition=[0, 100, 0], birthScale0=[160, 160, 0], birthColor=[1.0, 0.4, 1.0, 0.45]),
    ]),
    # 도착(Shen_R_teleport_arrival)
    system('Shen_Base_R_teleport_arrival', [
        em('flash', 'Shen_Base_R_z_flare-sun_17', life=0.45, EmitterPosition=[0, 110, 0], birthScale0=[300, 300, 0], scale0=A([0.0, 1.0], [[0.5, 0.5, 1], [1.1, 1.1, 1]]),
           Color=A([0.0, 0.3, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0.8], [1, 1, 1, 0]])),
        em('wave', 'Shen_Ring_Purp_02', prim='ground', life=0.5, birthScale0=[220, 0, 220], scale0=A([0.0, 1.0], [[0.3, 1, 0.3], [1.0, 1, 1.0]]),
           Color=A([0.0, 0.6, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0.7], [1, 1, 1, 0]]), pass_=-2),
        em('beam', 'Shen_Base_R_laser', life=0.4, EmitterPosition=[0, 300, 0], birthScale0=[110, 340, 0], birthColor=[1.0, 0.6, 1.0, 1.0],
           scale0=A([0.0, 1.0], [[1, 1, 1], [0.2, 1, 1]]), Color=A([0.0, 1.0], [[1, 1, 1, 1], [1, 1, 1, 0]])),
        em('sparkle', '_template_sparkle', single=False, rate=120, lifetime=0.12, life=R(0.6, 0.6, 1.0), EmitterPosition=[0, 100, 0], SpawnShape=sphere_offset(60),
           birthVelocity=R([0, 300, 0], -1.0, 1.0), birthScale0=R([35, 35, 0], 0.5, 1.0), birthColor=[1.0, 0.55, 1.0, 1.0], Color=fade(1, 0.1, 0.5)),
    ]),
]

# 원작 짧은 이름(ResourceResolver에 있는 이름) → 여기서 쓴 정의. 원작 ResourceResolver가 가리키는 경로와 같게 둔다.
EXTRA_ALIASES = {
    'Shen_P_sword_ground': 'Shen_Base_P_sword_ground', 'Shen_P_sword_ground_enemy': 'Shen_Base_P_sword_ground_enemy',
    'Shen_P_Shield': 'Shen_Base_P_Shield', 'Shen_P_Shield_deactivate': 'Shen_Base_P_Shield_deactivate',
    'Shen_Q_recall_beam': 'Shen_Base_Q_recall_beam', 'Shen_Q_mis_trail': 'Shen_Base_Q_mis_trail', 'Shen_Q_mis_trail_Strong': 'Shen_Base_Q_mis_trail_Strong',
    'Shen_Q_hit_tar': 'Shen_Base_Q_hit_tar', 'Shen_Q_Slow_hit': 'Shen_Base_Q_Slow_hit', 'Shen_Q_hit_tar_empowered': 'Shen_Base_Q_hit_tar_empowered',
    'Shen_W_BufPreCast': 'Shen_Base_W_BufPreCast', 'Shen_W_Buf': 'Shen_Base_W_Buf', 'Shen_W_Nova': 'Shen_Base_W_Nova',
    'Shen_W_Deactivate': 'Shen_Base_W_Deactivate', 'Shen_W_OrbPop': 'Shen_Base_W_OrbPop',
    'Shen_E_mis': 'Shen_Base_E_mis', 'Shen_E_hit': 'Shen_Base_E_hit',
    'Shen_R_tar_Shield': 'Shen_Base_R_tar_Shield', 'Shen_R_tar_ShieldPowerUp': 'Shen_Base_R_tar_ShieldPowerUp',
    'Shen_R_tar_IncomingGround': 'Shen_Base_R_tar_IncomingGround', 'Shen_R_Buf_Teleport': 'Shen_Base_R_Buf_Teleport',
    'Shen_R_teleport_arrival': 'Shen_Base_R_teleport_arrival',
}


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    vfx = data['vfx']
    # 원작 텍스처 경로가 실제로 받은 파일과 맞는지(대소문자만 다르게 적힌 원작 이름은 엔진이 소문자로 바꿔 찾는다)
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
