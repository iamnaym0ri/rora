import { inflateRawSync } from 'node:zlib';

/**
 * A minimal ZIP central-directory reader.
 *
 * An APK and an AAB are both ZIP archives, and the two questions this phase
 * has to answer about them — is each native library aligned, and are the
 * packaged web assets the ones that were built — are questions about entry
 * OFFSETS and entry BYTES. `unzip` is not installed on this host, and the one
 * thing worse than writing sixty lines of ZIP parsing is verifying a release
 * artifact by trusting the log of the tool that produced it.
 *
 * Deliberately not a general ZIP library: no ZIP64, no encryption, no
 * multi-disk. It throws on anything it does not understand rather than
 * returning a plausible answer about the wrong bytes.
 */

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;

export function readZip(buffer) {
  // The end-of-central-directory record is last, after a comment of up to 64 KiB.
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 0xffff); i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a ZIP archive: no end-of-central-directory record');

  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (offset === 0xffffffff) throw new Error('ZIP64 archives are not supported by this reader');

  const entries = [];
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(offset) !== CENTRAL) throw new Error(`corrupt central directory at entry ${i}`);
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const size = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const headerOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    // The local header repeats the name and carries its own extra field, whose
    // length is what the aligner pads — so the data offset has to be read from
    // there, not computed from the central directory.
    const localNameLength = buffer.readUInt16LE(headerOffset + 26);
    const localExtraLength = buffer.readUInt16LE(headerOffset + 28);
    const dataOffset = headerOffset + 30 + localNameLength + localExtraLength;

    entries.push({ name, method, size, compressedSize, dataOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

export function entryBytes(buffer, entry) {
  const raw = buffer.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return inflateRawSync(raw);
  throw new Error(`${entry.name}: unsupported compression method ${entry.method}`);
}

/**
 * The p_align of every PT_LOAD segment in an ELF shared object.
 *
 * This is the number Google Play's 16 KB requirement is actually about: the
 * alignment the dynamic loader needs to map the library's segments directly.
 * A library aligned inside the archive but built with 4 KB segment alignment
 * still fails on a 16 KB-page device, so both are checked and neither is taken
 * as evidence of the other.
 */
export function loadSegmentAlignments(elf) {
  if (elf.readUInt32BE(0) !== 0x7f454c46) throw new Error('not an ELF file');
  const sixtyFour = elf[4] === 2;
  const little = elf[5] === 1;
  if (!little) throw new Error('big-endian ELF is not supported by this reader');

  const readWord = (at) => (sixtyFour ? Number(elf.readBigUInt64LE(at)) : elf.readUInt32LE(at));
  const phoff = sixtyFour ? Number(elf.readBigUInt64LE(0x20)) : elf.readUInt32LE(0x1c);
  const phentsize = elf.readUInt16LE(sixtyFour ? 0x36 : 0x2a);
  const phnum = elf.readUInt16LE(sixtyFour ? 0x38 : 0x2c);

  const alignments = [];
  for (let i = 0; i < phnum; i += 1) {
    const at = phoff + i * phentsize;
    if (elf.readUInt32LE(at) !== 1) continue; // PT_LOAD
    alignments.push(readWord(at + (sixtyFour ? 0x30 : 0x1c)));
  }
  return alignments;
}
