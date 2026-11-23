# 16 KB page-size check for ELF shared objects (developer.android.com/guide/practices/page-sizes):
#  - every PT_LOAD p_align >= 0x4000;
#  - GNU_RELRO: Google's three literal conditions (absent / end 16 KB aligned / fills its LOAD), and the hazard itself:
#    on a 16 KB device the linker makes [page_start(relro), page_end(relro_end)) read-only, so any writable LOAD bytes
#    in that range that are not RELRO would fault when written.
# usage: python -I elf16k.py <dir with .so files>
import os, struct, sys


def check(path):
    data = open(path, 'rb').read()
    if data[:4] != b'\x7fELF':
        return {'error': 'not ELF'}
    is64 = data[4] == 2
    end = '<' if data[5] == 1 else '>'
    if is64:
        e_phoff, = struct.unpack_from(end + 'Q', data, 0x20)
        e_phentsize, e_phnum = struct.unpack_from(end + 'HH', data, 0x36)
    else:
        e_phoff, = struct.unpack_from(end + 'I', data, 0x1C)
        e_phentsize, e_phnum = struct.unpack_from(end + 'HH', data, 0x2A)
    loads, relro = [], None
    for i in range(e_phnum):
        off = e_phoff + i * e_phentsize
        if is64:
            p_type, p_flags, _o, p_vaddr, _p, _fs, p_memsz, p_align = struct.unpack_from(end + 'IIQQQQQQ', data, off)
        else:
            p_type, _o, p_vaddr, _p, _fs, p_memsz, p_flags, p_align = struct.unpack_from(end + 'IIIIIIII', data, off)
        if p_type == 1:
            loads.append((p_vaddr, p_memsz, p_align, p_flags))
        elif p_type == 0x6474E552:
            relro = (p_vaddr, p_memsz)
    result = {'class': 64 if is64 else 32, 'loadAligns': [hex(a) for _, _, a, _ in loads],
              'loadOk': all(a >= 0x4000 for _, _, a, _ in loads)}
    if not relro:
        result.update(relroLiteral='condition 1 (no GNU_RELRO)', relroHazardFree=True, relro='no GNU_RELRO')
        return result
    rstart, rend = relro[0], relro[0] + relro[1]
    containing = [l for l in loads if l[0] <= rstart < l[0] + l[1]]
    if rend % 0x4000 == 0:
        literal = 'condition 2 (end 16 KB aligned)'
    elif containing and containing[0][0] + containing[0][1] == rend:
        literal = 'condition 3 (fills its LOAD)'
    else:
        literal = 'none of the 3 literal conditions'
    lo, hi = rstart & ~0x3FFF, (rend + 0x3FFF) & ~0x3FFF
    exposed = []
    for va, ms, _al, fl in loads:
        if not fl & 2:
            continue
        a, b = max(va, lo), min(va + ms, hi)
        if a < b and not (rstart <= a and b <= rend):
            exposed.append((hex(a), hex(b)))
    result.update(relroLiteral=literal, relroHazardFree=not exposed,
                  relro=f'RELRO {hex(rstart)}-{hex(rend)}; 16 KB-protected {hex(lo)}-{hex(hi)}; '
                        f'writable non-RELRO bytes inside: {exposed or "none"}')
    return result


if __name__ == '__main__':
    root = sys.argv[1]
    for dirpath, _, files in os.walk(root):
        for f in sorted(files):
            if f.endswith('.so'):
                print(os.path.relpath(os.path.join(dirpath, f), root).replace('\\', '/'), check(os.path.join(dirpath, f)))
