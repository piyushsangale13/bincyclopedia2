/**
 * Tiny notification "blip" via the Web Audio API — no audio file needed.
 *
 * Browsers block audio until the user interacts with the page, so we lazily
 * create the AudioContext and resume it on the first click/keypress.
 */
let ctx: AudioContext | null = null
let unlocked = false

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || (window as any).webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  return ctx
}

function unlock() {
  const c = getCtx()
  if (c && c.state === 'suspended') c.resume()
  unlocked = true
}

if (typeof window !== 'undefined') {
  window.addEventListener('click', unlock, { once: true })
  window.addEventListener('keydown', unlock, { once: true })
}

export function playNotification() {
  const c = getCtx()
  if (!c || !unlocked) return
  if (c.state === 'suspended') c.resume()

  const now = c.currentTime
  // Two quick ascending tones — a soft, pleasant "ding".
  const notes = [
    { freq: 880, start: 0 },
    { freq: 1174.7, start: 0.09 },
  ]
  for (const { freq, start } of notes) {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    const t = now + start
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.2)
  }
}
