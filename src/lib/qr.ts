// Makes QR codes, after the standard (ISO/IEC 18004). It covers what this app needs: text
// up to 213 bytes, with the "medium" level, which still scans when 15% is dirty or torn.

/** For versions 1 to 10: error correction bytes in each block, then the blocks' data sizes. */
const BLOCKS: [correction: number, data: number[]][] = [
  [10, [16]],
  [16, [28]],
  [26, [44]],
  [18, [32, 32]],
  [24, [43, 43]],
  [16, [27, 27, 27, 27]],
  [18, [31, 31, 31, 31]],
  [22, [38, 38, 39, 39]],
  [22, [36, 36, 36, 37, 37]],
  [26, [43, 43, 43, 43, 44]],
];

/** Where the small squares sit, for the same versions. */
const ALIGNMENT = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const sum = (numbers: number[]) => numbers.reduce((total, one) => total + one, 0);
const bitsOf = (value: number, length: number) =>
  Array.from({ length }, (_, index) => (value >>> (length - 1 - index)) & 1);

/** Multiplies in the field of 256 numbers that QR codes calculate with. */
function multiply(one: number, other: number): number {
  let result = 0;
  for (let bit = 7; bit >= 0; bit--) {
    result = (result << 1) ^ ((result >>> 7) * 0x11d);
    result ^= ((other >>> bit) & 1) * one;
  }
  return result;
}

function correctionFor(data: number[], length: number): number[] {
  const divisor = [...Array<number>(length - 1).fill(0), 1];
  let root = 1;
  for (let step = 0; step < length; step++) {
    for (let at = 0; at < length; at++) {
      divisor[at] = multiply(divisor[at]!, root) ^ (divisor[at + 1] ?? 0);
    }
    root = multiply(root, 2);
  }
  const rest = Array<number>(length).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift()!;
    rest.push(0);
    divisor.forEach((value, at) => (rest[at] = rest[at]! ^ multiply(value, factor)));
  }
  return rest;
}

/** The text and its error correction, in the order they are drawn. */
function toCodewords(bytes: Uint8Array, version: number): number[] {
  const [correction, sizes] = BLOCKS[version - 1]!;
  const capacity = sum(sizes);
  const bits = [0, 1, 0, 0, ...bitsOf(bytes.length, version < 10 ? 8 : 16)];
  for (const byte of bytes) bits.push(...bitsOf(byte, 8));
  bits.push(...Array<number>(Math.min(4, capacity * 8 - bits.length)).fill(0));
  while (bits.length % 8 > 0) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, at) =>
    Number.parseInt(bits.slice(at * 8, at * 8 + 8).join(""), 2),
  );
  for (let filler = 0xec; data.length < capacity; filler ^= 0xec ^ 0x11) {
    data.push(filler);
  }

  let start = 0;
  const blocks = sizes.map((size) => data.slice(start, (start += size)));
  const corrections = blocks.map((block) => correctionFor(block, correction));
  const inTurns = (rows: number[][]) =>
    Array.from({ length: Math.max(...rows.map((row) => row.length)) }, (_, at) =>
      rows.flatMap((row) => row[at] ?? []),
    ).flat();
  return [...inTurns(blocks), ...inTurns(corrections)];
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Rows of squares, `true` for dark. Leave four squares of empty space around it. */
export function makeQr(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const index = BLOCKS.findIndex(
    ([, sizes], at) => sum(sizes) >= bytes.length + (at < 9 ? 2 : 3),
  );
  if (index < 0) throw new Error("This text is too long for a QR code.");
  const version = index + 1;
  const size = version * 4 + 17;
  const dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFixed = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const fix = (x: number, y: number, isDark: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    dark[y]![x] = isDark;
    isFixed[y]![x] = true;
  };

  for (let at = 0; at < size; at++) {
    fix(6, at, at % 2 === 0);
    fix(at, 6, at % 2 === 0);
  }
  for (const [cornerX, cornerY] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const) {
    for (let y = -4; y <= 4; y++) {
      for (let x = -4; x <= 4; x++) {
        const ring = Math.max(Math.abs(x), Math.abs(y));
        fix(cornerX + x, cornerY + y, ring !== 2 && ring !== 4);
      }
    }
  }
  const places = ALIGNMENT[index]!;
  const last = places.at(-1);
  for (const centreY of places) {
    for (const centreX of places) {
      const isCorner =
        (centreX === 6 && centreY === 6) ||
        (centreX === 6 && centreY === last) ||
        (centreX === last && centreY === 6);
      if (isCorner) continue;
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) {
          fix(centreX + x, centreY + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
        }
      }
    }
  }
  if (version >= 7) {
    let rest = version;
    for (let step = 0; step < 12; step++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const value = (version << 12) | rest;
    for (let bit = 0; bit < 18; bit++) {
      const isDark = ((value >>> bit) & 1) === 1;
      const near = Math.floor(bit / 3);
      const far = size - 11 + (bit % 3);
      fix(far, near, isDark);
      fix(near, far, isDark);
    }
  }

  const drawFormat = (mask: number) => {
    // The "medium" level is 00, so the mask's number is all there is to write.
    let rest = mask;
    for (let step = 0; step < 10; step++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const value = ((mask << 10) | rest) ^ 0x5412;
    for (let bit = 0; bit < 15; bit++) {
      const isDark = ((value >>> bit) & 1) === 1;
      if (bit < 6) fix(8, bit, isDark);
      else if (bit < 8) fix(8, bit + 1, isDark);
      else if (bit === 8) fix(7, 8, isDark);
      else fix(14 - bit, 8, isDark);
      if (bit < 8) fix(size - 1 - bit, 8, isDark);
      else fix(8, size - 15 + bit, isDark);
    }
    fix(8, size - 8, true);
  };
  drawFormat(0); // so its place is taken before the text goes in

  const bits = toCodewords(bytes, version).flatMap((byte) => bitsOf(byte, 8));
  let next = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // the dotted line has this column
    const isUpward = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const y = isUpward ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (!isFixed[y]![x]) dark[y]![x] = bits[next++] === 1;
      }
    }
  }

  const drawMask = (mask: number) =>
    dark.map((row, y) =>
      row.map((isDark, x) => (isFixed[y]![x] ? isDark : isDark !== MASKS[mask]!(x, y))),
    );
  const options = MASKS.map((_, mask) => {
    drawFormat(mask);
    const drawn = drawMask(mask);
    return { drawn, penalty: penaltyOf(drawn) };
  });
  return options.reduce((best, one) => (one.penalty < best.penalty ? one : best)).drawn;
}

/** How hard a pattern is to scan. The standard asks for the mask with the least. */
function penaltyOf(dark: boolean[][]): number {
  const size = dark.length;
  const columns = dark.map((_, x) => dark.map((row) => row[x]!));
  let penalty = 0;
  for (const line of [...dark, ...columns]) {
    const text = line.map((isDark) => (isDark ? "1" : "0")).join("");
    for (const [run] of text.matchAll(/0{5,}|1{5,}/g)) penalty += run.length - 2;
    // Something that looks like a corner square. They can overlap.
    penalty += [...text.matchAll(/(?=10111010000|00001011101)/g)].length * 40;
  }
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const one = dark[y]![x];
      if (
        one === dark[y]![x + 1] &&
        one === dark[y + 1]![x] &&
        one === dark[y + 1]![x + 1]
      ) {
        penalty += 3;
      }
    }
  }
  const share = sum(dark.map((row) => row.filter(Boolean).length)) / (size * size);
  return penalty + Math.floor(Math.abs(share * 20 - 10)) * 10;
}
