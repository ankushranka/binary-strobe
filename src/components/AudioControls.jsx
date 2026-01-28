import { useEffect, useState } from 'react'
import { audioEngine } from '../hooks/useAudioEngine'

export function AudioControls() {
  const [isPlaying, setIsPlaying] = useState(false)
  const [cursor, setCursor] = useState({ x: 0.5, y: 0.5 })
  
  useEffect(() => {
    const handleMove = (e) => {
      const x = (e.touches ? e.touches[0].clientX : e.clientX) / window.innerWidth
      const y = (e.touches ? e.touches[0].clientY : e.clientY) / window.innerHeight
      setCursor({ x, y })
    }
    
    window.addEventListener('mousemove', handleMove)
    window.addEventListener('touchmove', handleMove)
    return () => {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('touchmove', handleMove)
    }
  }, [])
  
  const toggle = async () => {
    if (!isPlaying) {
      await audioEngine.init()
      audioEngine.start()
    } else {
      audioEngine.stop()
    }
    setIsPlaying(!isPlaying)
  }
  
  return (
    <>
      <button
        onClick={toggle}
        style={{
          position: 'fixed',
          bottom: '20px',
          right: '20px',
          padding: '12px 24px',
          background: isPlaying ? '#fff' : 'transparent',
          color: isPlaying ? '#000' : '#fff',
          border: '2px solid #fff',
          cursor: 'pointer',
          fontFamily: 'monospace',
          fontSize: '14px',
          textTransform: 'uppercase',
          letterSpacing: '2px',
          zIndex: 1000,
          transition: 'all 0.1s',
        }}
      >
        {isPlaying ? '■ STOP' : '▶ AUDIO'}
      </button>
      
      {isPlaying && (
        <div style={{
          position: 'fixed',
          bottom: '20px',
          left: '20px',
          color: '#fff',
          fontFamily: 'monospace',
          fontSize: '11px',
          opacity: 0.7,
          zIndex: 1000,
          lineHeight: 1.6,
        }}>
          <div>FILTER: {Math.round(200 + Math.pow(cursor.x, 2) * 7800)}Hz</div>
          <div>DELAY: {Math.round(cursor.y * 50)}%</div>
          <div style={{ marginTop: '8px', opacity: 0.5 }}>
            ← move cursor →
          </div>
        </div>
      )}
    </>
  )
}
