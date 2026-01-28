import { Canvas } from '@react-three/fiber'
import './App.css'
import { AudioControls } from './components/AudioControls'
import { BinaryStrobe } from './components/BinaryStrobe'

function App() {
  return (
    <div className="app">
      <Canvas
        camera={{ position: [0, 0, 15], fov: 75 }}
        gl={{ antialias: false }}
      >
        <BinaryStrobe />
      </Canvas>
      <AudioControls />
    </div>
  )
}

export default App
