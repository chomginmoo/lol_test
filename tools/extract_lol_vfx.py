#!/usr/bin/env python3
"""107차: CommunityDragon의 챔피언 이펙트 정의를 이 프로젝트가 읽는 작은 JSON으로 줄인다.

입력
  skin0.bin.json            : https://raw.communitydragon.org/latest/game/data/characters/<id>/skins/skin0.bin.json
  animations_skin0.bin.json : https://raw.communitydragon.org/latest/game/data/characters/<id>/animations/skin0.bin.json
출력(JSON 하나)
  { "vfx": { 경로: VfxSystemDefinitionData... , 경로: ResourceResolver },
    "animEvents": { 클립 이름: [[이펙트 이름, 시작 프레임(30fps), 뼈 이름], ...] } }

사용법: python3 tools/extract_lol_vfx.py skin0.bin.json animations_skin0.bin.json assets/lolvfx/data/<id>_skin0.json
텍스처는 정의에 적힌 경로(.tex/.dds)를 소문자로 바꾸고 .png로 받아 assets/lolvfx/<경로>에 둔다(같은 사이트, latest/game/ 아래).
"""
import json
import sys


def main(skin_path, anim_path, out_path):
    skin = json.load(open(skin_path, encoding='utf8'))
    vfx = {k: v for k, v in skin.items() if isinstance(v, dict) and v.get('__type') in ('VfxSystemDefinitionData', 'ResourceResolver')}
    anim = json.load(open(anim_path, encoding='utf8'))
    events = {}

    def walk(o, clip):
        if isinstance(o, dict):
            if o.get('__type') == 'ParticleEventData':
                name = o.get('mEffectKey') or o.get('mEffectName')
                pairs = o.get('mParticleEventDataPairList') or [{}]
                bone = pairs[0].get('mBoneName') if pairs else None
                if clip and name:
                    events.setdefault(clip, []).append([name, o.get('mStartFrame') or 0, bone])
                return
            for k, v in o.items():
                # mClipDataMap의 키가 클립 이름이다(해시로만 남은 이름 {xxxxxxxx}는 모델의 클립과 맞출 수 없어 뺀다)
                c = clip
                if isinstance(v, dict) and v.get('__type', '').endswith('ClipData') and not k.startswith('{'):
                    c = k
                walk(v, c)
        elif isinstance(o, list):
            for x in o:
                walk(x, clip)

    walk(anim, None)
    out = {'vfx': vfx, 'animEvents': events}
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f'이펙트 {sum(1 for v in vfx.values() if v.get("__type") == "VfxSystemDefinitionData")}개, '
          f'애니메이션 이벤트 {sum(len(v) for v in events.values())}개(클립 {len(events)}개) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
