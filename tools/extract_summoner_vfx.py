#!/usr/bin/env python3
"""159차: 소환사 주문 원작 이펙트 정의를 뽑는다.
원작 주문 정의(Global 주문 bin)는 CommunityDragon에 없지만, 아래 둘은 원작 정의가 공개돼 있다.
  - 회복: 아레나(map30)의 Cherry_GoH_Darius_Heal - 원작 회복(Global_SS_Heal)을 그대로 복사한 시스템
    (이미터 Swirls·LockFlash·SparkleBurst·Sparkles·healwave·BeamofLIFE·fill·FunnelTop, 텍스처 Global_SS_Heal_*).
  - 표식: 칼바람(map12) 기본 맵 스킨이 쓰는 눈덩이 폭발 Shared/Particles/Summoner_Snowball_Explosion.
사용법: python3 tools/extract_summoner_vfx.py map30.bin.json map12.bin.json assets/lolvfx/data/summoner_global.json
텍스처 경로 목록을 표준 출력에 낸다(.tex → 소문자 .png, latest/game/ 아래에서 받아 assets/lolvfx/<경로>에 둔다).
"""
import json, re, sys

PICK = [(0, 'Maps/Shipping/Map30/Particles/Cherry_GoH_Darius_Heal'), (1, 'Shared/Particles/Summoner_Snowball_Explosion')]

def main(p30, p12, out):
    srcs = [json.load(open(p30, encoding='utf8')), json.load(open(p12, encoding='utf8'))]
    vfx = {}
    todo = list(PICK)
    while todo:
        i, k = todo.pop()
        if k in vfx or k not in srcs[i]: continue
        v = srcs[i][k]; vfx[k] = v
        for c in re.findall(r'"effectKey": "([^"]+)"|"childParticleName": "([^"]+)"', json.dumps(v)):
            name = c[0] or c[1]
            if name in srcs[i]: todo.append((i, name))
    heal = vfx.get('Maps/Shipping/Map30/Particles/Cherry_GoH_Darius_Heal')
    if heal:
        heal.pop('soundOnCreateDefault', None)
        for e in heal['complexEmitterDefinitionData']:
            # FunnelTop1은 메시 이름이 비어 있다(원작 회복에서는 같은 소용돌이 메시) - 같은 메시를 쓴다
            if e.get('emitterName') == 'FunnelTop1' and not (e.get('primitive') or {}).get('mMesh'):
                e['primitive'] = {'mMesh': {'mSimpleMeshName': 'ASSETS/Maps/Particles/Cherry/Darius_Skin65_Global_SS_Heal_Swirl.scb', '__type': 'VfxMeshDefinitionData'}, '__type': 'VfxPrimitiveMesh'}
    json.dump({'vfx': vfx}, open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    tex = sorted(set(t.lower() for t in re.findall(r'"(ASSETS/[^"]+?\.(?:tex|dds))"', json.dumps(vfx), re.I)))
    print('\n'.join(tex))

if __name__ == '__main__':
    main(*sys.argv[1:4])
