"""Deterministic test PNG: two flat colour fields; no imported image or people."""
import pathlib,struct,zlib,hashlib,json
E=pathlib.Path(__file__).resolve().parent
w=h=148
rows=b''.join(b'\0'+b''.join(bytes((24,145,163) if x<74 else (201,103,68)) for x in range(w)) for y in range(h))
def chunk(k,b):return struct.pack('!I',len(b))+k+b+struct.pack('!I',zlib.crc32(k+b)&0xffffffff)
b=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b'')
p=E/'sweep-test-colours.png';p.write_bytes(b)
(E/'fixture.json').write_text(json.dumps({'kind':'generated PNG, two colour rectangles only','width':w,'height':h,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()},indent=2)+'\n')
