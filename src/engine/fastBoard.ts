/**
 * Mutable board for the AI's playouts. Chains are linked lists that track
 * pseudo-liberties (count, sum and sum of squares), so capture and atari tests
 * are O(1). Colours here are 1 = black, 2 = white; `goEngine` stays the
 * authority on rules, and `tests/ai.test.ts` checks the two agree.
 */
export const EMPTY = 0
export const B = 1
export const W = 2
const WALL = 3

export class FastBoard {
  readonly size: number
  readonly stride: number
  readonly cells: Uint8Array
  private readonly head: Int16Array
  private readonly nextStone: Int16Array
  private readonly length: Int16Array
  private readonly libCount: Int32Array
  private readonly libSum: Int32Array
  private readonly libSquares: Int32Array
  readonly empties: Int16Array
  private readonly emptySlot: Int16Array
  emptyCount = 0
  ko = 0
  /** Stones removed by the most recent `play`. */
  lastCaptured = 0
  readonly points: number[] = []

  constructor(size: number) {
    this.size = size
    this.stride = size + 2
    const n = this.stride * this.stride
    this.cells = new Uint8Array(n).fill(WALL)
    this.head = new Int16Array(n)
    this.nextStone = new Int16Array(n)
    this.length = new Int16Array(n)
    this.libCount = new Int32Array(n)
    this.libSum = new Int32Array(n)
    this.libSquares = new Int32Array(n)
    this.empties = new Int16Array(size * size)
    this.emptySlot = new Int16Array(n)
    for (let i = 0; i < size * size; i++) {
      const p = this.fromIdx(i)
      this.points.push(p)
      this.cells[p] = EMPTY
      this.addEmpty(p)
    }
  }

  static from(board: ArrayLike<number>, size: number, koPoint: number | null): FastBoard {
    const b = new FastBoard(size)
    for (let i = 0; i < board.length; i++) if (board[i] !== 0) b.play(b.fromIdx(i), board[i] === 1 ? B : W)
    b.ko = koPoint === null ? 0 : b.fromIdx(koPoint)
    b.lastCaptured = 0
    return b
  }

  copyFrom(o: FastBoard): void {
    this.cells.set(o.cells)
    this.head.set(o.head)
    this.nextStone.set(o.nextStone)
    this.length.set(o.length)
    this.libCount.set(o.libCount)
    this.libSum.set(o.libSum)
    this.libSquares.set(o.libSquares)
    this.empties.set(o.empties)
    this.emptySlot.set(o.emptySlot)
    this.emptyCount = o.emptyCount
    this.ko = o.ko
    this.lastCaptured = o.lastCaptured
  }

  clone(): FastBoard {
    const b = new FastBoard(this.size)
    b.copyFrom(this)
    return b
  }

  fromIdx(i: number): number {
    return (((i / this.size) | 0) + 1) * this.stride + (i % this.size) + 1
  }
  toIdx(p: number): number {
    return (((p / this.stride) | 0) - 1) * this.size + (p % this.stride) - 1
  }
  /** 1 on the edge, 2 on the second line, and so on. */
  line(p: number): number {
    const x = p % this.stride
    const y = (p / this.stride) | 0
    return Math.min(x, y, this.size + 1 - x, this.size + 1 - y)
  }

  private addEmpty(p: number): void {
    this.emptySlot[p] = this.emptyCount
    this.empties[this.emptyCount++] = p
  }
  private removeEmpty(p: number): void {
    const last = this.empties[--this.emptyCount]
    const slot = this.emptySlot[p]
    this.empties[slot] = last
    this.emptySlot[last] = slot
  }

  private addLiberty(h: number, p: number): void {
    this.libCount[h]++
    this.libSum[h] += p
    this.libSquares[h] += p * p
  }
  private dropLiberty(h: number, p: number): void {
    this.libCount[h]--
    this.libSum[h] -= p
    this.libSquares[h] -= p * p
  }

  neighbor(p: number, d: number): number {
    return d === 0 ? p - this.stride : d === 1 ? p - 1 : d === 2 ? p + 1 : p + this.stride
  }

