/**
 * Headphone demo of the precedence (Haas) effect, using the Web Audio API.
 *
 * A short click repeats twice a second. The "main speaker" copy plays in the
 * left ear; the "delay speaker" copy plays in the right ear, held back by the
 * delay and set to its own level. Sweep the delay: at 0 ms the click sits in
 * the middle; from about 1 ms it jumps to the left (the earlier sound wins);
 * past about 30 to 40 ms it splits into two clicks, an echo.
 */
import { dbToAmplitude } from '../acoustics/acoustics'

/** Longest delay the demo allows, ms. */
export const MAX_DEMO_DELAY_MS = 100
const REPEAT_S = 0.5
/** Overall volume, kept low because this is for headphones. */
const MASTER_GAIN = 0.25

/** A short decaying noise burst, like a hand clap, at the start of a REPEAT_S loop. */
function clickBuffer(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * REPEAT_S), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  const burst = Math.round(ctx.sampleRate * 0.04)
  for (let i = 0; i < burst; i++) {
    const decay = Math.exp(-i / (ctx.sampleRate * 0.006))
    data[i] = (Math.random() * 2 - 1) * decay
  }
  return buffer
}

export class PrecedenceDemo {
  private ctx: AudioContext | null = null
  private source: AudioBufferSourceNode | null = null
  private delayNode: DelayNode | null = null
  private delayGain: GainNode | null = null

  get playing(): boolean {
    return this.source !== null
  }

  start(delayMs: number, delayLevelDb: number): void {
    if (this.source) return
    const ctx = this.ctx ?? new AudioContext()
    this.ctx = ctx
    void ctx.resume()

    const source = ctx.createBufferSource()
    source.buffer = clickBuffer(ctx)
    source.loop = true

    const master = ctx.createGain()
    master.gain.value = MASTER_GAIN
    master.connect(ctx.destination)

    // Main speaker: left ear, no delay.
    const mainPan = ctx.createStereoPanner()
    mainPan.pan.value = -1
    source.connect(mainPan).connect(master)

    // Delay speaker: right ear, delayed, own level.
    const delayNode = ctx.createDelay(MAX_DEMO_DELAY_MS / 1000 + 0.01)
    const delayGain = ctx.createGain()
    const delayPan = ctx.createStereoPanner()
    delayPan.pan.value = 1
    source.connect(delayNode).connect(delayGain).connect(delayPan).connect(master)

    this.source = source
    this.delayNode = delayNode
    this.delayGain = delayGain
    this.set(delayMs, delayLevelDb)
    source.start()
  }

  /** Change the delay (ms) and the delay speaker's level relative to the main (dB) while playing. */
  set(delayMs: number, delayLevelDb: number): void {
    if (!this.ctx || !this.delayNode || !this.delayGain) return
    const now = this.ctx.currentTime
    this.delayNode.delayTime.setTargetAtTime(Math.min(Math.max(delayMs, 0), MAX_DEMO_DELAY_MS) / 1000, now, 0.01)
    this.delayGain.gain.setTargetAtTime(dbToAmplitude(delayLevelDb), now, 0.01)
  }

  stop(): void {
    this.source?.stop()
    this.source?.disconnect()
    this.source = null
    this.delayNode = null
    this.delayGain = null
  }
}
