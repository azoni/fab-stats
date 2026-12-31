// Packs the browser extension into public/*.zip: one for Chrome (and Edge, Brave, Opera), one
// for Firefox. They differ only in what extension/firefox holds: Firefox lets no website talk
// to an extension, so a small script on fabstats.net does it there.
// Works cross-platform (Node 18+ built-in zip support not available, so we use zlib manually)

import { readdirSync, readFileSync, writeFileSync, statSync } from "fs";
import { join, relative } from "path";
import { deflateRawSync } from "zlib";

function getFiles(dir) {
  const entries = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      entries.push(...getFiles(full));
    } else {
      entries.push(full);
    }
  }
  return entries;
}

function dosTime(date) {
  const time =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const d =
    (((date.getFullYear() - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0xf) << 5) |
    (date.getDate() & 0x1f);
  return { time, date: d };
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** files: a map of the name in the zip to the content */
function zip(files, outPath) {
  const parts = [];
  const centralDir = [];
  let offset = 0;

  for (const [relPath, raw] of files) {
    const compressed = deflateRawSync(raw);
    const crc = crc32(raw);
    const { time, date } = dosTime(new Date());
    const nameBytes = Buffer.from(relPath, "utf8");

    // Local file header
    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(0x04034b50, 0); // signature
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(8, 8); // compression: deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28); // extra field length
    nameBytes.copy(local, 30);

    parts.push(local, compressed);

    // Central directory entry
    const central = Buffer.alloc(46 + nameBytes.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0, 8); // flags
    central.writeUInt16LE(8, 10); // compression
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30); // extra field length
    central.writeUInt16LE(0, 32); // comment length
    central.writeUInt16LE(0, 34); // disk start
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42); // local header offset
    nameBytes.copy(central, 46);
    centralDir.push(central);

    offset += local.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralDir);
  const centralDirOffset = offset;

  // End of central directory
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // central dir disk
  eocd.writeUInt16LE(files.size, 8);
  eocd.writeUInt16LE(files.size, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(centralDirOffset, 16);
  eocd.writeUInt16LE(0, 20); // comment length

  const zip = Buffer.concat([...parts, centralDirBuf, eocd]);
  writeFileSync(outPath, zip);
  console.log(`Zipped ${files.size} files → ${outPath} (${zip.length} bytes)`);
}

const read = (dir) =>
  new Map(getFiles(dir).map((file) => [relative(dir, file).replace(/\\/g, "/"), readFileSync(file)]));

const chrome = read("extension");
for (const name of [...chrome.keys()]) if (name.startsWith("firefox/")) chrome.delete(name);

// Firefox: the same files and manifest, with the entries of firefox/manifest.json in place of
// Chrome's (null takes one out)
const firefox = new Map([...chrome, ...read(join("extension", "firefox"))]);
const manifest = { ...JSON.parse(chrome.get("manifest.json")), ...JSON.parse(firefox.get("manifest.json")) };
for (const key of Object.keys(manifest)) if (manifest[key] === null) delete manifest[key];
firefox.set("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n"));

zip(chrome, join("public", "fab-stats-extension.zip"));
zip(firefox, join("public", "fab-stats-extension-firefox.zip"));
