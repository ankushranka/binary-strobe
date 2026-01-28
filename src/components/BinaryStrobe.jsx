import { shaderMaterial } from '@react-three/drei'
import { extend, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

// 144 BPM
const BPM = 144
const BEAT_INTERVAL = 60 / BPM

// Euclidean rhythm generator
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
  strobe: euclideanRhythm(16, 7),
  pulse: euclideanRhythm(8, 3),
  roll: euclideanRhythm(32, 13),
  glitch: euclideanRhythm(64, 5),
}

export const CONFIG = {
  gridSize: 60,
  gridSpacing: 0.4,
  rollSpeed: 3.0,
  pulseIntensity: 1.5,
  strobeIntensity: 1.2,
  glitchProbability: 0.2,
}

// Cursor state for visual modulation
let cursorState = { x: 0.5, y: 0.5 }
if (typeof window !== 'undefined') {
  window.addEventListener('mousemove', (e) => {
    cursorState.x = e.clientX / window.innerWidth
    cursorState.y = e.clientY / window.innerHeight
  })
}

// GPU Grid Shader Material
const GridShaderMaterial = shaderMaterial(
  {
    uTime: 0,
    uBeatPhase: 0,
    uStrobeActive: 0,
    uPulseActive: 0,
    uGlitch: 0,
    uCursorX: 0.5,
    uCursorY: 0.5,
    uResolution: new THREE.Vector2(1, 1),
  },
  // Vertex Shader
  `
    uniform float uTime;
    uniform float uBeatPhase;
    uniform float uGlitch;
    uniform float uCursorX;
    uniform float uCursorY;
    
    varying vec2 vUv;
    varying float vDepth;
    
    void main() {
      vUv = uv;
      
      vec3 pos = position;
      
      // Rolling wave distortion - cursor Y affects wave amplitude
      float waveAmp = 0.2 + uCursorY * 0.4;
      float wave = sin(pos.z * 0.5 + uTime * 3.0) * waveAmp;
      pos.y += wave * (1.0 - uBeatPhase);
      
      // Cursor X affects horizontal wave
      float hWave = sin(pos.x * 0.3 + uTime * 2.0) * (uCursorX - 0.5) * 0.5;
      pos.z += hWave;
      
      // Glitch displacement
      if (uGlitch > 0.5) {
        pos.x += sin(pos.z * 10.0 + uTime * 50.0) * 0.2;
        pos.y += cos(pos.x * 10.0 + uTime * 50.0) * 0.2;
      }
      
      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      vDepth = -mvPosition.z;
      
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  // Fragment Shader
  `
    uniform float uTime;
    uniform float uBeatPhase;
    uniform float uStrobeActive;
    uniform float uPulseActive;
    uniform float uCursorX;
    uniform float uCursorY;
    uniform vec2 uResolution;
    
    varying vec2 vUv;
    varying float vDepth;
    
    void main() {
      // Grid pattern - cursor X affects grid density
      float gridScale = 30.0 + uCursorX * 20.0;
      vec2 grid = fract(vUv * gridScale);
      float lineWidth = 0.92 + uCursorX * 0.05;
      float line = step(lineWidth, grid.x) + step(lineWidth, grid.y);
      
      // Depth fade - cursor Y affects visibility range
      float fadeEnd = 40.0 + uCursorY * 30.0;
      float depthFade = 1.0 - smoothstep(0.0, fadeEnd, vDepth);
      
      // Strobe flash
      float strobe = uStrobeActive * (1.0 - uBeatPhase) * 2.0;
      strobe = clamp(strobe, 0.0, 1.0);
      
      // Pulse glow
      float pulse = uPulseActive * pow(1.0 - uBeatPhase, 2.0);
      
      // Combine
      float intensity = (line * 0.8 + pulse * 0.5 + strobe) * depthFade;
      intensity = clamp(intensity, 0.0, 1.0);
      
      // Color tint based on cursor - slight hue shift
      float hueShift = uCursorX * 0.1;
      vec3 color = mix(vec3(0.9 - hueShift, 0.95, 1.0 + hueShift), vec3(1.0), strobe);
      
      gl_FragColor = vec4(color * intensity, intensity);
    }
  `
)

extend({ GridShaderMaterial })

// Bloom/Glow shader for post-processing effect
const GlowShaderMaterial = shaderMaterial(
  {
    uTime: 0,
    uBeatPhase: 0,
    uStrobeActive: 0,
  },
  `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  `
    uniform float uTime;
    uniform float uBeatPhase;
    uniform float uStrobeActive;
    varying vec2 vUv;
    
    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);
      
      // Radial gradient for glow
      float glow = 1.0 - smoothstep(0.0, 0.7, dist);
      glow *= glow;
      
      // Strobe pulse
      float strobe = uStrobeActive * pow(1.0 - uBeatPhase, 4.0);
      
      // Scanlines
      float scanline = sin(vUv.y * 400.0 + uTime * 10.0) * 0.03;
      
      float intensity = glow * (0.1 + strobe * 0.8) + scanline;
      
      gl_FragColor = vec4(vec3(intensity), intensity * 0.5);
    }
  `
)

