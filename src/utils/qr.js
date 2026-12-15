// A small QR Code encoder (ISO/IEC 18004): text → matrix of dark/light modules.
// Byte mode, error correction level M (about 15% of the code may be damaged), versions 1–10,
// which holds up to 213 characters: plenty for a museum link. No packages, works offline.

// Level M, per version: [error-correction codewords per block, [[blocks, data codewords per block], …]]
const BLOCKS = [
  null,
  [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]],
  [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]],
  [26, [[4, 43], [1, 44]]]
]
const ALIGNMENT = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42],
  [6, 26, 46], [6, 28, 50]]
const MAX_VERSION = 10
const FORMAT_M = 0 // the two error-correction level bits of level M

const dataCodewords = (version) => BLOCKS[version][1].reduce((sum, [count, size]) => sum + count * size, 0)
export const MAX_BYTES = dataCodewords(MAX_VERSION) - 3 // minus mode, length and terminator

// ---- Reed–Solomon error correction over GF(256) ----

const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x
  LOG[x] = i
  x <<= 1
  if (x & 0x100) x ^= 0x11d
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
const multiply = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0)

function divisor(degree) {
  const result = new Array(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = multiply(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = multiply(root, 2)
  }
  return result
}

function remainder(data, degree) {
  const gen = divisor(degree)
  const result = new Array(degree).fill(0)
  for (const byte of data) {
    const factor = byte ^ result.shift()
    result.push(0)
    gen.forEach((coefficient, i) => (result[i] ^= multiply(coefficient, factor)))
  }
  return result
}

// ---- Data ----

function utf8(text) {
  return Array.from(new TextEncoder().encode(text))
}

/** Data codewords of the smallest version that fits, padded to capacity. */
function makeData(bytes) {
  let version = 1
  while (version <= MAX_VERSION && bytes.length > dataCodewords(version) - (version < 10 ? 2 : 3)) version++
  if (version > MAX_VERSION) throw new RangeError(`Matn QR-kod uchun juda uzun (${MAX_BYTES} belgigacha).`)

  const bits = []
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  push(0b0100, 4) // byte mode
  push(bytes.length, version < 10 ? 8 : 16)
  bytes.forEach((byte) => push(byte, 8))
  const capacity = dataCodewords(version) * 8
  push(0, Math.min(4, capacity - bits.length)) // terminator
  push(0, (8 - (bits.length % 8)) % 8)
  const codewords = []
  for (let i = 0; i < bits.length; i += 8) codewords.push(parseInt(bits.slice(i, i + 8).join(''), 2))
  for (let pad = 0xec; codewords.length < dataCodewords(version); pad ^= 0xec ^ 0x11) codewords.push(pad)
  return { version, codewords }
}

/** Splits into blocks, adds error correction and interleaves, as the standard requires. */
function interleave(version, data) {
  const [ecLength, groups] = BLOCKS[version]
  const blocks = []
  let at = 0
  for (const [count, size] of groups) {
    for (let i = 0; i < count; i++) {
      const part = data.slice(at, at + size)
      at += size
      blocks.push({ data: part, ec: remainder(part, ecLength) })
    }
  }
  const out = []
  const longest = Math.max(...blocks.map((b) => b.data.length))
  for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i])
  for (let i = 0; i < ecLength; i++) for (const b of blocks) out.push(b.ec[i])
  return out
}

// ---- Drawing ----

const bit = (value, index) => ((value >>> index) & 1) === 1

function blankGrid(size) {
  return Array.from({ length: size }, () => new Array(size).fill(false))
}

function drawFunctionPatterns(version, size, modules, fixed) {
  const set = (x, y, dark) => {
    modules[y][x] = dark
    fixed[y][x] = true
  }
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx
        const y = cy + dy
        const distance = Math.max(Math.abs(dx), Math.abs(dy))
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, distance !== 2 && distance !== 4)
      }
    }
  }
  const spots = ALIGNMENT[version]
  const last = spots.length - 1
  spots.forEach((cy, i) => {
    spots.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    })
  })
  drawFormat(0, size, modules, fixed) // reserves the format areas; the real bits come later
  if (version >= 7) {
    let rest = version
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25)
    const bits = (version << 12) | rest
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, bit(bits, i))
      set(b, a, bit(bits, i))
    }
  }
}

function drawFormat(mask, size, modules, fixed) {
  const data = (FORMAT_M << 3) | mask
  let rest = data
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537)
  const bits = ((data << 10) | rest) ^ 0x5412
  const set = (x, y, dark) => {
    modules[y][x] = dark
    fixed[y][x] = true
  }
  for (let i = 0; i <= 5; i++) set(8, i, bit(bits, i))
  set(8, 7, bit(bits, 6))
  set(8, 8, bit(bits, 7))
  set(7, 8, bit(bits, 8))
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(bits, i))
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(bits, i))
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(bits, i))
  set(8, size - 8, true) // the always-dark module
}

function drawCodewords(codewords, size, modules, fixed) {
  let n = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < size; step++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const y = ((right + 1) & 2) === 0 ? size - 1 - step : step
        if (!fixed[y][x] && n < codewords.length * 8) {
          modules[y][x] = bit(codewords[n >>> 3], 7 - (n & 7))
          n++
        }
      }
    }
  }
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
]

function applyMask(mask, size, modules, fixed) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) modules[y][x] = !modules[y][x]
  }
}

/** The standard's four penalty rules: the mask with the lowest score reads best. */
function penalty(modules, size) {
  let score = 0
  const lines = [...modules, ...modules[0].map((_, x) => modules.map((row) => row[x]))]
  for (const line of lines) {
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++
      else {
        if (run >= 5) score += 3 + (run - 5)
        run = 1
      }
    }
    const text = line.map((d) => (d ? 1 : 0)).join('')
    for (const pattern of ['10111010000', '00001011101']) {
      for (let at = text.indexOf(pattern); at >= 0; at = text.indexOf(pattern, at + 1)) score += 40
    }
  }
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x]
      if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) score += 3
    }
  }
  const dark = modules.reduce((sum, row) => sum + row.filter(Boolean).length, 0)
  score += Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10
  return score
}

/** Encodes `text` as a QR code. Returns { size, version, modules } with modules[y][x] true = dark. */
export function encodeQr(text) {
  const { version, codewords } = makeData(utf8(String(text)))
  const size = 17 + 4 * version
  const modules = blankGrid(size)
  const fixed = blankGrid(size)
  drawFunctionPatterns(version, size, modules, fixed)
  drawCodewords(interleave(version, codewords), size, modules, fixed)

  let best = 0
  let bestScore = Infinity
  for (let mask = 0; mask < 8; mask++) {
    applyMask(mask, size, modules, fixed)
    drawFormat(mask, size, modules, fixed)
    const score = penalty(modules, size)
    if (score < bestScore) {
      best = mask
      bestScore = score
    }
    applyMask(mask, size, modules, fixed) // undo
  }
  applyMask(best, size, modules, fixed)
  drawFormat(best, size, modules, fixed)
  return { size, version, modules }
}

/** The code as a standalone SVG picture: black on white, with the 4-module quiet zone scanners need. */
export function qrToSvg({ size, modules }, { margin = 4, dark = '#000000', light = '#ffffff' } = {}) {
  const total = size + margin * 2
  let path = ''
  modules.forEach((row, y) => {
    for (let x = 0; x < size; x++) {
      if (!row[x]) continue
      let end = x
      while (end + 1 < size && row[end + 1]) end++
      path += `M${x + margin} ${y + margin}h${end - x + 1}v1h-${end - x + 1}z`
      x = end
    }
  })
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`
  )
}
