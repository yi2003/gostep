import type { Level } from '../data/lessons'
import type { Hint } from './ai'
import type { AiRequest, AiResponse } from './aiWorker'
import type { Color, GameState } from './goEngine'

type Payload = AiRequest extends infer R ? (R extends AiRequest ? Omit<R, 'id'> : never) : never
type Pending = { resolve: (r: AiResponse) => void; reject: (e: Error) => void }

/** Promise wrapper around the AI worker, so search never blocks drawing. */
export class AiClient {
  private readonly worker = new Worker(new URL('./aiWorker.ts', import.meta.url), { type: 'module' })
  private readonly pending = new Map<number, Pending>()
  private nextId = 1

  constructor() {
    this.worker.onmessage = (e: MessageEvent<AiResponse>) => {
      this.pending.get(e.data.id)?.resolve(e.data)
      this.pending.delete(e.data.id)
    }
    this.worker.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message || 'AI worker failed'))
      this.pending.clear()
    }
  }

  private ask(payload: Payload): Promise<AiResponse> {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ ...payload, id })
    })
  }

  async move(state: GameState, color: Color, level: Level, komi: number): Promise<number | null> {
    return (await this.ask({ type: 'move', state, color, level, komi })).move ?? null
  }
  async hint(state: GameState, color: Color, komi: number): Promise<Hint> {
    return (await this.ask({ type: 'hint', state, color, komi })).hint!
  }
  async deadStones(state: GameState, color: Color): Promise<number[]> {
    return (await this.ask({ type: 'dead', state, color })).dead!
  }
  dispose(): void {
    this.worker.terminate()
    this.pending.clear()
  }
}
