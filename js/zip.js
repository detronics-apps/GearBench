/**
 * A zip file, without squeezing anything. Pure.
 *
 * One download with every part in it, because a browser stops a page that saves
 * ten files at once. Stored, not compressed: the format allows it, everything
 * opens it, and it needs no library.
 */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** @param {Array<{name:string, bytes:Uint8Array}>} files */
export function zip(files) {
  const names = files.map((f) => new TextEncoder().encode(f.name));
  const size = files.reduce((sum, f, i) => sum + 30 + 46 + names[i].length * 2 + f.bytes.length, 22);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  const put = (...fields) => { for (const [bytes, value] of fields) { if (bytes === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += bytes; } };
  const copy = (bytes) => { out.set(bytes, at); at += bytes.length; };
  // Version 2.0, names in UTF-8, stored, and the earliest date the format has.
  const shared = (f, i) => [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc32(f.bytes)], [4, f.bytes.length], [4, f.bytes.length], [2, names[i].length], [2, 0]];

  const starts = files.map((f, i) => {
    const start = at;
    put([4, 0x04034b50], ...shared(f, i));
    copy(names[i]);
    copy(f.bytes);
    return start;
  });
  const directory = at;
  files.forEach((f, i) => {
    put([4, 0x02014b50], [2, 20], ...shared(f, i), [2, 0], [2, 0], [2, 0], [4, 0], [4, starts[i]]);
    copy(names[i]);
  });
  const length = at - directory;
  put([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, length], [4, directory], [2, 0]);
  return out;
}
