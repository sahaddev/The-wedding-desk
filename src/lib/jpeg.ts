/**
 * The size of a JPEG picture, or `null` when the file isn't one. A name or a content type
 * proves nothing, so this reads the file itself.
 */
export function readJpegSize(file: Uint8Array): { width: number; height: number } | null {
  const isWhole =
    file.length > 4 &&
    file[0] === 0xff &&
    file[1] === 0xd8 &&
    file.at(-2) === 0xff &&
    file.at(-1) === 0xd9;
  if (!isWhole) return null;

  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let at = 2;
  // A chain of parts, each with a marker and its own length. The size is in the one that
  // describes the frame, before the picture itself.
  while (at + 9 < file.length) {
    if (file[at] !== 0xff) return null;
    const marker = file[at + 1]!;
    if (marker === 0xff) {
      at++; // filling between parts
      continue;
    }
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      const height = view.getUint16(at + 5);
      const width = view.getUint16(at + 7);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (marker === 0xda || marker === 0xd9) return null; // the picture came first
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}
