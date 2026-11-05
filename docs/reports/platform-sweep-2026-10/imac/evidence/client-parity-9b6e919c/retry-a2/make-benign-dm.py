"""Code-generated lossless two-colour fixture, no source image or person."""
import struct,zlib,pathlib,hashlib,json
E=pathlib.Path(__file__).parent
w,h=160,160
raw=b''.join(b'\0'+b''.join(bytes((45,175,161) if x+y<160 else (111,67,180)) for x in range(w)) for y in range(h))
def chunk(k,v):return struct.pack('>I',len(v))+k+v+struct.pack('>I',zlib.crc32(k+v)&0xffffffff)
data=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')
p=E/'sweep-test-dm-r22-a2.png';assert not p.exists();p.write_bytes(data)
(E/'benign-dm-fixture.json').write_text(json.dumps({'name':p.name,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'size':[w,h],'content':'code-generated flat teal and purple shapes only'},indent=2)+'\n')
print((E/'benign-dm-fixture.json').read_text())
