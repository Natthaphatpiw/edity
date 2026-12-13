/**
 * Lightweight, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1–10).
 * Generates a crisp boolean module matrix for EMVCo Thai PromptPay QR payloads (typically 60–95 chars).
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): Uint8Array {
  let poly: Uint8Array<ArrayBufferLike> = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = rsGenerator(eccLen);
  const rem = new Uint8Array(eccLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[eccLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < eccLen; j++) rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

// Level M capacity & block tables for Versions 1..10: [totalDataCodewords, eccPerBlock, group1Blocks, group1Data, group2Blocks, group2Data]
const VER_M: Record<number, [number, number, number, number, number, number]> = {
  1: [16, 10, 1, 16, 0, 0],
  2: [28, 16, 1, 28, 0, 0],
  3: [44, 26, 1, 44, 0, 0],
  4: [64, 18, 2, 32, 0, 0],
  5: [86, 24, 2, 43, 0, 0],
  6: [108, 16, 4, 27, 0, 0],
  7: [124, 18, 4, 31, 0, 0],
  8: [154, 22, 2, 38, 2, 39],
  9: [182, 22, 3, 36, 2, 37],
  10: [216, 26, 4, 43, 1, 44],
};

const ALIGN: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

function formatBits(mask: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(ver: number): number {
  let rem = ver << 12;
  for (let i = 5; i >= 0; i--) {
    if ((rem >> (i + 12)) & 1) rem ^= 0x1f25 << i;
  }
  return (ver << 12) | rem;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let ver = 1;
  while (ver <= 10) {
    const cap = VER_M[ver][0];
    const headerBytes = ver >= 10 ? 3 : 2;
    if (bytes.length + headerBytes <= cap) break;
    ver++;
  }
  // a cut-off code would scan to the wrong thing
  if (ver > 10) throw new Error("QR text too long");

  const [totalData, eccPerBlock, g1Count, g1Data, g2Count, g2Data] = VER_M[ver];
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  // Mode 0100 (Byte)
  pushBits(0b0100, 4);
  pushBits(bytes.length, ver >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);
  // Terminator + pad to byte boundary
  const maxBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataBytes = new Uint8Array(totalData);
  for (let i = 0; i < bits.length / 8 && i < totalData; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
    dataBytes[i] = v;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < totalData; i++, p ^= 1) dataBytes[i] = pads[p];

  // Split into blocks + RS ECC
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < g1Count; i++) {
    const blk = dataBytes.subarray(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(blk);
    eccBlocks.push(rsEncode(blk, eccPerBlock));
  }
  for (let i = 0; i < g2Count; i++) {
    const blk = dataBytes.subarray(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(blk);
    eccBlocks.push(rsEncode(blk, eccPerBlock));
  }

  // Interleave
  const codewords: number[] = [];
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) codewords.push(blk[i]);
  }
  for (let i = 0; i < eccPerBlock; i++) {
    for (const ecc of eccBlocks) codewords.push(ecc[i]);
  }

  const size = ver * 4 + 17;
  const mat: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const fn: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    mat[r][c] = dark;
    fn[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (tr: number, tc: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = tr + dr;
        const c = tc + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const border = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const dark = !border && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const pos = ALIGN[ver];
  const last = pos[pos.length - 1];
  for (const r of pos) {
    for (const c of pos) {
      // all but the three finder corners; from version 7 some sit on the timing lines
      if ((r === 6 && (c === 6 || c === last)) || (r === last && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFn(r + dr, c + dc, dist === 2 || dist === 0);
        }
      }
    }
  }

  // Dark module & reserve format/version areas
  setFn(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      fn[8][i] = true;
      fn[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    fn[8][size - 1 - i] = true;
    fn[size - 1 - i][8] = true;
  }
  if (ver >= 7) {
    const vb = versionBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = ((vb >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const mask = 0;
  let bitIdx = 0;
  let up = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (let d = 0; d < 2; d++) {
        const c = col - d;
        if (fn[r][c]) continue;
        const cw = codewords[bitIdx >> 3] ?? 0;
        let dark = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
        if ((r + c) % 2 === 0) dark = !dark;
        mat[r][c] = dark;
        bitIdx++;
      }
    }
    up = !up;
  }

  // Write format info for mask 0
  const fb = formatBits(mask);
  const bit = (i: number) => ((fb >> i) & 1) === 1;
  // around the top-left finder: down column 8, then left along row 8
  for (let i = 0; i <= 5; i++) mat[i][8] = bit(i);
  mat[7][8] = bit(6);
  mat[8][8] = bit(7);
  mat[8][7] = bit(8);
  for (let i = 9; i < 15; i++) mat[8][14 - i] = bit(i);
  // the second copy: along row 8 from the right, then down column 8 at the bottom
  for (let i = 0; i < 8; i++) mat[8][size - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) mat[size - 15 + i][8] = bit(i);

  return mat;
}
