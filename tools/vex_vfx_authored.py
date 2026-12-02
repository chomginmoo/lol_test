#!/usr/bin/env python3
"""154차: 벡스 이펙트 데이터 만들기 - CommunityDragon에 공개된 원작 정의 51개를 그대로 쓴다(오른 127차와 같은 방식).

원작 정의(VfxSystemDefinitionData)·텍스처(skins/base/particles/*.png)는 공개돼 있고, 메시(.scb)는 공개되지 않았다
(E 그림자 탄 .skn만 OBJ로 공개 - src/vfx/lol_vfx_mesh_data.js). 그래서 메시는 src/vfx/lol_vfx_meshes.js에 근사 모양(vex_*)을 두고,
아래 PATCHES는 공식 스킬 영상(ability_0711_Q1/W1/E1/R1)과 비교해 크기 등을 맞춘 것만 적는다.

사용법: python3 tools/vex_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/vex_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/vex/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/vex/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys


def emitters(vfx, system):
    for k, s in vfx.items():
        if k.endswith('/' + system) or s.get('particleName') == system:
            for e in (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or []):
                yield e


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
    """바닥 판(VfxPrimitiveArbitraryQuad): 이 엔진은 판의 반폭을 배율 그대로 그린다(전체 = 배율 × 2) - 오른 127차와 같은 보정.
    공식 영상(E1의 E 표식 고리 ≈ E 반경, W1의 고리 ≈ W 반경 475)과 비교해도 약 2배 컸다. 벡스 정의만 반으로 줄인다.
    바닥에 까는 판(isGroundLayer)만 - 공중에 세운 판(Q 파동 LeadWave 등)까지 줄이면 Q 파동이 판정 폭(360)보다 훨씬 좁아졌다."""
    for s in vfx.values():
        if s.get('__type') != 'VfxSystemDefinitionData':
            continue
        hit = False
        for e in (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or []):
            if (e.get('primitive') or {}).get('__type') == 'VfxPrimitiveArbitraryQuad' and e.get('isGroundLayer'):
                _scale_value(e.get('birthScale0'), 0.5, 0.5)
                hit = True
        if hit:
            s['authoredPatch'] = 1


PATCHES = [patch_ground_quads]


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    for p in PATCHES:
        p(data['vfx'])
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'원작 정의 {sum(1 for v in data["vfx"].values() if v.get("__type") == "VfxSystemDefinitionData")}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
