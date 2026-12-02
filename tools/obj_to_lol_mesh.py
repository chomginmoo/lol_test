#!/usr/bin/env python3
"""113차: 원작 이펙트 메시(CommunityDragon이 .skn을 OBJ로 풀어 둔 것)를 엔진이 읽는 짧은 JS 데이터로 바꾼다.

CommunityDragon은 스킨 메시(.skn)를 <이름>/lambert1.obj로도 올려 둔다(묶인 자세 그대로 - 뼈 애니메이션은 없다).
사용법: python3 tools/obj_to_lol_mesh.py <출력 .js> <이름>=<obj 경로> [...]
출력: const LOL_VFX_MESH_DATA = { 이름: [위치(x,y,z 0.1 단위 정수)..., uv(0.001 단위 정수)..., 삼각형 꼭짓점 번호...] }
"""
import sys


def load(path):
    v, vt, faces = [], [], []
    for line in open(path, encoding='utf8'):
        s = line.split()
        if not s:
            continue
        if s[0] == 'v':
            v.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt':
            vt.append([float(x) for x in s[1:3]])
        elif s[0] == 'f':
            faces.append([tuple(int(i) if i else 0 for i in (c.split('/') + ['', ''])[:2]) for c in s[1:4]])
    # 꼭짓점·uv 짝마다 새 번호
    key, pos, uv, idx = {}, [], [], []
    for f in faces:
        for vi, ti in f:
            k = (vi, ti)
            if k not in key:
                key[k] = len(pos)
                pos.append(v[vi - 1])
                uv.append(vt[ti - 1] if ti else [0, 0])
            idx.append(key[k])
    return pos, uv, idx


def main(out, specs):
    lines = ['// 113차: tools/obj_to_lol_mesh.py가 만든 파일 - 원작 이펙트 메시(CommunityDragon OBJ, 묶인 자세). 손으로 고치지 않는다.',
             '// 형식: [꼭짓점 수, 위치 x,y,z(×10 정수)..., uv u,v(×1000 정수, OBJ의 v를 그대로)..., 삼각형 꼭짓점 번호...]',
             'const LOL_VFX_MESH_DATA = {']
    for spec in specs:
        name, path = spec.split('=', 1)
        pos, uv, idx = load(path)
        arr = [len(pos)] + [round(c * 10) for p in pos for c in p] + [round(c * 1000) for t in uv for c in t] + idx
        lines.append(f'  {name}: [{",".join(map(str, arr))}],')
        print(name, len(pos), 'verts', len(idx) // 3, 'tris')
    lines.append('};')
    open(out, 'w', encoding='utf8').write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
