import Scene3D from './components/Scene3D'

function App() {
  return (
    <>
      <Scene3D />
      {/* Hidden input used to capture raw keyboard input for the WebGL
          terminal (see terminal/index.ts). Matches the original's element -
          an <input>, not a <textarea>, despite the id/casts. */}
      <input type="text" id="textarea" readOnly />
    </>
  )
}

export default App
