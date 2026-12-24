let audio = null
export function audioContext() {
  const Context = window.AudioContext || window.webkitAudioContext
  if (!Context) return null
  audio ??= new Context()
  return audio
}

// A quiet octave overtone gives each note a bell-like sound.
export function chime(big, volume = 0.16) {
  const context = audioContext()
  if (!context || context.state !== 'running') return
  const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77]
  const master = context.createGain()
  master.gain.value = volume
  master.connect(context.destination)
  const start = context.currentTime + 0.02
  notes.forEach((frequency, index) => {
    const at = start + index * 0.11
    for (const [multiple, level] of [[1, 1], [2, 0.15]]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency * multiple
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(level, at + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9)
      oscillator.connect(gain).connect(master)
      oscillator.start(at)
      oscillator.stop(at + 0.95)
    }
  })
}
