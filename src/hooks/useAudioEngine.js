// Groovy techno with smoother sounds + cursor modulation
// X = filter cutoff, Y = delay/reverb amount

const BPM = 144
const BEAT_INTERVAL = 60 / BPM
const SWING = 0.12

function euclideanRhythm(steps, pulses) {
  if (pulses >= steps) return new Array(steps).fill(1)
  if (pulses === 0) return new Array(steps).fill(0)
  
  let pattern = [], counts = [], remainders = []
  let divisor = steps - pulses
  remainders.push(pulses)
  let level = 0
  
  while (remainders[level] > 1) {
    counts.push(Math.floor(divisor / remainders[level]))
    remainders.push(divisor % remainders[level])
    divisor = remainders[level]
    level++
  }
  counts.push(divisor)
  
  function build(level) {
    if (level === -1) pattern.push(0)
    else if (level === -2) pattern.push(1)
    else {
      for (let i = 0; i < counts[level]; i++) build(level - 1)
      if (remainders[level] !== 0) build(level - 2)
    }
  }
  build(level)
  return pattern.slice(0, steps)
}

const PATTERNS = {
  kick: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
  offKick: euclideanRhythm(16, 3),
  hihat: [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
  openHat: [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
  clap: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
  bass: euclideanRhythm(16, 5),
  stab: euclideanRhythm(32, 7),
  perc: euclideanRhythm(16, 9),
}

const BASS_NOTES = [55, 55, 44, 44, 49, 49, 55, 55]

class GroovyAudioEngine {
  constructor() {
    this.ctx = null
    this.isPlaying = false
    this.startTime = 0
    this.lastStep = -1
    this.masterGain = null
    this.compressor = null
    this.filter = null
    this.delay = null
    this.delayGain = null
    this.reverb = null
    this.reverbGain = null
    
    // Cursor modulation (0-1 range)
    this.cursorX = 0.5
    this.cursorY = 0.5
    
    this.params = {
      masterVolume: 0.5,
      kickPunch: 0.85,
      bassResonance: 6,
      bassDecay: 0.25,
      filterCutoff: 3000,
      filterResonance: 4,
      delayTime: BEAT_INTERVAL * 0.75,
      delayFeedback: 0.25,
      swing: SWING,
      hatSoftness: 0.6,   // Softer hats
      percSoftness: 0.7,  // Softer percs
    }
  }
  
  async init() {
    if (this.ctx) return
    
    this.ctx = new (window.AudioContext || window.webkitAudioContext)()
    
    // Compressor
    this.compressor = this.ctx.createDynamicsCompressor()
    this.compressor.threshold.value = -18
    this.compressor.knee.value = 12
    this.compressor.ratio.value = 3
    this.compressor.attack.value = 0.005
    this.compressor.release.value = 0.15
    
    // Master filter (cursor X controls)
    this.filter = this.ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = this.params.filterCutoff
    this.filter.Q.value = this.params.filterResonance
    
    this.masterGain = this.ctx.createGain()
    this.masterGain.gain.value = this.params.masterVolume
    
    // Delay (cursor Y controls)
    this.delay = this.ctx.createDelay(1)
    this.delay.delayTime.value = this.params.delayTime
    this.delayGain = this.ctx.createGain()
    this.delayGain.gain.value = this.params.delayFeedback
    this.delayFeedback = this.ctx.createGain()
    this.delayFeedback.gain.value = 0.35
    
    // Simple reverb via convolver
    await this.createReverb()
    
    // Routing
    this.compressor.connect(this.filter)
    this.filter.connect(this.masterGain)
    this.masterGain.connect(this.ctx.destination)
    
    this.delay.connect(this.delayGain)
    this.delayGain.connect(this.delay)
    this.delayGain.connect(this.filter)
    
    if (this.reverb) {
      this.reverbGain = this.ctx.createGain()
      this.reverbGain.gain.value = 0.15
      this.reverb.connect(this.reverbGain)
      this.reverbGain.connect(this.filter)
    }
    
    // Track cursor
    this.setupCursorTracking()
  }
  
  async createReverb() {
    const duration = 2
    const decay = 2
    const sampleRate = this.ctx.sampleRate
    const length = sampleRate * duration
    const impulse = this.ctx.createBuffer(2, length, sampleRate)
    
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel)
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay)
      }
    }
    
    this.reverb = this.ctx.createConvolver()
    this.reverb.buffer = impulse
  }
  
  setupCursorTracking() {
    window.addEventListener('mousemove', (e) => {
      this.cursorX = e.clientX / window.innerWidth
      this.cursorY = e.clientY / window.innerHeight
      this.updateFromCursor()
    })
    
    window.addEventListener('touchmove', (e) => {
      if (e.touches.length > 0) {
        this.cursorX = e.touches[0].clientX / window.innerWidth
        this.cursorY = e.touches[0].clientY / window.innerHeight
        this.updateFromCursor()
      }
    })
  }
  
  updateFromCursor() {
    if (!this.filter || !this.delayGain || !this.reverbGain) return
    
    // X axis: Filter cutoff (200 - 8000 Hz)
    const minFreq = 200
    const maxFreq = 8000
    const freq = minFreq + Math.pow(this.cursorX, 2) * (maxFreq - minFreq)
    this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05)
    
    // Y axis: Delay/Reverb wetness
    const delayWet = this.cursorY * 0.5
    const reverbWet = this.cursorY * 0.4
    this.delayGain.gain.setTargetAtTime(delayWet, this.ctx.currentTime, 0.05)
    this.reverbGain.gain.setTargetAtTime(reverbWet, this.ctx.currentTime, 0.05)
    
    // Also affects hat brightness
    this.params.hatSoftness = 0.3 + (1 - this.cursorX) * 0.5
  }
  
  start() {
    if (!this.ctx) this.init()
    if (this.ctx.state === 'suspended') this.ctx.resume()
    
    this.isPlaying = true
    this.startTime = this.ctx.currentTime
    this.lastStep = -1
    this.tick()
  }
  
  stop() {
    this.isPlaying = false
  }
  
  tick = () => {
    if (!this.isPlaying) return
    
    const elapsed = this.ctx.currentTime - this.startTime
    const stepDuration = BEAT_INTERVAL / 4
    const currentStep = Math.floor(elapsed / stepDuration)
    
    if (currentStep !== this.lastStep) {
      this.lastStep = currentStep
      
      const isOffBeat = currentStep % 2 === 1
      const swingDelay = isOffBeat ? stepDuration * this.params.swing : 0
      const time = this.ctx.currentTime + swingDelay
      
      this.triggerStep(currentStep, time)
    }
    
    requestAnimationFrame(this.tick)
  }
  
  triggerStep(step, time) {
    const s16 = step % 16
    const s32 = step % 32
    const bar = Math.floor(step / 16)
    
    if (PATTERNS.kick[s16] || PATTERNS.offKick[s16]) {
      this.playKick(time, PATTERNS.kick[s16] ? 1 : 0.5)
    }
    
    if (PATTERNS.hihat[s16]) {
      const velocity = s16 % 4 === 0 ? 0.35 : s16 % 2 === 0 ? 0.2 : 0.12
      this.playHihat(time, velocity, PATTERNS.openHat[s16])
    }
    
    if (PATTERNS.clap[s16]) {
      this.playClap(time)
    }
    
    if (PATTERNS.bass[s16]) {
      const noteIndex = Math.floor(step / 8) % BASS_NOTES.length
      this.playBass(time, BASS_NOTES[noteIndex])
    }
    
    if (PATTERNS.stab[s32]) {
      this.playStab(time)
    }
    
    if (PATTERNS.perc[s16] && bar % 2 === 1) {
      this.playPerc(time)
    }
  }
  
  playKick(time, velocity = 1) {
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    
    osc.type = 'sine'
    osc.frequency.setValueAtTime(140 * velocity, time)
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.05)
    osc.frequency.exponentialRampToValueAtTime(35, time + 0.2)
    
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(this.params.kickPunch * velocity, time + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.4)
    
    osc.connect(gain)
    gain.connect(this.compressor)
    
    osc.start(time)
    osc.stop(time + 0.45)
  }
  
  // SMOOTHED hi-hats with softer attack
  playHihat(time, velocity = 0.3, open = false) {
    const duration = open ? 0.25 : 0.08
    const bufferSize = this.ctx.sampleRate * duration
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    
    // Softer envelope with attack ramp
    const attackSamples = this.ctx.sampleRate * 0.008 * this.params.hatSoftness
    for (let i = 0; i < bufferSize; i++) {
      let env
      if (i < attackSamples) {
        // Soft attack
        env = i / attackSamples
      } else {
        // Smooth decay
        const decayPos = (i - attackSamples) / (bufferSize - attackSamples)
        env = open 
          ? Math.pow(1 - decayPos, 1.2)
          : Math.pow(1 - decayPos, 2.5)
      }
      data[i] = (Math.random() * 2 - 1) * env
    }
    
    const noise = this.ctx.createBufferSource()
    const filter = this.ctx.createBiquadFilter()
    const filter2 = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()
    
    noise.buffer = buffer
    
    // Dual filtering for smoother tone
    filter.type = 'highpass'
    filter.frequency.value = open ? 5000 : 7000
    filter.Q.value = 0.5
    
    filter2.type = 'lowpass'
    filter2.frequency.value = open ? 14000 : 12000
    filter2.Q.value = 0.7
    
    gain.gain.value = velocity * (open ? 0.3 : 0.18)
    
    noise.connect(filter)
    filter.connect(filter2)
    filter2.connect(gain)
    gain.connect(this.compressor)
    if (open && this.reverb) {
      gain.connect(this.reverb)
      gain.connect(this.delay)
    }
    
    noise.start(time)
  }
  
  playClap(time) {
    for (let layer = 0; layer < 4; layer++) {
      const duration = 0.1
      const bufferSize = this.ctx.sampleRate * duration
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate)
      const data = buffer.getChannelData(0)
      
      const attackSamples = this.ctx.sampleRate * 0.01
      for (let i = 0; i < bufferSize; i++) {
        let env
        if (i < attackSamples) {
          env = i / attackSamples
        } else {
          env = Math.pow(1 - (i - attackSamples) / (bufferSize - attackSamples), 1.5)
        }
        data[i] = (Math.random() * 2 - 1) * env
      }
      
      const noise = this.ctx.createBufferSource()
      const filter = this.ctx.createBiquadFilter()
      const gain = this.ctx.createGain()
      
      noise.buffer = buffer
      filter.type = 'bandpass'
      filter.frequency.value = 1200 + layer * 400
      filter.Q.value = 1.5
      gain.gain.value = 0.12
      
      noise.connect(filter)
      filter.connect(gain)
      gain.connect(this.compressor)
      if (this.reverb) gain.connect(this.reverb)
      gain.connect(this.delay)
      
      noise.start(time + layer * 0.012)
    }
  }
  
  playBass(time, freq) {
    const osc = this.ctx.createOscillator()
    const osc2 = this.ctx.createOscillator()
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()
    
    osc.type = 'sawtooth'
    osc.frequency.value = freq
    osc2.type = 'square'
    osc2.frequency.value = freq * 0.5
    
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(freq * 6, time)
    filter.frequency.exponentialRampToValueAtTime(freq * 1.5, time + this.params.bassDecay)
    filter.Q.value = this.params.bassResonance
    
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(0.3, time + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.01, time + this.params.bassDecay + 0.1)
    
    osc.connect(filter)
    osc2.connect(filter)
    filter.connect(gain)
    gain.connect(this.compressor)
    
    osc.start(time)
    osc.stop(time + this.params.bassDecay + 0.15)
    osc2.start(time)
    osc2.stop(time + this.params.bassDecay + 0.15)
  }
  
  playStab(time) {
    const notes = [220, 277, 330]
    
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator()
      const filter = this.ctx.createBiquadFilter()
      const gain = this.ctx.createGain()
      
      osc.type = 'sawtooth'
      osc.frequency.value = freq * 2
      
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(3500, time)
      filter.frequency.exponentialRampToValueAtTime(600, time + 0.18)
      filter.Q.value = 2
      
      gain.gain.setValueAtTime(0, time)
      gain.gain.linearRampToValueAtTime(0.06, time + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.01, time + 0.22)
      
      osc.connect(filter)
      filter.connect(gain)
      gain.connect(this.compressor)
      if (this.reverb) gain.connect(this.reverb)
      gain.connect(this.delay)
      
      osc.start(time)
      osc.stop(time + 0.28)
    })
  }
  
  // SMOOTHED percussion with soft attack
  playPerc(time) {
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    const filter = this.ctx.createBiquadFilter()
    
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(600, time)
    osc.frequency.exponentialRampToValueAtTime(180, time + 0.06)
    
    filter.type = 'lowpass'
    filter.frequency.value = 2000
    filter.Q.value = 1
    
    // Soft attack envelope
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(0.1 * this.params.percSoftness, time + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.12)
    
    osc.connect(filter)
    filter.connect(gain)
    gain.connect(this.compressor)
    if (this.reverb) gain.connect(this.reverb)
    
    osc.start(time)
    osc.stop(time + 0.15)
  }
  
  setParam(name, value) {
    if (name in this.params) {
      this.params[name] = value
      if (name === 'masterVolume' && this.masterGain) {
        this.masterGain.gain.value = value
      }
    }
  }
  
  // Expose cursor values for visual sync
  getCursorModulation() {
    return { x: this.cursorX, y: this.cursorY }
  }
}

export const audioEngine = new GroovyAudioEngine()