extend({ GlowShaderMaterial })

// Line shader for sharper grid lines
const LineShaderMaterial = shaderMaterial(
  {
    uTime: 0,
    uBeatPhase: 0,
    uPulse: 0,
    uColor: new THREE.Color(1, 1, 1),
  },
  `
    uniform float uTime;
    uniform float uBeatPhase;
    uniform float uPulse;
    
    attribute float lineIndex;
    varying float vAlpha;
    varying float vLineIndex;
    
    void main() {
      vLineIndex = lineIndex;
      
      vec3 pos = position;
      
      // Wave motion
      float wave = sin(pos.z * 0.3 + uTime * 2.0 + lineIndex * 0.1) * 0.5;
      pos.y += wave * uPulse;
      
      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      float depth = -mvPosition.z;
      
      // Fade with depth
      vAlpha = 1.0 - smoothstep(5.0, 40.0, depth);
      vAlpha *= 0.3 + uPulse * 0.7;
      
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  `
    uniform float uBeatPhase;
    uniform vec3 uColor;
    varying float vAlpha;
    varying float vLineIndex;
    
    void main() {
      float flicker = 0.8 + sin(vLineIndex * 10.0) * 0.2;
      gl_FragColor = vec4(uColor, vAlpha * flicker);
    }
  `
)

extend({ LineShaderMaterial })

function GPUGrid({ config }) {
  const meshRef = useRef()
  const materialRef = useRef()
  
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      config.gridSize * config.gridSpacing * 2,
      config.gridSize * config.gridSpacing * 2,
      config.gridSize,
      config.gridSize
    )
    return geo
  }, [config])
  
  useFrame(({ clock }) => {
    if (!materialRef.current) return
    
    const time = clock.getElapsedTime()
    const beatPhase = (time / BEAT_INTERVAL) % 1
    const beatIndex = Math.floor(time / BEAT_INTERVAL)
    
    const strobeActive = PATTERNS.strobe[beatIndex % PATTERNS.strobe.length]
    const pulseActive = PATTERNS.pulse[Math.floor(beatIndex / 2) % PATTERNS.pulse.length]
    const glitchActive = PATTERNS.glitch[beatIndex % PATTERNS.glitch.length]
    
    materialRef.current.uTime = time
    materialRef.current.uBeatPhase = beatPhase
    materialRef.current.uStrobeActive = strobeActive ? 1 : 0
    materialRef.current.uPulseActive = pulseActive ? 1 : 0
    materialRef.current.uGlitch = (glitchActive && Math.random() < config.glitchProbability) ? 1 : 0
    materialRef.current.uCursorX = cursorState.x
    materialRef.current.uCursorY = cursorState.y
    
    // Roll motion
    if (meshRef.current) {
      meshRef.current.position.z = (time * config.rollSpeed) % (config.gridSpacing * 4)
    }
  })
  
  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2.5, 0, 0]} position={[0, -2, -10]}>
      <primitive object={geometry} attach="geometry" />
      <gridShaderMaterial
        ref={materialRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

function LaserBeams() {
  const groupRef = useRef()
  const materialsRef = useRef([])
  
  const beams = useMemo(() => {
    const result = []
    const count = 16
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      result.push({
        x: Math.cos(angle) * 8,
        z: Math.sin(angle) * 8 - 15,
        rotation: angle,
        phase: i / count,
      })
    }
    return result
  }, [])
  
  useFrame(({ clock }) => {
    const time = clock.getElapsedTime()
    const beatPhase = (time / BEAT_INTERVAL) % 1
    const beatIndex = Math.floor(time / BEAT_INTERVAL)
    
    materialsRef.current.forEach((mat, i) => {
      if (!mat) return
      
      const beam = beams[i]
      const active = PATTERNS.strobe[(beatIndex + i) % PATTERNS.strobe.length]
      
      mat.opacity = active 
        ? (0.3 + Math.pow(1 - beatPhase, 3) * 0.7) * (0.5 + Math.sin(time * 5 + beam.phase * Math.PI * 2) * 0.5)
        : 0.05
    })
    
    if (groupRef.current) {
      // Cursor X affects rotation speed
      groupRef.current.rotation.y = time * (0.05 + cursorState.x * 0.15)
      // Cursor Y affects vertical tilt
      groupRef.current.rotation.x = (cursorState.y - 0.5) * 0.3
    }
  })
  
  return (
    <group ref={groupRef}>
      {beams.map((beam, i) => (
        <mesh key={i} position={[beam.x, 0, beam.z]} rotation={[0, beam.rotation, 0]}>
          <planeGeometry args={[0.05, 25]} />
          <meshBasicMaterial
            ref={el => materialsRef.current[i] = el}
            color="#ffffff"
            transparent
            opacity={0.5}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  )
}

function GlowPlane() {
  const materialRef = useRef()
  
  useFrame(({ clock }) => {
    if (!materialRef.current) return
    
    const time = clock.getElapsedTime()
    const beatPhase = (time / BEAT_INTERVAL) % 1
    const beatIndex = Math.floor(time / BEAT_INTERVAL)
    const strobeActive = PATTERNS.strobe[beatIndex % PATTERNS.strobe.length]
    
    materialRef.current.uTime = time
    materialRef.current.uBeatPhase = beatPhase
    materialRef.current.uStrobeActive = strobeActive ? 1 : 0
  })
  
  return (
    <mesh position={[0, 0, -30]}>
      <planeGeometry args={[80, 80]} />
      <glowShaderMaterial
        ref={materialRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

function StrobeFlash() {
  const meshRef = useRef()
  
  useFrame(({ clock }) => {
    if (!meshRef.current) return
    
    const time = clock.getElapsedTime()
    const beatIndex = Math.floor(time / BEAT_INTERVAL)
    const beatPhase = (time / BEAT_INTERVAL) % 1
    
    const strobeActive = PATTERNS.strobe[beatIndex % PATTERNS.strobe.length]
    
    let opacity = 0
    if (strobeActive && beatPhase < 0.04) {
      opacity = Math.pow(1 - beatPhase / 0.04, 2) * 0.8
    }
    
    meshRef.current.material.opacity = opacity
  })
  
  return (
    <mesh ref={meshRef} position={[0, 0, 5]}>
      <planeGeometry args={[100, 100]} />
      <meshBasicMaterial 
        color="#ffffff" 
        transparent 
        opacity={0} 
        depthTest={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

function MovingBars() {
  const groupRef = useRef()
  
  const bars = useMemo(() => {
    const result = []
    for (let i = 0; i < 20; i++) {
      result.push({
        x: (i - 10) * 1.5,
        phase: i * 0.1,
      })
    }
    return result
  }, [])
  
  useFrame(({ clock }) => {
    if (!groupRef.current) return
    
    const time = clock.getElapsedTime()
    const beatPhase = (time / BEAT_INTERVAL) % 1
    const beatIndex = Math.floor(time / BEAT_INTERVAL)
    
    groupRef.current.children.forEach((bar, i) => {
      const active = PATTERNS.pulse[(beatIndex + i) % PATTERNS.pulse.length]
      
      const targetHeight = active 
        ? 6 + Math.sin(time * 4 + bars[i].phase * Math.PI * 2) * 3
        : 0.2
      
      bar.scale.y = THREE.MathUtils.lerp(bar.scale.y, targetHeight, 0.2)
      bar.material.opacity = active 
        ? 0.4 + Math.pow(1 - beatPhase, 2) * 0.6
        : 0.1
    })
  })
  
  return (
    <group ref={groupRef} position={[0, 0, -12]}>
      {bars.map((bar, i) => (
        <mesh key={i} position={[bar.x, 0, 0]}>
          <boxGeometry args={[0.08, 1, 0.08]} />
          <meshBasicMaterial 
            color="#ffffff" 
            transparent 
            opacity={0.5}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  )
}

export function BinaryStrobe() {
  return (
    <>
      <color attach="background" args={['#000000']} />
      <fog attach="fog" args={['#000000', 10, 60]} />
      <GlowPlane />
      <GPUGrid config={CONFIG} />
      <LaserBeams />
      <MovingBars />
      <StrobeFlash />
    </>
  )
}