  chain(p: number): number {
    return this.head[p]
  }
  chainSize(p: number): number {
    return this.length[this.head[p]]
  }
  inAtari(p: number): boolean {
    const h = this.head[p]
    const sum = this.libSum[h]
    return this.libCount[h] * this.libSquares[h] === sum * sum
  }
  /** Only meaningful while the chain is in atari. */
  atariPoint(p: number): number {
    const h = this.head[p]
    return this.libSum[h] / this.libCount[h]
  }
  forEachStone(p: number, visit: (s: number) => void): void {
    let s = p
    do {
      visit(s)
      s = this.nextStone[s]
    } while (s !== p)
  }
  /** Distinct liberties of the chain, giving up once `limit` are found. */
  liberties(p: number, limit = 99): number[] {
    const out: number[] = []
    let s = p
    do {
      for (let d = 0; d < 4; d++) {
        const n = this.neighbor(s, d)
        if (this.cells[n] === EMPTY && !out.includes(n)) {
          out.push(n)
          if (out.length >= limit) return out
        }
      }
      s = this.nextStone[s]
    } while (s !== p)
    return out
  }

  isLegal(p: number, c: number): boolean {
    if (this.cells[p] !== EMPTY || p === this.ko) return false
    for (let d = 0; d < 4; d++) {
      const n = this.neighbor(p, d)
      const v = this.cells[n]
      if (v === EMPTY) return true
      if (v === WALL) continue
      if (v === c ? !this.inAtari(n) : this.inAtari(n)) return true
    }
    return false
  }

  /** A point the owner should never fill: all sides own, corners mostly own. */
  isEye(p: number, c: number): boolean {
    for (let d = 0; d < 4; d++) {
      const v = this.cells[this.neighbor(p, d)]
      if (v !== c && v !== WALL) return false
    }
    const s = this.stride
    let enemy = 0
    let wall = 0
    for (const n of [p - s - 1, p - s + 1, p + s - 1, p + s + 1]) {
      const v = this.cells[n]
      if (v === WALL) wall = 1
      else if (v === 3 - c) enemy++
    }
    return enemy + wall < 2
  }

  /** Would the new stone's chain be left with a single liberty? */
  isSelfAtari(p: number, c: number): boolean {
    let open = 0
    for (let d = 0; d < 4; d++) {
      const n = this.neighbor(p, d)
      const v = this.cells[n]
      if (v === EMPTY) open++
      else if (v === 3 - c && this.inAtari(n)) return false
    }
    if (open >= 2) return false
    const libs: number[] = []
    for (let d = 0; d < 4; d++) {
      const n = this.neighbor(p, d)
      if (this.cells[n] === EMPTY) {
        if (!libs.includes(n)) libs.push(n)
      } else if (this.cells[n] === c) {
        for (const q of this.liberties(n, 3)) if (q !== p && !libs.includes(q)) libs.push(q)
      }
      if (libs.length >= 2) return false
    }
    return true
  }

  /** Plays without checking legality. */
  play(p: number, c: number): void {
    const { cells, head } = this
    this.ko = 0
    this.lastCaptured = 0
    this.removeEmpty(p)
    cells[p] = c
    head[p] = p
    this.nextStone[p] = p
    this.length[p] = 1
    this.libCount[p] = this.libSum[p] = this.libSquares[p] = 0

    for (let d = 0; d < 4; d++) {
      const n = this.neighbor(p, d)
      const v = cells[n]
      if (v === EMPTY) this.addLiberty(p, n)
      else if (v !== WALL) this.dropLiberty(head[n], p)
    }
    let koCandidate = 0
    for (let d = 0; d < 4; d++) {
      const n = this.neighbor(p, d)
      const v = cells[n]
      if (v === c) this.merge(p, n)
      else if (v === 3 - c && this.libCount[head[n]] === 0) {
        koCandidate = n
        this.lastCaptured += this.removeChain(n)
      }
    }
    if (this.lastCaptured === 1 && this.length[head[p]] === 1 && this.inAtari(p)) this.ko = koCandidate
  }

  private merge(a: number, b: number): void {
    let ha = this.head[a]
    let hb = this.head[b]
    if (ha === hb) return
    if (this.length[ha] < this.length[hb]) {
      const t = ha
      ha = hb
      hb = t
    }
    let s = hb
    do {
      this.head[s] = ha
      s = this.nextStone[s]
    } while (s !== hb)
    const t = this.nextStone[ha]
    this.nextStone[ha] = this.nextStone[hb]
    this.nextStone[hb] = t
    this.length[ha] += this.length[hb]
    this.libCount[ha] += this.libCount[hb]
    this.libSum[ha] += this.libSum[hb]
    this.libSquares[ha] += this.libSquares[hb]
  }

  private removeChain(p: number): number {
    let s = p
    let n = 0
    do {
      const next = this.nextStone[s]
      this.cells[s] = EMPTY
      this.addEmpty(s)
      for (let d = 0; d < 4; d++) {
        const q = this.neighbor(s, d)
        const v = this.cells[q]
        if (v === B || v === W) this.addLiberty(this.head[q], s)
      }
      n++
      s = next
    } while (s !== p)
    return n
  }
}
