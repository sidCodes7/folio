import { Canvas } from '@react-three/fiber'
import ModelInspector from './dev/ModelInspector'

function App() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#222' }}>
      <Canvas camera={{ position: [1.4, 1.1, 1.7], fov: 50 }}>
        <ModelInspector />
      </Canvas>
    </div>
  )
}

export default App
