import { inflateRawSync } from "node:zlib";

import { Array, Option, pipe } from "effect";

const END_OF_DIRECTORY = 0x06_05_4b_50;

/** Text files of a zip archive by path. Enough for a Google Sheets export. */
export const unzipText = (archive: Buffer): ReadonlyMap<string, string> => {
  const end = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end === -1 || archive.readUInt32LE(end) !== END_OF_DIRECTORY) {
    return new Map();
  }
  const count = archive.readUInt16LE(end + 10);
  const files = Array.unfold(
    { left: count, offset: archive.readUInt32LE(end + 16) },
    ({ left, offset }) => {
      if (left === 0) {
        return Option.none();
      }
      const method = archive.readUInt16LE(offset + 10);
      const size = archive.readUInt32LE(offset + 20);
      const nameLength = archive.readUInt16LE(offset + 28);
      const skipped =
        archive.readUInt16LE(offset + 30) + archive.readUInt16LE(offset + 32);
      const local = archive.readUInt32LE(offset + 42);
      const name = archive.toString(
        "utf-8",
        offset + 46,
        offset + 46 + nameLength
      );
      const start =
        local +
        30 +
        archive.readUInt16LE(local + 26) +
        archive.readUInt16LE(local + 28);
      const packed = archive.subarray(start, start + size);
      const body = method === 0 ? packed : inflateRawSync(packed);
      return Option.some([
        [name, body.toString("utf-8")] as const,
        { left: left - 1, offset: offset + 46 + nameLength + skipped },
      ] as const);
    }
  );
  return pipe(files, (entries) => new Map(entries));
};
